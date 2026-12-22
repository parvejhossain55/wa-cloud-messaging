import { Module } from '@nestjs/common';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { CampaignProcessor } from './campaign.processor';
import { QueuesModule } from '../queues/queues.module';
import { PlansModule } from '../plans/plans.module';
import { DevicesModule } from '../devices/devices.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';

@Module({
  imports: [QueuesModule, PlansModule, DevicesModule, WhatsappModule],
  controllers: [CampaignsController],
  providers: [CampaignsService, CampaignProcessor],
})
export class CampaignsModule {}
