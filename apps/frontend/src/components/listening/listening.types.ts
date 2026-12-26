import { LISTENER_LIMITS } from '@post0/nestjs-libraries/dtos/listeners/listener.dto';

// The shapes the /listeners endpoints return, as listener.service.ts has them.
// Importing them from there would type check the whole server with this app.
export type ListenerRun = {
  running: boolean;
  checkedAt: string | null;
  // conversations the check read that it had not read before
  found: number;
  error: string | null;
  // names of the sources that did not answer
  unavailable: string[];
};

export type Listener = {
  id: string;
  name: string;
  description: string;
  questions: string[];
  active: boolean;
  lastRun: ListenerRun | null;
};

export type ListenerMatch = {
  id: string;
  listenerId: string;
  site: string;
  url: string;
  title: string;
  snippet: string;
  score: number;
  idea: string;
  usedAt: string | null;
  createdAt: string;
};

export type Listeners = { limit: number; listeners: Listener[] };

export type MatchPage = { pages: number; results: ListenerMatch[] };

// What PUT /listeners/matches/:id takes
export type MatchPatch = { used?: boolean; dismissed?: boolean };

// What POST /listeners and PUT /listeners/:id take
export type ListenerDraft = Pick<
  Listener,
  'name' | 'description' | 'questions' | 'active'
>;

// A change the server took, or did not. The message is its own, when the
// answer was written for a person.
export type Outcome<T> =
  | { kind: 'done'; data: T }
  | { kind: 'refused'; status: number; message: string | null };

export type ViewState = {
  // the listener whose ideas show, null shows all
  filter: string | null;
  // the last idea dismissed here, and whether Undo is still offered
  dismissed: { id: string; undoable: boolean } | null;
};

export const toDraft = (listener?: Listener): ListenerDraft => ({
  name: listener?.name ?? '',
  description: listener?.description ?? '',
  questions: listener?.questions.length ? listener.questions : [''],
  active: listener?.active ?? true,
});

export const toBody = (draft: ListenerDraft): ListenerDraft => ({
  name: draft.name.trim(),
  description: draft.description.trim(),
  questions: draft.questions
    .map((question) => question.trim())
    .filter(Boolean),
  active: draft.active,
});

// The first thing the server would refuse in a draft, so it can be said in
// plain words. The fields themselves stop anything too long.
export const draftProblem = (
  body: ListenerDraft
): 'name' | 'description' | 'questions' | null => {
  if (!body.name) {
    return 'name';
  }
  if (body.description.length < LISTENER_LIMITS.descriptionMin) {
    return 'description';
  }
  return body.questions.length ? null : 'questions';
};

export type CheckState =
  | { kind: 'never' }
  | { kind: 'checking' }
  | { kind: 'failed'; error: string }
  | {
      kind: 'checked';
      checkedAt: string;
      found: number;
      unavailable: string[];
    };

export const checkState = (run: ListenerRun | null): CheckState => {
  if (!run) {
    return { kind: 'never' };
  }
  if (run.running) {
    return { kind: 'checking' };
  }
  if (run.error) {
    return { kind: 'failed', error: run.error };
  }
  return {
    kind: 'checked',
    checkedAt: run.checkedAt!,
    found: run.found,
    unavailable: run.unavailable,
  };
};

export const isChecking = (listeners: Listener[]) =>
  listeners.some((listener) => listener.lastRun?.running);

// Changes whenever a check ends or a listener goes, which is when the ideas
// on screen can be out of date
export const checksDone = (listeners: Listener[]) =>
  listeners
    .map((listener) => `${listener.id}:${listener.lastRun?.checkedAt ?? ''}`)
    .join();

// Why there is no idea to show. A check says how much it read, not how much
// matched, so 'read' cannot tell "nothing matched" from "all dismissed".
export type NoIdeas =
  | { kind: 'checking' }
  | { kind: 'off' }
  | { kind: 'cleared' }
  | { kind: 'read'; found: number }
  | { kind: 'nothingNew' }
  | { kind: 'none' };

export const noIdeas = (
  listeners: Listener[],
  dismissedHere: boolean
): NoIdeas => {
  if (isChecking(listeners)) {
    return { kind: 'checking' };
  }
  if (dismissedHere) {
    return { kind: 'cleared' };
  }
  if (listeners.every((listener) => !listener.active)) {
    return { kind: 'off' };
  }
  const checked = listeners
    .map((listener) => checkState(listener.lastRun))
    .flatMap((state) => (state.kind === 'checked' ? [state.found] : []));
  if (!checked.length) {
    return { kind: 'none' };
  }
  const found = checked.reduce((sum, count) => sum + count, 0);
  return found ? { kind: 'read', found } : { kind: 'nothingNew' };
};

export const shortTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
