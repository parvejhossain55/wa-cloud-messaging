import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  BadRequestException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as path from 'node:path';
import pino from 'pino';
import * as QRCode from 'qrcode';
import type { WACallEvent, WASocket } from '@whiskeysockets/baileys';
import { DeviceStatus, MediaType, MessageSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from '../events/events.service';
import { PlansService } from '../plans/plans.service';
import { StorageService } from '../storage/storage.service';
import { PostgresAuthStateService } from './postgres-auth-state.service';
import { AiVoiceCallService } from './ai-voice-call.service';
import { WEBHOOK_QUEUE, WebhookDeliveryJobData } from '../queues/queues.constants';
import {
  matchesAutoReply,
  normalizePhone,
  parseInternationalPhone,
  toWhatsAppJid,
} from '../common/utils/messaging.utils';

type BaileysModule = typeof import('@whiskeysockets/baileys');

const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string,
) => Promise<BaileysModule>;

interface RuntimeEntry {
  userId: string;
  sock: WASocket | null;
  status: DeviceStatus;
  qrDataUrl: string | null;
  phone: string | null;
  reconnectTimer: NodeJS.Timeout | null;
  manualStop: boolean;
}

export interface SendMessageInput {
  userId: string;
  deviceId: string;
  recipient: string;
  recipientName?: string | null;
  text?: string;
  mediaKey?: string | null;
  mediaType?: MediaType;
  mediaOriginalName?: string | null;
  replyToMessageId?: number | null;
  source?: MessageSource;
  campaignId?: number | null;
  existingMessageId?: number | null;
  defaultCountryCode?: string;
  skipQuotaCheck?: boolean;
}

