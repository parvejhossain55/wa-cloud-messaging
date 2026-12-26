import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTemplateDto, UpdateTemplateDto } from './dto/templates.dto';

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.messageTemplate.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  create(userId: string, dto: CreateTemplateDto) {
    return this.prisma.messageTemplate.create({
      data: {
        userId,
        name: dto.name.trim(),
        body: dto.body,
      },
    });
  }

  async update(userId: string, id: number, dto: UpdateTemplateDto) {
    const existing = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Template not found');
    }
    return this.prisma.messageTemplate.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
      },
    });
  }

  async remove(userId: string, id: number) {
    const existing = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Template not found');
    }
    await this.prisma.messageTemplate.delete({ where: { id } });
    return { ok: true };
  }
}
