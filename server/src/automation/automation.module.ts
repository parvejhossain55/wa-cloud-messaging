import { Module } from '@nestjs/common';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';
import { PlansModule } from '../plans/plans.module';
import { DevicesModule } from '../devices/devices.module';

@Module({
  imports: [PlansModule, DevicesModule],
  controllers: [AutomationController],
  providers: [AutomationService],
})
export class AutomationModule {}
