import { Module } from '@nestjs/common';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { PlansModule } from '../plans/plans.module';

@Module({
  imports: [WhatsappModule, PlansModule],
  controllers: [DevicesController],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule {}
