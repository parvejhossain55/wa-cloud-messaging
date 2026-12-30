import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { ErpBridgeGuard } from './erp-bridge.guard';
import { ErpBridgeService } from './erp-bridge.service';
import { createMediaMulterOptions } from '../common/utils/upload.utils';

@ApiTags('ERP Bridge (Zero-Config Per-Account WhatsApp)')
@UseGuards(ErpBridgeGuard)
@Controller('erp')
export class ErpBridgeController {
  constructor(private readonly erpBridge: ErpBridgeService) {}

  @Get('session')
  getSession(@Query('key') key: string) {
    return this.erpBridge.getSession(key);
  }

  @Post('session/connect')
  connectSession(@Body() body: { key: string; name?: string }) {
    return this.erpBridge.connectSession(body?.key, body?.name);
  }

  @Post('session/disconnect')
  disconnectSession(@Body() body: { key: string; logout?: boolean }) {
    const logout = body?.logout === undefined ? true : Boolean(body.logout);
    return this.erpBridge.disconnectSession(body?.key, logout);
  }

  @Post('send')
  @UseInterceptors(FileInterceptor('media', createMediaMulterOptions()))
  send(
    @Body()
    body: {
      key: string;
      to: string;
      message?: string;
      defaultCountry?: string;
    },
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.erpBridge.sendMessage({
      key: body?.key,
      to: body?.to,
      message: body?.message,
      defaultCountry: body?.defaultCountry,
      file,
    });
  }
}
