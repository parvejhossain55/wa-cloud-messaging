import {
  Injectable,
  BadRequestException,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { DevicesService } from '../devices/devices.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { EventsService } from '../events/events.service';
import { StorageService } from '../storage/storage.service';
import { CAMPAIGN_QUEUE, CampaignStepJobData } from '../queues/queues.constants';
import { classifyMediaType } from '../common/utils/upload.utils';
import { parseCsvContacts, renderTemplate } from '../common/utils/messaging.utils';

@Injectable()
export class CampaignsService implements OnApplicationBootstrap {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
    private readonly devicesService: DevicesService,
    private readonly whatsapp: WhatsappService,
    private readonly events: EventsService,
    private readonly storage: StorageService,
    @InjectQueue(CAMPAIGN_QUEUE)
    private readonly campaignQueue: Queue<CampaignStepJobData>,
  ) {}

  async onApplicationBootstrap() {
    await this.prisma.campaign
      .updateMany({
        where: { status: 'running' },
        data: { status: 'paused' },
      })
      .catch(() => {});
  }

  private async emitProgress(campaignId: number, userId: string) {
    const camp = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: { device: { select: { name: true, phone: true } } },
    });
    if (camp) {
      const { device, ...rest } = camp;
      this.events.emitToUser(userId, 'campaign:update', {
        ...rest,
        deviceName: device?.name || null,
        devicePhone: device?.phone || null,
      });
    }
  }

  async list(userId: string) {
    const rows = await this.prisma.campaign.findMany({
      where: { userId },
      include: { device: { select: { name: true, phone: true } } },
      orderBy: { id: 'desc' },
    });

    return rows.map(({ device, ...c }) => ({
      ...c,
      deviceName: device?.name || null,
      devicePhone: device?.phone || null,
    }));
  }

  async create(
    userId: string,
    body: {
      deviceId?: string;
      name?: string;
      messageTemplate?: string;
      contactsText?: string;
      delayMinSec?: string | number;
      delayMaxSec?: string | number;
      defaultCountry?: string;
      defaultCountryCode?: string;
      autoStart?: string | boolean;
    },
    files?: { media?: Express.Multer.File[]; csv?: Express.Multer.File[] },
  ) {
    const csvFile = files?.csv?.[0] || null;
    const mediaFile = files?.media?.[0] || null;

    const {
      deviceId,
      name,
      messageTemplate,
      contactsText,
      delayMinSec,
      delayMaxSec,
      defaultCountry,
      defaultCountryCode,
      autoStart,
    } = body || {};

    if (!deviceId) throw new BadRequestException('deviceId is required');
    if (!name?.trim()) throw new BadRequestException('Campaign name is required');

    await this.devicesService.findOwnedOrThrow(userId, deviceId);

    const mediaType = mediaFile ? classifyMediaType(mediaFile.mimetype) : 'none';
    if (!messageTemplate?.trim() && mediaType === 'none') {
      throw new BadRequestException('Message template or media file is required');
    }

    const rawCsv = csvFile
      ? csvFile.buffer.toString('utf8')
      : String(contactsText || '');
    const { contacts, invalid } = parseCsvContacts(
      rawCsv,
      defaultCountry || defaultCountryCode || '',
    );
    if (!contacts.length) {
      throw new BadRequestException(
        'No valid phone numbers found. Provide numbers with country code (e.g. 8801712345678) or set a Default Country Code.',
      );
    }

    await this.plansService.assertCanCreateCampaign(userId, contacts.length);

    let mediaKey: string | null = null;
    let mediaOriginalName: string | null = null;
    if (mediaFile && mediaType !== 'none') {
      const uploaded = await this.storage.uploadFile(userId, mediaFile);
      mediaKey = uploaded.key;
      mediaOriginalName = uploaded.originalName;
    }

    const minDelay = Math.max(2, parseInt(String(delayMinSec || 5), 10) || 5);
    const maxDelay = Math.max(minDelay, parseInt(String(delayMaxSec || 15), 10) || 15);

    const campaign = await this.prisma.$transaction(async (tx) => {
      const created = await tx.campaign.create({
        data: {
          userId,
          deviceId,
          name: name.trim().slice(0, 150),
          messageTemplate: messageTemplate || '',
          mediaKey,
          mediaOriginalName,
          mediaType,
          delayMinSec: minDelay,
          delayMaxSec: maxDelay,
          status: 'pending',
          totalCount: contacts.length,
        },
      });

      const chunkSize = 500;
      for (let i = 0; i < contacts.length; i += chunkSize) {
        const chunk = contacts.slice(i, i + chunkSize);
        await tx.message.createMany({
          data: chunk.map((c) => ({
            userId,
            deviceId,
            campaignId: created.id,
            direction: 'outbound',
            source: 'bulk',
            recipient: c.phone,
            recipientName: c.name || null,
            body: renderTemplate(messageTemplate || '', c.vars),
            mediaKey,
            mediaOriginalName,
            mediaType,
            status: 'pending',
          })),
        });
      }

      return created;
    });

    if (autoStart === 'true' || autoStart === true) {
      try {
        await this.start(userId, campaign.id);
      } catch {
        // Leave pending if device is not connected yet
      }
    }

    const latest = await this.prisma.campaign.findUnique({ where: { id: campaign.id } });
    return {
      campaign: latest,
      importedCount: contacts.length,
      invalidCount: invalid.length,
    };
  }

  private async findOwnedOrThrow(userId: string, campaignId: number) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, userId },
    });
    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }
    return campaign;
  }

  async start(userId: string, campaignId: number) {
    const campaign = await this.findOwnedOrThrow(userId, campaignId);

    if (campaign.status === 'running') {
      return { ok: true };
    }
    if (!['pending', 'paused'].includes(campaign.status)) {
      throw new BadRequestException(`Cannot start a campaign in "${campaign.status}" status`);
    }

    if (!this.whatsapp.isDeviceConnected(campaign.deviceId)) {
      throw new BadRequestException('Selected device is not connected. Connect via QR first.');
    }

    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'running' },
    });
    await this.emitProgress(campaignId, userId);

    await this.campaignQueue.add(
      'process-next',
      { campaignId, userId },
      {
        jobId: `campaign-${campaignId}-start-${Date.now()}`,
        removeOnComplete: true,
        removeOnFail: 100,
      },
    );

    return { ok: true };
  }

  async pause(userId: string, campaignId: number) {
    await this.findOwnedOrThrow(userId, campaignId);
    await this.prisma.campaign.updateMany({
      where: { id: campaignId, userId, status: 'running' },
      data: { status: 'paused' },
    });
    await this.emitProgress(campaignId, userId);
    return { ok: true };
  }

  async cancel(userId: string, campaignId: number) {
    await this.findOwnedOrThrow(userId, campaignId);
    await this.prisma.$transaction([
      this.prisma.campaign.updateMany({
        where: {
          id: campaignId,
          userId,
          status: { in: ['pending', 'running', 'paused'] },
        },
        data: { status: 'cancelled' },
      }),
      this.prisma.message.updateMany({
        where: { campaignId, userId, status: 'pending' },
        data: { status: 'failed', errorMessage: 'Campaign cancelled' },
      }),
    ]);
    await this.emitProgress(campaignId, userId);
    return { ok: true };
  }

  async getMessages(userId: string, campaignId: number) {
    await this.findOwnedOrThrow(userId, campaignId);
    const messages = await this.prisma.message.findMany({
      where: { campaignId, userId },
      orderBy: { id: 'asc' },
      take: 500,
    });
    return { messages };
  }

  async remove(userId: string, campaignId: number) {
    const campaign = await this.findOwnedOrThrow(userId, campaignId);
    await this.cancel(userId, campaignId);
    await this.prisma.campaign.deleteMany({ where: { id: campaignId, userId } });
    if (campaign.mediaKey) {
      await this.storage.deleteObject(campaign.mediaKey);
    }
    return { ok: true };
  }
}
