import * as Sentry from '@sentry/nextjs';
import { initializeSentryBasic } from '@post0/react/sentry/initialize.sentry.next.basic';

export const initializeSentryServer = (environment: string, dsn: string) =>
  initializeSentryBasic(environment, dsn, {});
