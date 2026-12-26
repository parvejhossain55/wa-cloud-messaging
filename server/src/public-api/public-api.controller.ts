import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  Body,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { StorageService } from '../storage/storage.service';
import {
  classifyMediaType,
  createMediaMulterOptions,
} from '../common/utils/upload.utils';

@ApiTags('Public Developer REST API (v1)')
@ApiHeader({ name: 'x-api-key', description: 'Account API key', required: true })
@UseGuards(ApiKeyGuard)
@Controller('v1')
export class PublicApiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly storage: StorageService,
  ) {}

  private extractDeviceId(req: any, explicit?: string): string | undefined {
    const raw = explicit || req?.headers?.['x-device-id'];
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    return trimmed || undefined;
  }

  private async resolveDevice(userId: string, deviceId?: string) {
    if (deviceId) {
      const device = await this.prisma.device.findFirst({
        where: { id: deviceId, userId },
      });
      if (!device) {
        throw new NotFoundException('Device not found for this account');
      }
      return device;
    }

    const devices = await this.prisma.device.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

    if (devices.length === 0) {
      throw new BadRequestException('No devices found on this account');
    }
    if (devices.length === 1) {
      return devices[0];
    }

    const connected = devices.filter(
      (d) => (this.whatsapp.getDeviceRuntime(d.id).status || d.status) === 'connected',
    );
    if (connected.length === 1) {
      return connected[0];
    }

    throw new BadRequestException(
      'Multiple devices found on this account. Pass "deviceId" in the request body, query, or x-device-id header.',
    );
  }

  @Get('devices')
  async listDevices(@Req() req: any) {
    const user = req.apiUser;
    const rows = await this.prisma.device.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
    });
    const devices = rows.map((d) => {
      const rt = this.whatsapp.getDeviceRuntime(d.id);
      return {
        deviceId: d.id,
        name: d.name,
        phone: rt.phone || d.phone,
        status: rt.status || d.status,
      };
    });
    return { devices };
  }

  @Get('status')
  async status(@Req() req: any, @Query('deviceId') queryDeviceId?: string) {
    const user = req.apiUser;
    const requestedId = this.extractDeviceId(req, queryDeviceId);

    if (requestedId) {
      const device = await this.resolveDevice(user.id, requestedId);
      const rt = this.whatsapp.getDeviceRuntime(device.id);
      return {
        deviceId: device.id,
        name: device.name,
        phone: rt.phone || device.phone,
        status: rt.status || device.status,
      };
    }

    const rows = await this.prisma.device.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
    });
    const devices = rows.map((d) => {
      const rt = this.whatsapp.getDeviceRuntime(d.id);
      return {
        deviceId: d.id,
        name: d.name,
        phone: rt.phone || d.phone,
        status: rt.status || d.status,
      };
    });

    if (devices.length === 1) {
      return { ...devices[0], devices };
    }
    return { devices };
  }

  @Get('media/:id')
  async getMedia(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Query('download') download: string,
    @Res() res: Response,
  ) {
    const user = req.apiUser;
    const msg = await this.prisma.message.findFirst({
      where: { id, userId: user.id },
      select: { id: true, mediaKey: true, mediaOriginalName: true, mediaType: true },
    });
    if (!msg?.mediaKey) {
      throw new NotFoundException('Media not found');
    }

    const { buffer, contentType } = await this.storage.getObject(msg.mediaKey);
    const filename = (msg.mediaOriginalName || `media-${msg.id}`).replace(/["\r\n]/g, '_');

    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `${download === '1' ? 'attachment' : 'inline'}; filename="${filename}"`,
    );
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  }

  @Post('check-number')
  async checkNumber(
    @Req() req: any,
    @Body()
    body: {
      deviceId?: string;
      phone?: string;
      to?: string;
      defaultCountry?: string;
      defaultCountryCode?: string;
    },
  ) {
    const user = req.apiUser;
    const device = await this.resolveDevice(
      user.id,
      this.extractDeviceId(req, body?.deviceId),
    );
    const target = body?.phone || body?.to;
    if (!target) {
      throw new BadRequestException('Field "phone" (or "to") is required');
    }
    const result = await this.whatsapp.checkNumber(
      device.id,
      target,
      body?.defaultCountry || body?.defaultCountryCode || '',
    );
    return { ok: true, deviceId: device.id, data: result };
  }

  @Post('send')
  @UseInterceptors(FileInterceptor('media', createMediaMulterOptions()))
  async send(
    @Req() req: any,
    @Body()
    body: {
      deviceId?: string;
      to?: string;
      message?: string;
      defaultCountry?: string;
      defaultCountryCode?: string;
    },
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const user = req.apiUser;
    const device = await this.resolveDevice(
      user.id,
      this.extractDeviceId(req, body?.deviceId),
    );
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
      const uploaded = await this.storage.uploadFile(user.id, file);
      mediaKey = uploaded.key;
      mediaOriginalName = uploaded.originalName;
    }

    const result = await this.whatsapp.sendMessage({
      userId: user.id,
      deviceId: device.id,
      recipient: to,
      text: message || '',
      mediaKey,
      mediaType,
      mediaOriginalName,
      source: 'api',
      defaultCountryCode: defaultCountry || defaultCountryCode || '',
    });

    return { ok: true, deviceId: device.id, data: result };
  }
}
