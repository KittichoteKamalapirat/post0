import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useScheduleVideo } from './use.schedule.video';
import type { VideoProject } from './create.types';

const compose = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({ useOpenComposer: () => compose })
);

// the button calls it as `void schedule(project)`: a throw would break out of
// the click handler
it('rejects, rather than throws, for a project it cannot read', async () => {
  const schedule = renderHook(() => useScheduleVideo()).result.current;
  let result: Promise<void> | undefined;

  expect(() => {
    result = schedule({ caption: 'Hi' } as VideoProject);
  }).not.toThrow();
  await expect(result).rejects.toThrow(TypeError);
  expect(compose).not.toHaveBeenCalled();
});
