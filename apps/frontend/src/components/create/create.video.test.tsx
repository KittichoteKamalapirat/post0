import { useRef } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CreateVideo } from './create.video';
import type { VideoProject } from './create.types';

const api = vi.hoisted(() => ({
  request: vi.fn(),
  toast: vi.fn(),
  openModal: vi.fn(),
  addChannel: vi.fn(),
  channels: [] as { id: string }[],
  search: '',
  // uploads that wait, while a test holds them back
  held: null as null | (() => void)[],
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(api.search),
}));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values?: Record<string, any>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_match, name) =>
      String(values?.[name])
    ),
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: api.toast }),
}));
vi.mock('@post0/frontend/components/layout/new-modal', () => ({
  useModals: () => ({ openModal: api.openModal }),
}));
vi.mock('@post0/frontend/components/new-launch/add.edit.modal', () => ({
  AddEditModal: (): null => null,
}));
vi.mock('@post0/frontend/components/launches/add.provider.component', () => ({
  useAddProvider: () => api.addChannel,
}));
// a picked file is in the library at once
vi.mock('@post0/frontend/components/new-launch/composer.steps', () => ({
  uploadingLabel: (label: string) => label,
  useMediaUpload: (onUploaded: (media: any[]) => void) => {
    // like the real one, it never sees a later callback
    const first = useRef(onUploaded);
    return {
      uploading: false,
      progress: 0,
      add: ([file]: File[]) => {
        const arrive = () =>
          first.current([
            { id: `id-${file.name}`, path: '/x.mp4', originalName: file.name },
          ]);
        return api.held ? api.held.push(arrive) : arrive();
      },
    };
  },
}));

const script = {
  openings: ['Saved 200 recipes', 'Your reels are dinner', 'Stop screenshots'],
  lines: ['Saved 200 recipes', 'Paste a link', 'Get a recipe', 'Try it'],
  caption: 'Paste a link and cook.',
};

const topicOf = (hook: string) => ({
  lines: [hook, `${hook} list`],
  caption: `${hook} caption`,
  list: {
    rows: ['Best', 'Fine', 'Never'],
    things: Array.from({ length: 12 }, (_value, cell) => ({
      name: `${hook} ${cell}`,
      shows: `object ${cell}`,
      cell,
    })),
    ending: 'Try Piiman',
  },
});
const topics = ['Tools', 'Habits'].map(topicOf);

let projects: VideoProject[];
let left: number;
let made: any[];
let voices: number;
let refuse: { path: string; status: number; body: unknown } | null;

const reply = (body: unknown, status = 200) => {
  const sent = JSON.stringify(body);
  return Promise.resolve({
    ok: status < 400,
    status,
    json: async () => JSON.parse(sent),
  });
};

