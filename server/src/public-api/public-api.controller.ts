import {
  Controller,
  Get,
  Post,
  Req,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { StorageService } from '../storage/storage.service';
import {
  classifyMediaType,
  createMediaMulterOptions,
} from '../common/utils/upload.utils';

@ApiTags('Public Developer REST API (v1)')
@ApiHeader({ name: 'x-api-key', description: 'Per-device API key', required: true })
@UseGuards(ApiKeyGuard)
@Controller('v1')
export class PublicApiController {
  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly storage: StorageService,
  ) {}

  @Get('status')
  status(@Req() req: any) {
    const device = req.device;
    const rt = this.whatsapp.getDeviceRuntime(device.id);
    return {
      deviceId: device.id,
      name: device.name,
      phone: rt.phone || device.phone,
      status: rt.status || device.status,
    };
  }

  @Post('check-number')
  async checkNumber(
    @Req() req: any,
    @Body()
    body: {
      phone?: string;
      to?: string;
      defaultCountry?: string;
      defaultCountryCode?: string;
    },
  ) {
    const device = req.device;
    const target = body?.phone || body?.to;
    if (!target) {
      throw new BadRequestException('Field "phone" (or "to") is required');
    }
    const result = await this.whatsapp.checkNumber(
      device.id,
      target,
      body?.defaultCountry || body?.defaultCountryCode || '',
    );
    return { ok: true, data: result };
  }

  @Post('send')
  @UseInterceptors(FileInterceptor('media', createMediaMulterOptions()))
  async send(
    @Req() req: any,
    @Body()
    body: {
      to?: string;
      message?: string;
      defaultCountry?: string;
      defaultCountryCode?: string;
    },
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const device = req.device;
    const { to, message, defaultCountry, defaultCountryCode } = body || {};

    if (!to) {
      throw new BadRequestException(
        'Field "to" (international phone number, e.g. +14155552671 or 8801712345678) is required',
      );
    }

    const mediaType = file ? classifyMediaType(file.mimetype) : 'none';
    if (!message?.trim() && mediaType === 'none') {
      throw new BadRequestException(
        'Provide "message" text or attach a "media" file',
      );
    }

    let mediaKey: string | null = null;
    let mediaOriginalName: string | null = null;
    if (file && mediaType !== 'none') {
      const uploaded = await this.storage.uploadFile(device.userId, file);
      mediaKey = uploaded.key;
      mediaOriginalName = uploaded.originalName;
    }

    const result = await this.whatsapp.sendMessage({
      userId: device.userId,
      deviceId: device.id,
      recipient: to,
      text: message || '',
      mediaKey,
      mediaType,
      mediaOriginalName,
      source: 'api',
      defaultCountryCode: defaultCountry || defaultCountryCode || '',
    });

    return { ok: true, data: result };
  }
}
