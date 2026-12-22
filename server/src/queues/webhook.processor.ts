import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import * as crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WEBHOOK_QUEUE, WebhookDeliveryJobData } from './queues.constants';

@Processor(WEBHOOK_QUEUE, { concurrency: 10 })
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<WebhookDeliveryJobData>): Promise<void> {
    const { userId, deviceId, url, secret, payload } = job.data;
    const body = JSON.stringify(payload);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'WA-Cloud-SaaS-Webhook/2.0',
    };

    if (secret) {
      headers['X-Webhook-Signature'] = crypto
        .createHmac('sha256', secret)
        .update(body)
        .digest('hex');
    }

    let responseStatus: number | null = null;
    let errorMessage: string | null = null;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(10000),
      });
      responseStatus = res.status;
      if (!res.ok) {
        errorMessage = `HTTP ${res.status} ${res.statusText}`;
      }
    } catch (err) {
      errorMessage = (err as Error)?.message || 'Webhook delivery failed';
    }

    await this.prisma.webhookLog.create({
      data: {
        userId,
        deviceId,
        url,
        payload: payload as Prisma.InputJsonValue,
        responseStatus,
        attempt: job.attemptsMade + 1,
        errorMessage,
      },
    });

    if (errorMessage) {
      this.logger.warn(
        `Webhook delivery failed (attempt ${job.attemptsMade + 1}) for device ${deviceId}: ${errorMessage}`,
      );
      throw new Error(errorMessage);
    }
  }
}
