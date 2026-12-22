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
import type { WASocket } from '@whiskeysockets/baileys';
import { DeviceStatus, MediaType, MessageSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from '../events/events.service';
import { PlansService } from '../plans/plans.service';
import { StorageService } from '../storage/storage.service';
import { PostgresAuthStateService } from './postgres-auth-state.service';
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
  private readonly jidCache = new Map<
    string,
    { jid: string; exists: boolean; expiresAt: number }
  >();
  private baileysPromise: Promise<BaileysModule> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly plansService: PlansService,
    private readonly storage: StorageService,
    private readonly authStateService: PostgresAuthStateService,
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
      const first = Array.isArray(results) ? results[0] : undefined;
      const exists = Boolean(first?.exists);
      const jid = first?.jid || toWhatsAppJid(phoneDigits);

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
        },
      })
      .catch(() => {});

    this.events.emitToUser(userId, 'device:status', {
      deviceId,
      status,
      phone: entry.phone,
    });
  }

  private extractIncomingText(message: any): string {
    if (!message) return '';
    return (
      message.conversation ||
      message.extendedTextMessage?.text ||
      message.imageMessage?.caption ||
      message.videoMessage?.caption ||
      message.documentMessage?.caption ||
      ''
    );
  }

  private async resolveIncomingSender(
    sock: WASocket | null,
    msg: any,
  ): Promise<{ senderPhone: string; isLid: boolean }> {
    const remoteJid: string = msg.key?.remoteJid || '';
    const altJid: string = msg.key?.remoteJidAlt || msg.key?.participantAlt || '';

    if (altJid && altJid.endsWith('@s.whatsapp.net')) {
      return { senderPhone: altJid.split('@')[0].split(':')[0], isLid: false };
    }

    if (remoteJid.endsWith('@s.whatsapp.net')) {
      return { senderPhone: remoteJid.split('@')[0].split(':')[0], isLid: false };
    }

    if (remoteJid.endsWith('@lid')) {
      // Try Baileys v7 LID -> Phone Number mapping store
      try {
        const lidMapping = (sock as any)?.signalRepository?.lidMapping;
        if (lidMapping && typeof lidMapping.getPNForLID === 'function') {
          const pnJid = await lidMapping.getPNForLID(remoteJid);
          if (typeof pnJid === 'string' && pnJid.trim()) {
            const digits = pnJid.split('@')[0].split(':')[0].replace(/\D/g, '');
            if (digits) {
              return { senderPhone: digits, isLid: false };
            }
          }
        }
      } catch {
        // Fallback below
      }

      // Preserve the @lid suffix so replies can still route directly back to this user
      const lidDigits = remoteJid.split('@')[0].split(':')[0];
      return { senderPhone: `${lidDigits}@lid`, isLid: true };
    }

    return { senderPhone: remoteJid.split('@')[0].split(':')[0], isLid: false };
  }

  private async handleIncomingMessage(userId: string, deviceId: string, msg: any) {
    const remoteJid: string = msg.key?.remoteJid || '';
    if (!remoteJid || msg.key?.fromMe) return;
    if (remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') return;

    const entry = this.runtime.get(deviceId);
    const { senderPhone } = await this.resolveIncomingSender(entry?.sock || null, msg);
    const text = this.extractIncomingText(msg.message).trim();
    const pushName: string | null = msg.pushName || null;
    const waMsgId: string | null = msg.key?.id || null;

    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: { id: true, name: true, phone: true, webhookUrl: true, webhookSecret: true },
    });

    const saved = await this.prisma.message.create({
      data: {
        userId,
        deviceId,
        direction: 'inbound',
        source: 'incoming',
        recipient: senderPhone,
        recipientName: pushName,
        body: text || '[media/non-text message]',
        status: 'received',
        waMessageId: waMsgId,
        sentAt: new Date(),
      },
    });

    this.events.emitToUser(userId, 'message:incoming', {
      ...saved,
      deviceName: device?.name || null,
      from: senderPhone,
      pushName,
      text,
      timestamp: saved.createdAt.toISOString(),
    });

    if (text) {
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

    if (device?.webhookUrl) {
      await this.webhookQueue.add(
        'deliver',
        {
          userId,
          deviceId,
          url: device.webhookUrl,
          secret: device.webhookSecret,
          payload: {
            event: 'message.received',
            deviceId,
            devicePhone: device.phone,
            from: senderPhone,
            pushName,
            text,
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
      browser: ['WA Cloud SaaS', 'Chrome', '2.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    entry.sock = sock;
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
        await this.updateDeviceState(userId, deviceId, 'connected', phone);
      }

      if (connection === 'close') {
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
  }

  async disconnectDevice(deviceId: string, userId: string, logout = false): Promise<void> {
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
          recipientName,
          body: text || null,
          mediaKey,
          mediaOriginalName,
          mediaType,
          status: 'pending',
        },
      });
      messageId = created.id;
    }

    const emitFullMessageUpdate = async (id: number) => {
      const full = await this.prisma.message.findUnique({
        where: { id },
        include: { device: { select: { name: true } } },
      });
      if (full) {
        const { device, ...rest } = full;
        this.events.emitToUser(userId, 'message:update', {
          ...rest,
          deviceName: device?.name || null,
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

      const sent = await entry.sock.sendMessage(jid, content);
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
