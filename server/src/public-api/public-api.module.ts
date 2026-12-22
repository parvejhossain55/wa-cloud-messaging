import { Module } from '@nestjs/common';
import { PublicApiController } from './public-api.controller';
import { WhatsappModule } from '../whatsapp/whatsapp.module';

@Module({
  imports: [WhatsappModule],
  controllers: [PublicApiController],
})
export class PublicApiModule {}
