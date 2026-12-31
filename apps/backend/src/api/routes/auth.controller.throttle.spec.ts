import { GUARDS_METADATA } from '@nestjs/common/constants';
import {
  THROTTLER_LIMIT,
  THROTTLER_TTL,
} from '@nestjs/throttler/dist/throttler.constants';
import { ThrottlerRealIpGuard } from '@post0/nestjs-libraries/throttler/throttler.provider';
import { AuthController } from './auth.controller';

const MINUTES_15 = 900000;
const HOUR = 3600000;

describe('auth routes that anyone can call', () => {
  const routes: Array<[handler: string, limit: number, ttl: number]> = [
    ['login', 20, MINUTES_15],
    ['native', 30, MINUTES_15],
    ['register', 10, HOUR],
    ['activate', 20, MINUTES_15],
    ['forgotReturn', 10, MINUTES_15],
    ['launchpadFinish', 60, MINUTES_15],
    ['forgot', 5, HOUR],
    ['resendActivation', 5, HOUR],
  ];

  it.each(routes)('%s is limited per client address', (handler, limit, ttl) => {
    const route = (AuthController.prototype as any)[handler];

    expect(Reflect.getMetadata(GUARDS_METADATA, route)).toContain(
      ThrottlerRealIpGuard
    );
    expect(Reflect.getMetadata(THROTTLER_LIMIT + 'default', route)).toBe(limit);
    expect(Reflect.getMetadata(THROTTLER_TTL + 'default', route)).toBe(ttl);
  });
});
