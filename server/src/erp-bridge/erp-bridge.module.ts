import { Module } from '@nestjs/common';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { ErpBridgeController } from './erp-bridge.controller';
import { ErpBridgeService } from './erp-bridge.service';
import { ErpBridgeGuard } from './erp-bridge.guard';

@Module({
  imports: [WhatsappModule],
  controllers: [ErpBridgeController],
  providers: [ErpBridgeService, ErpBridgeGuard],
})
export class ErpBridgeModule {}