// A stand-in for the API with the same answers and the same charge
beforeEach(() => {
  projects = [];
  api.held = null;
  left = 300;
  made = [];
  voices = 0;
  refuse = null;
  api.search = '';
  api.toast.mockReset();
  api.openModal.mockReset();
  api.addChannel.mockReset();
  api.channels = [{ id: 'channel' }];
  api.request.mockReset();
  api.request.mockImplementation((path: string, options: RequestInit = {}) => {
    const post = options.method === 'POST';
    if (post && refuse?.path === path) {
      return reply(refuse.body, refuse.status);
    }
    if (path === '/integrations/list') {
      return reply({ integrations: api.channels });
    }
    if (path === '/posts/find-slot') {
      return reply({ date: '2026-12-27T02:00:00' });
    }
    if (path === '/video-projects/voice') {
      return reply({
        id: `voice-${++voices}`,
        path: '/v.wav',
        name: 'Voice.wav',
      });
    }
    if (path === '/video-projects/picture') {
      left -= 5;
      return reply({ id: 'drawn', path: '/drawn.png', name: 'AI picture.png' });
    }
    if (path === '/video-projects/sheet') {
      left -= 5;
      return reply({ id: 'sheet', path: '/sheet.png', name: 'AI picture.png' });
    }
    if (
      path === '/video-projects/script' &&
      JSON.parse(options.body as string).format === 'ranking'
    ) {
      return reply({ openings: [], ...topics[0], topics, topic: 0 });
    }
    if (path === '/video-projects/script') {
      return reply(
        JSON.parse(options.body as string).format === 'ai'
          ? { ...script, pictureIdea: 'A kitchen full of phones' }
          : script
      );
    }
    if (path === '/video-projects' && post) {
      const { recordingId, ...body } = JSON.parse(options.body as string);
      made.push({ recordingId, ...body });
      left -= 10;
      projects = [
        {
          ...body,
          id: `project-${made.length}`,
          status: 'making',
          error: null,
          mediaId: null,
          path: null,
          thumbnail: null,
          slides: [],
          createdAt: '2026-12-26T06:00:00.000Z',
          recording: recordingId
            ? { id: recordingId, path: '/x.mp4', name: 'app.mov' }
            : null,
          voice: body.voiceId
            ? { id: body.voiceId, path: '/v.wav', name: 'Voice.wav' }
            : null,
          pictures: (body.pictures || []).map((id: string) =>
            id ? { id, path: '/x.png', name: 'shot.png' } : null
          ),
        },
        ...projects,
      ];
      return reply({ id: projects[0].id });
    }
    if (path === '/video-projects') {
      return reply({
        credits: { left, limit: 300, monthly: true },
        cost: 10,
        pictureCost: 5,
        projects,
      });
    }
    const project = projects.find(({ id }) => path === `/video-projects/${id}`);
    if (project) {
      return reply(project);
    }
    throw new Error(`Unexpected request ${path}`);
  });
  // a new Chrome answers with a promise, which must not become an effect cleanup
  window.scrollTo = vi.fn(() => Promise.resolve()) as any;
  HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(cleanup);

const show = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <CreateVideo />
    </SWRConfig>
  );
const button = (name: string | RegExp) =>
  screen.getByRole<HTMLButtonElement>('button', { name });
const box = (name: string | RegExp) =>
  screen.getByRole<HTMLTextAreaElement>('textbox', { name });

const askForScript = async (format: RegExp = /Hook and app recording/) => {
  show();
  fireEvent.click(await screen.findByRole('button', { name: format }));
  fireEvent.change(await screen.findByLabelText('Your idea, in one sentence'), {
    target: { value: 'Turn a reel into a recipe' },
  });
  fireEvent.change(screen.getByLabelText('App recording file'), {
    target: { files: [new File(['x'], 'app.mov')] },
  });
  fireEvent.click(button('Write my script, free'));
};
const toEditor = async () => {
  await askForScript();
  await screen.findByText('Script');
};

const finish = (change: Partial<VideoProject> = {}) => {
  projects[0] = {
    ...projects[0],
    status: 'completed',
    mediaId: 'media',
    path: '/made.mp4',
    thumbnail: '/made.jpg',
    ...change,
  };
};

it('asks for an idea and a recording before it writes a script', async () => {
  show();
  await screen.findByText(/300 of 300 credits left this month/);
  expect(button('Write my script, free').disabled).toBe(true);

  fireEvent.change(box('Your idea, in one sentence'), {
    target: { value: 'Turn a reel into a recipe' },
  });
  expect(button('Write my script, free').disabled).toBe(true);
});

it('writes, edits and makes a video, and pays only for the video', async () => {
  await toEditor();
  expect(left).toBe(300);

  fireEvent.click(button('Your reels are dinner'));
  expect(box(/Opening line/).value).toBe('Your reels are dinner');
  fireEvent.change(box(/the start of your recording/), {
    target: { value: 'Paste any link 🍳' },
  });
  fireEvent.click(button('Yellow'));
  expect(left).toBe(300);

  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/290 of 300/);
  expect(made).toEqual([
    {
      format: 'hook',
      idea: 'Turn a reel into a recipe',
      openings: script.openings,
      lines: [
        'Your reels are dinner',
        'Paste any link ',
        'Get a recipe',
        'Try it',
      ],
      caption: 'Paste a link and cook.',
      captionStyle: 'yellow',
      recordingId: 'id-app.mov',
    },
  ]);
  expect(button('Making video').disabled).toBe(true);
  expect(box(/Ending/).disabled).toBe(true);
});

