---
name: verify-post0-publish-loop
description: Formally check the Post0 publish loop in postWorkflowV106 (the main post + comments loop, blockIfNoAccess, its retry passes and catch blocks) with a TLA+ model and a replay test on the real workflow. Use when a change touches apps/orchestrator/src/workflows/post-workflows/post.workflow.v1.0.6.ts or post.workflow.v1.0.5.ts (same loop, used for non-Post0 posts), the PostActivity methods it awaits (dispatchDecision, postSocial, postComment, updatePost, changeState, inAppNotification, refreshTokenWithCause), or when asked whether a Post0 post can be published twice, without an access check, or saved under the wrong provider id.
---

# Verify the Post0 publish loop

## What is checked

The loop in `postWorkflowV106` sends a thread to a social provider: the main post with `postSocial`, then each comment with `postComment`. Each provider call costs the user something real: a public post they cannot take back. The rules:

| Rule | Plain sentence | Harm when broken |
| --- | --- | --- |
| `AtMostOncePerPost` | Each post in the thread reaches the provider at most once per run. | The audience sees the same post twice or more. |
| `EverySendAllowed` | Every provider call comes right after `dispatchDecision` returned `allowed` for it. | A post goes out for an org whose Post0 Pro is inactive or unverified. |
| `RecordedIdIsOwn` | `updatePost` saves, for each post, the provider id the provider gave that post. | Analytics, comments, and plugs point at the wrong post. |
| `CommentRepliesToPrevious` | Each comment replies to the post just before it. | The thread is out of order on the provider. |
| `DoneMeansAllRecorded` | A run that finishes the loop saved a provider id for every post. | The post is public but Postiz shows it unpublished, then fires webhooks and plugs. |

Two checks, both needed:

- **Model check** (`formal/post0-publish-loop/PublishLoop.tla`, TLC). Every order of return or throw, for every activity the loop awaits, in a 3-post thread with 5 passes (`iterate`). This is exhaustive within that bound.
- **Replay test** (`formal/post0-publish-loop/replay.spec.ts`, jest). Runs the real `postWorkflowV106` with `@temporalio/workflow` mocked and a script of activity outcomes. It replays one path per rule, so it catches drift between the model and the code.

## Run

```bash
formal/post0-publish-loop/run.sh
```

```bash
pnpm exec jest -c formal/post0-publish-loop/jest.config.js
```

`run.sh` checks each rule in its own TLC run and prints `PASS`, `FAIL` (trace in `formal/post0-publish-loop/out/<Rule>.out`), or `ERROR`. It takes seconds. On first run it downloads `tla2tools.jar` 1.7.4, and a Temurin JRE 21.0.5+11 when no `java` is on the PATH, into `~/.cache/postiz-formal/`. If downloads are not allowed here, ask the user to run it, or to install Java (`brew install openjdk@21`) and the jar themselves.

To read a TLC result, use the pstack `/statechart` skill: it turns each violation into its shortest path in plain words, and draws the state chart when the rules hold. Give it `PublishLoop.tla` and a config with the rules you want.

## Expected result today

Every rule passes: `run.sh` prints `PASS` for all six (175 distinct states). The replay suite passes, 14 of 14: the access-check cases on V106, and the retry cases on both V106 and V105 (`describe.each`).

These rules used to fail. The loop retried the whole pass after a step that follows the provider call (`updatePost`, the success notification) threw, so the same post went out again. The fix keeps each accepted post in `postsResults[i]`. A retry then skips the provider call and only retries `updatePost`. The run returns false when a post is never saved, and the success notification is sent outside `iterate` and its failure is swallowed. If one of these rules fails again, the replay cases marked `Regression` give the old path in the code's words. Do not weaken a rule or the model to make it pass.

A result that differs from this table means either the code changed behavior or the model no longer matches the code. Tell which:

1. Read the TLC trace step by step against `post.workflow.v1.0.6.ts`.
2. Add or adapt a replay case that scripts the same activity outcomes, in order, and run it on the real code.
3. If the real code does what the trace says, it is a real bug: report it with that path. If not, the model is wrong: fix the model to match the code, never the other way round.

## Updating the model after a code change

Each action in `PublishLoop.tla` is one awaited activity outcome or one control-flow step in the loop. Map a code change to the model this way:

- New or removed `await` of an activity inside the loop: add or remove its `…Saved`/`…Throws` pair of actions and a `pc` value.
- Changed catch handling (`continue`, `return false`, fall-through), `iterate` length, or the `!saved` check: change `CaughtError`, `RefreshWorks`/`RefreshFails`, `NextPass`, or the `Iterations` constant in `run.sh`.
- Changed `postComment` parent arguments or `updatePost` index: change `Parent` or `RecordSaved`.
- Moved `blockIfNoAccess()`: move the `Decision…` actions and the `allowed` flag.

Add a replay case for any new path. Then rerun both checks and update the expected-result table.

## Scope and assumptions

- Covers only the publish loop: from `blockIfNoAccess` through the `!saved` check and the success notification. Not covered: the earlier `getPost`/`QUEUE` checks, the plugs and repeat-post loop after it, the workflow start and terminate logic in `posts.service.ts` `startWorkflow`, and `searchForMissingThreeHoursPosts`.
- An activity throw stands for Temporal's own retries already being used up. A provider call that publishes and then throws (timeout after the provider accepted) is out of scope: Temporal's activity retry would double-post on its own, without this loop.
- `changeState` and the notifications inside the catch and `blockIfNoAccess` are assumed to return. If they throw, the workflow fails out of the loop.
- Bound: 3 posts, 5 passes. A pass beyond 5 does not exist in the code, and the rules involve at most adjacent posts.
- `dispatchDecision` returning `inactive` or `unverified` are one action: both block.

## Coverage record

| Check | Covers |
| --- | --- |
| `PublishLoop.tla`, `replay.spec.ts` | `apps/orchestrator/src/workflows/post-workflows/post.workflow.v1.0.6.ts`: `blockIfNoAccess`, the `for (let i = 0; i < postsList.length; i++)` loop, its catch block, the `!saved` check, the success notification |
| `replay.spec.ts` (retry cases only) | `apps/orchestrator/src/workflows/post-workflows/post.workflow.v1.0.5.ts`: the same loop without `blockIfNoAccess`. The model describes V106; V105 is that model with every `Decision…` step removed. |
| Activity contract | `apps/orchestrator/src/activities/post.activity.ts`: `dispatchDecision`, `postSocial`, `postComment`, `updatePost`, `changeState` (only that each returns or throws) |

Last confirmed in sync: commit `7e8e48c3`. At that commit `post.workflow.v1.0.6.ts` was not yet committed. The confirmed content, with the publish-loop fix, has sha256 prefix `f58ff1670ddfdf2a`.

To see whether the covered code changed since:

```bash
git diff 7e8e48c3 -- apps/orchestrator/src/workflows/post-workflows/post.workflow.v1.0.6.ts apps/orchestrator/src/activities/post.activity.ts
```

```bash
shasum -a 256 apps/orchestrator/src/workflows/post-workflows/post.workflow.v1.0.6.ts | cut -c1-16
```

Move the sync commit (and hash) forward only after you have read the change, confirmed the model still describes the code at the new commit, and rerun both checks.
