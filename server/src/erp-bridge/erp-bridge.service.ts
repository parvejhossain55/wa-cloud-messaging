import {
  Injectable,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { StorageService } from '../storage/storage.service';
import { classifyMediaType } from '../common/utils/upload.utils';

const ERP_SYSTEM_EMAIL = 'erp-bridge@tphl.internal';
const ERP_KEY_PREFIX = 'erp:';

@Injectable()
export class ErpBridgeService {
  private readonly logger = new Logger(ErpBridgeService.name);
  private cachedSystemUserId: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly storage: StorageService,
  ) {}

  normalizeKey(rawKey?: string): string {
    const clean = String(rawKey || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    if (!clean) {
      throw new BadRequestException('Field "key" (ERP account identifier) is required');
    }
    return clean.slice(0, 80);
  }

  private toDeviceLookupKey(normalizedKey: string): string {
    return `${ERP_KEY_PREFIX}${normalizedKey}`;
  }

  /**
   * Ensure the unlimited Enterprise plan exists in PostgreSQL.
   */
  private async ensureEnterprisePlanId(): Promise<string> {
    const plan = await this.prisma.plan.upsert({
      where: { slug: 'enterprise' },
      update: {
        maxDevices: -1,
        maxMessagesPerMonth: -1,
        maxCampaignsPerMonth: -1,
        maxAutoReplies: -1,
        webhooksEnabled: true,
        apiEnabled: true,
        isActive: true,
      },
      create: {
        slug: 'enterprise',
        name: 'Enterprise',
        description:
          'Unlimited WhatsApp devices, messages, bulk campaigns, and auto-replies with zero limits.',
        priceMonthlyCents: 9900,
        maxDevices: -1,
        maxMessagesPerMonth: -1,
        maxCampaignsPerMonth: -1,
        maxAutoReplies: -1,
        webhooksEnabled: true,
        apiEnabled: true,
        isActive: true,
      },
      select: { id: true },
    });
    return plan.id;
  }

  /**
   * Ensure an ERP bridge account always has role=admin and active Enterprise plan (all unlimited).
   */
  private async ensureAdminEnterpriseAccess(userId: string): Promise<void> {
    const enterprisePlanId = await this.ensureEnterprisePlanId();
    const now = new Date();
    const tenYearsLater = new Date(now.getTime() + 10 * 365 * 24 * 60 * 60 * 1000);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        role: 'admin',
        isActive: true,
      },
    });

    await this.prisma.subscription.upsert({
      where: { userId },
      update: {
        planId: enterprisePlanId,
        status: 'active',
        currentPeriodEnd: tenYearsLater,
      },
      create: {
        userId,
        planId: enterprisePlanId,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: tenYearsLater,
      },
    });
  }

  /**
   * Ensure the internal ERP system tenant user exists in PostgreSQL with Admin role + Enterprise plan.
   */
  private async ensureSystemUserId(): Promise<string> {
    if (this.cachedSystemUserId) {
      const exists = await this.prisma.user.findUnique({
        where: { id: this.cachedSystemUserId },
        select: { id: true },
      });
      if (exists) {
        await this.ensureAdminEnterpriseAccess(exists.id);
        return exists.id;
      }
      this.cachedSystemUserId = null;
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: ERP_SYSTEM_EMAIL },
      select: { id: true },
    });
    if (existing) {
      await this.ensureAdminEnterpriseAccess(existing.id);
      this.cachedSystemUserId = existing.id;
      return existing.id;
    }

    const created = await this.prisma.user.create({
      data: {
        email: ERP_SYSTEM_EMAIL,
        name: 'TPHL ERP Bridge',
        passwordHash: crypto.randomBytes(32).toString('hex'),
        role: 'admin',
        isActive: true,
        apiKey: `erp_sys_${crypto.randomBytes(24).toString('hex')}`,
      },
      select: { id: true },
    });
    await this.ensureAdminEnterpriseAccess(created.id);
    this.cachedSystemUserId = created.id;
    this.logger.log(`Auto-provisioned internal ERP bridge tenant (${created.id}) with Admin + Enterprise plan`);
    return created.id;
  }

  private async findLinkedDevice(normalizedKey: string) {
    return this.prisma.device.findUnique({
      where: { apiKey: this.toDeviceLookupKey(normalizedKey) },
    });
  }

  private async findOrCreateLinkedDevice(normalizedKey: string, displayName?: string) {
    const systemUserId = await this.ensureSystemUserId();
    const existing = await this.findLinkedDevice(normalizedKey);
    if (existing) {
      await this.ensureAdminEnterpriseAccess(existing.userId);
      const trimmedName = String(displayName || '').trim();
      if (trimmedName && existing.name === normalizedKey) {
        return this.prisma.device.update({
          where: { id: existing.id },
          data: { name: trimmedName.slice(0, 120) },
        });
      }
      return existing;
    }

    const label = String(displayName || '').trim() || `ERP User (${normalizedKey})`;
    return this.prisma.device.create({
      data: {
        userId: systemUserId,
        name: label.slice(0, 120),
        status: 'disconnected',
        apiKey: this.toDeviceLookupKey(normalizedKey),
      },
    });
  }

  private async hasSavedCredentials(deviceId: string): Promise<boolean> {
    const creds = await this.prisma.whatsAppAuthState.findUnique({
      where: { deviceId_keyId: { deviceId, keyId: 'creds' } },
      select: { keyId: true },
    });
    return Boolean(creds);
  }

  /**
   * Read current WhatsApp session status & QR code for an ERP account.
   * If previously linked with saved creds and currently idle, triggers auto-reconnect.
   */
  async getSession(rawKey: string) {
    const key = this.normalizeKey(rawKey);
    const device = await this.findLinkedDevice(key);

    if (!device) {
      return {
        ok: true,
        key,
        linked: false,
        connected: false,
        status: 'disconnected',
        phone: null,
        name: null,
        qrDataUrl: null,
      };
    }

    await this.ensureAdminEnterpriseAccess(device.userId);

    let rt = this.whatsapp.getDeviceRuntime(device.id);
    let status = rt.status || device.status || 'disconnected';

    // Auto-resume saved session in background so ERP users don't have to re-scan QR
    if (status === 'disconnected' && (await this.hasSavedCredentials(device.id))) {
      this.whatsapp.startDevice(device.id, device.userId).catch((err) => {
        this.logger.warn(`[erp-bridge] Auto-resume failed for ${key}: ${err?.message}`);
      });
      status = 'connecting';
      rt = this.whatsapp.getDeviceRuntime(device.id);
    }

    const effectiveStatus = rt.status && rt.status !== 'disconnected' ? rt.status : status;
    const phone = rt.phone || device.phone || null;

    return {
      ok: true,
      key,
      linked: true,
      connected: effectiveStatus === 'connected',
      status: effectiveStatus,
      phone,
      name: device.name,
      qrDataUrl: effectiveStatus === 'qr' ? (rt.qrDataUrl || null) : null,
    };
  }

  /**
   * Start WhatsApp connection / generate QR code for an ERP account.
   */
  async connectSession(rawKey: string, displayName?: string) {
    const key = this.normalizeKey(rawKey);
    const device = await this.findOrCreateLinkedDevice(key, displayName);

    let rt = this.whatsapp.getDeviceRuntime(device.id);
    if (rt.status === 'connected') {
      return {
        ok: true,
        key,
        linked: true,
        connected: true,
        status: 'connected',
        phone: rt.phone || device.phone || null,
        name: device.name,
        qrDataUrl: null,
      };
    }

    if (rt.status !== 'qr' && rt.status !== 'connecting') {
      await this.whatsapp.startDevice(device.id, device.userId);
    }

    // Wait briefly so first QR (or instant saved-session reconnect) is returned immediately
    for (let i = 0; i < 10; i++) {
      rt = this.whatsapp.getDeviceRuntime(device.id);
      if (rt.status === 'connected' || (rt.status === 'qr' && rt.qrDataUrl)) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    const effectiveStatus = rt.status || 'connecting';
    return {
      ok: true,
      key,
      linked: true,
      connected: effectiveStatus === 'connected',
      status: effectiveStatus,
      phone: rt.phone || device.phone || null,
      name: device.name,
      qrDataUrl: effectiveStatus === 'qr' ? (rt.qrDataUrl || null) : null,
    };
  }

  /**
   * Disconnect and optionally log out a linked ERP WhatsApp account.
   */
  async disconnectSession(rawKey: string, logout = true) {
    const key = this.normalizeKey(rawKey);
    const device = await this.findLinkedDevice(key);

    if (device) {
      await this.whatsapp.disconnectDevice(device.id, device.userId, logout);
    }

    return {
      ok: true,
      key,
      linked: Boolean(device),
      connected: false,
      status: 'disconnected',
      phone: null,
      qrDataUrl: null,
    };
  }

  /**
   * Send a WhatsApp message (text and/or media attachment) using the ERP account's linked device.
   * Requires NO apiKey and NO deviceId from the caller.
   */
  async sendMessage(params: {
    key: string;
    to: string;
    message?: string;
    defaultCountry?: string;
    file?: Express.Multer.File;
  }) {
    const key = this.normalizeKey(params.key);
    const to = String(params.to || '').trim();
    const message = String(params.message || '');

    if (!to) {
      throw new BadRequestException('Field "to" (phone number) is required');
    }

    const mediaType = params.file ? classifyMediaType(params.file.mimetype) : 'none';
    if (!message.trim() && mediaType === 'none') {
      throw new BadRequestException('Provide "message" text or attach a "media" file');
    }

    const device = await this.findLinkedDevice(key);
    if (!device) {
      throw new BadRequestException(
        'WhatsApp is not linked to your ERP account yet. Please scan the QR code to connect.',
      );
    }

    let rt = this.whatsapp.getDeviceRuntime(device.id);
    if (rt.status !== 'connected' && (await this.hasSavedCredentials(device.id))) {
      await this.whatsapp.startDevice(device.id, device.userId);
      for (let i = 0; i < 15; i++) {
        rt = this.whatsapp.getDeviceRuntime(device.id);
        if (rt.status === 'connected') break;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    if (rt.status !== 'connected') {
      throw new BadRequestException(
        'WhatsApp is currently disconnected. Please scan the QR code in Client Messaging to reconnect.',
      );
    }

    let mediaKey: string | null = null;
    let mediaOriginalName: string | null = null;
    if (params.file && mediaType !== 'none') {
      const uploaded = await this.storage.uploadFile(device.userId, params.file);
      mediaKey = uploaded.key;
      mediaOriginalName = uploaded.originalName;
    }

    const result = await this.whatsapp.sendMessage({
      userId: device.userId,
      deviceId: device.id,
      recipient: to,
      text: message,
      mediaKey,
      mediaType,
      mediaOriginalName,
      source: 'api',
      defaultCountryCode: params.defaultCountry || 'BD',
      skipQuotaCheck: true,
    });

    return {
      ok: true,
      key,
      phone: rt.phone || device.phone || null,
      data: result,
    };
  }
}