it('writes, makes and opens again the format that was picked', async () => {
  show();
  fireEvent.click(
    await screen.findByRole('button', { name: /Before and after/ })
  );
  expect(button(/Hook and app recording/).getAttribute('aria-pressed')).toBe(
    'false'
  );
  expect(button(/Before and after/).getAttribute('aria-pressed')).toBe('true');
  cleanup();

  await askForScript(/Before and after/);
  await screen.findByRole('heading', { name: 'Before and after' });
  const preview = screen.getByRole('img', { name: /Preview of scene 1/ });
  const opening = preview.style.background;
  expect(preview.querySelectorAll('svg')).toHaveLength(2);
  fireEvent.focus(box(/Ending/));
  expect(preview.style.background).not.toBe(opening);
  expect(preview.querySelectorAll('svg')).toHaveLength(0);
  expect(api.request).toHaveBeenCalledWith('/video-projects/script', {
    method: 'POST',
    body: JSON.stringify({
      format: 'compare',
      idea: 'Turn a reel into a recipe',
    }),
  });

  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/290 of 300/);
  expect(made[0].format).toBe('compare');
  finish();
  cleanup();
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Ready/ }));
  expect(
    screen.getByRole('heading', { name: 'Before and after' })
  ).toBeTruthy();
});

it('shows a question as the comment of a viewer, whatever the caption style', async () => {
  await askForScript(/Reply to a comment/);
  await screen.findByRole('heading', { name: 'Reply to a comment' });
  const words = () =>
    screen
      .getByRole('img', { name: /Preview of scene/ })
      .querySelector('span')!;
  const comment = words().className;
  fireEvent.click(button('Yellow'));
  expect(words().className).toBe(comment);
  fireEvent.focus(box(/start of your recording/));
  expect(words().className).not.toBe(comment);
});

it('numbers the steps of one feature', async () => {
  await askForScript(/One feature/);
  await screen.findByRole('heading', { name: 'One feature' });
  const step = () =>
    screen.getByRole('img', { name: /Preview of scene/ }).textContent;
  expect(step()).toBe('Saved 200 recipes');
  fireEvent.focus(box(/start of your recording/));
  expect(step()).toBe('Paste a link1');
  fireEvent.focus(box(/end of your recording/));
  expect(step()).toBe('Get a recipe2');
});

it('makes slides with a picture and hands all of them to the composer', async () => {
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Three tips/ }));
  fireEvent.change(box('Your idea, in one sentence'), {
    target: { value: 'Plan dinner' },
  });
  expect(screen.queryByLabelText('App recording file')).toBeNull();
  fireEvent.click(button('Write my script, free'));
  await screen.findByRole('heading', { name: 'Three tips' });
  expect(screen.queryByText('Voice')).toBeNull();

  fireEvent.change(screen.getByLabelText('Picture for slide 2'), {
    target: { files: [new File(['x'], 'shot.png')] },
  });
  expect(screen.getByRole('img', { name: /Slide 2/ })).toBeTruthy();
  fireEvent.click(button('Remove the picture of slide 2'));
  expect(screen.queryByText('shot.png')).toBeNull();
  fireEvent.change(screen.getByLabelText('Picture for slide 3'), {
    target: { files: [new File(['x'], 'shot.png')] },
  });

  fireEvent.click(button('Make slides, 10 credits'));
  await screen.findByText(/290 of 300/);
  expect(made[0]).toMatchObject({
    format: 'tips',
    pictures: ['', '', 'id-shot.png', ''],
  });
  const slides = [0, 1, 2, 3].map((index) => ({
    id: `slide-${index}`,
    path: `/slide-${index}.jpg`,
    name: '',
  }));
  finish({ mediaId: 'slide-0', path: '/slide-0.jpg', slides });

  await screen.findByText('Your slides are ready', {}, { timeout: 5000 });
  fireEvent.click(button('Previous slide'));
  expect(screen.getByRole('img').getAttribute('src')).toBe('/slide-1.jpg');
  fireEvent.click(button('Schedule'));
  await waitFor(() => expect(api.openModal).toHaveBeenCalledTimes(1));
  expect(
    api.openModal.mock.calls[0][0].children.props.onlyValues[0].image
  ).toEqual(slides.map(({ id, path }) => ({ id, path })));
}, 10000);

