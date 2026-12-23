import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { generateApiKey } from '../common/utils/messaging.utils';
import { CreateDeviceDto, UpdateDeviceDto, UpdateWebhookDto } from './dto/devices.dto';

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
    private readonly whatsapp: WhatsappService,
  ) {}

  async list(userId: string) {
    const devices = await this.prisma.device.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return devices.map((d) => {
      const rt = this.whatsapp.getDeviceRuntime(d.id);
      return {
        ...d,
        status: rt.status || d.status,
        phone: rt.phone || d.phone,
        hasQr: Boolean(rt.qrDataUrl),
      };
    });
  }

  async findOwnedOrThrow(userId: string, deviceId: string) {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId },
    });
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    return device;
  }

  async create(userId: string, dto?: CreateDeviceDto) {
    await this.plansService.assertCanCreateDevice(userId);
    const name = dto?.name?.trim() || 'WhatsApp Device';

    return this.prisma.device.create({
      data: {
        userId,
        name,
        status: 'disconnected',
        apiKey: generateApiKey(),
      },
    });
  }

  async rename(userId: string, deviceId: string, dto: UpdateDeviceDto) {
    await this.findOwnedOrThrow(userId, deviceId);
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Device name is required');
    }
    return this.prisma.device.update({
      where: { id: deviceId },
      data: { name },
    });
  }

  async connect(userId: string, deviceId: string) {
    await this.findOwnedOrThrow(userId, deviceId);
    await this.whatsapp.startDevice(deviceId, userId);
    return { ok: true, status: 'connecting' };
  }

  async disconnect(userId: string, deviceId: string, logout = false) {
    await this.findOwnedOrThrow(userId, deviceId);
    await this.whatsapp.disconnectDevice(deviceId, userId, logout);
    return { ok: true, status: 'disconnected' };
  }

  async getQr(userId: string, deviceId: string) {
    const device = await this.findOwnedOrThrow(userId, deviceId);
    const rt = this.whatsapp.getDeviceRuntime(deviceId);
    return {
      deviceId,
      status: rt.status || device.status,
      phone: rt.phone || device.phone,
      qrDataUrl: rt.qrDataUrl,
    };
  }

  async rotateKey(userId: string, deviceId: string) {
    await this.findOwnedOrThrow(userId, deviceId);
    const apiKey = generateApiKey();
    await this.prisma.device.update({
      where: { id: deviceId },
      data: { apiKey },
    });
    return { apiKey };
  }

  async updateWebhook(userId: string, deviceId: string, dto: UpdateWebhookDto) {
    await this.findOwnedOrThrow(userId, deviceId);
    await this.plansService.assertCanConfigureWebhook(userId);

    const webhookUrl = String(dto.webhookUrl || '').trim();
    const webhookSecret = String(dto.webhookSecret || '').trim();

    if (webhookUrl) {
      let parsed: URL;
      try {
        parsed = new URL(webhookUrl);
      } catch {
        throw new BadRequestException('Invalid webhook URL');
      }
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new BadRequestException('Webhook URL must start with http:// or https://');
      }
    }

    return this.prisma.device.update({
      where: { id: deviceId },
      data: {
        webhookUrl: webhookUrl || null,
        webhookSecret: webhookSecret || null,
      },
    });
  }

  async remove(userId: string, deviceId: string) {
    await this.findOwnedOrThrow(userId, deviceId);
    await this.whatsapp.deleteDeviceSession(deviceId, userId);
    await this.prisma.device.delete({ where: { id: deviceId } });
    return { ok: true };
  }
}
