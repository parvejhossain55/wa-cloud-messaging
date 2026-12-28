import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { KnowledgeBaseService } from '../whatsapp/knowledge-base.service';
import {
  CreateDeviceDto,
  UpdateAiVoiceDto,
  UpdateAwayModeDto,
  UpdateCallReplyDto,
  UpdateDeviceDto,
} from './dto/devices.dto';

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
    private readonly whatsapp: WhatsappService,
    private readonly knowledgeBase: KnowledgeBaseService,
  ) {}

  getAiVoiceKnowledge() {
    return { knowledge: this.knowledgeBase.getSummary() };
  }

  async syncAiVoiceKnowledge() {
    const knowledge = await this.knowledgeBase.syncFromWebsite();
    return { ok: true, knowledge };
  }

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

  async updateAwayMode(userId: string, deviceId: string, dto: UpdateAwayModeDto) {
    await this.findOwnedOrThrow(userId, deviceId);

    const awayMessage = String(dto.awayMessage || '').trim();
    if (dto.awayEnabled && !awayMessage) {
      throw new BadRequestException('Away message is required when Away Mode is enabled');
    }

    const startAt = dto.awayStartAt ? new Date(dto.awayStartAt) : null;
    const endAt = dto.awayEndAt ? new Date(dto.awayEndAt) : null;

    if (startAt && Number.isNaN(startAt.getTime())) {
      throw new BadRequestException('Invalid away start date/time');
    }
    if (endAt && Number.isNaN(endAt.getTime())) {
      throw new BadRequestException('Invalid away end date/time');
    }
    if (startAt && endAt && endAt <= startAt) {
      throw new BadRequestException('End time must be after start time');
    }

    return this.prisma.device.update({
      where: { id: deviceId },
      data: {
        awayEnabled: Boolean(dto.awayEnabled),
        awayMessage: awayMessage || null,
        awayStartAt: startAt,
        awayEndAt: endAt,
        awayCooldownMin: dto.awayCooldownMin ?? 60,
      },
    });
  }

  async updateCallReply(userId: string, deviceId: string, dto: UpdateCallReplyDto) {
    await this.findOwnedOrThrow(userId, deviceId);

    const callReplyMessage = String(dto.callReplyMessage || '').trim();
    if (dto.callReplyEnabled && !callReplyMessage) {
      throw new BadRequestException(
        'Call reply message is required when Call Reject Auto-Reply is enabled',
      );
    }

    const startAt = dto.callReplyStartAt ? new Date(dto.callReplyStartAt) : null;
    const endAt = dto.callReplyEndAt ? new Date(dto.callReplyEndAt) : null;

    if (startAt && Number.isNaN(startAt.getTime())) {
      throw new BadRequestException('Invalid call reply start date/time');
    }
    if (endAt && Number.isNaN(endAt.getTime())) {
      throw new BadRequestException('Invalid call reply end date/time');
    }
    if (startAt && endAt && endAt <= startAt) {
      throw new BadRequestException('End time must be after start time');
    }

    return this.prisma.device.update({
      where: { id: deviceId },
      data: {
        callReplyEnabled: Boolean(dto.callReplyEnabled),
        callAutoReject: Boolean(dto.callAutoReject),
        callReplyOnMissed: Boolean(dto.callReplyOnMissed),
        callReplyMessage: callReplyMessage || null,
        callReplyStartAt: startAt,
        callReplyEndAt: endAt,
        callReplyCooldownMin: dto.callReplyCooldownMin ?? 15,
      },
    });
  }

  async updateAiVoice(userId: string, deviceId: string, dto: UpdateAiVoiceDto) {
    await this.findOwnedOrThrow(userId, deviceId);

    const aiCallVoice = String(dto.aiCallVoice || 'Kore').trim() || 'Kore';
    const aiCallGreeting = String(dto.aiCallGreeting || '').trim();
    const aiCallPrompt = String(dto.aiCallPrompt || '').trim();
    const aiCallModel =
      String(dto.aiCallModel || 'gemini-live-1').trim() || 'gemini-live-1';
    const rawDelay = dto.aiCallAnswerDelaySec;
    const aiCallAnswerDelaySec =
      typeof rawDelay === 'number' && Number.isFinite(rawDelay)
        ? Math.max(0, Math.min(30, Math.round(rawDelay)))
        : 4;

    return this.prisma.device.update({
      where: { id: deviceId },
      data: {
        aiCallEnabled: Boolean(dto.aiCallEnabled),
        aiCallVoice,
        aiCallGreeting: aiCallGreeting || null,
        aiCallPrompt: aiCallPrompt || null,
        aiCallModel,
        aiCallAnswerDelaySec,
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
