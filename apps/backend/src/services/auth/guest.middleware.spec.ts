import { HttpException } from '@nestjs/common';
import { HttpForbiddenException } from '@post0/nestjs-libraries/services/exception.filter';
import { GuestMiddleware } from './guest.middleware';

describe('GuestMiddleware', () => {
  const run = (org: Record<string, unknown>) => {
    const next = jest.fn();
    const call = () =>
      new GuestMiddleware().use({ org } as any, {} as any, next);
    return { next, call };
  };

  it('rejects a guest workspace with a 403', () => {
    const { next, call } = run({ id: 'org-1', post0Guest: true });

    expect(call).toThrow(HttpException);
    expect(call).toThrow(expect.objectContaining({ status: 403 }));
    expect(next).not.toHaveBeenCalled();
  });

  it('does not use the exception that logs the guest out', () => {
    const { call } = run({ id: 'org-1', post0Guest: true });

    expect(call).not.toThrow(HttpForbiddenException);
  });

  it('lets a normal workspace through', () => {
    const { next, call } = run({ id: 'org-2', post0Guest: false });

    call();

    expect(next).toHaveBeenCalledTimes(1);
  });
});
