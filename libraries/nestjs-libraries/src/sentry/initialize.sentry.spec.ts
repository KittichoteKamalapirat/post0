import { initializeSentry } from './initialize.sentry';

const mockInit = jest.fn();
jest.mock('@sentry/nestjs', () => ({
  init: (options: unknown) => mockInit(options),
  httpIntegration: (options: unknown) => ({ name: 'Http', options }),
  consoleLoggingIntegration: () => ({ name: 'ConsoleLogs' }),
  openAIIntegration: () => ({ name: 'OpenAI' }),
}));
jest.mock('@sentry/profiling-node', () => ({
  nodeProfilingIntegration: () => ({ name: 'ProfilingIntegration' }),
}));

// the free check takes a stranger's question, which events have no need of
it('leaves the body of that route out of events, and no other', () => {
  process.env.NEXT_PUBLIC_SENTRY_DSN = 'http://key@127.0.0.1:1/1';

  initializeSentry('backend', true);

  const ignored = mockInit.mock.calls[0][0].integrations.find(
    (integration: { name: string }) => integration.name === 'Http'
  )?.options.ignoreIncomingRequestBody;
  expect(ignored?.('/public/ai-recommend')).toBe(true);
  expect(ignored?.('/api/public/ai-recommend?x=1')).toBe(true);
  expect(ignored?.('/posts')).toBe(false);
});
