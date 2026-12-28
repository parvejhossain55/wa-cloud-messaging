import { Module } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { PostgresAuthStateService } from './postgres-auth-state.service';
import { AiVoiceCallService } from './ai-voice-call.service';
import { KnowledgeBaseService } from './knowledge-base.service';
import { QueuesModule } from '../queues/queues.module';
import { PlansModule } from '../plans/plans.module';

@Module({
  imports: [QueuesModule, PlansModule],
  providers: [
    WhatsappService,
    PostgresAuthStateService,
    AiVoiceCallService,
    KnowledgeBaseService,
  ],
  exports: [WhatsappService, AiVoiceCallService, KnowledgeBaseService],
})
export class WhatsappModule {}
