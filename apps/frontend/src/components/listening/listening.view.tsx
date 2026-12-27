'use client';

import { FC, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Ear } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  useDecisionModal,
  useModals,
} from '@post0/frontend/components/layout/new-modal';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { usePost0Paywall } from '@post0/frontend/components/billing/post0.paywall';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  SettingsHeader,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  Fold,
  Folds,
  foldTextClassName,
  ResultHeadline,
} from '@post0/frontend/components/design/result';
import { Chip } from '@post0/frontend/components/inspiration/inspiration.filters';
import { RemovedBar } from '@post0/frontend/components/inspiration/inspiration.removed.bar';
import { ListenerCard } from '@post0/frontend/components/listening/listener.card';
import { ListenerForm } from '@post0/frontend/components/listening/listener.form';
import { MatchCard } from '@post0/frontend/components/listening/match.card';
import {
  useListenerActions,
  useListeners,
  useRefusalText,
} from '@post0/frontend/components/listening/use.listeners';
import { useMatches } from '@post0/frontend/components/listening/use.matches';
import {
  checksDone,
  checkState,
  Listener,
  ListenerMatch,
  NoIdeas,
  noIdeas,
  Outcome,
  toDraft,
  ViewState,
} from '@post0/frontend/components/listening/listening.types';

const listClassName = 'flex flex-col gap-[14px]';

// the newest day with its best fits on top, the others are a press away
const FIRST = 3;

const retryClassName = `${pillOutlineClassName} inline-flex h-[34px] px-[14px] text-[13px]`;

const Notice: FC<{ title: string; body: string; children?: ReactNode }> = ({
  title,
  body,
  children,
}) => (
  <div className="flex flex-col items-center gap-[10px] px-[16px] py-[48px] text-center">
    <div className="w-[56px] h-[56px] rounded-full bg-post0-fill text-post0-muted flex items-center justify-center">
      <Ear size={22} aria-hidden />
    </div>
    <div className="text-[16px] font-[700] text-post0-ink">{title}</div>
    <p className="max-w-[380px] text-[14px] leading-[1.45] text-post0-muted">
      {body}
    </p>
    {children}
  </div>
);

const LoadFailed: FC<{ text: string; onRetry: () => void }> = ({
  text,
  onRetry,
}) => {
  const t = useT();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-[12px] text-[14px] text-post0-muted"
    >
      {text}
      <button type="button" onClick={onRetry} className={retryClassName}>
        {t('try_again', 'Try again')}
      </button>
    </div>
  );
};

const useNoIdeasText = () => {
  const t = useT();
  return (why: NoIdeas) => {
    switch (why.kind) {
      case 'checking':
        return {
          title: t('listening_none_checking', 'Checking now'),
          body: t(
            'listening_none_checking_body',
            'Ideas show up here when the check is done.'
          ),
        };
      case 'cleared':
        return {
          title: t('listening_none_cleared', 'No ideas left'),
          body: t('listening_none_cleared_body', 'We check again tomorrow.'),
        };
      case 'off':
        return {
          title: t('listening_none_off', 'Listening is off'),
          body: t(
            'listening_none_off_body',
            'Turn a listener on to get new ideas.'
          ),
        };
      case 'read':
        return {
          title: t(
            'listening_none_read',
            'Read {{count}} new conversations, none to show',
            { count: why.found }
          ),
          body: t(
            'listening_none_read_body',
            'Try plainer questions, or say more about who you want to hear from.'
          ),
        };
      case 'nothingNew':
        return {
          title: t('listening_none_new', 'Nothing new this time'),
          body: t(
            'listening_none_new_body',
            'We check again tomorrow. Shorter questions may find more.'
          ),
        };
      default:
        return {
          title: t('listening_none_yet', 'No ideas yet'),
          body: t('listening_none_yet_body', 'Check your listeners above.'),
        };
    }
  };
};