it('keeps an upload that arrives late out of a script it is not for', async () => {
  api.held = [];
  const writeTips = async () => {
    fireEvent.change(
      await screen.findByLabelText('Your idea, in one sentence'),
      {
        target: { value: 'Plan dinner' },
      }
    );
    fireEvent.click(button(/Three tips/));
    fireEvent.click(button('Write my script, free'));
    await screen.findByRole('heading', { name: 'Three tips' });
  };
  show();
  fireEvent.change(await screen.findByLabelText('App recording file'), {
    target: { files: [new File(['x'], 'app.mov')] },
  });
  await writeTips();
  act(() => api.held!.pop()!());
  fireEvent.click(button('Make slides, 10 credits'));
  await screen.findByText(/290 of 300/);
  finish({ mediaId: 'slide-0', path: '/slide-0.jpg' });
  await screen.findByText('Your slides are ready', {}, { timeout: 5000 });
  expect(button('Schedule')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Picture for slide 2'), {
    target: { files: [new File(['x'], 'shot.png')] },
  });
  fireEvent.click(button('Back'));
  await writeTips();
  act(() => api.held!.pop()!());
  expect(screen.queryByText('shot.png')).toBeNull();
}, 10000);

it('records a voice while the preview plays, and makes the video with it', async () => {
  const stopTrack = vi.fn();
  const microphone = vi.fn(
    async (): Promise<any> => ({ getTracks: () => [{ stop: stopTrack }] })
  );
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: microphone },
  });
  vi.stubGlobal(
    'MediaRecorder',
    class {
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: (event: any) => void;
      onstop: () => void;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable({ data: new Blob(['x']) });
        this.onstop();
      }
    }
  );
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      constructor(_channels: number, private length: number) {}
      decodeAudioData = async () => ({ duration: 0.01 });
      createBufferSource = () => ({ connect: vi.fn(), start: vi.fn() });
      startRendering = async () => ({
        getChannelData: () => new Float32Array(this.length),
      });
    }
  );
  Blob.prototype.arrayBuffer ||= async () => new ArrayBuffer(1);

  await toEditor();
  fireEvent.click(screen.getByLabelText('My own recording'));
  expect(button('Make video, 10 credits').disabled).toBe(true);
  screen.getByText('Record your voice first');

  microphone.mockRejectedValueOnce(new Error('Denied'));
  fireEvent.click(button('Record'));
  await waitFor(() => expect(api.toast).toHaveBeenCalledTimes(1));

  fireEvent.click(button('Record'));
  await screen.findByRole('button', { name: 'Stop preview' });
  expect(button('Make video, 10 credits').disabled).toBe(true);
  fireEvent.click(button('Stop recording'));
  await screen.findByText(/Your voice is added/);
  expect(stopTrack).toHaveBeenCalledTimes(1);
  const { body } = api.request.mock.calls.find(
    ([path]) => path === '/video-projects/voice'
  )![1];
  // 480 samples of 2 bytes after the 44 of the header
  expect((body.get('file') as File).size).toBe(44 + 960);

  // changing one's mind keeps the take
  fireEvent.click(screen.getByLabelText('No voice, captions only'));
  fireEvent.click(screen.getByLabelText('My own recording'));
  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/290 of 300/);
  expect(made[0].voiceId).toBe('voice-1');
  finish();
  await screen.findByText('Your video is ready', {}, { timeout: 5000 });
  fireEvent.click(screen.getByLabelText('No voice, captions only'));
  expect(button('Make again, 10 credits')).toBeTruthy();
}, 10000);

