import React, { useRef } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FormProvider, useForm } from 'react-hook-form';
import { SWRConfig } from 'swr';
import { PinterestBoard } from './pinterest.board';

const { fetchMock, context } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  context: { integration: { id: 'channel-1' } },
}));

vi.mock('@gitroom/helpers/utils/custom.fetch', () => ({
  useFetch: () => fetchMock,
}));
vi.mock(
  '@gitroom/frontend/components/launches/helpers/use.integration',
  () => ({
    useIntegration: () => context,
  })
);
vi.mock('@gitroom/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

const existing = { id: '1', name: 'Existing board' };
const created = { id: '2', name: 'New recipes' };
const createCalls = () =>
  fetchMock.mock.calls.filter(
    ([, options]) => JSON.parse(options.body).name === 'createBoard'
  );
const reply = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

const Composer = () => {
  const form = useForm({ defaultValues: { board: '1' } });
  const cache = useRef(new Map());
  const { name, onChange } = form.register('board');
  return (
    <SWRConfig
      value={{
        provider: () => cache.current,
        dedupingInterval: 0,
        shouldRetryOnError: false,
      }}
    >
      <FormProvider {...form}>
        <form onSubmit={(event) => event.preventDefault()}>
          <PinterestBoard name={name} onChange={onChange} />
          <output data-testid="selected-board">{form.watch('board')}</output>
        </form>
      </FormProvider>
    </SWRConfig>
  );
};

const openDialog = async () => {
  await screen.findByRole('option', { name: 'Existing board' });
  fireEvent.change(screen.getByRole('combobox', { name: 'Select board' }), {
    target: { value: '__new_pinterest_board__' },
  });
  return screen.getByRole('dialog', { name: 'New board…' });
};

beforeEach(() => {
  vi.stubGlobal('React', React);
  context.integration = { id: 'channel-1' };
  fetchMock.mockReset();
  fetchMock.mockImplementation((_url, options) =>
    reply(JSON.parse(options.body).name === 'boards' ? [existing] : created)
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Pinterest board creation', () => {
  it('creates and selects the confirmed board without putting the action value in the form', async () => {
    render(<Composer />);
    const dialog = await openDialog();
    expect(screen.getByTestId('selected-board').textContent).toBe('1');
    expect(createCalls()).toHaveLength(0);
    expect(
      screen.getByText('This board will be public on Pinterest.')
    ).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Board name' }), {
      target: { value: '  New recipes  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.getByTestId('selected-board').textContent).toBe('2')
    );
    expect(JSON.parse(createCalls()[0][1].body)).toEqual({
      id: 'channel-1',
      name: 'createBoard',
      data: { name: 'New recipes' },
    });
    expect(screen.getByRole('option', { name: 'New recipes' })).toBeTruthy();
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('2');
    expect(dialog.hasAttribute('open')).toBe(false);
  });

  it('cancels without a write or changing the selected board, including Enter on Cancel', async () => {
    render(<Composer />);
    const dialog = await openDialog();
    fireEvent.change(screen.getByRole('textbox', { name: 'Board name' }), {
      target: { value: 'Draft board' },
    });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.keyDown(cancel, { key: 'Enter' });
    expect(createCalls()).toHaveLength(0);
    fireEvent.click(cancel);
    expect(createCalls()).toHaveLength(0);
    expect(screen.getByTestId('selected-board').textContent).toBe('1');
    expect(dialog.hasAttribute('open')).toBe(false);
  });

  it('requires a nonblank name before sending any create request', async () => {
    render(<Composer />);
    await openDialog();
    fireEvent.change(screen.getByRole('textbox', { name: 'Board name' }), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('alert').textContent).toContain(
      'Enter a board name.'
    );
    expect(createCalls()).toHaveLength(0);
    expect(screen.getByTestId('selected-board').textContent).toBe('1');
  });

  it('allows a first board when the account has no boards', async () => {
    fetchMock.mockImplementation((_url, options) =>
      reply(JSON.parse(options.body).name === 'boards' ? [] : created)
    );
    render(<Composer />);
    await waitFor(() =>
      expect(screen.queryByText('Loading boards…')).toBeNull()
    );
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: '__new_pinterest_board__' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Board name' }), {
      target: { value: 'New recipes' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await screen.findByRole('option', { name: 'New recipes' });
    expect(screen.getByTestId('selected-board').textContent).toBe('2');
  });

  it.each([
    false,
    { message: 'raw upstream detail', id: 'not-an-id', name: 'Bad board' },
    { error: 'create-failed' },
  ])(
    'keeps the draft and selection when creation fails with %j',
    async (failure) => {
      fetchMock.mockImplementation((_url, options) =>
        reply(JSON.parse(options.body).name === 'boards' ? [existing] : failure)
      );
      render(<Composer />);
      const dialog = await openDialog();
      fireEvent.change(screen.getByRole('textbox', { name: 'Board name' }), {
        target: { value: 'New recipes' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
      await screen.findByText(
        'Could not create the board. Refresh your boards before trying again.'
      );
      expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(
        'New recipes'
      );
      expect(screen.getByTestId('selected-board').textContent).toBe('1');
      expect(dialog.hasAttribute('open')).toBe(true);
      expect(screen.queryByText('raw upstream detail')).toBeNull();
      expect(screen.queryByRole('option', { name: 'Bad board' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Refresh boards' }));
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.filter(
            ([, options]) => JSON.parse(options.body).name === 'boards'
          )
        ).toHaveLength(2)
      );
      expect(createCalls()).toHaveLength(1);
      expect(dialog.hasAttribute('open')).toBe(false);
    }
  );

  it('shows an authored permissions message for authorization failure', async () => {
    fetchMock.mockImplementation((_url, options) =>
      reply(
        JSON.parse(options.body).name === 'boards'
          ? [existing]
          : { error: 'authorization' }
      )
    );
    render(<Composer />);
    await openDialog();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Recipes' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await screen.findByText(
      'Reconnect your Pinterest channel to grant permission to create boards.'
    );
    expect(screen.getByTestId('selected-board').textContent).toBe('1');
  });

  it('blocks duplicate submits, Escape, backdrop and Cancel while creation is pending', async () => {
    let finish: (value: Response) => void = () => {};
    fetchMock.mockImplementation((_url, options) =>
      JSON.parse(options.body).name === 'boards'
        ? reply([existing])
        : new Promise<Response>((resolve) => {
            finish = resolve;
          })
    );
    render(<Composer />);
    const dialog = await openDialog();
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'New recipes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    fireEvent.click(dialog);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(createCalls()).toHaveLength(1);
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect((input as HTMLInputElement).disabled).toBe(true);
    await act(async () =>
      finish(new Response(JSON.stringify(created), { status: 200 }))
    );
    await waitFor(() =>
      expect(screen.getByTestId('selected-board').textContent).toBe('2')
    );
  });

  it('closes its dialog on channel change and ignores the previous channel completion', async () => {
    let finish: (value: Response) => void = () => {};
    fetchMock.mockImplementation((_url, options) =>
      JSON.parse(options.body).name === 'boards'
        ? reply([existing])
        : new Promise<Response>((resolve) => {
            finish = resolve;
          })
    );
    const { rerender } = render(<Composer />);
    const dialog = await openDialog();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Old channel board' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    context.integration = { id: 'channel-2' };
    rerender(<Composer />);
    expect(dialog.hasAttribute('open')).toBe(false);
    await act(async () =>
      finish(new Response(JSON.stringify(created), { status: 200 }))
    );
    await screen.findByRole('option', { name: 'Existing board' });
    expect(screen.queryByRole('option', { name: 'New recipes' })).toBeNull();
    expect(screen.getByTestId('selected-board').textContent).toBe('1');
    expect(JSON.parse(createCalls()[0][1].body).id).toBe('channel-1');
  });
});
