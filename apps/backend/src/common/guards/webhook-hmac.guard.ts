import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';

@Injectable()
export class WebhookHmacGuard implements CanActivate {
  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const signature = request.headers['x-webhook-signature'];
    const timestamp = request.headers['x-webhook-timestamp'];
    const body = JSON.stringify(request.body);

    // Replay attack protection (5 minutes)
    const now = Date.now();
    const timestampNum = parseInt(timestamp, 10);
    if (isNaN(timestampNum) || Math.abs(now - timestampNum) > 300000) {
      throw new UnauthorizedException('Request expired');
    }

    // HMAC verification
    const secret = this.configService.get<string>('WEBHOOK_SECRET');
    if (!secret) {
      throw new UnauthorizedException('Webhook secret not configured');
    }

    const expectedSignature = createHmac('sha256', secret)
      .update(`${timestamp}.${body}`)
      .digest('hex');

    if (signature !== expectedSignature) {
      throw new UnauthorizedException('Invalid signature');
    }

    return true;
  }
}
