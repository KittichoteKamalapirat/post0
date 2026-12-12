jest.mock('@copilotkit/runtime', () => ({}));
jest.mock('@ag-ui/mastra', () => ({}));
jest.mock('@mastra/core/di', () => ({}));
jest.mock('@post0/nestjs-libraries/chat/mastra.service', () => ({}));

import { CopilotController } from './copilot.controller';
import { CHECK_POLICIES_KEY } from '@post0/backend/services/auth/permissions/permissions.ability';
import {
  AuthorizationActions,
  Sections,
} from '@post0/backend/services/auth/permissions/permission.exception.class';

describe('copilot routes that spend model credits', () => {
  const policies = (handler: keyof CopilotController) =>
    Reflect.getMetadata(CHECK_POLICIES_KEY, CopilotController.prototype[handler]);

  it('requires the AI permission on the agent route', () => {
    expect(policies('agent')).toEqual([[AuthorizationActions.Create, Sections.AI]]);
  });

  it('requires the same permission on the chat route', () => {
    expect(policies('chatAgent')).toEqual(policies('agent'));
  });
});
