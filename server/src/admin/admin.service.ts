import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as bcrypt from 'bcryptjs';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { StorageService } from '../storage/storage.service';
import { CAMPAIGN_QUEUE, WEBHOOK_QUEUE } from '../queues/queues.constants';
import { generateApiKey } from '../common/utils/messaging.utils';
import {
  AdminCreatePlanDto,
  AdminCreateUserDto,
  AdminUpdatePlanDto,
  AdminUpdateUserDto,
  UpdatePlatformSettingsDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
    private readonly whatsapp: WhatsappService,
    private readonly storage: StorageService,
    private readonly jwtService: JwtService,
    @InjectQueue(CAMPAIGN_QUEUE) private readonly campaignQueue: Queue,
    @InjectQueue(WEBHOOK_QUEUE) private readonly webhookQueue: Queue,
  ) {}

  private getMonthStart(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  }

  // ==================== PLATFORM SETTINGS ====================

  async getPlatformSettings() {
    return this.prisma.platformSetting.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        allowSignups: true,
        defaultPlanSlug: 'free',
        announcementEnabled: false,
        announcementText: '',
        announcementTone: 'info',
      },
    });
  }

  async getPublicConfig() {
    const s = await this.getPlatformSettings();
    return {
      allowSignups: s.allowSignups,
      announcementEnabled: s.announcementEnabled,
      announcementText: s.announcementText,
      announcementTone: s.announcementTone,
    };
  }

  async updatePlatformSettings(dto: UpdatePlatformSettingsDto) {
    if (dto.defaultPlanSlug) {
      const plan = await this.prisma.plan.findUnique({
        where: { slug: dto.defaultPlanSlug },
      });
      if (!plan) {
        throw new NotFoundException(`Plan "${dto.defaultPlanSlug}" not found`);
      }
    }

    await this.getPlatformSettings();
    return this.prisma.platformSetting.update({
      where: { id: 'default' },
      data: {
        ...(typeof dto.allowSignups === 'boolean' ? { allowSignups: dto.allowSignups } : {}),
        ...(dto.defaultPlanSlug !== undefined ? { defaultPlanSlug: dto.defaultPlanSlug } : {}),
        ...(typeof dto.announcementEnabled === 'boolean'
          ? { announcementEnabled: dto.announcementEnabled }
          : {}),
        ...(dto.announcementText !== undefined
          ? { announcementText: dto.announcementText.trim() }
          : {}),
        ...(dto.announcementTone !== undefined
          ? { announcementTone: dto.announcementTone }
          : {}),
      },
    });
  }

  // ==================== OVERVIEW & ANALYTICS ====================

  async getOverview() {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setUTCHours(0, 0, 0, 0);
    const monthStart = this.getMonthStart();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      newUsersThisWeek,
      allDevices,
      totalSent,
      totalFailed,
      sentToday,
      sentThisMonth,
      receivedToday,
      totalCampaigns,
      runningCampaigns,
      plansWithCounts,
      daily,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.device.findMany({ select: { id: true, status: true } }),
      this.prisma.message.count({
        where: { direction: 'outbound', status: { in: ['sent', 'delivered', 'read'] } },
      }),
      this.prisma.message.count({ where: { direction: 'outbound', status: 'failed' } }),
      this.prisma.message.count({
        where: {
          direction: 'outbound',
          status: { in: ['sent', 'delivered', 'read'] },
          sentAt: { gte: startOfToday },
        },
      }),
      this.prisma.message.count({
        where: {
          direction: 'outbound',
          status: { in: ['sent', 'delivered', 'read'] },
          createdAt: { gte: monthStart },
        },
      }),
      this.prisma.message.count({
        where: { direction: 'inbound', createdAt: { gte: startOfToday } },
      }),
      this.prisma.campaign.count(),
      this.prisma.campaign.count({ where: { status: 'running' } }),
      this.prisma.plan.findMany({
        orderBy: { priceMonthlyCents: 'asc' },
        include: {
          subscriptions: {
            where: { status: 'active' },
            select: { id: true },
          },
        },
      }),
      this.prisma.$queryRaw<Array<{ day: string; sent: number; failed: number }>>`
        SELECT TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
               COUNT(*) FILTER (WHERE direction = 'outbound' AND status IN ('sent', 'delivered', 'read'))::int AS sent,
               COUNT(*) FILTER (WHERE direction = 'outbound' AND status = 'failed')::int AS failed
        FROM messages
        WHERE created_at >= CURRENT_DATE - INTERVAL '6 days'
        GROUP BY DATE_TRUNC('day', created_at)
        ORDER BY day ASC
      `,
    ]);

    let connectedDevices = 0;
    let qrDevices = 0;
    for (const d of allDevices) {
      const rt = this.whatsapp.getDeviceRuntime(d.id);
      const effective = rt.status || d.status;
      if (effective === 'connected') connectedDevices++;
      else if (effective === 'qr' || effective === 'connecting') qrDevices++;
    }

    const planDistribution = plansWithCounts.map((p) => {
      const userCount = p.subscriptions.length;
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        priceMonthlyCents: p.priceMonthlyCents,
        userCount,
        mrrCents: userCount * p.priceMonthlyCents,
      };
    });

    const mrrCents = planDistribution.reduce((sum, p) => sum + p.mrrCents, 0);
    const totalOutbound = totalSent + totalFailed;
    const successRate =
      totalOutbound > 0 ? Math.round((totalSent / totalOutbound) * 1000) / 10 : 100;

    // Live system health checks
    let db = 'disconnected';
    let redis = 'disconnected';
    let storage = 'disconnected';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      db = 'connected';
    } catch {
      // ignore
    }
    try {
      const client = (await this.campaignQueue.client) as unknown as {
        ping: () => Promise<string>;
      };
      if ((await client.ping()) === 'PONG') redis = 'connected';
    } catch {
      // ignore
    }
    try {
      await this.storage.ping();
      storage = 'connected';
    } catch {
      // ignore
    }

    const mem = process.memoryUsage();

    return {
      mrrCents,
      users: {
        total: totalUsers,
        active: activeUsers,
        suspended: totalUsers - activeUsers,
        newThisWeek: newUsersThisWeek,
      },
      devices: {
        total: allDevices.length,
        connected: connectedDevices,
        qr: qrDevices,
        disconnected: Math.max(0, allDevices.length - connectedDevices - qrDevices),
      },
      messages: {
        totalSent,
        totalFailed,
        sentToday,
        sentThisMonth,
        receivedToday,
        successRate,
      },
      campaigns: {
        total: totalCampaigns,
        running: runningCampaigns,
      },
      daily,
      planDistribution,
      system: {
        db,
        redis,
        storage,
        uptimeSeconds: Math.floor(process.uptime()),
        nodeVersion: process.version,
        memoryMb: {
          rss: Math.round(mem.rss / 1024 / 1024),
          heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
          heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
        },
      },
    };
  }

  // ==================== TENANT / USER MANAGEMENT ====================

  async listUsers(filters: {
    search?: string;
    planSlug?: string;
    status?: string;
    role?: string;
  }) {
    const monthStart = this.getMonthStart();
    const where: Prisma.UserWhereInput = {};

    if (filters.search?.trim()) {
      const term = filters.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
      ];
    }
    if (filters.status === 'active') where.isActive = true;
    else if (filters.status === 'suspended') where.isActive = false;

    if (filters.role === 'user' || filters.role === 'admin') {
      where.role = filters.role as UserRole;
    }

    if (filters.planSlug?.trim()) {
      where.subscription = {
        plan: { slug: filters.planSlug.trim() },
      };
    }

    const [users, monthlyMsgCounts] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          createdAt: true,
          subscription: { include: { plan: true } },
          devices: { select: { id: true, status: true } },
          _count: { select: { devices: true, campaigns: true, autoReplies: true } },
        },
      }),
      this.prisma.message.groupBy({
        by: ['userId'],
        where: {
          direction: 'outbound',
          status: { in: ['sent', 'delivered', 'read'] },
          createdAt: { gte: monthStart },
        },
        _count: { id: true },
      }),
    ]);

    const countMap = new Map(monthlyMsgCounts.map((r) => [r.userId, r._count.id]));

    return users.map(({ devices, ...u }) => {
      const connectedDevices = devices.filter((d) => {
        const rt = this.whatsapp.getDeviceRuntime(d.id);
        return (rt.status || d.status) === 'connected';
      }).length;

      return {
        ...u,
        connectedDevices,
        messagesThisMonth: countMap.get(u.id) || 0,
      };
    });
  }

  async createUser(dto: AdminCreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    let plan = dto.planSlug
      ? await this.prisma.plan.findUnique({ where: { slug: dto.planSlug } })
      : null;
    if (dto.planSlug && !plan) {
      throw new NotFoundException(`Plan "${dto.planSlug}" not found`);
    }
    if (!plan) {
      plan = await this.plansService.getDefaultFreePlan();
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    return this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        role: dto.role || 'user',
        apiKey: generateApiKey(),
        subscription: {
          create: {
            planId: plan.id,
            status: 'active',
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        },
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        subscription: { include: { plan: true } },
      },
    });
  }

  async getUserDetails(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const [billing, rawDevices, recentCampaigns, recentMessages] = await Promise.all([
      this.plansService.getUserQuotaUsage(userId),
      this.prisma.device.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          phone: true,
          status: true,
          webhookUrl: true,
          createdAt: true,
          _count: { select: { messages: true } },
        },
      }),
      this.prisma.campaign.findMany({
        where: { userId },
        orderBy: { id: 'desc' },
        take: 10,
        include: { device: { select: { name: true } } },
      }),
      this.prisma.message.findMany({
        where: { userId },
        orderBy: { id: 'desc' },
        take: 10,
        include: { device: { select: { name: true } } },
      }),
    ]);

    const devices = rawDevices.map((d) => {
      const rt = this.whatsapp.getDeviceRuntime(d.id);
      return {
        ...d,
        status: rt.status || d.status,
        phone: rt.phone || d.phone,
      };
    });

    return {
      user,
      billing,
      devices,
      recentCampaigns: recentCampaigns.map(({ device, ...c }) => ({
        ...c,
        deviceName: device?.name || null,
      })),
      recentMessages: recentMessages.map(({ device, ...m }) => ({
        ...m,
        deviceName: device?.name || null,
      })),
    };
  }

  async updateUser(actorId: string, targetUserId: string, dto: AdminUpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('User not found');

    if (actorId === targetUserId && dto.isActive === false) {
      throw new BadRequestException('You cannot suspend your own admin account');
    }
    if (actorId === targetUserId && dto.role === 'user') {
      throw new BadRequestException('You cannot demote your own admin role');
    }

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(typeof dto.isActive === 'boolean' ? { isActive: dto.isActive } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
      },
    });

    if (dto.planSlug) {
      await this.plansService.changeUserPlan(targetUserId, dto.planSlug);
    }

    if (dto.subscriptionStatus || dto.extendDays) {
      const sub = await this.plansService.ensureUserSubscription(targetUserId);
      const baseEnd =
        sub.currentPeriodEnd > new Date() ? sub.currentPeriodEnd : new Date();
      const nextEnd = dto.extendDays
        ? new Date(baseEnd.getTime() + dto.extendDays * 24 * 60 * 60 * 1000)
        : sub.currentPeriodEnd;

      await this.prisma.subscription.update({
        where: { userId: targetUserId },
        data: {
          ...(dto.subscriptionStatus ? { status: dto.subscriptionStatus } : {}),
          currentPeriodEnd: nextEnd,
        },
      });
    }

    return this.getUserDetails(targetUserId);
  }

  async resetUserPassword(targetUserId: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('User not found');

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    });

    return { ok: true };
  }

  async impersonateUser(targetUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        apiKey: true,
        webhookUrl: true,
        createdAt: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (!user.isActive) {
      throw new BadRequestException('Activate this user before impersonating');
    }

    const token = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    const billing = await this.plansService.getUserQuotaUsage(user.id);

    return { token, user, billing };
  }

  async deleteUser(actorId: string, targetUserId: string) {
    if (actorId === targetUserId) {
      throw new BadRequestException('You cannot delete your own admin account');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { devices: { select: { id: true } } },
    });
    if (!user) throw new NotFoundException('User not found');

    for (const d of user.devices) {
      await this.whatsapp.deleteDeviceSession(d.id, targetUserId).catch(() => {});
    }

    await this.prisma.user.delete({ where: { id: targetUserId } });
    return { ok: true };
  }

  // ==================== DYNAMIC PLAN CRUD ====================

  async listAllPlans() {
    const plans = await this.prisma.plan.findMany({
      orderBy: [{ priceMonthlyCents: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { subscriptions: true } },
      },
    });
    return plans;
  }

  async createPlan(dto: AdminCreatePlanDto) {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.prisma.plan.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException(`Plan with slug "${slug}" already exists`);
    }

    return this.prisma.plan.create({
      data: {
        slug,
        name: dto.name.trim(),
        description: dto.description.trim(),
        priceMonthlyCents: dto.priceMonthlyCents,
        maxDevices: dto.maxDevices,
        maxMessagesPerMonth: dto.maxMessagesPerMonth,
        maxCampaignsPerMonth: dto.maxCampaignsPerMonth,
        maxAutoReplies: dto.maxAutoReplies,
        webhooksEnabled: dto.webhooksEnabled ?? true,
        apiEnabled: dto.apiEnabled ?? true,
        isActive: dto.isActive ?? true,
      },
      include: { _count: { select: { subscriptions: true } } },
    });
  }

  async updatePlan(planId: string, dto: AdminUpdatePlanDto) {
    const existing = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!existing) throw new NotFoundException('Plan not found');

    return this.prisma.plan.update({
      where: { id: planId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.priceMonthlyCents !== undefined
          ? { priceMonthlyCents: dto.priceMonthlyCents }
          : {}),
        ...(dto.maxDevices !== undefined ? { maxDevices: dto.maxDevices } : {}),
        ...(dto.maxMessagesPerMonth !== undefined
          ? { maxMessagesPerMonth: dto.maxMessagesPerMonth }
          : {}),
        ...(dto.maxCampaignsPerMonth !== undefined
          ? { maxCampaignsPerMonth: dto.maxCampaignsPerMonth }
          : {}),
        ...(dto.maxAutoReplies !== undefined ? { maxAutoReplies: dto.maxAutoReplies } : {}),
        ...(typeof dto.webhooksEnabled === 'boolean'
          ? { webhooksEnabled: dto.webhooksEnabled }
          : {}),
        ...(typeof dto.apiEnabled === 'boolean' ? { apiEnabled: dto.apiEnabled } : {}),
        ...(typeof dto.isActive === 'boolean' ? { isActive: dto.isActive } : {}),
      },
      include: { _count: { select: { subscriptions: true } } },
    });
  }

  async deletePlan(planId: string) {
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      include: { _count: { select: { subscriptions: true } } },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    if (plan.slug === 'free') {
      throw new BadRequestException('Cannot delete the built-in Free fallback plan');
    }
    if (plan._count.subscriptions > 0) {
      throw new BadRequestException(
        `Cannot delete "${plan.name}" because ${plan._count.subscriptions} user(s) are subscribed to it. Archive (disable) it or reassign those users first.`,
      );
    }

    await this.prisma.plan.delete({ where: { id: planId } });
    return { ok: true };
  }

  // ==================== GLOBAL DEVICES MONITOR ====================

  async listAllDevices(filters: { status?: string; search?: string }) {
    const where: Prisma.DeviceWhereInput = {};
    if (filters.search?.trim()) {
      const term = filters.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        { user: { name: { contains: term, mode: 'insensitive' } } },
        { user: { email: { contains: term, mode: 'insensitive' } } },
      ];
    }

    const rows = await this.prisma.device.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true, webhookUrl: true } },
        _count: { select: { messages: true, campaigns: true } },
      },
    });

    const enriched = rows.map((d) => {
      const rt = this.whatsapp.getDeviceRuntime(d.id);
      return {
        id: d.id,
        name: d.name,
        phone: rt.phone || d.phone,
        status: rt.status || d.status,
        webhookUrl: d.user.webhookUrl,
        createdAt: d.createdAt,
        owner: d.user,
        messageCount: d._count.messages,
        campaignCount: d._count.campaigns,
      };
    });

    if (filters.status && filters.status !== 'all') {
      return enriched.filter((d) => d.status === filters.status);
    }
    return enriched;
  }

  async forceDisconnectDevice(deviceId: string, logout = false) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: { id: true, userId: true },
    });
    if (!device) throw new NotFoundException('Device not found');

    await this.whatsapp.disconnectDevice(device.id, device.userId, logout);
    return { ok: true };
  }

  // ==================== BULLMQ QUEUE MONITOR ====================

  private getQueueByName(name: string): Queue {
    if (name === CAMPAIGN_QUEUE) return this.campaignQueue;
    if (name === WEBHOOK_QUEUE) return this.webhookQueue;
    throw new BadRequestException(`Unknown queue "${name}"`);
  }

  private async inspectQueue(name: string, queue: Queue) {
    const [counts, failedJobs, activeJobs, delayedJobs] = await Promise.all([
      queue.getJobCounts(
        'waiting',
        'active',
        'delayed',
        'completed',
        'failed',
        'paused',
      ),
      queue.getFailed(0, 15),
      queue.getActive(0, 10),
      queue.getDelayed(0, 10),
    ]);

    return {
      name,
      counts,
      failedJobs: failedJobs.map((j) => ({
        id: j.id,
        name: j.name,
        attemptsMade: j.attemptsMade,
        failedReason: j.failedReason || 'Unknown error',
        timestamp: j.timestamp,
        finishedOn: j.finishedOn,
        data: j.data,
      })),
      activeJobs: activeJobs.map((j) => ({
        id: j.id,
        name: j.name,
        timestamp: j.timestamp,
        data: j.data,
      })),
      delayedJobs: delayedJobs.map((j) => ({
        id: j.id,
        name: j.name,
        delay: j.delay,
        timestamp: j.timestamp,
        data: j.data,
      })),
    };
  }

  async getQueuesStatus() {
    const [campaigns, webhooks] = await Promise.all([
      this.inspectQueue(CAMPAIGN_QUEUE, this.campaignQueue),
      this.inspectQueue(WEBHOOK_QUEUE, this.webhookQueue),
    ]);
    return { queues: [campaigns, webhooks] };
  }

  async retryFailedJobs(queueName: string) {
    const queue = this.getQueueByName(queueName);
    const failed = await queue.getFailed(0, 100);
    let retried = 0;
    for (const job of failed) {
      await job.retry().catch(() => {});
      retried++;
    }
    return { ok: true, retried };
  }

  async cleanQueue(queueName: string, status: 'completed' | 'failed') {
    const queue = this.getQueueByName(queueName);
    const removed = await queue.clean(0, 1000, status);
    return { ok: true, removed: removed.length };
  }
}