it('starts from the idea and the format in the link', async () => {
  api.search = `format=tips&idea=${encodeURIComponent('Dinner? '.repeat(80))}`;
  show();

  const idea = (await screen.findByLabelText(
    'Your idea, in one sentence'
  )) as HTMLTextAreaElement;
  expect(idea.value).toHaveLength(500);
  expect(button(/Three tips/).getAttribute('aria-pressed')).toBe('true');
  cleanup();

  api.search = 'format=nothing';
  show();
  await screen.findByLabelText('Your idea, in one sentence');
  expect(button(/Hook and app/).getAttribute('aria-pressed')).toBe('true');
});

it('writes the script at once when the link asks for it, one time', async () => {
  window.history.replaceState(null, '', '/create?write=1');
  api.search = 'format=tips&idea=kick%20serve&write=1';
  show();

  await waitFor(() => expect(window.location.search).toBe(''));
  const scripts = () =>
    api.request.mock.calls.filter(
      ([path]) => path === '/video-projects/script'
    );
  expect(scripts()).toHaveLength(1);
  expect(JSON.parse(String(scripts()[0][1]!.body))).toEqual({
    format: 'tips',
    idea: 'kick serve',
  });
  cleanup();

  // a video needs a recording first
  api.search = 'format=hook&idea=kick%20serve&write=1';
  show();
  await screen.findByLabelText('Your idea, in one sentence');
  expect(scripts()).toHaveLength(1);
});

it('hands a finished video and its caption to the composer', async () => {
  await toEditor();
  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/Making your video/);
  finish();

  await screen.findByText('Your video is ready', {}, { timeout: 5000 });
  fireEvent.click(button('Schedule'));

  await waitFor(() => expect(api.openModal).toHaveBeenCalledTimes(1));
  expect(api.openModal.mock.calls[0][0].children.props.onlyValues).toEqual([
    {
      content: 'Paste a link and cook.',
      image: [
        {
          id: 'media',
          path: '/made.mp4',
          thumbnail: '/made.jpg',
          thumbnailTimestamp: 2000,
        },
      ],
    },
  ]);
}, 10000);

it('asks to pay again only while the words differ from the made video', async () => {
  await toEditor();
  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/Making your video/);
  finish();
  cleanup();
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Ready/ }));
  expect(button('Schedule')).toBeTruthy();

  fireEvent.change(box(/Ending/), { target: { value: 'Cook tonight' } });
  expect(button('Make again, 10 credits').disabled).toBe(false);
  expect(screen.queryByRole('button', { name: 'Schedule' })).toBeNull();

  fireEvent.change(box(/Ending/), { target: { value: 'Try it' } });
  expect(button('Schedule')).toBeTruthy();
});

it('offers to make a video again after it was deleted from the library', async () => {
  await toEditor();
  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/Making your video/);
  finish({ mediaId: null, path: null, thumbnail: null });
  cleanup();
  show();

  fireEvent.click(await screen.findByRole('button', { name: /Video deleted/ }));

  expect(screen.queryByRole('button', { name: 'Schedule' })).toBeNull();
  expect(button('Make video, 10 credits').disabled).toBe(false);
});

it('stops the preview when a line gets the focus', async () => {
  await toEditor();
  fireEvent.click(button('Play preview'));
  expect(button('Stop preview')).toBeTruthy();

  fireEvent.focus(box(/Ending/));

  expect(button('Play preview')).toBeTruthy();
});

it('says why a video failed and lets the person try again', async () => {
  await toEditor();
  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/Making your video/);
  finish({ status: 'failed', path: null, error: 'Try another recording.' });
  cleanup();
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Not finished/ }));

  expect(screen.getByText('Try another recording.')).toBeTruthy();
  expect(button('Make video, 10 credits').disabled).toBe(false);
});

it('does not offer to make a video with an empty scene', async () => {
  await toEditor();
  fireEvent.change(box(/Ending/), { target: { value: ' ' } });

  expect(screen.getByText('Every scene needs a line')).toBeTruthy();
  expect(button('Make video, 10 credits').disabled).toBe(true);
});