@Injectable()
export class WhatsappService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WhatsappService.name);
  private readonly runtime = new Map<string, RuntimeEntry>();
  private readonly lidToPhone = new Map<string, string>();
  private readonly jidCache = new Map<
    string,
    { jid: string; exists: boolean; expiresAt: number }
  >();
  private readonly callStanzaMeta = new Map<
    string,
    { tag: string; reason: string; updatedAt: number }
  >();
  private readonly incomingCallOffers = new Map<
    string,
    {
      from: string;
      chatId: string;
      callerPn?: string;
      isGroup: boolean;
      receivedAt: number;
    }
  >();
  private readonly acceptedCalls = new Map<string, number>();
  private readonly repliedCalls = new Map<string, number>();
  private readonly callReplyCooldown = new Map<string, number>();
  private baileysPromise: Promise<BaileysModule> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly plansService: PlansService,
    private readonly storage: StorageService,
    private readonly authStateService: PostgresAuthStateService,
    private readonly aiVoiceCall: AiVoiceCallService,
    @InjectQueue(WEBHOOK_QUEUE)
    private readonly webhookQueue: Queue<WebhookDeliveryJobData>,
  ) {}

  private loadBaileys(): Promise<BaileysModule> {
    if (!this.baileysPromise) {
      this.baileysPromise = dynamicImport('@whiskeysockets/baileys');
    }
    return this.baileysPromise;
  }

  async onApplicationBootstrap() {
    await this.restoreSavedSessions().catch((err) => {
      this.logger.warn(`Failed to restore saved sessions on boot: ${err.message}`);
    });
  }

  async onModuleDestroy() {
    for (const [deviceId, entry] of this.runtime.entries()) {
      entry.manualStop = true;
      this.aiVoiceCall.detachDevice(deviceId);
      if (entry.reconnectTimer) {
        clearTimeout(entry.reconnectTimer);
      }
      if (entry.sock) {
        try {
          entry.sock.end(undefined);
        } catch {
          // ignore close errors on shutdown
        }
      }
      this.runtime.delete(deviceId);
    }
  }

  getDeviceRuntime(deviceId: string) {
    const entry = this.runtime.get(deviceId);
    if (!entry) {
      return {
        status: 'disconnected' as DeviceStatus,
        qrDataUrl: null as string | null,
        phone: null as string | null,
      };
    }
    return {
      status: entry.status,
      qrDataUrl: entry.qrDataUrl,
      phone: entry.phone,
    };
  }

  isDeviceConnected(deviceId: string): boolean {
    const entry = this.runtime.get(deviceId);
    return Boolean(entry && entry.status === 'connected' && entry.sock);
  }

  /**
   * Resolves any worldwide E.164 phone number to WhatsApp's exact canonical JID
   * via sock.onWhatsApp(), handling country-specific WhatsApp quirks (e.g. Argentina +549,
   * Mexico +521, Brazil 8/9-digit legacy JIDs) and catching unregistered numbers.
   */
  private async resolveWhatsAppJid(
    deviceId: string,
    sock: WASocket,
    phoneDigits: string,
  ): Promise<{ jid: string; exists: boolean }> {
    const cacheKey = `${deviceId}:${phoneDigits}`;
    const cached = this.jidCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { jid: cached.jid, exists: cached.exists };
    }

    try {
      const results = await sock.onWhatsApp(phoneDigits);
      const first = Array.isArray(results) ? (results[0] as any) : undefined;
      const exists = Boolean(first?.exists);
      const jid = first?.jid || toWhatsAppJid(phoneDigits);

      if (exists && first?.lid) {
        const lidKey = String(first.lid).split('@')[0].split(':')[0];
        if (lidKey) this.lidToPhone.set(lidKey, phoneDigits);
      }

      this.jidCache.set(cacheKey, {
        jid,
        exists,
        expiresAt: Date.now() + 60 * 60 * 1000, // 1h TTL
      });

      return { jid, exists };
    } catch (err) {
      this.logger.warn(
        `[onWhatsApp] Lookup failed for +${phoneDigits}, falling back to default JID: ${(err as Error).message}`,
      );
      return { jid: toWhatsAppJid(phoneDigits), exists: true };
    }
  }

  async checkNumber(
    deviceId: string,
    rawPhone: string,
    defaultCountryOrDialCode = '',
  ) {
    const parsed = parseInternationalPhone(rawPhone, defaultCountryOrDialCode);
    if (!parsed) {
      return {
        valid: false,
        existsOnWhatsApp: false,
        phone: null,
        e164: null,
        international: null,
        country: null,
        callingCode: null,
        jid: null,
        error: 'Invalid international phone number format',
      };
    }

    const entry = this.runtime.get(deviceId);
    if (!entry || entry.status !== 'connected' || !entry.sock) {
      throw new BadRequestException('Device is not connected. Scan QR code first.');
    }

    const { jid, exists } = await this.resolveWhatsAppJid(
      deviceId,
      entry.sock,
      parsed.digits,
    );

    return {
      valid: true,
      existsOnWhatsApp: exists,
      phone: parsed.digits,
      e164: parsed.e164,
      international: parsed.international,
      country: parsed.country,
      callingCode: parsed.callingCode,
      jid: exists ? jid : null,
    };
  }

  private async updateDeviceState(
    userId: string,
    deviceId: string,
    status: DeviceStatus,
    phone?: string | null,
    name?: string,
  ) {
    const existing = this.runtime.get(deviceId);
    const entry: RuntimeEntry = existing || {
      userId,
      sock: null,
      status,
      qrDataUrl: null,
      phone: null,
      reconnectTimer: null,
      manualStop: false,
    };
    entry.userId = userId;
    entry.status = status;
    if (phone !== undefined) entry.phone = phone;
    if (status !== 'qr') entry.qrDataUrl = null;
    this.runtime.set(deviceId, entry);

    await this.prisma.device
      .update({
        where: { id: deviceId },
        data: {
          status,
          ...(phone !== undefined ? { phone } : {}),
          ...(name !== undefined ? { name } : {}),
        },
      })
      .catch(() => {});

    this.events.emitToUser(userId, 'device:status', {
      deviceId,
      status,
      phone: entry.phone,
      ...(name !== undefined ? { name } : {}),
    });
  }

  private unwrapMessageContent(rawMessage: any): any {
    let msg = rawMessage;
    for (let depth = 0; depth < 5 && msg; depth++) {
      if (msg.ephemeralMessage?.message) {
        msg = msg.ephemeralMessage.message;
      } else if (msg.viewOnceMessage?.message) {
        msg = msg.viewOnceMessage.message;
      } else if (msg.viewOnceMessageV2?.message) {
        msg = msg.viewOnceMessageV2.message;
      } else if (msg.viewOnceMessageV2Extension?.message) {
        msg = msg.viewOnceMessageV2Extension.message;
      } else if (msg.documentWithCaptionMessage?.message) {
        msg = msg.documentWithCaptionMessage.message;
      } else if (msg.editedMessage?.message) {
        msg = msg.editedMessage.message;
      } else {
        break;
      }
    }
    return msg;
  }

  private extractIncomingText(message: any): string {
    if (!message) return '';
    if (message.conversation) return message.conversation;
    if (message.extendedTextMessage?.text) return message.extendedTextMessage.text;
    if (message.imageMessage?.caption) return message.imageMessage.caption;
    if (message.videoMessage?.caption) return message.videoMessage.caption;
    if (message.documentMessage?.caption) return message.documentMessage.caption;
    if (message.buttonsResponseMessage?.selectedDisplayText) {
      return message.buttonsResponseMessage.selectedDisplayText;
    }
    if (message.listResponseMessage?.title) {
      return message.listResponseMessage.title;
    }
    if (message.locationMessage) {
      const loc = message.locationMessage;
      return loc.name
        ? `[Location] ${loc.name}`
        : `[Location] ${loc.degreesLatitude}, ${loc.degreesLongitude}`;
    }
    if (message.contactMessage?.displayName) {
      return `[Contact] ${message.contactMessage.displayName}`;
    }
    return '';
  }

  private detectIncomingMedia(message: any): {
    mediaType: MediaType;
    mimetype: string;
    originalName: string;
    fileLength: number;
  } | null {
    if (!message) return null;

    if (message.imageMessage) {
      const m = message.imageMessage;
      const mime = m.mimetype || 'image/jpeg';
      const ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : '.jpg';
      return {
        mediaType: 'image',
        mimetype: mime,
        originalName: `whatsapp-image${ext}`,
        fileLength: Number(m.fileLength || 0),
      };
    }

    if (message.documentMessage) {
      const m = message.documentMessage;
      const mime = m.mimetype || 'application/octet-stream';
      return {
        mediaType: 'document',
        mimetype: mime,
        originalName: m.fileName || 'whatsapp-document.pdf',
        fileLength: Number(m.fileLength || 0),
      };
    }

    if (message.audioMessage) {
      const m = message.audioMessage;
      const mime = m.mimetype || 'audio/ogg';
      const ext = mime.includes('mpeg') || mime.includes('mp3') ? '.mp3' : mime.includes('mp4') ? '.m4a' : '.ogg';
      return {
        mediaType: 'audio',
        mimetype: mime,
        originalName: m.ptt ? `voice-note${ext}` : `audio${ext}`,
        fileLength: Number(m.fileLength || 0),
      };
    }

    if (message.videoMessage) {
      const m = message.videoMessage;
      return {
        mediaType: 'video',
        mimetype: m.mimetype || 'video/mp4',
        originalName: 'whatsapp-video.mp4',
        fileLength: Number(m.fileLength || 0),
      };
    }

    if (message.stickerMessage) {
      const m = message.stickerMessage;
      return {
        mediaType: 'sticker',
        mimetype: m.mimetype || 'image/webp',
        originalName: 'sticker.webp',
        fileLength: Number(m.fileLength || 0),
      };
    }

    return null;
  }

  private isNonChatNoise(message: any): boolean {
    if (!message || typeof message !== 'object') return true;
    const keys = Object.keys(message).filter((k) => k !== 'messageContextInfo');
    if (keys.length === 0) return true;
    const noiseOnly = new Set([
      'protocolMessage',
      'senderKeyDistributionMessage',
      'reactionMessage',
      'pollUpdateMessage',
      'keepInChatMessage',
      'pinInChatMessage',
      'encReactionMessage',
    ]);
    return keys.every((k) => noiseOnly.has(k));
  }

  private rememberLidMapping(lid?: string | null, pn?: string | null) {
    if (!lid || !pn) return;
    const lidClean = String(lid).split('@')[0].split(':')[0].replace(/\D/g, '');
    const pnClean = String(pn).split('@')[0].split(':')[0].replace(/\D/g, '');
    if (lidClean && pnClean && pnClean.length >= 7 && pnClean.length <= 15) {
      this.lidToPhone.set(lidClean, pnClean);
    }
  }

  private async resolveIncomingSender(
    sock: WASocket | null,
    msg: any,
  ): Promise<{ senderPhone: string; isLid: boolean }> {
    const remoteJid: string = msg.key?.remoteJid || '';
    const altJid: string = msg.key?.remoteJidAlt || msg.key?.participantAlt || '';

    if (altJid && altJid.endsWith('@s.whatsapp.net')) {
      const pn = altJid.split('@')[0].split(':')[0];
      if (remoteJid.endsWith('@lid')) this.rememberLidMapping(remoteJid, pn);
      return { senderPhone: pn, isLid: false };
    }

    if (remoteJid.endsWith('@s.whatsapp.net')) {
      return { senderPhone: remoteJid.split('@')[0].split(':')[0], isLid: false };
    }

    if (remoteJid.endsWith('@lid')) {
      const lidDigits = remoteJid.split('@')[0].split(':')[0];

      // 1. Check in-memory LID -> Phone mapping cache
      const cachedPn = this.lidToPhone.get(lidDigits);
      if (cachedPn) {
        return { senderPhone: cachedPn, isLid: false };
      }

      // 2. Try Baileys v7 LID -> Phone Number mapping store
      try {
        const lidMapping = (sock as any)?.signalRepository?.lidMapping;
        if (lidMapping && typeof lidMapping.getPNForLID === 'function') {
          const pnJid = await lidMapping.getPNForLID(remoteJid);
          if (typeof pnJid === 'string' && pnJid.trim()) {
            const digits = pnJid.split('@')[0].split(':')[0].replace(/\D/g, '');
            if (digits) {
              this.lidToPhone.set(lidDigits, digits);
              return { senderPhone: digits, isLid: false };
            }
          }
        }
      } catch {
        // Fallback below
      }

      // Preserve the @lid suffix so replies can still route directly back to this user
      return { senderPhone: `${lidDigits}@lid`, isLid: true };
    }

    return { senderPhone: remoteJid.split('@')[0].split(':')[0], isLid: false };
  }

  private async handleIncomingMessage(userId: string, deviceId: string, msg: any) {
    const remoteJid: string = msg.key?.remoteJid || '';
    if (!remoteJid || msg.key?.fromMe) return;
    if (remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') return;

    const unwrapped = this.unwrapMessageContent(msg.message);
    if (this.isNonChatNoise(unwrapped)) return;

    const entry = this.runtime.get(deviceId);
    const { senderPhone } = await this.resolveIncomingSender(entry?.sock || null, msg);
    const text = this.extractIncomingText(unwrapped).trim();
    const mediaInfo = this.detectIncomingMedia(unwrapped);

    // Skip if neither text nor supported media is present
    if (!text && !mediaInfo) return;

    const pushName: string | null = msg.pushName || null;
    const waMsgId: string | null = msg.key?.id || null;

    let mediaKey: string | null = null;
    let mediaOriginalName: string | null = mediaInfo?.originalName || null;
    if (
      mediaOriginalName &&
      waMsgId &&
      mediaOriginalName.startsWith('whatsapp-') &&
      mediaInfo?.mediaType !== 'document'
    ) {
      const dot = mediaOriginalName.lastIndexOf('.');
      const shortId = waMsgId.slice(0, 8);
      mediaOriginalName =
        dot > 0
          ? `${mediaOriginalName.slice(0, dot)}-${shortId}${mediaOriginalName.slice(dot)}`
          : `${mediaOriginalName}-${shortId}`;
    }
    let mediaType: MediaType = mediaInfo?.mediaType || 'none';

    // Download actual inbound media from WhatsApp and persist to S3 / MinIO (up to 16MB)
    if (mediaInfo && entry?.sock && mediaInfo.fileLength <= 16 * 1024 * 1024) {
      try {
        const baileys = await this.loadBaileys();
        const normalizedMsg = { ...msg, message: unwrapped };
        const buf = (await baileys.downloadMediaMessage(
          normalizedMsg,
          'buffer',
          {},
          {
            logger: pino({ level: 'silent' }),
            reuploadRequest: entry.sock.updateMediaMessage,
          },
        )) as Buffer;

        if (Buffer.isBuffer(buf) && buf.length > 0 && buf.length <= 16 * 1024 * 1024) {
          const uploaded = await this.storage.uploadBuffer(
            userId,
            buf,
            mediaInfo.originalName,
            mediaInfo.mimetype,
            'inbound',
          );
          mediaKey = uploaded.key;
          mediaOriginalName = uploaded.originalName;
        }
      } catch (err) {
        this.logger.warn(
          `[incoming media] Could not download ${mediaInfo.mediaType} on device ${deviceId}: ${(err as Error).message}`,
        );
      }
    }

    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: {
        id: true,
        name: true,
        phone: true,
        awayEnabled: true,
        awayMessage: true,
        awayStartAt: true,
        awayEndAt: true,
        awayCooldownMin: true,
        user: { select: { webhookUrl: true } },
      },
    });

    // Capture inbound WhatsApp quoted reply metadata if present
    let replyToId: number | null = null;
    let replySender: string | null = null;
    let replyPreview: string | null = null;
    const ctxInfo =
      unwrapped?.extendedTextMessage?.contextInfo ||
      unwrapped?.imageMessage?.contextInfo ||
      unwrapped?.videoMessage?.contextInfo ||
      unwrapped?.audioMessage?.contextInfo ||
      unwrapped?.documentMessage?.contextInfo ||
      unwrapped?.stickerMessage?.contextInfo ||
      null;

    if (ctxInfo?.stanzaId || ctxInfo?.quotedMessage) {
      if (ctxInfo.stanzaId) {
        const quotedRow = await this.prisma.message.findFirst({
          where: { userId, deviceId, waMessageId: ctxInfo.stanzaId },
          orderBy: { id: 'desc' },
          select: {
            id: true,
            direction: true,
            recipientName: true,
            body: true,
            mediaType: true,
            mediaOriginalName: true,
          },
        });
        if (quotedRow) {
          replyToId = quotedRow.id;
          replySender =
            quotedRow.direction === 'outbound'
              ? 'You'
              : quotedRow.recipientName || pushName || senderPhone;
          replyPreview = this.formatQuotedSnippet(quotedRow);
        }
      }
      if (!replyPreview && ctxInfo.quotedMessage) {
        const qUnwrapped = this.unwrapMessageContent(ctxInfo.quotedMessage);
        const qText = this.extractIncomingText(qUnwrapped).trim();
        const qMedia = this.detectIncomingMedia(qUnwrapped);
        if (qText) {
          replyPreview = qText.slice(0, 140);
        } else if (qMedia) {
          replyPreview =
            qMedia.mediaType === 'audio'
              ? 'Voice message'
              : qMedia.mediaType === 'image'
              ? 'Photo'
              : qMedia.mediaType === 'video'
              ? 'Video'
              : qMedia.mediaType === 'sticker'
              ? 'Sticker'
              : qMedia.originalName || 'Document';
        }
        if (!replySender && replyPreview) {
          replySender = pushName || senderPhone;
        }
      }
    }

    const saved = await this.prisma.message.create({
      data: {
        userId,
        deviceId,
        direction: 'inbound',
        source: 'incoming',
        recipient: senderPhone,
        recipientName: pushName,
        body: text || null,
        mediaKey,
        mediaOriginalName,
        mediaType,
        replyToId,
        replySender,
        replyPreview,
        status: 'received',
        waMessageId: waMsgId,
        sentAt: new Date(),
      },
    });

    this.events.emitToUser(userId, 'message:incoming', {
      ...saved,
      deviceName: device?.name || null,
      devicePhone: device?.phone || null,
      campaignName: null,
      from: senderPhone,
      pushName,
      text,
      timestamp: saved.createdAt.toISOString(),
    });

    // Away / Out-of-Office Auto-Reply (takes priority over keyword rules with cooldown)
    let awaySent = false;
    if (device?.awayEnabled && device?.awayMessage?.trim()) {
      const now = new Date();
      const afterStart = !device.awayStartAt || now >= device.awayStartAt;
      const beforeEnd = !device.awayEndAt || now <= device.awayEndAt;
      if (afterStart && beforeEnd) {
        const cooldownMs = Math.max(1, device.awayCooldownMin || 60) * 60 * 1000;
        const since = new Date(now.getTime() - cooldownMs);
        const recentAway = await this.prisma.message.findFirst({
          where: {
            userId,
            deviceId,
            recipient: senderPhone,
            direction: 'outbound',
            source: 'auto_reply',
            createdAt: { gte: since },
          },
          select: { id: true },
        });
        if (!recentAway) {
          try {
            await this.sendMessage({
              userId,
              deviceId,
              recipient: senderPhone,
              recipientName: pushName,
              text: device.awayMessage,
              source: 'auto_reply',
            });
            awaySent = true;
          } catch (err) {
            this.logger.warn(
              `[away-reply] Failed on device ${deviceId}: ${(err as Error).message}`,
            );
          }
        } else {
          awaySent = true; // within cooldown window, skip repeating away/auto reply
        }
      }
    }

    if (!awaySent && text) {
      const rules = await this.prisma.autoReply.findMany({
        where: {
          userId,
          isActive: true,
          OR: [{ deviceId }, { deviceId: null }],
        },
        orderBy: [{ id: 'asc' }],
      });

      rules.sort((a, b) => {
        if (a.deviceId && !b.deviceId) return -1;
        if (!a.deviceId && b.deviceId) return 1;
        return a.id - b.id;
      });

      const matched = rules.find((r) => matchesAutoReply(text, r.keyword, r.matchType));
      if (matched) {
        try {
          await this.sendMessage({
            userId,
            deviceId,
            recipient: senderPhone,
            recipientName: pushName,
            text: matched.replyText,
            source: 'auto_reply',
          });
        } catch (err) {
          this.logger.warn(
            `[auto-reply] Failed on device ${deviceId}: ${(err as Error).message}`,
          );
        }
      }
    }

    const accountWebhookUrl = device?.user?.webhookUrl;
    if (accountWebhookUrl) {
      const publicBase = (
        process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 4000}`
      ).replace(/\/+$/, '');
      const mediaUrl = mediaKey ? `${publicBase}/api/v1/media/${saved.id}` : null;

      await this.webhookQueue.add(
        'deliver',
        {
          userId,
          deviceId,
          url: accountWebhookUrl,
          secret: null,
          payload: {
            event: 'message.received',
            deviceId,
            deviceName: device?.name || null,
            devicePhone: device?.phone || null,
            from: senderPhone,
            pushName,
            text,
            mediaType,
            mediaOriginalName,
            mediaUrl,
            waMessageId: waMsgId,
            timestamp: new Date().toISOString(),
          },
        },
        {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 500,
          removeOnFail: 500,
        },
      );
    }
  }

  private pruneCallTrackingState() {
    const now = Date.now();
    const shortTtl = 10 * 60 * 1000; // 10 minutes
    const cooldownTtl = 24 * 60 * 60 * 1000; // 24 hours

    for (const [k, v] of this.callStanzaMeta.entries()) {
      if (now - v.updatedAt > shortTtl) this.callStanzaMeta.delete(k);
    }
    for (const [k, v] of this.incomingCallOffers.entries()) {
      if (now - v.receivedAt > shortTtl) this.incomingCallOffers.delete(k);
    }
    for (const [k, ts] of this.acceptedCalls.entries()) {
      if (now - ts > shortTtl) this.acceptedCalls.delete(k);
    }
    for (const [k, ts] of this.repliedCalls.entries()) {
      if (now - ts > shortTtl) this.repliedCalls.delete(k);
    }
    for (const [k, ts] of this.callReplyCooldown.entries()) {
      if (now - ts > cooldownTtl) this.callReplyCooldown.delete(k);
    }
  }

  private async resolveCallRecipient(
    sock: WASocket | null,
    call: { from?: string; chatId?: string; callerPn?: string },
  ): Promise<string | null> {
    const candidates = [call.callerPn, call.from, call.chatId].filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0,
    );

    // 1. Prefer explicit phone number / @s.whatsapp.net JID
    for (const raw of candidates) {
      if (raw.endsWith('@s.whatsapp.net') || /^\+?\d{7,15}$/.test(raw.trim())) {
        const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
        if (digits.length >= 7 && digits.length <= 15) {
          const lidSource = candidates.find((c) => c.endsWith('@lid'));
          if (lidSource) this.rememberLidMapping(lidSource, digits);
          return digits;
        }
      }
    }

    // 2. Resolve @lid via memory cache or Baileys LID mapping store
    const lidJid = candidates.find((c) => c.endsWith('@lid'));
    if (lidJid) {
      const lidDigits = lidJid.split('@')[0].split(':')[0];
      const cachedPn = this.lidToPhone.get(lidDigits);
      if (cachedPn) return cachedPn;

      try {
        const lidMapping = (sock as any)?.signalRepository?.lidMapping;
        if (lidMapping && typeof lidMapping.getPNForLID === 'function') {
          const pnJid = await lidMapping.getPNForLID(lidJid);
          if (typeof pnJid === 'string' && pnJid.trim()) {
            const digits = pnJid.split('@')[0].split(':')[0].replace(/\D/g, '');
            if (digits.length >= 7 && digits.length <= 15) {
              this.lidToPhone.set(lidDigits, digits);
              return digits;
            }
          }
        }
      } catch {
        // Fallback to direct @lid routing below
      }

      if (lidDigits) return `${lidDigits}@lid`;
    }

    return null;
  }

  private isWithinScheduleWindow(
    now: Date,
    startAt?: Date | null,
    endAt?: Date | null,
  ): boolean {
    const afterStart = !startAt || now >= startAt;
    const beforeEnd = !endAt || now <= endAt;
    return afterStart && beforeEnd;
  }

  private async trySendCallAutoReply(params: {
    userId: string;
    deviceId: string;
    callId: string;
    caller: string;
    message: string;
    cooldownMin: number;
    reasonLabel: string;
  }) {
    const { userId, deviceId, callId, caller, message, cooldownMin, reasonLabel } =
      params;
    const callKey = `${deviceId}:${callId}`;
    if (this.repliedCalls.has(callKey)) return;

    const now = Date.now();
    const cooldownKey = `${deviceId}:${caller}`;
    if (cooldownMin > 0) {
      const lastSent = this.callReplyCooldown.get(cooldownKey);
      if (lastSent && now - lastSent < cooldownMin * 60 * 1000) {
        this.logger.log(
          `[call-reply] Skipping ${caller} on device ${deviceId} (within ${cooldownMin}m cooldown)`,
        );
        this.repliedCalls.set(callKey, now);
        return;
      }
    }

    // Reserve immediately to prevent duplicate sends when reject + terminate arrive back-to-back
    this.repliedCalls.set(callKey, now);
    this.callReplyCooldown.set(cooldownKey, now);

    try {
      await this.sendMessage({
        userId,
        deviceId,
        recipient: caller,
        text: message,
        source: 'auto_reply',
      });
      this.logger.log(
        `[call-reply] Sent auto-reply to ${caller} on device ${deviceId} (${reasonLabel})`,
      );
    } catch (err) {
      // Allow retry if send failed before delivery
      this.repliedCalls.delete(callKey);
      this.callReplyCooldown.delete(cooldownKey);
      this.logger.warn(
        `[call-reply] Failed on device ${deviceId} for ${caller}: ${(err as Error).message}`,
      );
    }
  }

  private async handleIncomingCallEvent(
    userId: string,
    deviceId: string,
    call: WACallEvent,
  ) {
    if (!call?.id || call.offline || call.isGroup) return;
    this.pruneCallTrackingState();

    const callKey = `${deviceId}:${call.id}`;
    const stanzaMeta = this.callStanzaMeta.get(callKey);
    const stanzaReason = stanzaMeta?.reason || '';
    const entry = this.runtime.get(deviceId);
    const sock = entry?.sock || null;

    // Track accepted calls so we never send a reject/missed auto-reply after answering
    if (
      call.status === 'accept' ||
      call.status === 'preaccept' ||
      stanzaReason.includes('accept')
    ) {
      this.acceptedCalls.set(callKey, Date.now());
      this.incomingCallOffers.delete(callKey);
      return;
    }

    // Record incoming call offers & optionally auto-reject
    if (call.status === 'offer') {
      this.incomingCallOffers.set(callKey, {
        from: call.from,
        chatId: call.chatId,
        callerPn: call.callerPn,
        isGroup: Boolean(call.isGroup),
        receivedAt: Date.now(),
      });

      const device = await this.prisma.device.findUnique({
        where: { id: deviceId },
        select: {
          aiCallEnabled: true,
          callReplyEnabled: true,
          callAutoReject: true,
          callReplyMessage: true,
          callReplyStartAt: true,
          callReplyEndAt: true,
          callReplyCooldownMin: true,
        },
      });

      // If AI Voice Agent is enabled on this device, let AiVoiceCallService auto-answer the call
      if (device?.aiCallEnabled) {
        return;
      }

      if (
        !device?.callReplyEnabled ||
        !device.callAutoReject ||
        !device.callReplyMessage?.trim()
      ) {
        return;
      }

      if (
        !this.isWithinScheduleWindow(
          new Date(),
          device.callReplyStartAt,
          device.callReplyEndAt,
        )
      ) {
        return;
      }

      const caller = await this.resolveCallRecipient(sock, call);
      if (!caller || (entry?.phone && caller === entry.phone)) return;

      if (sock && typeof sock.rejectCall === 'function') {
        try {
          await sock.rejectCall(call.id, call.from);
        } catch (err) {
          this.logger.warn(
            `[call-reply] Auto-reject failed for call ${call.id} on device ${deviceId}: ${(err as Error).message}`,
          );
        }
      }

      await this.trySendCallAutoReply({
        userId,
        deviceId,
        callId: call.id,
        caller,
        message: device.callReplyMessage,
        cooldownMin: device.callReplyCooldownMin ?? 15,
        reasonLabel: 'auto-rejected',
      });
      return;
    }

    // Handle manual reject, terminate (rejected_elsewhere / busy / declined), or missed timeout
    if (
      call.status !== 'reject' &&
      call.status !== 'terminate' &&
      call.status !== 'timeout'
    ) {
      return;
    }

    if (this.acceptedCalls.has(callKey) || this.repliedCalls.has(callKey)) {
      return;
    }

    const offer = this.incomingCallOffers.get(callKey);
    this.incomingCallOffers.delete(callKey);

    // For terminate/timeout, only react if we observed the incoming call offer
    if (call.status !== 'reject' && !offer) {
      return;
    }

    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: {
        callReplyEnabled: true,
        callReplyOnMissed: true,
        callReplyMessage: true,
        callReplyStartAt: true,
        callReplyEndAt: true,
        callReplyCooldownMin: true,
      },
    });

    if (!device?.callReplyEnabled || !device.callReplyMessage?.trim()) {
      return;
    }

    const isMissed = call.status === 'timeout';
    if (isMissed && !device.callReplyOnMissed) {
      return;
    }

    if (
      !this.isWithinScheduleWindow(
        new Date(),
        device.callReplyStartAt,
        device.callReplyEndAt,
      )
    ) {
      return;
    }

    const caller = await this.resolveCallRecipient(sock, {
      callerPn: call.callerPn || offer?.callerPn,
      from: call.from || offer?.from,
      chatId: call.chatId || offer?.chatId,
    });
    if (!caller || (entry?.phone && caller === entry.phone)) return;

    await this.trySendCallAutoReply({
      userId,
      deviceId,
      callId: call.id,
      caller,
      message: device.callReplyMessage,
      cooldownMin: device.callReplyCooldownMin ?? 15,
      reasonLabel: isMissed
        ? 'missed'
        : stanzaReason || call.status,
    });
  }

  private async handleMessageReceiptUpdate(
    userId: string,
    deviceId: string,
    updates: Array<{ key: any; update: any }>,
  ) {
    const rank: Record<string, number> = {
      pending: 0,
      sent: 1,
      delivered: 2,
      read: 3,
    };

    for (const item of updates) {
      const waMsgId: string | undefined = item?.key?.id;
      const numericStatus: number | undefined = item?.update?.status;
      if (!waMsgId || typeof numericStatus !== 'number') continue;

      // Baileys WAMessageStatus: 2 = SERVER_ACK (sent), 3 = DELIVERY_ACK (delivered), 4/5 = READ/PLAYED (read)
      let targetStatus: 'sent' | 'delivered' | 'read' | null = null;
      if (numericStatus >= 4) targetStatus = 'read';
      else if (numericStatus === 3) targetStatus = 'delivered';
      else if (numericStatus === 2) targetStatus = 'sent';
      if (!targetStatus) continue;

      const existing = await this.prisma.message.findFirst({
        where: { deviceId, waMessageId: waMsgId, direction: 'outbound' },
        select: { id: true, status: true, deliveredAt: true, readAt: true },
      });
      if (!existing) continue;

      const curRank = rank[existing.status] ?? -1;
      const nextRank = rank[targetStatus] ?? -1;
      if (nextRank <= curRank) continue;

      const now = new Date();
      const updated = await this.prisma.message.update({
        where: { id: existing.id },
        data: {
          status: targetStatus,
          ...(targetStatus === 'delivered' && !existing.deliveredAt
            ? { deliveredAt: now }
            : {}),
          ...(targetStatus === 'read'
            ? {
                deliveredAt: existing.deliveredAt || now,
                readAt: existing.readAt || now,
              }
            : {}),
        },
        include: {
          device: { select: { name: true, phone: true } },
          campaign: { select: { name: true } },
        },
      });

      const { device, campaign, ...rest } = updated;
      this.events.emitToUser(userId, 'message:update', {
        ...rest,
        deviceName: device?.name || null,
        devicePhone: device?.phone || null,
        campaignName: campaign?.name || null,
      });
    }
  }

  async startDevice(deviceId: string, userId: string): Promise<void> {
    const existing = this.runtime.get(deviceId);
    if (existing?.reconnectTimer) {
      clearTimeout(existing.reconnectTimer);
    }
    if (existing?.sock) {
      try {
        existing.manualStop = true;
        existing.sock.end(undefined);
      } catch {
        // ignore close errors
      }
    }

    const entry: RuntimeEntry = {
      userId,
      sock: null,
      status: 'connecting',
      qrDataUrl: null,
      phone: existing?.phone || null,
      reconnectTimer: null,
      manualStop: false,
    };
    this.runtime.set(deviceId, entry);
    await this.updateDeviceState(userId, deviceId, 'connecting');

    const baileys = await this.loadBaileys();
    const { makeWASocket, DisconnectReason, fetchLatestBaileysVersion } = baileys;
    const { state, saveCreds } = await this.authStateService.createAuthState(
      deviceId,
      baileys,
    );

    let version: [number, number, number] | undefined;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: ['WA Plus SaaS', 'Chrome', '2.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    entry.sock = sock;

    // Passively inspect call stanzas so baileys-voip can exclusively own setCallStanzaHandler
    sock.ws.on('CB:call', (node: any) => {
      try {
        const children = Array.isArray(node?.content) ? node.content : [];
        const infoChild = children[0];
        const callId = infoChild?.attrs?.['call-id'];
        const tag = String(infoChild?.tag || '').toLowerCase();
        const reason = String(infoChild?.attrs?.reason || '').toLowerCase();
        const childSummary = Array.isArray(infoChild?.content)
          ? infoChild.content.map((c: any) => {
              const t = c?.tag || '?';
              if (t === 'enc') {
                const len =
                  Buffer.isBuffer(c?.content) || c?.content instanceof Uint8Array
                    ? c.content.length
                    : 0;
                return `enc(type=${c?.attrs?.type || '?'},v=${c?.attrs?.v || '?'},len=${len})`;
              }
              if (t === 'audio') {
                return `audio(${c?.attrs?.enc || '?'}/${c?.attrs?.rate || '?'})`;
              }
              if (t === 'destination' && Array.isArray(c?.content)) {
                const dests = c.content.map((d: any) => d?.attrs?.jid || '?');
                return `destination(${dests.join(',')})`;
              }
              return t;
            })
          : [];
        const extraAttrs = infoChild?.attrs
          ? Object.entries(infoChild.attrs)
              .filter(([k]) => !['call-id', 'call-creator', 'reason', 'caller_pn'].includes(k))
              .map(([k, v]) => `${k}=${v}`)
              .join(',')
          : '';
        this.logger.log(
          `[call-stanza] device=${deviceId} tag=${tag || '?'} callId=${callId || '?'} from=${node?.attrs?.from || '?'} creator=${infoChild?.attrs?.['call-creator'] || '?'} reason=${reason || 'none'} offline=${Boolean(node?.attrs?.offline)} ownLid=${(sock.authState?.creds as any)?.me?.lid || 'none'} ownPn=${(sock.authState?.creds as any)?.me?.id || 'none'}${extraAttrs ? ` attrs={${extraAttrs}}` : ''} children=[${childSummary.join(', ')}]`,
        );
        if (callId && tag) {
          const callKey = `${deviceId}:${callId}`;
          this.callStanzaMeta.set(callKey, {
            tag,
            reason,
            updatedAt: Date.now(),
          });
          if (tag === 'accept' || tag === 'preaccept' || reason.includes('accept')) {
            this.acceptedCalls.set(callKey, Date.now());
          }
        }
      } catch {
        // ignore passive stanza inspection errors
      }
    });

    sock.ev.on('creds.update', () => {
      saveCreds().catch((err) => {
        this.logger.error(`[creds.update] Failed for device ${deviceId}: ${err.message}`);
      });
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          entry.qrDataUrl = qrDataUrl;
          entry.status = 'qr';
          await this.prisma.device
            .update({ where: { id: deviceId }, data: { status: 'qr' } })
            .catch(() => {});
          this.events.emitToUser(userId, 'device:qr', { deviceId, qrDataUrl });
          this.events.emitToUser(userId, 'device:status', {
            deviceId,
            status: 'qr',
            phone: entry.phone,
          });
        } catch (err) {
          this.logger.error(`[qr] Failed to render QR for ${deviceId}: ${(err as Error).message}`);
        }
      }

      if (connection === 'open') {
        const rawId = sock.user?.id || '';
        const phone = rawId.split('@')[0].split(':')[0] || null;
        const waProfileName = String(
          sock.user?.name || (sock.authState?.creds as any)?.me?.name || '',
        )
          .trim()
          .slice(0, 100);

        let autoName: string | undefined;
        try {
          const current = await this.prisma.device.findUnique({
            where: { id: deviceId },
            select: { name: true },
          });
          if (
            !current?.name ||
            current.name === 'WhatsApp Device' ||
            current.name === 'Pending Pairing'
          ) {
            autoName = waProfileName || (phone ? `+${phone}` : undefined);
          }
        } catch {
          // ignore
        }

        await this.updateDeviceState(userId, deviceId, 'connected', phone, autoName);
        await this.aiVoiceCall.attachToSocket(userId, deviceId, sock);
      }

      if (connection === 'close') {
        this.aiVoiceCall.detachDevice(deviceId);
        if (entry.manualStop) return;
        const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut;

        if (isLoggedOut) {
          await this.authStateService.clearState(deviceId);
          entry.sock = null;
          await this.updateDeviceState(userId, deviceId, 'disconnected', null);
        } else {
          await this.updateDeviceState(userId, deviceId, 'connecting');
          entry.reconnectTimer = setTimeout(() => {
            const cur = this.runtime.get(deviceId);
            if (cur && !cur.manualStop) {
              this.startDevice(deviceId, userId).catch((err) => {
                this.logger.error(`[reconnect] Device ${deviceId} error: ${err.message}`);
              });
            }
          }, 5000);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify' || !Array.isArray(messages)) return;
      for (const msg of messages) {
        this.handleIncomingMessage(userId, deviceId, msg).catch((err) => {
          this.logger.error(`[incoming] Error on device ${deviceId}: ${err.message}`);
        });
      }
    });

    sock.ev.on('messages.update', async (updates) => {
      if (!Array.isArray(updates) || !updates.length) return;
      this.handleMessageReceiptUpdate(userId, deviceId, updates).catch((err) => {
        this.logger.error(`[receipt] Error on device ${deviceId}: ${err.message}`);
      });
    });

    sock.ev.on('message-receipt.update', async (receipts) => {
      if (!Array.isArray(receipts) || !receipts.length) return;
      const mapped = receipts
        .map((item) => {
          const r = item?.receipt;
          if (!item?.key?.id || !r) return null;
          const status = r.readTimestamp || r.playedTimestamp
            ? 4
            : r.receiptTimestamp
            ? 3
            : null;
          if (!status) return null;
          return { key: item.key, update: { status } };
        })
        .filter((x): x is { key: any; update: { status: number } } => Boolean(x));

      if (!mapped.length) return;
      this.handleMessageReceiptUpdate(userId, deviceId, mapped).catch((err) => {
        this.logger.error(`[receipt-update] Error on device ${deviceId}: ${err.message}`);
      });
    });

    sock.ev.on('contacts.upsert', (contacts: any[]) => {
      for (const c of contacts || []) {
        if (c?.lid && c?.id?.endsWith('@s.whatsapp.net')) {
          this.rememberLidMapping(c.lid, c.id);
        } else if (c?.id?.endsWith('@lid') && c?.phoneNumber) {
          this.rememberLidMapping(c.id, c.phoneNumber);
        }
      }
    });

    (sock.ev as any).on('lid-mapping.update', (mapping: any) => {
      if (mapping?.lid && mapping?.pn) {
        this.rememberLidMapping(mapping.lid, mapping.pn);
      }
    });

    sock.ev.on('call', (calls: WACallEvent[]) => {
      if (!Array.isArray(calls)) return;
      for (const call of calls) {
        this.handleIncomingCallEvent(userId, deviceId, call).catch((err) => {
          this.logger.error(`[call] Error on device ${deviceId}: ${err.message}`);
        });
      }
    });
  }

  async disconnectDevice(deviceId: string, userId: string, logout = false): Promise<void> {
    this.aiVoiceCall.detachDevice(deviceId);
    const entry = this.runtime.get(deviceId);
    if (entry) {
      entry.manualStop = true;
      if (entry.reconnectTimer) {
        clearTimeout(entry.reconnectTimer);
        entry.reconnectTimer = null;
      }
      if (entry.sock) {
        try {
          if (logout) await entry.sock.logout();
        } catch {
          // socket may already be closed
        }
        try {
          entry.sock.end(undefined);
        } catch {
          // ignore
        }
        entry.sock = null;
      }
    }

    if (logout) {
      await this.authStateService.clearState(deviceId);
    }

    await this.updateDeviceState(
      userId,
      deviceId,
      'disconnected',
      logout ? null : undefined,
    );
  }

  async deleteDeviceSession(deviceId: string, userId: string): Promise<void> {
    await this.disconnectDevice(deviceId, userId, true);
    this.runtime.delete(deviceId);
  }

  private formatQuotedSnippet(msg: {
    body?: string | null;
    mediaType?: string | null;
    mediaOriginalName?: string | null;
  }): string {
    const cleanText = (msg.body || '').trim();
    if (cleanText) return cleanText.split('\n')[0].slice(0, 140);
    if (msg.mediaType === 'audio') return 'Voice message';
    if (msg.mediaType === 'image') return 'Photo';
    if (msg.mediaType === 'video') return 'Video';
    if (msg.mediaType === 'sticker') return 'Sticker';
    if (msg.mediaType === 'document') return msg.mediaOriginalName || 'Document';
    return 'Message';
  }

  async sendMessage(input: SendMessageInput) {
    const {
      userId,
      deviceId,
      recipient,
      recipientName = null,
      text = '',
      mediaKey = null,
      mediaType = 'none',
      mediaOriginalName = null,
      replyToMessageId = null,
      source = 'single',
      campaignId = null,
      existingMessageId = null,
      defaultCountryCode = '',
      skipQuotaCheck = false,
    } = input;

    const rawRecipient = String(recipient || '').trim();
    const isDirectLid = rawRecipient.endsWith('@lid');
    const phone = isDirectLid
      ? rawRecipient
      : normalizePhone(rawRecipient, defaultCountryCode);
    if (!phone) {
      throw new BadRequestException(`Invalid phone number: ${recipient}`);
    }

    if (!skipQuotaCheck) {
      await this.plansService.assertCanSendMessage(userId, 1);
    }

    let resolvedRecipientName = recipientName;
    if (!resolvedRecipientName && !existingMessageId) {
      const known = await this.prisma.message.findFirst({
        where: {
          userId,
          recipient: phone,
          recipientName: { not: null },
        },
        orderBy: { id: 'desc' },
        select: { recipientName: true },
      });
      if (known?.recipientName) {
        resolvedRecipientName = known.recipientName;
      }
    }

    let quotedOriginal: {
      id: number;
      waMessageId: string | null;
      direction: string;
      recipientName: string | null;
      recipient: string;
      body: string | null;
      mediaType: MediaType;
      mediaOriginalName: string | null;
    } | null = null;

    if (replyToMessageId && !existingMessageId) {
      quotedOriginal = await this.prisma.message.findFirst({
        where: { id: replyToMessageId, userId, deviceId },
        select: {
          id: true,
          waMessageId: true,
          direction: true,
          recipientName: true,
          recipient: true,
          body: true,
          mediaType: true,
          mediaOriginalName: true,
        },
      });
    }

    const replyToId = quotedOriginal?.id || null;
    const replySender = quotedOriginal
      ? quotedOriginal.direction === 'outbound'
        ? 'You'
        : quotedOriginal.recipientName || resolvedRecipientName || quotedOriginal.recipient
      : null;
    const replyPreview = quotedOriginal ? this.formatQuotedSnippet(quotedOriginal) : null;

    let messageId = existingMessageId;
    if (!messageId) {
      const created = await this.prisma.message.create({
        data: {
          userId,
          deviceId,
          campaignId,
          direction: 'outbound',
          source,
          recipient: phone,
          recipientName: resolvedRecipientName,
          body: text || null,
          mediaKey,
          mediaOriginalName,
          mediaType,
          replyToId,
          replySender,
          replyPreview,
          status: 'pending',
        },
      });
      messageId = created.id;
    }

    const emitFullMessageUpdate = async (id: number) => {
      const full = await this.prisma.message.findUnique({
        where: { id },
        include: {
          device: { select: { name: true, phone: true } },
          campaign: { select: { name: true } },
        },
      });
      if (full) {
        const { device, campaign, ...rest } = full;
        this.events.emitToUser(userId, 'message:update', {
          ...rest,
          deviceName: device?.name || null,
          devicePhone: device?.phone || null,
          campaignName: campaign?.name || null,
        });
      }
    };

    const entry = this.runtime.get(deviceId);
    if (!entry || entry.status !== 'connected' || !entry.sock) {
      const errMsg = 'Device is not connected. Scan QR code first.';
      await this.prisma.message.update({
        where: { id: messageId },
        data: { status: 'failed', errorMessage: errMsg },
      });
      await emitFullMessageUpdate(messageId);
      throw new BadRequestException(errMsg);
    }

    try {
      let jid: string;
      if (isDirectLid) {
        jid = phone;
      } else {
        const resolved = await this.resolveWhatsAppJid(deviceId, entry.sock, phone);
        if (!resolved.exists) {
          throw new BadRequestException(
            `Phone number +${phone} is not registered on WhatsApp`,
          );
        }
        jid = resolved.jid;
      }
      let content: any;

      if (mediaType === 'image' && mediaKey) {
        const buffer = await this.storage.getBuffer(mediaKey);
        content = {
          image: buffer,
          caption: text || undefined,
        };
      } else if (mediaType === 'video' && mediaKey) {
        const buffer = await this.storage.getBuffer(mediaKey);
        content = {
          video: buffer,
          caption: text || undefined,
        };
      } else if (mediaType === 'audio' && mediaKey) {
        const buffer = await this.storage.getBuffer(mediaKey);
        const lowerName = (mediaOriginalName || mediaKey).toLowerCase();
        const isVoiceNote =
          lowerName.startsWith('voice-note-') || lowerName.endsWith('.ogg');
        const audioMime = lowerName.endsWith('.ogg')
          ? 'audio/ogg; codecs=opus'
          : lowerName.endsWith('.webm')
          ? 'audio/webm'
          : lowerName.endsWith('.wav')
          ? 'audio/wav'
          : 'audio/mp4';
        content = {
          audio: buffer,
          mimetype: audioMime,
          ptt: isVoiceNote,
        };
      } else if (mediaType === 'document' && mediaKey) {
        const buffer = await this.storage.getBuffer(mediaKey);
        content = {
          document: buffer,
          fileName: mediaOriginalName || path.basename(mediaKey),
          caption: text || undefined,
        };
      } else {
        if (!text || !text.trim()) {
          throw new BadRequestException('Message text or media file is required');
        }
        content = { text };
      }

      const sendOptions =
        quotedOriginal?.waMessageId
          ? {
              quoted: {
                key: {
                  remoteJid: jid,
                  fromMe: quotedOriginal.direction === 'outbound',
                  id: quotedOriginal.waMessageId,
                },
                message: {
                  conversation: quotedOriginal.body || replyPreview || '',
                },
              },
            }
          : undefined;

      const sent = await entry.sock.sendMessage(jid, content, sendOptions as any);
      const waMessageId = sent?.key?.id || null;

      await this.prisma.message.update({
        where: { id: messageId },
        data: {
          status: 'sent',
          waMessageId,
          errorMessage: null,
          sentAt: new Date(),
        },
      });

      await emitFullMessageUpdate(messageId);

      return { id: messageId, recipient: phone, status: 'sent', waMessageId };
    } catch (err) {
      const errMsg = (err as Error)?.message || 'Failed to send message';
      await this.prisma.message.update({
        where: { id: messageId },
        data: { status: 'failed', errorMessage: errMsg },
      });
      await emitFullMessageUpdate(messageId);
      throw err;
    }
  }

  async restoreSavedSessions() {
    const [devices, savedCredDeviceIds] = await Promise.all([
      this.prisma.device.findMany({ select: { id: true, userId: true } }),
      this.authStateService.getDeviceIdsWithSavedCreds(),
    ]);

    for (const d of devices) {
      if (savedCredDeviceIds.has(d.id)) {
        this.startDevice(d.id, d.userId).catch((err) => {
          this.logger.error(`[restore] Failed to restore device ${d.id}: ${err.message}`);
        });
      } else {
        await this.prisma.device
          .update({ where: { id: d.id }, data: { status: 'disconnected' } })
          .catch(() => {});
      }
    }

    this.logger.log(
      `Restoring ${savedCredDeviceIds.size} saved PostgreSQL WhatsApp session(s) out of ${devices.length} device(s)`,
    );
  }
}
