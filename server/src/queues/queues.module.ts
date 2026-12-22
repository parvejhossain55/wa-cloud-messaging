import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { CAMPAIGN_QUEUE, WEBHOOK_QUEUE } from './queues.constants';
import { WebhookProcessor } from './webhook.processor';

@Module({
  imports: [
    BullModule.registerQueue(
      { name: CAMPAIGN_QUEUE },
      { name: WEBHOOK_QUEUE },
    ),
  ],
  providers: [WebhookProcessor],
  exports: [BullModule],
})
export class QueuesModule {}
