import {
  Injectable,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { generateApiKey } from '../common/utils/messaging.utils';
import {
  LoginDto,
  RegisterDto,
  UpdateAccountWebhookDto,
  UpdateProfileDto,
} from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly plansService: PlansService,
  ) {}

  async register(dto: RegisterDto) {
    const settings = await this.prisma.platformSetting.findUnique({
      where: { id: 'default' },
    });
    if (settings && !settings.allowSignups) {
      throw new ForbiddenException(
        'Public signups are currently disabled. Please contact the platform administrator.',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    let signupPlan = settings?.defaultPlanSlug
      ? await this.prisma.plan.findUnique({
          where: { slug: settings.defaultPlanSlug },
        })
      : null;
    if (!signupPlan || !signupPlan.isActive) {
      signupPlan = await this.plansService.getDefaultFreePlan();
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        role: 'user',
        apiKey: generateApiKey(),
        subscription: {
          create: {
            planId: signupPlan.id,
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
        apiKey: true,
        webhookUrl: true,
        createdAt: true,
      },
    });

    const token = await this.signToken(user.id, user.email, user.role);
    const billing = await this.plansService.getUserQuotaUsage(user.id);

    return { token, user, billing };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Your account has been suspended');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const token = await this.signToken(user.id, user.email, user.role);
    const billing = await this.plansService.getUserQuotaUsage(user.id);

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        apiKey: user.apiKey,
        webhookUrl: user.webhookUrl,
        createdAt: user.createdAt,
      },
      billing,
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        apiKey: true,
        webhookUrl: true,
        createdAt: true,
      },
    });
    const billing = await this.plansService.getUserQuotaUsage(userId);
    return { user, billing };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { name: dto.name.trim() },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        apiKey: true,
        webhookUrl: true,
        createdAt: true,
      },
    });
    return { user };
  }

  async rotateApiKey(userId: string) {
    const apiKey = generateApiKey();
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { apiKey },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        apiKey: true,
        webhookUrl: true,
        createdAt: true,
      },
    });
    return { apiKey: user.apiKey, user };
  }

  async updateWebhook(userId: string, dto: UpdateAccountWebhookDto) {
    await this.plansService.assertCanConfigureWebhook(userId);
    const webhookUrl = String(dto.webhookUrl || '').trim();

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

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { webhookUrl: webhookUrl || null },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        apiKey: true,
        webhookUrl: true,
        createdAt: true,
      },
    });
    return { webhookUrl: user.webhookUrl, user };
  }

  private signToken(userId: string, email: string, role: string) {
    return this.jwtService.signAsync({ sub: userId, email, role });
  }
}