it('does not offer to make a video with too few credits', async () => {
  left = 9;
  await toEditor();

  expect(screen.getByText('Not enough credits for this video')).toBeTruthy();
  expect(button('Make video, 10 credits').disabled).toBe(true);
});

it('shows a refusal from the server, and hides what is not for people', async () => {
  await toEditor();
  refuse = {
    path: '/video-projects',
    status: 429,
    body: { message: 'A video is already being made.' },
  };
  fireEvent.click(button('Make video, 10 credits'));
  await waitFor(() =>
    expect(api.toast).toHaveBeenLastCalledWith(
      'A video is already being made.',
      'warning'
    )
  );
  await waitFor(() =>
    expect(button('Make video, 10 credits').disabled).toBe(false)
  );

  refuse = { ...refuse, status: 500, body: { message: 'ECONNREFUSED' } };
  fireEvent.click(button('Make video, 10 credits'));
  await waitFor(() =>
    expect(api.toast).toHaveBeenLastCalledWith(
      'Could not make the video. Try again.',
      'warning'
    )
  );
});

it('keeps the idea when the script could not be written', async () => {
  refuse = { path: '/video-projects/script', status: 500, body: null };
  await askForScript();

  await waitFor(() => expect(api.toast).toHaveBeenCalled());
  expect(box('Your idea, in one sentence').value).toBe(
    'Turn a reel into a recipe'
  );
  expect(button('app.mov')).toBeTruthy();
});

it('makes the picture of an AI opening before the video', async () => {
  await askForScript(/AI opening/);
  const idea = await screen.findByLabelText<HTMLTextAreaElement>(
    'What the picture shows'
  );
  expect(idea.value).toBe('A kitchen full of phones');
  screen.getByText('Add a picture for the opening first');
  expect(button('Make video, 10 credits').disabled).toBe(true);

  fireEvent.change(idea, { target: { value: 'A fridge full of phones' } });
  fireEvent.click(button('Make AI picture, 5 credits'));
  expect(button('Make video, 10 credits').disabled).toBe(true);
  await screen.findByRole('button', { name: 'Make another, 5 credits' });
  await screen.findByText(/295 of 300 credits left/);
  expect(document.querySelector('[data-frame] img')).toHaveProperty(
    'src',
    expect.stringContaining('/drawn.png')
  );

  fireEvent.click(button('Make video, 10 credits'));
  await waitFor(() => expect(made).toHaveLength(1));
  expect(made[0]).toMatchObject({
    format: 'ai',
    pictures: ['drawn', '', '', ''],
    pictureIdea: 'A fridge full of phones',
  });

  // a new script keeps the picture that was paid for
  fireEvent.click(button('Back'));
  fireEvent.click(button('Write my script, free'));
  await screen.findByRole('button', { name: 'Make another, 5 credits' });
});

it('says why there is no AI picture and keeps the credits', async () => {
  await askForScript(/AI opening/);
  refuse = {
    path: '/video-projects/picture',
    status: 422,
    body: { message: 'Please adjust your prompt' },
  };
  fireEvent.click(
    await screen.findByRole('button', { name: 'Make AI picture, 5 credits' })
  );
  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'Please adjust your prompt',
      'warning'
    )
  );
  expect(button('Make AI picture, 5 credits').disabled).toBe(false);
  screen.getByText(/300 of 300 credits left/);
});

it('asks for a channel instead of opening an empty composer', async () => {
  api.channels = [];
  await toEditor();
  fireEvent.click(button('Make video, 10 credits'));
  await screen.findByText(/Making your video/);
  finish();
  fireEvent.click(
    await screen.findByRole('button', { name: 'Schedule' }, { timeout: 5000 })
  );
  await waitFor(() => expect(api.addChannel).toHaveBeenCalledTimes(1));
  expect(api.openModal).not.toHaveBeenCalled();
}, 10000);

