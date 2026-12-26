import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma, MessageDirection, MessageSource, MessageStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DevicesService } from '../devices/devices.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { StorageService } from '../storage/storage.service';
import { classifyMediaType } from '../common/utils/upload.utils';

export interface MessageFilterQuery {
  deviceId?: string;
  status?: string;
  source?: string;
  direction?: string;
  range?: string;
  hasMedia?: string;
  search?: string;
  page?: string;
  limit?: string;
}

function escapeCsvCell(val: unknown): string {
  const str = val == null ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly devicesService: DevicesService,
    private readonly whatsapp: WhatsappService,
    private readonly storage: StorageService,
  ) {}

  private buildWhere(userId: string, query: MessageFilterQuery): Prisma.MessageWhereInput {
    const where: Prisma.MessageWhereInput = { userId };

    if (query.deviceId) where.deviceId = query.deviceId;
    if (query.status) where.status = query.status as MessageStatus;
    if (query.source) where.source = query.source as MessageSource;
    if (query.direction) where.direction = query.direction as MessageDirection;

    if (query.hasMedia === 'true' || query.hasMedia === '1') {
      where.mediaType = { not: 'none' };
    }

    if (query.range && query.range !== 'all') {
      const now = new Date();
      let since: Date | null = null;
      if (query.range === 'today') {
        since = new Date(now);
        since.setUTCHours(0, 0, 0, 0);
      } else if (query.range === '7d') {
        since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (query.range === '30d') {
        since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }
      if (since) {
        where.createdAt = { gte: since };
      }
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { recipient: { contains: term, mode: 'insensitive' } },
        { recipientName: { contains: term, mode: 'insensitive' } },
        { body: { contains: term, mode: 'insensitive' } },
        { mediaOriginalName: { contains: term, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  async sendSingle(
    userId: string,
    body: {
      deviceId?: string;
      to?: string;
      message?: string;
      recipientName?: string;
      replyToMessageId?: string | number;
      defaultCountry?: string;
      defaultCountryCode?: string;
    },
    file?: Express.Multer.File,
  ) {
    const {
      deviceId,
      to,
      message,
      recipientName,
      replyToMessageId,
      defaultCountry,
      defaultCountryCode,
    } = body || {};
    if (!deviceId) throw new BadRequestException('deviceId is required');
    if (!to) throw new BadRequestException('Recipient phone number (to) is required');

    await this.devicesService.findOwnedOrThrow(userId, deviceId);

    const mediaType = file ? classifyMediaType(file.mimetype) : 'none';
    if (!message?.trim() && mediaType === 'none') {
      throw new BadRequestException('Message text or media attachment is required');
    }

    let mediaKey: string | null = null;
    let mediaOriginalName: string | null = null;
    if (file && mediaType !== 'none') {
      const uploaded = await this.storage.uploadFile(userId, file);
      mediaKey = uploaded.key;
      mediaOriginalName = uploaded.originalName;
    }

    const parsedReplyId =
      replyToMessageId !== undefined && replyToMessageId !== ''
        ? parseInt(String(replyToMessageId), 10) || null
        : null;

    const result = await this.whatsapp.sendMessage({
      userId,
      deviceId,
      recipient: to,
      recipientName: recipientName || null,
      text: message || '',
      mediaKey,
      mediaType,
      mediaOriginalName,
      replyToMessageId: parsedReplyId,
      source: 'single',
      defaultCountryCode: defaultCountry || defaultCountryCode || '',
    });

    return { ok: true, message: result };
  }

  async checkNumber(
    userId: string,
    body: {
      deviceId?: string;
      phone?: string;
      defaultCountry?: string;
      defaultCountryCode?: string;
    },
  ) {
    const { deviceId, phone, defaultCountry, defaultCountryCode } = body || {};
    if (!deviceId) throw new BadRequestException('deviceId is required');
    if (!phone) throw new BadRequestException('phone is required');
    await this.devicesService.findOwnedOrThrow(userId, deviceId);
    return this.whatsapp.checkNumber(
      deviceId,
      phone,
      defaultCountry || defaultCountryCode || '',
    );
  }

  async list(userId: string, query: MessageFilterQuery) {
    const where = this.buildWhere(userId, query);
    const summaryWhere = this.buildWhere(userId, {
      deviceId: query.deviceId,
      range: query.range,
      search: query.search,
    });
    const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '30', 10) || 30));
    const skip = (page - 1) * limit;

    const [total, rows, statusGroups] = await Promise.all([
      this.prisma.message.count({ where }),
      this.prisma.message.findMany({
        where,
        include: {
          device: { select: { name: true, phone: true } },
          campaign: { select: { id: true, name: true } },
        },
        orderBy: { id: 'desc' },
        take: limit,
        skip,
      }),
      this.prisma.message.groupBy({
        by: ['status'],
        where: summaryWhere,
        _count: { id: true },
      }),
    ]);

    const summary = {
      all: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      received: 0,
      failed: 0,
      pending: 0,
    };
    for (const g of statusGroups) {
      summary.all += g._count.id;
      if (g.status in summary) {
        (summary as any)[g.status] = g._count.id;
      }
    }

    const messages = rows.map(({ device, campaign, ...m }) => ({
      ...m,
      deviceName: device?.name || null,
      devicePhone: device?.phone || null,
      campaignName: campaign?.name || null,
    }));

    return { messages, total, page, limit, summary };
  }

  async listConversations(
    userId: string,
    query: { deviceId?: string; search?: string; filter?: string },
  ) {
    const searchTerm = query.search?.trim() || '';
    const searchDigits = searchTerm.replace(/\D/g, '');
    const deviceFilter = query.deviceId?.trim() || '';
    const filterMode = (query.filter || 'all').trim().toLowerCase();
    const likeTerm = `%${searchTerm}%`;
    const likeDigits = searchDigits.length >= 3 ? `%${searchDigits}%` : '';

    const rows = await this.prisma.$queryRaw<
      Array<{
        device_id: string;
        device_name: string | null;
        device_phone: string | null;
        recipient: string;
        recipient_name: string | null;
        last_message_id: number;
        last_body: string | null;
        last_direction: string;
        last_status: string;
        last_media_type: string;
        last_media_name: string | null;
        last_created_at: Date;
        message_count: number;
        has_media: boolean;
      }>
    >`
      WITH filtered_msgs AS (
        SELECT
          m.id,
          m.device_id,
          d.name AS device_name,
          d.phone AS device_phone,
          m.recipient,
          m.recipient_name,
          m.body,
          m.direction,
          m.status,
          m.media_type,
          m.media_original_name,
          m.created_at
        FROM messages m
        LEFT JOIN devices d ON d.id = m.device_id
        WHERE m.user_id = ${userId}
          AND (${deviceFilter} = '' OR m.device_id = ${deviceFilter})
          AND NOT (COALESCE(m.body, '') = '[media/non-text message]' AND m.media_type = 'none')
      ),
      ranked AS (
        SELECT
          fm.*,
          ROW_NUMBER() OVER (PARTITION BY fm.device_id, fm.recipient ORDER BY fm.id DESC) AS rn,
          COUNT(*) OVER (PARTITION BY fm.device_id, fm.recipient)::int AS message_count,
          BOOL_OR(fm.media_type <> 'none') OVER (PARTITION BY fm.device_id, fm.recipient) AS has_media,
          MAX(fm.recipient_name) FILTER (WHERE fm.recipient_name IS NOT NULL AND fm.recipient_name <> '')
            OVER (PARTITION BY fm.device_id, fm.recipient) AS best_name,
          BOOL_OR(
            ${searchTerm} = ''
            OR COALESCE(fm.body, '') ILIKE ${likeTerm}
            OR COALESCE(fm.media_original_name, '') ILIKE ${likeTerm}
          ) OVER (PARTITION BY fm.device_id, fm.recipient) AS matched_thread_content
        FROM filtered_msgs fm
      )
      SELECT
        device_id,
        device_name,
        device_phone,
        recipient,
        COALESCE(best_name, recipient_name) AS recipient_name,
        id AS last_message_id,
        body AS last_body,
        direction AS last_direction,
        status AS last_status,
        media_type AS last_media_type,
        media_original_name AS last_media_name,
        created_at AS last_created_at,
        message_count,
        has_media
      FROM ranked
      WHERE rn = 1
        AND (
          ${filterMode} = 'all'
          OR (${filterMode} = 'waiting' AND direction = 'inbound')
          OR (${filterMode} = 'media' AND has_media = true)
          OR ${filterMode} NOT IN ('waiting', 'media')
        )
        AND (
          ${searchTerm} = ''
          OR recipient ILIKE ${likeTerm}
          OR (${likeDigits} <> '' AND recipient ILIKE ${likeDigits})
          OR COALESCE(best_name, recipient_name, '') ILIKE ${likeTerm}
          OR COALESCE(device_name, '') ILIKE ${likeTerm}
          OR matched_thread_content = true
        )
      ORDER BY last_message_id DESC
      LIMIT 100
    `;

    return {
      conversations: rows.map((r) => ({
        deviceId: r.device_id,
        deviceName: r.device_name,
        devicePhone: r.device_phone,
        recipient: r.recipient,
        recipientName: r.recipient_name,
        lastMessageId: r.last_message_id,
        lastBody: r.last_body,
        lastDirection: r.last_direction,
        lastStatus: r.last_status,
        lastMediaType: r.last_media_type,
        lastMediaName: r.last_media_name,
        lastCreatedAt: r.last_created_at,
        messageCount: r.message_count,
        hasMedia: Boolean(r.has_media),
      })),
    };
  }

  async getThread(
    userId: string,
    query: { deviceId?: string; recipient?: string; limit?: string },
  ) {
    if (!query.deviceId || !query.recipient) {
      throw new BadRequestException('deviceId and recipient are required');
    }
    const limit = Math.min(200, Math.max(1, parseInt(query.limit || '100', 10) || 100));

    const rows = await this.prisma.message.findMany({
      where: {
        userId,
        deviceId: query.deviceId,
        recipient: query.recipient,
        NOT: {
          body: '[media/non-text message]',
          mediaType: 'none',
        },
      },
      include: {
        device: { select: { name: true, phone: true } },
        campaign: { select: { name: true } },
      },
      orderBy: { id: 'desc' },
      take: limit,
    });

    const messages = rows.reverse().map(({ device, campaign, ...m }) => ({
      ...m,
      deviceName: device?.name || null,
      devicePhone: device?.phone || null,
      campaignName: campaign?.name || null,
    }));

    return { messages };
  }

  async getMedia(userId: string, messageId: number) {
    const msg = await this.prisma.message.findFirst({
      where: { id: messageId, userId },
    });
    if (!msg || !msg.mediaKey) {
      throw new NotFoundException('Media attachment not found');
    }

    const { buffer, contentType } = await this.storage.getObject(msg.mediaKey);
    return {
      buffer,
      contentType,
      filename: msg.mediaOriginalName || `attachment-${msg.id}`,
    };
  }

  async retry(userId: string, messageId: number) {
    const msg = await this.prisma.message.findFirst({
      where: { id: messageId, userId },
    });
    if (!msg) throw new NotFoundException('Message not found');
    if (msg.direction !== 'outbound') {
      throw new BadRequestException('Only outbound messages can be retried');
    }

    const result = await this.whatsapp.sendMessage({
      userId,
      deviceId: msg.deviceId,
      recipient: msg.recipient,
      recipientName: msg.recipientName,
      text: msg.body || '',
      mediaKey: msg.mediaKey,
      mediaType: msg.mediaType,
      mediaOriginalName: msg.mediaOriginalName,
      source: msg.source === 'incoming' ? 'single' : msg.source,
      campaignId: msg.campaignId,
      existingMessageId: msg.id,
    });

    return { ok: true, message: result };
  }

  async exportCsv(userId: string, query: MessageFilterQuery): Promise<string> {
    const where = this.buildWhere(userId, query);
    const rows = await this.prisma.message.findMany({
      where,
      include: { device: { select: { name: true } } },
      orderBy: { id: 'desc' },
      take: 5000,
    });

    const header = [
      'ID',
      'Created At',
      'Direction',
      'Source',
      'Device',
      'Recipient',
      'Contact Name',
      'Message',
      'Media Type',
      'Media File',
      'Status',
      'WA Message ID',
      'Error',
    ];

    const lines = [
      header.join(','),
      ...rows.map((m) =>
        [
          m.id,
          m.createdAt.toISOString(),
          m.direction,
          m.source,
          m.device?.name || '',
          m.recipient,
          m.recipientName || '',
          m.body || '',
          m.mediaType,
          m.mediaOriginalName || '',
          m.status,
          m.waMessageId || '',
          m.errorMessage || '',
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];

    return lines.join('\r\n');
  }

  async getStats(userId: string) {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [
      totalDevices,
      connectedDevices,
      totalSent,
      totalFailed,
      sentToday,
      receivedToday,
      totalCampaigns,
      runningCampaigns,
      daily,
    ] = await Promise.all([
      this.prisma.device.count({ where: { userId } }),
      this.prisma.device.count({ where: { userId, status: 'connected' } }),
      this.prisma.message.count({
        where: { userId, direction: 'outbound', status: { in: ['sent', 'delivered', 'read'] } },
      }),
      this.prisma.message.count({
        where: { userId, direction: 'outbound', status: 'failed' },
      }),
      this.prisma.message.count({
        where: {
          userId,
          direction: 'outbound',
          status: { in: ['sent', 'delivered', 'read'] },
          sentAt: { gte: startOfToday },
        },
      }),
      this.prisma.message.count({
        where: {
          userId,
          direction: 'inbound',
          createdAt: { gte: startOfToday },
        },
      }),
      this.prisma.campaign.count({ where: { userId } }),
      this.prisma.campaign.count({ where: { userId, status: 'running' } }),
      this.prisma.$queryRaw<Array<{ day: string; sent: number; failed: number }>>`
        SELECT TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
               COUNT(*) FILTER (WHERE direction = 'outbound' AND status IN ('sent', 'delivered', 'read'))::int AS sent,
               COUNT(*) FILTER (WHERE direction = 'outbound' AND status = 'failed')::int AS failed
        FROM messages
        WHERE user_id = ${userId}
          AND created_at >= CURRENT_DATE - INTERVAL '9 days'
        GROUP BY DATE_TRUNC('day', created_at)
        ORDER BY day ASC
      `,
    ]);

    return {
      devices: { total: totalDevices, connected: connectedDevices },
      messages: { totalSent, totalFailed, sentToday, receivedToday },
      campaigns: { total: totalCampaigns, running: runningCampaigns },
      daily,
    };
  }
}
