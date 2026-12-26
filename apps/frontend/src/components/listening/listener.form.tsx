'use client';

import { FC, FormEvent, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  useFormClose,
  useModals,
} from '@post0/frontend/components/layout/new-modal';
import {
  CloseGlyph,
  fieldTextareaClassName,
  ModalActions,
  pillOutlineClassName,
  pillPrimaryClassName,
  RoundButton,
  Switch,
} from '@post0/frontend/components/design/primitives';
import { LISTENER_LIMITS } from '@post0/nestjs-libraries/dtos/listeners/listener.dto';
import {
  draftProblem,
  Listener,
  ListenerDraft,
  Outcome,
  toBody,
  toDraft,
} from '@post0/frontend/components/listening/listening.types';
import { useRefusalText } from '@post0/frontend/components/listening/use.listeners';

const labelClassName = 'text-[13px] leading-[1.3] font-[600] text-post0-ink';
const hintClassName = 'text-[12.5px] leading-[1.4] text-post0-muted';
const inputClassName =
  'w-full min-w-0 h-[44px] px-[12px] rounded-[8px] bg-white border border-post0-line text-[14px] text-post0-ink placeholder:text-post0-placeholder outline-none focus:border-post0-ink';

export const ListenerForm: FC<{
  listener?: Listener;
  save: (draft: ListenerDraft) => Promise<Outcome<Listener>>;
}> = ({ listener, save }) => {
  const t = useT();
  const modals = useModals();
  const refusalText = useRefusalText();
  const [draft, setDraft] = useState(() => toDraft(listener));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty =
    JSON.stringify(toBody(draft)) !== JSON.stringify(toBody(toDraft(listener)));
  const requestClose = useFormClose(modals.closeCurrent, dirty, saving);
  const panel = useRef<HTMLFormElement>(null);

  // Keyboard focus moves into the dialog and comes back to what opened it
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, []);

  const change = (patch: Partial<ListenerDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) {
      return;
    }
    const body = toBody(draft);
    const problem = draftProblem(body);
    if (problem) {
      setError(
        {
          name: t('listening_need_name', 'Give it a name.'),
          description: t(
            'listening_need_description',
            'Say a bit more about who you want to hear from.'
          ),
          questions: t('listening_need_question', 'Add at least one question.'),
        }[problem]
      );
      return;
    }
    setSaving(true);
    setError(null);
    const outcome = await save(body);
    setSaving(false);
    if (outcome.kind === 'refused') {
      setError(refusalText(outcome));
      return;
    }
    modals.closeCurrent();
  };

  return (
    <form
      ref={panel}
      tabIndex={-1}
      aria-label={
        listener
          ? t('listening_edit', 'Edit listener')
          : t('listening_new', 'New listener')
      }
      onSubmit={(event) => void submit(event)}
      noValidate
      className="outline-none flex flex-col gap-[18px] text-post0-ink"
    >
      <label className="flex flex-col gap-[8px]">
        <span className={labelClassName}>{t('listening_name', 'Name')}</span>
        <input
          value={draft.name}
          maxLength={LISTENER_LIMITS.name}
          autoComplete="off"
          onChange={(event) => change({ name: event.target.value })}
          placeholder={t('listening_name_placeholder', 'Home cooks')}
          className={inputClassName}
        />
      </label>
      <label className="flex flex-col gap-[8px]">
        <span className={labelClassName}>
          {t('listening_description', 'Who do you want to hear from?')}
        </span>
        <textarea
          value={draft.description}
          rows={3}
          maxLength={LISTENER_LIMITS.description}
          onChange={(event) => change({ description: event.target.value })}
          placeholder={t(
            'listening_description_placeholder',
            'People stuck on what to cook on weeknights, or looking for a way to plan meals.'
          )}
          className={clsx(
            fieldTextareaClassName,
            '!min-h-[96px] w-full resize-y leading-[1.45] placeholder:text-post0-placeholder focus:border-post0-ink'
          )}
        />
      </label>
      <fieldset className="min-w-0 flex flex-col gap-[8px]">
        <legend className={labelClassName}>
          {t('listening_questions', 'What do they ask?')}
        </legend>
        <p className={clsx(hintClassName, 'mt-[4px]')}>
          {t(
            'listening_questions_note',
            'Write it the way they would. Up to {{count}}.',
            { count: LISTENER_LIMITS.questions }
          )}
        </p>
        {draft.questions.map((question, index) => (
          <div key={index} className="flex items-center gap-[8px]">
            <input
              value={question}
              maxLength={LISTENER_LIMITS.question}
              autoComplete="off"
              aria-label={t('listening_question', 'Question {{number}}', {
                number: index + 1,
              })}
              onChange={(event) =>
                change({
                  questions: draft.questions.map((current, at) =>
                    at === index ? event.target.value : current
                  ),
                })
              }
              placeholder={
                index === 0
                  ? t(
                      'listening_question_placeholder',
                      'how do I plan meals for a week'
                    )
                  : undefined
              }
              className={inputClassName}
            />
            {draft.questions.length > 1 && (
              <RoundButton
                label={t(
                  'listening_remove_question',
                  'Remove question {{number}}',
                  { number: index + 1 }
                )}
                onClick={() =>
                  change({
                    questions: draft.questions.filter((_, at) => at !== index),
                  })
                }
              >
                <CloseGlyph />
              </RoundButton>
            )}
          </div>
        ))}
        {draft.questions.length < LISTENER_LIMITS.questions && (
          <button
            type="button"
            onClick={() => change({ questions: [...draft.questions, ''] })}
            className={`${pillOutlineClassName} inline-flex self-start h-[34px] mobile:h-[40px] px-[14px] text-[13px]`}
          >
            {t('listening_add_question', 'Add a question')}
          </button>
        )}
      </fieldset>
      <div className="flex items-center justify-between gap-[12px]">
        <span className="text-[14px] font-[500]">
          {t('listening_daily', 'Check once a day')}
        </span>
        <Switch
          on={draft.active}
          label={t('listening_daily', 'Check once a day')}
          onChange={() => change({ active: !draft.active })}
        />
      </div>
      {!!error && (
        <p role="alert" className="text-[13px] leading-[1.4] text-post0-accent">
          {error}
        </p>
      )}
      <ModalActions>
        <button
          type="button"
          onClick={() => void requestClose()}
          className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
        >
          {t('cancel', 'Cancel')}
        </button>
        <button
          type="submit"
          disabled={saving}
          className={`${pillPrimaryClassName} inline-flex h-[44px] px-[24px] text-[14px]`}
        >
          {saving ? t('loading', 'Loading') : t('save', 'Save')}
        </button>
      </ModalActions>
    </form>
  );
};
