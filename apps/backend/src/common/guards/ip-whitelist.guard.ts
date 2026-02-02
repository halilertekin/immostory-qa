import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class IpWhitelistGuard implements CanActivate {
  private allowedIps: string[];

  constructor(private configService: ConfigService) {
    const ips = this.configService.get<string>('ALLOWED_IPS', '127.0.0.1');
    this.allowedIps = ips.split(',').map((ip) => ip.trim());
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const clientIp =
      request.ip ||
      request.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      request.connection?.remoteAddress;

    // Check if IP is in whitelist or is localhost
    const isAllowed =
      this.allowedIps.includes(clientIp) ||
      clientIp === '::1' ||
      clientIp.startsWith('127.0.0.1') ||
      clientIp.startsWith('10.') ||
      clientIp.startsWith('192.168.');

    if (!isAllowed) {
      throw new ForbiddenException('IP not allowed');
    }

    return true;
  }
}
