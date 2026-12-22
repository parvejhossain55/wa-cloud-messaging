import { Module } from '@nestjs/common';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { DevicesModule } from '../devices/devices.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';

@Module({
  imports: [DevicesModule, WhatsappModule],
  controllers: [MessagesController],
  providers: [MessagesService],
  exports: [MessagesService],
})
export class MessagesModule {}
