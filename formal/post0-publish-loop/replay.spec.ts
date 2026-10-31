// Replays PublishLoop.tla paths against the real postWorkflowV106, and the
// retry paths against postWorkflowV105, which shares the loop minus the Post0 gate.
// Each case scripts what every activity call returns or throws, in call order.
import { ActivityFailure, ApplicationFailure, RetryState } from '@temporalio/common';

type Outcome = { value?: unknown; error?: 'generic' | 'refresh_token' | 'bad_body' };
const script: Record<string, Outcome[]> = {};
const calls: { name: string; args: unknown[] }[] = [];

const fail = (type: string) =>
  new ActivityFailure('activity failed', 'activity', '1', RetryState.MAXIMUM_ATTEMPTS_REACHED, 'test',
    ApplicationFailure.create({ type, message: type }));

const activity = (name: string, fallback: (...args: any[]) => unknown) =>
  async (...args: unknown[]) => {
    calls.push({ name, args });
    const next = script[name]?.shift();
    if (next?.error) throw fail(next.error);
    return next && 'value' in next ? next.value : fallback(...args);
  };

let sent = 0;
const activities = {
  getPost: activity('getPost', () => thread[0]),
  getPostsList: activity('getPostsList', () => thread),
  isCommentable: activity('isCommentable', () => true),
  dispatchDecision: activity('dispatchDecision', () => 'allowed'),
  postSocial: activity('postSocial', () => [{ postId: `provider-${++sent}`, releaseURL: 'u' }]),
  postComment: activity('postComment', () => [{ postId: `provider-${++sent}`, releaseURL: 'u' }]),
  updatePost: activity('updatePost', () => undefined),
  inAppNotification: activity('inAppNotification', () => undefined),
  changeState: activity('changeState', () => undefined),
  refreshTokenWithCause: activity('refreshTokenWithCause', () => ({ accessToken: 'new' })),
  sendWebhooks: activity('sendWebhooks', () => undefined),
  internalPlugs: activity('internalPlugs', () => []),
  globalPlugs: activity('globalPlugs', () => []),
};

jest.mock('@temporalio/workflow', () => ({
  ...jest.requireActual('@temporalio/common'),
  proxyActivities: () => activities,
  sleep: async () => undefined,
  defineSignal: (name: string) => name,
  setHandler: () => undefined,
  startChild: async () => undefined,
}));

import { postWorkflowV106 } from '@gitroom/orchestrator/workflows/post-workflows/post.workflow.v1.0.6';
import { postWorkflowV105 } from '@gitroom/orchestrator/workflows/post-workflows/post.workflow.v1.0.5';

const integration = { id: 'int', organizationId: 'org', providerIdentifier: 'x', name: 'X', token: 't' };
const post = (id: string) => ({
  id, state: 'QUEUE', publishDate: new Date(0), organizationId: 'org', integration, settings: '{}', delay: 0,
});
let thread = [post('main')];
let workflow = postWorkflowV106;

const run = (posts: string[], outcomes: Record<string, Outcome[]>) => {
  thread = posts.map(post);
  for (const key of Object.keys(script)) delete script[key];
  Object.assign(script, outcomes);
  calls.length = 0;
  sent = 0;
  return workflow({ taskQueue: 'q', postId: posts[0], organizationId: 'org' });
};

const providerCalls = () => calls.filter((c) => c.name === 'postSocial' || c.name === 'postComment');
const ok: Outcome = {};

describe('postWorkflowV106 Post0 access check', () => {
  beforeEach(() => {
    workflow = postWorkflowV106;
  });

  // EverySendAllowed: each provider call follows its own 'allowed' decision.
  it('asks dispatchDecision before every provider call', async () => {
    await run(['main', 'c1', 'c2'], { postSocial: [{ error: 'generic' }] });
    const names = calls.map((c) => c.name).filter((n) => ['dispatchDecision', 'postSocial', 'postComment'].includes(n));
    names.forEach((name, n) => {
      if (name !== 'dispatchDecision') expect(names[n - 1]).toBe('dispatchDecision');
    });
    expect(providerCalls()).toHaveLength(4);
  });

  it('never calls the provider when access is not allowed', async () => {
    await run(['main', 'c1'], { dispatchDecision: [{ value: 'inactive' }] });
    expect(providerCalls()).toHaveLength(0);
    expect(calls.find((c) => c.name === 'changeState')?.args[1]).toBe('BLOCKED');
  });

});

describe.each([
  ['postWorkflowV106', postWorkflowV106],
  ['postWorkflowV105', postWorkflowV105],
])('%s publish loop retries', (_, wf) => {
  beforeEach(() => {
    workflow = wf;
  });

  // Regression (was a bug before the fix), AtMostOncePerPost: updatePost throws after the provider
  // accepted the main post, the catch falls through, and the next pass posts it again.
  it('publishes the main post once when updatePost throws after the provider accepted it', async () => {
    await run(['main'], { updatePost: [{ error: 'generic' }, ok] });
    expect(providerCalls()).toHaveLength(1);
  });

  // Regression (was a bug before the fix), AtMostOncePerPost: same through the success notification.
  it('publishes the main post once when the success notification throws', async () => {
    await run(['main'], { inAppNotification: [{ error: 'generic' }, ok] });
    expect(providerCalls()).toHaveLength(1);
  });

  // Regression (was a bug before the fix), RecordedIdIsOwn: after a double main post, postsResults[1]
  // is the second main post, and updatePost saves it as the comment's id.
  it('saves the comment under the provider id of the comment', async () => {
    await run(['main', 'c1'], { updatePost: [{ error: 'generic' }, ok, ok] });
    const saved = calls.filter((c) => c.name === 'updatePost' && c.args[0] === 'c1').map((c) => c.args[1]);
    const commentId = providerCalls().findIndex((c) => c.name === 'postComment') + 1;
    expect(saved).toEqual([`provider-${commentId}`]);
  });

  // Regression (was a bug before the fix), CommentRepliesToPrevious: after a double main post, the
  // second comment's parent is postsResults[1], the second main post.
  it('replies the second comment to the first comment', async () => {
    await run(['main', 'c1', 'c2'], { updatePost: [{ error: 'generic' }, ok, ok, ok] });
    const comments = providerCalls().filter((c) => c.name === 'postComment');
    const firstCommentId = providerCalls().indexOf(comments[0]) + 1;
    expect(comments[1].args[1]).toBe(`provider-${firstCommentId}`);
  });

  // Regression (was a bug before the fix), DoneMeansAllRecorded: the main post
  // goes out, updatePost throws on every pass, and the loop used to move on to
  // the comment and reach webhooks with the main post never saved.
  it('does not move on from a main post it never saved', async () => {
    await run(['main', 'c1'], { updatePost: Array(5).fill({ error: 'generic' }) });
    expect(providerCalls()).toHaveLength(1);
    expect(calls.some((c) => c.name === 'sendWebhooks')).toBe(false);
  });

  // Regression (was a bug before the fix), DoneMeansAllRecorded: the provider accepts the comment on
  // every pass, updatePost throws every time, and the run still reaches webhooks.
  it('does not finish as published when a post was never saved', async () => {
    await run(['main', 'c1'], {
      updatePost: [ok, ...Array(5).fill({ error: 'generic' })],
    });
    expect(calls.some((c) => c.name === 'sendWebhooks')).toBe(false);
  });
});
