import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Plan } from '@prisma/client';

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  async getActivePlans(): Promise<Plan[]> {
    return this.prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { priceMonthlyCents: 'asc' },
    });
  }

  async getDefaultFreePlan(): Promise<Plan> {
    const existing = await this.prisma.plan.findUnique({ where: { slug: 'free' } });
    if (existing) return existing;

    return this.prisma.plan.create({
      data: {
        slug: 'free',
        name: 'Free',
        description: 'Default starter tier',
        priceMonthlyCents: 0,
        maxDevices: 1,
        maxMessagesPerMonth: 500,
        maxCampaignsPerMonth: 5,
        maxAutoReplies: 5,
        webhooksEnabled: true,
        apiEnabled: true,
      },
    });
  }

  async ensureUserSubscription(userId: string) {
    let sub = await this.prisma.subscription.findUnique({
      where: { userId },
      include: { plan: true },
    });

    if (!sub) {
      const freePlan = await this.getDefaultFreePlan();
      const now = new Date();
      const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      sub = await this.prisma.subscription.create({
        data: {
          userId,
          planId: freePlan.id,
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
        include: { plan: true },
      });
    }

    return sub;
  }

  private getMonthStart(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  }

  async getUserQuotaUsage(userId: string) {
    const subscription = await this.ensureUserSubscription(userId);
    const monthStart = this.getMonthStart();

    const [devicesUsed, messagesThisMonth, campaignsThisMonth, autoRepliesUsed] =
      await Promise.all([
        this.prisma.device.count({ where: { userId } }),
        this.prisma.message.count({
          where: {
            userId,
            direction: 'outbound',
            status: { in: ['sent', 'delivered', 'read', 'pending'] },
            createdAt: { gte: monthStart },
          },
        }),
        this.prisma.campaign.count({
          where: {
            userId,
            createdAt: { gte: monthStart },
          },
        }),
        this.prisma.autoReply.count({ where: { userId } }),
      ]);

    return {
      subscription: {
        id: subscription.id,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
      },
      plan: subscription.plan,
      usage: {
        devicesUsed,
        messagesThisMonth,
        campaignsThisMonth,
        autoRepliesUsed,
      },
    };
  }

  async assertCanCreateDevice(userId: string) {
    const { subscription, plan, usage } = await this.getUserQuotaUsage(userId);
    if (subscription.status !== 'active') {
      throw new ForbiddenException('Your subscription is not active. Please renew or switch plans.');
    }
    if (plan.maxDevices >= 0 && usage.devicesUsed >= plan.maxDevices) {
      throw new ForbiddenException(
        `Device limit reached (${usage.devicesUsed}/${plan.maxDevices} on ${plan.name} plan). Upgrade your plan to add more devices.`,
      );
    }
  }

  async assertCanSendMessage(userId: string, count = 1) {
    const { subscription, plan, usage } = await this.getUserQuotaUsage(userId);
    if (subscription.status !== 'active') {
      throw new ForbiddenException('Your subscription is not active.');
    }
    if (plan.maxMessagesPerMonth >= 0 && usage.messagesThisMonth + count > plan.maxMessagesPerMonth) {
      throw new ForbiddenException(
        `Monthly message quota reached (${usage.messagesThisMonth}/${plan.maxMessagesPerMonth} on ${plan.name} plan). Upgrade your plan to send more messages.`,
      );
    }
  }

  async assertCanCreateCampaign(userId: string, recipientCount: number) {
    const { subscription, plan, usage } = await this.getUserQuotaUsage(userId);
    if (subscription.status !== 'active') {
      throw new ForbiddenException('Your subscription is not active.');
    }
    if (plan.maxCampaignsPerMonth >= 0 && usage.campaignsThisMonth >= plan.maxCampaignsPerMonth) {
      throw new ForbiddenException(
        `Monthly campaign limit reached (${usage.campaignsThisMonth}/${plan.maxCampaignsPerMonth} on ${plan.name} plan). Upgrade your plan.`,
      );
    }
    if (plan.maxMessagesPerMonth >= 0 && usage.messagesThisMonth + recipientCount > plan.maxMessagesPerMonth) {
      const remaining = Math.max(0, plan.maxMessagesPerMonth - usage.messagesThisMonth);
      throw new ForbiddenException(
        `Campaign requires ${recipientCount} messages, but only ${remaining} remain in your ${plan.name} monthly quota.`,
      );
    }
  }

  async assertCanCreateAutoReply(userId: string) {
    const { subscription, plan, usage } = await this.getUserQuotaUsage(userId);
    if (subscription.status !== 'active') {
      throw new ForbiddenException('Your subscription is not active.');
    }
    if (plan.maxAutoReplies >= 0 && usage.autoRepliesUsed >= plan.maxAutoReplies) {
      throw new ForbiddenException(
        `Auto-reply rule limit reached (${usage.autoRepliesUsed}/${plan.maxAutoReplies} on ${plan.name} plan). Upgrade your plan.`,
      );
    }
  }

  async assertCanConfigureWebhook(userId: string) {
    const { plan } = await this.getUserQuotaUsage(userId);
    if (!plan.webhooksEnabled) {
      throw new ForbiddenException(`Webhooks are not enabled on the ${plan.name} plan.`);
    }
  }

  async changeUserPlan(userId: string, planSlug: string) {
    const plan = await this.prisma.plan.findUnique({ where: { slug: planSlug } });
    if (!plan || !plan.isActive) {
      throw new NotFoundException(`Plan "${planSlug}" not found`);
    }

    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await this.prisma.subscription.upsert({
      where: { userId },
      update: {
        planId: plan.id,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
      create: {
        userId,
        planId: plan.id,
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
    });

    return this.getUserQuotaUsage(userId);
  }

  async listUsersWithUsage() {
    const monthStart = this.getMonthStart();
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        subscription: {
          include: { plan: true },
        },
        _count: {
          select: {
            devices: true,
            campaigns: true,
          },
        },
      },
    });

    const monthlyMsgCounts = await this.prisma.message.groupBy({
      by: ['userId'],
      where: {
        direction: 'outbound',
        status: { in: ['sent', 'delivered', 'read'] },
        createdAt: { gte: monthStart },
      },
      _count: { id: true },
    });

    const countMap = new Map(monthlyMsgCounts.map((r) => [r.userId, r._count.id]));

    return users.map((u) => ({
      ...u,
      messagesThisMonth: countMap.get(u.id) || 0,
    }));
  }

  async adminUpdateUser(targetUserId: string, data: { planSlug?: string; isActive?: boolean }) {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('User not found');

    if (typeof data.isActive === 'boolean') {
      await this.prisma.user.update({
        where: { id: targetUserId },
        data: { isActive: data.isActive },
      });
    }

    if (data.planSlug) {
      await this.changeUserPlan(targetUserId, data.planSlug);
    }

    return this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        subscription: { include: { plan: true } },
      },
    });
  }
}
