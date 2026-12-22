import { Processor, WorkerHost, InjectQueue } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { EventsService } from '../events/events.service';
import { CAMPAIGN_QUEUE, CampaignStepJobData } from '../queues/queues.constants';
import { randomInt } from '../common/utils/messaging.utils';

@Processor(CAMPAIGN_QUEUE, { concurrency: 5 })
export class CampaignProcessor extends WorkerHost {
  private readonly logger = new Logger(CampaignProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly events: EventsService,
    @InjectQueue(CAMPAIGN_QUEUE)
    private readonly campaignQueue: Queue<CampaignStepJobData>,
  ) {
    super();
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

  async process(job: Job<CampaignStepJobData>): Promise<void> {
    const { campaignId, userId } = job.data;

    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
    });
    if (!campaign || campaign.status !== 'running') {
      return;
    }

    const nextMsg = await this.prisma.message.findFirst({
      where: { campaignId, status: 'pending' },
      orderBy: { id: 'asc' },
    });

    if (!nextMsg) {
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'completed' },
      });
      await this.emitProgress(campaignId, userId);
      return;
    }

    if (!this.whatsapp.isDeviceConnected(campaign.deviceId)) {
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'paused' },
      });
      await this.emitProgress(campaignId, userId);
      return;
    }

    try {
      await this.whatsapp.sendMessage({
        userId,
        deviceId: campaign.deviceId,
        recipient: nextMsg.recipient,
        recipientName: nextMsg.recipientName,
        text: nextMsg.body || '',
        mediaKey: campaign.mediaKey,
        mediaOriginalName: campaign.mediaOriginalName,
        mediaType: campaign.mediaType,
        source: 'bulk',
        campaignId,
        existingMessageId: nextMsg.id,
        skipQuotaCheck: true,
      });

      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { sentCount: { increment: 1 } },
      });
    } catch (err) {
      this.logger.warn(
        `[campaign ${campaignId}] Failed sending msg ${nextMsg.id}: ${(err as Error).message}`,
      );
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { failedCount: { increment: 1 } },
      });
    }

    await this.emitProgress(campaignId, userId);

    const remaining = await this.prisma.message.findFirst({
      where: { campaignId, status: 'pending' },
      select: { id: true },
      orderBy: { id: 'asc' },
    });

    if (!remaining) {
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'completed' },
      });
      await this.emitProgress(campaignId, userId);
      return;
    }

    // Re-check status in case user paused/cancelled while sending
    const latest = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { status: true, delayMinSec: true, delayMaxSec: true },
    });

    if (!latest || latest.status !== 'running') {
      return;
    }

    const delayMs = randomInt(latest.delayMinSec, latest.delayMaxSec) * 1000;
    await this.campaignQueue.add(
      'process-next',
      { campaignId, userId },
      {
        delay: delayMs,
        jobId: `campaign-${campaignId}-msg-${remaining.id}-${Date.now()}`,
        removeOnComplete: true,
        removeOnFail: 100,
      },
    );
  }
}
