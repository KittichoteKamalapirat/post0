jest.mock(
  '@post0/nestjs-libraries/database/prisma/listeners/listener.service',
  () => ({ ListenerService: class {} })
);

import { ListenersController } from './listeners.controller';
import { CHECK_POLICIES_KEY } from '@post0/backend/services/auth/permissions/permissions.ability';
import {
  AuthorizationActions,
  Sections,
} from '@post0/backend/services/auth/permissions/permission.exception.class';

describe('listening routes that spend search and model credits', () => {
  const policies = (handler: keyof ListenersController) =>
    Reflect.getMetadata(
      CHECK_POLICIES_KEY,
      ListenersController.prototype[handler]
    );

  it.each(['createListener', 'updateListener', 'runListener'] as const)(
    'requires the AI permission on %s',
    (handler) => {
      expect(policies(handler)).toEqual([
        [AuthorizationActions.Create, Sections.AI],
      ]);
    }
  );

  it('lets a workspace without it delete and tidy up', () => {
    expect(policies('removeListener')).toBeUndefined();
    expect(policies('updateMatch')).toBeUndefined();
  });
});
