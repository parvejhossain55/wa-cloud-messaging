import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const headerKey = req.headers['x-api-key'];
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const apiKey = String(headerKey || bearer || '').trim();

    if (!apiKey) {
      throw new UnauthorizedException('Missing API key (send x-api-key header)');
    }

    const user = await this.prisma.user.findUnique({
      where: { apiKey },
      include: {
        subscription: {
          include: { plan: true },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid API key');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is suspended');
    }

    if (user.subscription && !user.subscription.plan.apiEnabled) {
      throw new ForbiddenException('REST API access is not enabled on your current plan');
    }

    req.apiUser = user;
    return true;
  }
}
