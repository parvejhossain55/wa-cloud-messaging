import { Processor, WorkerHost, InjectQueue } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { EventsService } from '../events/events.service';
import { CAMPAIGN_QUEUE, CampaignStepJobData } from '../queues/queues.constants';
import { randomInt } from '../common/utils/messaging.utils';

const DB_UPDATE_BATCH_SIZE = 10;
const PROGRESS_EMIT_BATCH_SIZE = 50;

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

  private getRedisKey(campaignId: number, type: 'sent' | 'failed'): string {
    return `campaign:${campaignId}:count:${type}`;
  }

  private async incrementRedisCount(
    campaignId: number,
    type: 'sent' | 'failed',
  ): Promise<number> {
    const key = this.getRedisKey(campaignId, type);
    const client = (await this.campaignQueue.client) as unknown as {
      incr: (key: string) => Promise<number>;
      expire: (key: string, seconds: number) => Promise<number>;
    };
    const result = await client.incr(key);
    // Set expiry to 24 hours to prevent stale data
    if (result === 1) {
      await client.expire(key, 86400);
    }
    return result;
  }

  private async getRedisCount(
    campaignId: number,
    type: 'sent' | 'failed',
  ): Promise<number> {
    const key = this.getRedisKey(campaignId, type);
    const client = (await this.campaignQueue.client) as unknown as {
      get: (key: string) => Promise<string | null>;
    };
    const result = await client.get(key);
    return result ? parseInt(result, 10) : 0;
  }

  private async flushRedisToDb(campaignId: number, userId: string) {
    const sentCount = await this.getRedisCount(campaignId, 'sent');
    const failedCount = await this.getRedisCount(campaignId, 'failed');

    if (sentCount > 0 || failedCount > 0) {
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: {
          sentCount: { increment: sentCount },
          failedCount: { increment: failedCount },
        },
      });

      // Clear Redis counters after flushing
      const client = (await this.campaignQueue.client) as unknown as {
        del: (key: string) => Promise<number>;
      };
      if (sentCount > 0) {
        await client.del(this.getRedisKey(campaignId, 'sent'));
      }
      if (failedCount > 0) {
        await client.del(this.getRedisKey(campaignId, 'failed'));
      }
    }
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
      // Flush any remaining Redis counters before completion
      await this.flushRedisToDb(campaignId, userId);
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'completed' },
      });
      await this.emitProgress(campaignId, userId);
      return;
    }

    if (!this.whatsapp.isDeviceConnected(campaign.deviceId)) {
      // Flush Redis counters before pausing
      await this.flushRedisToDb(campaignId, userId);
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'paused' },
      });
      await this.emitProgress(campaignId, userId);
      return;
    }

    let success = false;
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
      success = true;
    } catch (err) {
      this.logger.warn(
        `[campaign ${campaignId}] Failed sending msg ${nextMsg.id}: ${(err as Error).message}`,
      );
    }

    // Increment Redis counter instead of direct DB update
    const count = await this.incrementRedisCount(
      campaignId,
      success ? 'sent' : 'failed',
    );

    // Batch update DB every DB_UPDATE_BATCH_SIZE messages
    if (count % DB_UPDATE_BATCH_SIZE === 0) {
      await this.flushRedisToDb(campaignId, userId);
    }

    // Emit progress every PROGRESS_EMIT_BATCH_SIZE messages
    if (count % PROGRESS_EMIT_BATCH_SIZE === 0) {
      await this.emitProgress(campaignId, userId);
    }

    const remaining = await this.prisma.message.findFirst({
      where: { campaignId, status: 'pending' },
      select: { id: true },
      orderBy: { id: 'asc' },
    });

    if (!remaining) {
      // Flush remaining counters and emit final progress
      await this.flushRedisToDb(campaignId, userId);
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
      // Flush counters before exiting
      await this.flushRedisToDb(campaignId, userId);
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
