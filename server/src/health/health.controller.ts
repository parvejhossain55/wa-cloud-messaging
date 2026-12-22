import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CAMPAIGN_QUEUE } from '../queues/queues.constants';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @InjectQueue(CAMPAIGN_QUEUE) private readonly campaignQueue: Queue,
  ) {}

  @Get()
  async check(@Res() res: Response) {
    let db = 'disconnected';
    let redis = 'disconnected';
    let storage = 'disconnected';
    let error: string | undefined;

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      db = 'connected';
    } catch (err) {
      error = (err as Error)?.message || 'PostgreSQL unavailable';
    }

    try {
      const client = (await this.campaignQueue.client) as unknown as {
        ping: () => Promise<string>;
      };
      const pong = await client.ping();
      if (pong === 'PONG') redis = 'connected';
    } catch (err) {
      error = error || (err as Error)?.message || 'Redis unavailable';
    }

    try {
      await this.storage.ping();
      storage = 'connected';
    } catch (err) {
      error = error || (err as Error)?.message || 'S3/MinIO storage unavailable';
    }

    const ok = db === 'connected' && redis === 'connected' && storage === 'connected';
    return res.status(ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json({
      ok,
      db,
      redis,
      storage,
      ...(error ? { error } : {}),
    });
  }
}
