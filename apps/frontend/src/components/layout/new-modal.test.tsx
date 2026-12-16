import dayjs from 'dayjs';
import { AddEditModal } from '../new-launch/add.edit.modal';
import { useLaunchStore } from '../new-launch/store';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ModalManagerInner, useModals } from './new-modal';
import { TimeTable } from '../launches/time.table';
import type { Integrations } from '../launches/calendar.context';

vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => vi.fn(),
}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: async () => true,
}));
vi.mock('@post0/react/form/select', () => ({ Select: (): null => null }));
vi.mock('@post0/react/form/button', () => ({
  Button: ({ children, onClick }: React.ComponentProps<'button'>) => (
    <button onClick={onClick}>{children}</button>
  ),
}));

vi.mock('@post0/react/toaster/toaster', () => ({ useToaster: () => ({}) }));
vi.mock('@copilotkit/react-ui', () => ({ CopilotPopup: (): null => null }));
vi.mock('./top.menu', () => ({ useCalendarLabel: () => 'Calendar' }));
vi.mock('../settings/shortlink-preference.component', () => ({
  useShortlinkPreference: () => ({}),
}));
vi.mock('../new-launch/dummy.code.component', () => ({}));
vi.mock('../new-launch/post.start', () => ({}));
vi.mock('../new-launch/providers/show.all.providers', () => ({
  Providers: [],
  ShowAllProviders: (): null => null,
}));
vi.mock('../new-launch/providers/high.order.provider', () => ({
  platformName: () => 'Instagram',
  getProviderSettingsMeta: () => ({}),
}));
vi.mock('../new-launch/composer.rail', () => ({
  usePreflight: (): [] => [],
  ActionStatus: (): null => null,
  ComposerRail: (): null => null,
}));
vi.mock('../new-launch/composer.steps', () => ({
  MediaStep: (): null => null,
  PostToStep: (): null => null,
  ChannelsStep: (): null => null,
  WhenStep: (): null => null,
  CaptionStep: () => {
    const content = useLaunchStore((state) => state.global[0].content);
    return (
      <input
        value={content}
        onChange={(event) =>
          useLaunchStore.getState().setGlobalValueText(0, event.target.value)
        }
      />
    );
  },
}));

const channel = { id: 'ig', identifier: 'instagram' } as Integrations;

function Example({ slots = false, edit = false }) {
  const { openModal } = useModals();
  return (
    <>
      <ModalManagerInner />
      <button
        onClick={() =>
          openModal({
            removeLayout: !slots,
            children: slots ? (
              <TimeTable
                integration={{ time: [] } as unknown as Integrations}
                mutate={vi.fn()}
              />
            ) : (
              <AddEditModal
                date={dayjs()}
                integrations={[channel]}
                allIntegrations={[channel]}
                addEditSets={vi.fn()}
                set={
                  edit
                    ? {
                        posts: [
                          {
                            integration: channel,
                            value: [{ content: 'saved' }],
                            settings: {},
                          },
                        ],
                      }
                    : undefined
                }
                reopenModal={vi.fn()}
                mutate={vi.fn()}
              />
            ),
          })
        }
      >
        Open
      </button>
    </>
  );
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));
const escape = () =>
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });

afterEach(cleanup);

it('checks the new set for edits on both Back and Escape', async () => {
  render(<Example />);
  click('Open');
  click('Back');
  expect(screen.queryByRole('textbox')).toBeNull();
  click('Open');
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'work' } });
  escape();
  click('Keep editing');
  expect(screen.getByDisplayValue('work')).toBe(input);
  fireEvent.change(input, { target: { value: '' } });
  escape();
  expect(screen.queryByRole('textbox')).toBeNull();
  click('Open');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'work' } });
  click('Back');
  click('Discard');
  await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
});

it('warns on close and browser unload only while time slots differ', async () => {
  const unload = () =>
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  render(<Example slots />);
  click('Open');
  expect(unload()).toBe(true);
  click('Close');
  expect(screen.queryByText('Add')).toBeNull();
  click('Open');
  click('Add');
  expect(unload()).toBe(false);
  click('Close');
  click('Keep editing');
  click('Delete time slot');
  await waitFor(() => expect(unload()).toBe(true));
  escape();
  expect(screen.queryByText('Add')).toBeNull();
});

it('closes an existing set with its initial caption and channel without asking', () => {
  render(<Example edit />);
  click('Open');
  expect(screen.getByDisplayValue('<p>saved</p>')).toBeTruthy();
  click('Back');
  expect(screen.queryByRole('textbox')).toBeNull();
});
