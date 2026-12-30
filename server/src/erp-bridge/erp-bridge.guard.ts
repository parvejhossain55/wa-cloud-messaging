import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';

/**
 * Guard for internal ERP-to-WA-Plus bridge endpoints (/api/erp/*).
 *
 * - If ERP_BRIDGE_SECRET is set in environment: requires matching `x-erp-secret` header.
 * - If ERP_BRIDGE_SECRET is not set (local/Docker dev): allows loopback and private
 *   RFC1918 network requests automatically with zero configuration, while blocking
 *   unauthenticated public internet access.
 */
@Injectable()
export class ErpBridgeGuard implements CanActivate {
  private isPrivateOrLocalIp(rawIp: string): boolean {
    const ip = rawIp.replace(/^::ffff:/i, '').trim();
    if (!ip || ip === '::1' || ip === '127.0.0.1' || ip === 'localhost') {
      return true;
    }
    if (ip.startsWith('10.') || ip.startsWith('192.168.')) {
      return true;
    }
    const m172 = ip.match(/^172\.(\d+)\./);
    if (m172) {
      const second = Number(m172[1]);
      if (second >= 16 && second <= 31) return true;
    }
    if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) {
      return true;
    }
    return false;
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const configuredSecret = String(process.env.ERP_BRIDGE_SECRET || '').trim();

    if (configuredSecret !== '') {
      const incoming = String(req.headers['x-erp-secret'] || '').trim();
      const expectedBuf = Buffer.from(configuredSecret, 'utf8');
      const incomingBuf = Buffer.from(incoming, 'utf8');
      if (
        expectedBuf.length !== incomingBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, incomingBuf)
      ) {
        throw new ForbiddenException('Invalid ERP bridge secret');
      }
      return true;
    }

    const remoteIp = String(
      req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || '',
    );
    if (!this.isPrivateOrLocalIp(remoteIp)) {
      throw new ForbiddenException(
        'ERP bridge requires ERP_BRIDGE_SECRET when accessed from a public network',
      );
    }

    return true;
  }
}
