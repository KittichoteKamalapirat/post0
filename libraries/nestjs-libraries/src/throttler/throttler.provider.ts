import { ThrottlerGuard } from '@nestjs/throttler';
import { ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';

@Injectable()
export class ThrottlerBehindProxyGuard extends ThrottlerGuard {
  public override async canActivate(
    context: ExecutionContext
  ): Promise<boolean> {
    const { url, method } = context.switchToHttp().getRequest<Request>();
    if (method === 'POST' && (url.includes('/public/v1/posts') || url.includes('/auth/guest'))) {
      return super.canActivate(context);
    }

    return true;
  }

  protected override async getTracker(
    req: Record<string, any>
  ): Promise<string> {
    const guestRequest = req.url.includes('/auth/guest');
    const clientIp = req.headers?.['x-real-ip'];
    const identity = guestRequest
      ? (typeof clientIp === 'string' && clientIp ? clientIp : req.ip)
      : req.org?.id ?? req.ip;
    return (
      identity + '_' + (guestRequest ? 'guest' : req.url.indexOf('/posts') > -1 ? 'posts' : 'other')
    );
  }
}
