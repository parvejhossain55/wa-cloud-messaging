import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { PlatformController } from './platform.controller';
import { AdminService } from './admin.service';
import { AuthModule } from '../auth/auth.module';
import { PlansModule } from '../plans/plans.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { QueuesModule } from '../queues/queues.module';

@Module({
  imports: [AuthModule, PlansModule, WhatsappModule, QueuesModule],
  controllers: [AdminController, PlatformController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
