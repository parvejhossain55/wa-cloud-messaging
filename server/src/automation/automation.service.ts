import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { DevicesService } from '../devices/devices.service';
import { CreateAutoReplyDto, UpdateAutoReplyDto } from './dto/automation.dto';

@Injectable()
export class AutomationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
    private readonly devicesService: DevicesService,
  ) {}

  async listAutoReplies(userId: string) {
    const rows = await this.prisma.autoReply.findMany({
      where: { userId },
      include: { device: { select: { name: true } } },
      orderBy: { id: 'desc' },
    });

    return rows.map(({ device, ...r }) => ({
      ...r,
      deviceName: device?.name || null,
    }));
  }

  async createAutoReply(userId: string, dto: CreateAutoReplyDto) {
    await this.plansService.assertCanCreateAutoReply(userId);

    const deviceId = dto.deviceId || null;
    if (deviceId) {
      await this.devicesService.findOwnedOrThrow(userId, deviceId);
    }

    return this.prisma.autoReply.create({
      data: {
        userId,
        deviceId,
        keyword: dto.keyword.trim(),
        matchType: dto.matchType || 'contains',
        replyText: dto.replyText.trim(),
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateAutoReply(userId: string, id: number, dto: UpdateAutoReplyDto) {
    const existing = await this.prisma.autoReply.findFirst({
      where: { id, userId },
    });
    if (!existing) throw new NotFoundException('Auto-reply rule not found');

    if (dto.deviceId) {
      await this.devicesService.findOwnedOrThrow(userId, dto.deviceId);
    }

    return this.prisma.autoReply.update({
      where: { id },
      data: {
        ...(dto.deviceId !== undefined ? { deviceId: dto.deviceId || null } : {}),
        ...(dto.keyword !== undefined ? { keyword: dto.keyword.trim() } : {}),
        ...(dto.matchType !== undefined ? { matchType: dto.matchType } : {}),
        ...(dto.replyText !== undefined ? { replyText: dto.replyText.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async deleteAutoReply(userId: string, id: number) {
    const existing = await this.prisma.autoReply.findFirst({
      where: { id, userId },
    });
    if (!existing) throw new NotFoundException('Auto-reply rule not found');
    await this.prisma.autoReply.delete({ where: { id } });
    return { ok: true };
  }

  async listWebhookLogs(userId: string, limitParam?: string) {
    const limit = Math.min(100, Math.max(1, parseInt(limitParam || '50', 10) || 50));
    const rows = await this.prisma.webhookLog.findMany({
      where: { userId },
      include: { device: { select: { name: true } } },
      orderBy: { id: 'desc' },
      take: limit,
    });

    return rows.map(({ device, ...l }) => ({
      ...l,
      deviceName: device?.name || null,
    }));
  }
}
