import { Module } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { PostgresAuthStateService } from './postgres-auth-state.service';
import { QueuesModule } from '../queues/queues.module';
import { PlansModule } from '../plans/plans.module';

@Module({
  imports: [QueuesModule, PlansModule],
  providers: [WhatsappService, PostgresAuthStateService],
  exports: [WhatsappService],
})
export class WhatsappModule {}