export const ListeningView: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const modals = useModals();
  const decision = useDecisionModal();
  const user = useUser();
  const router = useRouter();
  const openPost0Paywall = usePost0Paywall();
  const refusalText = useRefusalText();
  const noIdeasText = useNoIdeasText();
  const { data, error, mutate } = useListeners();
  const actions = useListenerActions();
  const listeners = data?.listeners ?? [];

  const [view, setView] = useState<ViewState>({
    filter: null,
    dismissed: null,
  });
  const [all, setAll] = useState(false);
  // null until the customer opens or closes the listeners
  const [listenersOpen, setListenersOpen] = useState<boolean | null>(null);
  // a deleted listener cannot stay picked
  const filter = listeners.some((listener) => listener.id === view.filter)
    ? view.filter
    : null;
  const picked = filter
    ? listeners.filter((listener) => listener.id === filter)
    : listeners;
  const matches = useMatches(filter, data ? checksDone(listeners) : null);

  const refused = (outcome: Outcome<unknown>) => {
    if (outcome.kind === 'refused') {
      toaster.show(refusalText(outcome), 'warning');
    }
  };

  const upgrade = async () => {
    if (openPost0Paywall) {
      openPost0Paywall();
      return;
    }
    const go = await decision.open({
      title: t('payment_required', 'Payment Required'),
      description: t(
        'upgrade_required',
        'You need to upgrade to use this feature'
      ),
      approveLabel: t('move_to_billing', 'Move to billing'),
      cancelLabel: t('cancel', 'Cancel'),
    });
    if (go) {
      router.push('/billing');
    }
  };

  // Saving, turning on or off and checking need a plan with AI. Without one
  // nothing is sent. 'unavailable' is a plan that could not be read, which the
  // server answers for. Deleting is always open.
  const needsUpgrade = () => {
    const needed = !user?.tier?.ai && user?.workspacePlan !== 'unavailable';
    if (needed) {
      void upgrade();
    }
    return needed;
  };

  const openForm = (listener?: Listener) => {
    if (needsUpgrade()) {
      return;
    }
    modals.openModal({
      title: listener
        ? t('listening_edit', 'Edit listener')
        : t('listening_new', 'New listener'),
      size: 560,
      children: (
        <ListenerForm
          listener={listener}
          // a refusal refreshes too: the list may have changed elsewhere
          save={async (draft) => {
            const outcome = await actions.save(listener?.id, draft);
            void mutate();
            return outcome;
          }}
        />
      ),
    });
  };

  const toggle = async (listener: Listener) => {
    if (needsUpgrade()) {
      return;
    }
    refused(
      await actions.save(listener.id, {
        ...toDraft(listener),
        active: !listener.active,
      })
    );
    await mutate();
  };

  const check = async (listener: Listener) => {
    if (needsUpgrade()) {
      return;
    }
    const outcome = await actions.check(listener.id);
    refused(outcome);
    // a check that already ran today comes back finished, nothing started
    if (outcome.kind === 'done' && !outcome.data.running) {
      toaster.show(
        t(
          'listening_already',
          'Already checked today. Next check is tomorrow.'
        ),
        'success'
      );
    }
    await mutate();
  };

  const remove = async (listener: Listener) => {
    const sure = await decision.open({
      title: t('listening_delete_title', 'Delete this listener?'),
      description: t(
        'listening_delete_body',
        '{{name}} and its ideas will be removed.',
        { name: listener.name, interpolation: { escapeValue: false } }
      ),
      approveLabel: t('delete', 'Delete'),
      cancelLabel: t('cancel', 'Cancel'),
      destructive: true,
    });
    if (!sure) {
      return;
    }
    refused(await actions.remove(listener.id));
    await mutate();
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toaster.show(t('copied', 'Copied'), 'success');
    } catch {
      toaster.show(
        t('copy_failed', 'Could not copy. Select the text instead.'),
        'warning'
      );
    }
  };

  const changeFailed = () =>
    toaster.show(
      t('listening_change_failed', 'That change did not save. Try again.'),
      'warning'
    );

  const toggleUsed = async (match: ListenerMatch) => {
    if (!(await matches.update(match.id, { used: !match.usedAt }))) {
      changeFailed();
    }
  };

  const dismiss = async ({ id }: ListenerMatch) => {
    // an Undo already on offer stays until this dismiss has saved
    setView((current) => ({
      ...current,
      dismissed: current.dismissed?.undoable
        ? current.dismissed
        : { id, undoable: false },
    }));
    // Undo is offered once the server has the dismiss, so it cannot be
    // overtaken by it
    const ok = await matches.update(id, { dismissed: true });
    setView((current) => ({
      ...current,
      dismissed: ok
        ? { id, undoable: true }
        : current.dismissed?.id === id
        ? null
        : current.dismissed,
    }));
    if (!ok) {
      changeFailed();
    }
  };

  const undo = async (id: string) => {
    setView((current) => ({ ...current, dismissed: null }));
    if (!(await matches.update(id, { dismissed: false }))) {
      changeFailed();
    }
  };

  const hideUndo = useCallback(
    () =>
      setView((current) => ({
        ...current,
        dismissed: current.dismissed && {
          ...current.dismissed,
          undoable: false,
        },
      })),
    []
  );

  // The button that loads the next page also does it on its own once it
  // scrolls near the screen, as on the Saved view.
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = more.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) =>
        entries.some((entry) => entry.isIntersecting) && matches.loadMore(),
      { rootMargin: '400px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [all, matches.hasMore, matches.loadMore]);

  const addButton = (
    <button
      type="button"
      onClick={() => openForm()}
      className={`${pillPrimaryClassName} inline-flex h-[40px] px-[20px] text-[14px]`}
    >
      {t('listening_add', 'Add listener')}
    </button>
  );

  if (!data) {
    return error ? (
      <LoadFailed
        text={t('listening_load_failed', 'Could not load your listeners.')}
        onRetry={() => void mutate()}
      />
    ) : (
      <div className={listClassName} aria-busy="true">
        <Skeleton className="h-[150px] rounded-[12px]" />
        <Skeleton className="h-[150px] rounded-[12px]" />
      </div>
    );
  }

  if (!listeners.length) {
    return (
      <Notice
        title={t('listening_empty_title', 'Hear what people ask about')}
        body={t(
          'listening_empty_body',
          'Add a listener. Say who you want to hear from and what they ask. We check once a day and suggest ideas for videos and posts.'
        )}
      >
        {addButton}
      </Notice>
    );
  }

  const full = listeners.length >= data.limit;
  const empty =
    matches.items.length === 0 &&
    !matches.isLoading &&
    !matches.failed &&
    !matches.hasMore;

  // with no ideas from any of them, or a check that failed, the listeners are what matters
  const showListeners =
    listenersOpen ??
    ((empty && filter === null) ||
      listeners.some(({ lastRun }) => checkState(lastRun).kind === 'failed'));
  const shown = all ? matches.items : matches.items.slice(0, FIRST);
  const hasOthers =
    matches.items.length > FIRST || matches.hasMore || listeners.length > 1;

  return (
    <div className="w-full max-w-[760px] mx-auto flex flex-col gap-[24px] pt-[12px]">
      {matches.items.length > 0 && (
        <ResultHeadline>
          {t('listening_headline', '{{count}} ideas from real questions', {
            count: shown.length,
          })}
        </ResultHeadline>
      )}
      <Folds>
        <Fold
          title={t('listening_for', 'Listening for {{names}}', {
            names: listeners.map(({ name }) => `“${name}”`).join(', '),
            interpolation: { escapeValue: false },
          })}
          aside={t('listening_change', 'Change')}
          open={showListeners}
          onToggle={(open) => {
            if (open !== showListeners) {
              setListenersOpen(open);
            }
          }}
        >
          <div className="flex flex-col gap-[12px] pt-[6px]">
            <SettingsHeader
              description={
                full
                  ? t(
                      'listening_limit',
                      'You can have {{limit}} listeners. Delete one to add another.',
                      { limit: data.limit }
                    )
                  : t(
                      'listening_listeners_note',
                      'We check each one once a day.'
                    )
              }
              action={full ? undefined : addButton}
            />
            <ul className={listClassName}>
              {listeners.map((listener) => (
                <ListenerCard
                  key={listener.id}
                  listener={listener}
                  onToggle={() => toggle(listener)}
                  onCheck={() => check(listener)}
                  onEdit={() => openForm(listener)}
                  onDelete={() => remove(listener)}
                />
              ))}
            </ul>
          </div>
        </Fold>
      </Folds>
      <section
        aria-label={t('listening_ideas', 'Ideas')}
        className="flex flex-col gap-[14px]"
      >
        {all && listeners.length > 1 && (
          <div
            role="group"
            aria-label={t('listening_filter', 'Listener')}
            className="flex flex-wrap justify-center gap-[8px]"
          >
            <Chip
              on={filter === null}
              onClick={() => setView({ filter: null, dismissed: null })}
            >
              {t('listening_all', 'All')}
            </Chip>
            {listeners.map((listener) => (
              <Chip
                key={listener.id}
                on={filter === listener.id}
                onClick={() =>
                  setView({ filter: listener.id, dismissed: null })
                }
                className="max-w-full truncate"
              >
                {listener.name}
              </Chip>
            ))}
          </div>
        )}
        {matches.failed && (
          <LoadFailed
            text={t('listening_ideas_failed', 'Could not load your ideas.')}
            onRetry={() => void matches.reload()}
          />
        )}
        {matches.isLoading && matches.items.length === 0 && (
          <div className={listClassName} aria-busy="true">
            {[0, 1, 2].map((tile) => (
              <Skeleton key={tile} className="h-[150px] rounded-[24px]" />
            ))}
          </div>
        )}
        {empty && (
          <Notice {...noIdeasText(noIdeas(picked, !!view.dismissed))} />
        )}
        {shown.length > 0 && (
          <ul className={listClassName}>
            {shown.map((match, index) => (
              <MatchCard
                key={match.id}
                match={match}
                first={index === 0}
                onCopy={() => void copy(match.idea)}
                onUsed={() => void toggleUsed(match)}
                onDismiss={() => void dismiss(match)}
              />
            ))}
          </ul>
        )}
        {!all && shown.length > 0 && hasOthers && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className={`${pillOutlineClassName} inline-flex self-center h-[44px] px-[20px] text-[14px]`}
          >
            {t('listening_see_all', 'See all ideas')}
          </button>
        )}
        {all && matches.hasMore && (
          <button
            ref={more}
            type="button"
            disabled={matches.loadingMore}
            onClick={matches.loadMore}
            className={`${pillOutlineClassName} inline-flex self-center h-[40px] px-[20px] text-[14px]`}
          >
            {matches.loadingMore
              ? t('loading', 'Loading')
              : t('inspiration_load_more', 'Load more')}
          </button>
        )}
      </section>
      {matches.items.length > 0 && (
        <Folds>
          <Fold title={t('how_this_works', 'How this works')}>
            <div className={foldTextClassName}>
              <p>
                {t(
                  'listening_how',
                  'Once a day we look for new conversations about your questions on the web. AI writes an idea for each one that fits.'
                )}
              </p>
              <p>
                {t(
                  'listening_how_score',
                  'The number says how well the conversation fits what you want to hear about, out of 100. The newest day comes first, and the best fit of that day is on top.'
                )}
              </p>
            </div>
          </Fold>
        </Folds>
      )}
      {view.dismissed?.undoable && (
        <RemovedBar
          key={view.dismissed.id}
          lifted={false}
          onUndo={() => void undo(view.dismissed!.id)}
          onDismiss={hideUndo}
        />
      )}
    </div>
  );
};
