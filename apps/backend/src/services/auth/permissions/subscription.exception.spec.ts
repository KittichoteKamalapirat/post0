import { ArgumentsHost } from '@nestjs/common';
import {
  AuthorizationActions,
  Sections,
  SubscriptionException,
} from './permission.exception.class';
import { SubscriptionExceptionFilter } from './subscription.exception';

const answer = (section: Sections) => {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  new SubscriptionExceptionFilter().catch(
    new SubscriptionException({
      section,
      action: AuthorizationActions.Create,
    }),
    {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost
  );
  return { status, body: json.mock.calls[0][0] };
};

describe('SubscriptionExceptionFilter', () => {
  it('says why a plan without AI was refused', () => {
    const { status, body } = answer(Sections.AI);

    expect(status).toHaveBeenCalledWith(402);
    expect(body.message).toBe(
      'Your subscription does not include AI features. Please upgrade your subscription to use them.'
    );
  });
});
