import { Module } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { PostgresAuthStateService } from './postgres-auth-state.service';
import { AiVoiceCallService } from './ai-voice-call.service';
import { QueuesModule } from '../queues/queues.module';
import { PlansModule } from '../plans/plans.module';

@Module({
  imports: [QueuesModule, PlansModule],
  providers: [WhatsappService, PostgresAuthStateService, AiVoiceCallService],
  exports: [WhatsappService, AiVoiceCallService],
})
export class WhatsappModule {}
