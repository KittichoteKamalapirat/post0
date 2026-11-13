'use client';

import { FC, useCallback, useEffect, useId, useRef, useState } from 'react';
import useSWR from 'swr';
import { useCustomProviderFunction } from '@gitroom/frontend/components/launches/helpers/use.custom.provider.function';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { Select } from '@gitroom/react/form/select';
import { Input } from '@gitroom/react/form/input';
import { Button } from '@gitroom/react/form/button';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

interface BoardOption {
  id: string;
  name: string;
}

interface BoardFieldProps {
  name: string;
  onChange: (event: { target: { value: string; name: string } }) => void;
}

type CreateError = 'required' | 'authorization' | 'create-failed';

type CreateDialogState =
  | { status: 'closed' }
  | { status: 'editing'; name: string; error?: CreateError }
  | { status: 'creating'; name: string };

const NEW_BOARD = '__new_pinterest_board__';

const isBoardOption = (value: unknown): value is BoardOption =>
  typeof value === 'object' &&
  value !== null &&
  'id' in value &&
  typeof value.id === 'string' &&
  /^\d+$/.test(value.id) &&
  'name' in value &&
  typeof value.name === 'string' &&
  !!value.name.trim();

const usePinterestBoards = (integrationId: string) => {
  const { get } = useCustomProviderFunction();
  const load = useCallback(async () => {
    const boards = await get('boards');
    if (!Array.isArray(boards) || !boards.every(isBoardOption)) {
      throw new Error('Could not load Pinterest boards');
    }
    return boards;
  }, [get]);
  return useSWR<BoardOption[]>(['pinterest-boards', integrationId], load, {
    revalidateOnFocus: false,
    // The field has its own Retry button; don't keep calling Pinterest in the
    // background while the board list keeps failing (e.g. a revoked token).
    shouldRetryOnError: false,
  });
};