it('makes one topic of a ranking and keeps the others for later', async () => {
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Tier list/ }));
  fireEvent.change(box('Your idea, in one sentence'), {
    target: { value: 'Plan dinner' },
  });
  fireEvent.click(button('Write my script, free'));
  await screen.findByRole('heading', { name: 'Tier list' });

  // a thing takes its picture along, a new name gets a new one
  fireEvent.click(button('Move Tools 0 down'));
  expect(box('Row 2, thing 1').value).toBe('Tools 0');
  expect(box('Row 1, thing 1').value).toBe('Tools 4');
  fireEvent.change(box('Row 3, thing 4'), { target: { value: 'Meal kits' } });
  fireEvent.click(button('Make 12 AI pictures, 5 credits'));
  await screen.findByRole('button', { name: /Make new ones/ });
  const asked = api.request.mock.calls.find(([path]) =>
    path.endsWith('/sheet')
  )![1];
  expect(JSON.parse(asked.body).things).toEqual([
    ...topics[0].list.things
      .slice(0, 11)
      .map(({ name, shows }) => `${name}: ${shows}`),
    'Meal kits: object 11',
  ]);

  // the edits and the pictures wait while another topic is open
  fireEvent.click(button(/Habits/));
  expect(box('Row 1, thing 1').value).toBe('Habits 0');
  expect(button(/Make 12 AI pictures/)).toBeTruthy();
  fireEvent.click(button(/Tools/));
  expect(box('Row 2, thing 1').value).toBe('Tools 0');
  expect(button(/Make new ones/)).toBeTruthy();

  fireEvent.click(button('Make slides, 10 credits'));
  await screen.findByText(/285 of 300/);
  expect(made[0]).toMatchObject({
    format: 'ranking',
    lines: topics[0].lines,
    pictures: ['sheet', ''],
    topic: 0,
  });
  expect(made[0].topics[0].list).toEqual(made[0].list);
  expect(made[0].topics[0].pictures).toEqual(['sheet', '']);
  expect(made[0].topics[1]).toEqual(topics[1]);
  finish({
    mediaId: 'slide-0',
    path: '/slide-0.jpg',
    slides: [0, 1].map((i) => ({
      id: `slide-${i}`,
      path: `/s${i}.jpg`,
      name: '',
    })),
  });
  await screen.findByText('Your slides are ready', {}, { timeout: 5000 });

  // the next topic is a new post, and the made one is not paid for again
  fireEvent.click(button(/Habits/));
  expect(button('Make slides, 10 credits')).toBeTruthy();
  fireEvent.click(button(/Tools/));
  expect(button('Schedule')).toBeTruthy();

  // pictures of the next topic are found again from the first post
  fireEvent.click(button(/Habits/));
  fireEvent.click(button('Make 12 AI pictures, 5 credits'));
  await screen.findByRole('button', { name: /Make new ones/ });
  fireEvent.click(button('Make slides, 10 credits'));
  await screen.findByText(/270 of 300/);
  fireEvent.click(button('Back'));
  fireEvent.click(await screen.findByRole('button', { name: /Tools.*Ready/ }));
  fireEvent.click(button(/Habits/));
  expect(button(/Make new ones/)).toBeTruthy();
}, 10000);

it('needs every word of a ranking but the last line', async () => {
  show();
  fireEvent.click(await screen.findByRole('button', { name: /Tier list/ }));
  fireEvent.change(box('Your idea, in one sentence'), {
    target: { value: 'Plan dinner' },
  });
  fireEvent.click(button('Write my script, free'));
  await screen.findByRole('heading', { name: 'Tier list' });

  fireEvent.change(box(/Your line under the list/), { target: { value: '' } });
  expect(button(/Make slides/).disabled).toBe(false);
  fireEvent.change(box('Row 1, thing 2'), { target: { value: ' ' } });
  expect(button(/Make slides/).disabled).toBe(true);
  expect(button(/Make 12/).disabled).toBe(true);
  // nobody would find the empty one from another topic
  expect(button(/Habits/).disabled).toBe(true);
});