const PinterestBoardField: FC<BoardFieldProps & { integrationId: string }> = ({
  name,
  onChange,
  integrationId,
}) => {
  const t = useT();
  const { getValues } = useSettings();
  const { get } = useCustomProviderFunction();
  const {
    data: boards,
    error: loadError,
    isLoading,
    mutate,
  } = usePinterestBoards(integrationId);
  const [selected, setSelected] = useState<string>(() => getValues(name) || '');
  const [dialog, setDialog] = useState<CreateDialogState>({ status: 'closed' });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const creating = useRef(false);
  const mounted = useRef(false);
  const titleId = useId();
  const inputId = useId();
  const errorId = useId();
  const pending = dialog.status === 'creating';
  const dialogName = dialog.status === 'closed' ? '' : dialog.name;
  const createErrorMessages: Record<CreateError, string> = {
    required: t('pinterest_board_name_required', 'Enter a board name.'),
    authorization: t(
      'pinterest_board_authorization',
      'Reconnect your Pinterest channel to grant permission to create boards.'
    ),
    'create-failed': t(
      'pinterest_board_create_failed',
      'Could not create the board. Refresh your boards before trying again.'
    ),
  };

  useEffect(() => {
    mounted.current = true;
    const element = dialogRef.current;
    return () => {
      mounted.current = false;
      element?.close();
    };
  }, []);

  useEffect(() => {
    if (dialog.status === 'closed') dialogRef.current?.close();
    else if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, [dialog.status]);

  const selectBoard = (id: string) => {
    setSelected(id);
    onChange({ target: { value: id, name } });
  };

  const closeDialog = () => {
    if (!creating.current) setDialog({ status: 'closed' });
  };

  const addBoard = async () => {
    if (creating.current || dialog.status !== 'editing') return;
    const boardName = dialog.name.trim();
    if (!boardName) {
      setDialog({
        status: 'editing',
        name: dialog.name,
        error: 'required',
      });
      return;
    }
    creating.current = true;
    setDialog({ status: 'creating', name: dialog.name });
    try {
      const result = await get('createBoard', { name: boardName });
      if (!mounted.current) return;
      if (!isBoardOption(result)) {
        setDialog({
          status: 'editing',
          name: dialog.name,
          error:
            result?.error === 'authorization'
              ? 'authorization'
              : 'create-failed',
        });
        return;
      }
      await mutate(
        (current) => [
          ...(current || []).filter((board) => board.id !== result.id),
          result,
        ],
        { revalidate: false }
      );
      if (!mounted.current) return;
      selectBoard(result.id);
      setDialog({ status: 'closed' });
    } catch {
      if (mounted.current) {
        setDialog({
          status: 'editing',
          name: dialog.name,
          error: 'create-failed',
        });
      }
    } finally {
      creating.current = false;
    }
  };

  return (
    <>
      <Select
        name={name}
        label="Select board"
        aria-label={t('pinterest_select_board', 'Select board')}
        value={selected}
        disabled={pending}
        onChange={(event) => {
          if (event.target.value === NEW_BOARD) {
            setDialog({ status: 'editing', name: '' });
          } else {
            selectBoard(event.target.value);
          }
        }}
      >
        <option value="">{t('select_1', '--Select--')}</option>
        {(boards || []).map((board) => (
          <option key={board.id} value={board.id}>
            {board.name}
          </option>
        ))}
        <option value={NEW_BOARD}>
          {t('pinterest_new_board', 'New board…')}
        </option>
      </Select>
      {isLoading && (
        <p role="status" className="text-[12px] text-newTableText">
          {t('pinterest_boards_loading', 'Loading boards…')}
        </p>
      )}
      {loadError && (
        <div className="text-[12px] text-red-400" role="alert">
          {t('pinterest_boards_load_failed', 'Could not load your boards.')}
          <button
            type="button"
            className="ms-[8px] underline"
            onClick={() => void mutate()}
          >
            {t('retry', 'Retry')}
          </button>
        </div>
      )}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[440px] max-w-[calc(100vw-32px)] rounded-[24px] bg-newBgColorInner p-[32px] text-newTextColor backdrop:bg-popup"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            closeDialog();
          }
        }}
      >
        <div
          className="flex flex-col gap-[20px]"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id={titleId} className="text-[24px] font-semibold">
            {t('pinterest_new_board', 'New board…')}
          </h2>
          <p className="text-[14px] text-newTableText">
            {t(
              'pinterest_public_board',
              'This board will be public on Pinterest.'
            )}
          </p>
          <Input
            id={inputId}
            name="pinterest-board-name"
            label="Board name"
            translationKey="pinterest_board_name"
            disableForm
            removeError
            autoFocus
            value={dialogName}
            disabled={pending}
            aria-label={t('pinterest_board_name', 'Board name')}
            aria-invalid={dialog.status === 'editing' && !!dialog.error}
            aria-describedby={
              dialog.status === 'editing' && dialog.error ? errorId : undefined
            }
            onChange={(event) =>
              setDialog({ status: 'editing', name: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                void addBoard();
              }
            }}
          />
          {dialog.status === 'editing' && dialog.error && (
            <div id={errorId} role="alert" className="text-[14px] text-red-400">
              {createErrorMessages[dialog.error]}
              {dialog.error === 'create-failed' && (
                <button
                  type="button"
                  className="block mt-[8px] underline"
                  onClick={() => {
                    void mutate();
                    closeDialog();
                  }}
                >
                  {t('pinterest_refresh_boards', 'Refresh boards')}
                </button>
              )}
            </div>
          )}
          <div className="flex justify-end gap-[12px]">
            <Button secondary disabled={pending} onClick={closeDialog}>
              {t('cancel', 'Cancel')}
            </Button>
            <Button
              disabled={pending}
              loading={pending}
              onClick={() => void addBoard()}
            >
              {t('add', 'Add')}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
};

export const PinterestBoard: FC<BoardFieldProps> = (props) => {
  const { integration } = useIntegration();
  if (!integration) return null;
  return (
    <PinterestBoardField
      key={integration.id}
      integrationId={integration.id}
      {...props}
    />
  );
};
