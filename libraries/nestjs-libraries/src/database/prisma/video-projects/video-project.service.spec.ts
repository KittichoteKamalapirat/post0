import dayjs from 'dayjs';
import { MakeVideoDto } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import { VideoProjectRepository } from './video-project.repository';
import { VideoProjectService } from './video-project.service';

const mockRedis = new Map<string, any>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async (key: string) => {
      mockRedis.set(key, (mockRedis.get(key) || 0) + 1);
      return mockRedis.get(key);
    },
    expire: async () => 1,
    set: async (key: string, value: string) => {
      if (mockRedis.has(key)) {
        return null;
      }
      mockRedis.set(key, value);
      return 'OK';
    },
    del: async (key: string) => mockRedis.delete(key),
  },
}));
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: {
    createStorage: () => ({
      uploadSimple: async () => 'https://files.example.com/drawn.png',
      uploadStream: async (stream: any, _type: string, extension: string) => {
        stream.on('error', () => undefined).destroy();
        return {
          filename: `made.${extension}`,
          path: `https://files.example.com/made.${extension}`,
        };
      },
    }),
  },
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock('@post0/nestjs-libraries/database/prisma/media/media.service', () => ({
  MediaService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service',
  () => ({ SubscriptionService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/post0/post0-access.service',
  () => ({ Post0AccessService: class {} })
);

const body: MakeVideoDto = {
  format: 'hook',
  idea: 'Turn a reel into a recipe',
  openings: ['One'],
  lines: ['One', 'Paste a link', 'Get a recipe', 'Try it'],
  caption: 'Paste a link and cook.',
  captionStyle: 'box',
  recordingId: 'recording',
};

const status = (code: number) => ({ status: code });

// Keeps projects and charges in memory, like the two tables do
const setup = ({ pro = true } = {}) => {
  const projects: any[] = [];
  let charges: { id: string; org: string; at: Date; credits: number }[] = [];
  const recording: any = {
    id: 'recording',
    path: 'https://files.example.com/app.mov',
    name: 'app.mov',
    status: 'ready',
  };
  const library = new Map<string, any>([['recording', recording]]);
  const start = jest.fn(async () => ({}));
  const render = jest.fn(async () => ({
    video: '/nowhere/video.mp4',
    thumbnail: '/nowhere/cover.jpg',
  }));
  const renderSlides = jest.fn(async ({ lines }: { lines: string[] }) =>
    lines.map((_line, index) => `/nowhere/slide${index}.jpg`)
  );
  const saveMediaInformation = jest.fn(async (): Promise<void> => undefined);
  let saved = 0;
  const saveFile = jest.fn(async (_org: string, name: string, path: string) => {
    const media = { id: `media-${++saved}`, name, path };
    library.set(media.id, media);
    return media;
  });
  const write = jest.fn();
  const draw = jest.fn(async (_prompt: string) => 'cGljdHVyZQ==');
  const writeLists = jest.fn();
  const tidySheet = jest.fn(async (picture: Buffer) => picture);

  const change = (id: string, data: any) => {
    const project = projects.find((p) => p.id === id && p.status === 'making');
    return !!project && !!Object.assign(project, data);
  };
  // reading the recording is not part of these tests
  jest
    .spyOn(VideoProjectService.prototype as any, 'download')
    .mockResolvedValue(undefined);

  const service = new VideoProjectService(
    {
      createProject: async (organizationId: string, data: any) => {
        const project = {
          id: `project-${projects.length + 1}`,
          organizationId,
          status: 'making',
          slides: [],
          createdAt: new Date(),
          ...data,
        };
        projects.unshift(project);
        return { id: project.id };
      },
      getProjects: async (org: string) =>
        projects.filter((p) => p.organizationId === org),
      getProject: async (org: string, id: string) =>
        projects.find((p) => p.organizationId === org && p.id === id) || null,
      getProjectById: async (id: string) =>
        projects.find((p) => p.id === id) || null,
      getMakingProjects: async (org: string) =>
        projects.filter(
          (p) => p.organizationId === org && p.status === 'making'
        ),
      setVideo: async (id: string, data: any) => change(id, data),
      completeProject: async (id: string) =>
        change(id, { status: 'completed' }),
      failProject: async (id: string, error: string) => {
        const failed = change(id, { status: 'failed', error });
        if (failed) {
          charges = charges.filter((c) => c.id !== id);
        }
        return failed;
      },
    } as any,
    {
      usedCredits: async (org: string, from: dayjs.Dayjs) =>
        charges
          .filter((c) => c.org === org && !from.isAfter(c.at))
          .reduce((all, c) => all + c.credits, 0),
      chargeCredits: async (
        id: string,
        org: string,
        _type: string,
        credits: number
      ) => {
        charges.push({ id, org, at: new Date(), credits });
      },
      refundCredits: async (org: string, id: string) => {
        charges = charges.filter((c) => c.id !== id || c.org !== org);
      },
    } as any,
    { enabled: () => true, hasActivePro: async () => pro } as any,
    {
      getOwnMedia: async (org: string, id: string) =>
        (org === 'org' && library.get(id)) || null,
      saveFile,
      saveMediaInformation,
      deleteMedia: async (_org: string, id: string) => library.delete(id),
    } as any,
    {
      writeAppVideoScript: write,
      writeTierLists: writeLists,
      generateImage: draw,
    } as any,
    { render, renderSlides, tidySheet } as any,
    { client: { getRawClient: () => ({ workflow: { start } }) } } as any
  );

  const left = async (org = 'org') => (await service.getProjects(org)).credits.left;
  const spend = (credits: number, at = new Date()) =>
    charges.push({ id: `spent-${charges.length}`, org: 'org', at, credits });

  return {
    service,
    projects,
    recording,
    library,
    start,
    write,
    draw,
    writeLists,
    tidySheet,
    render,
    renderSlides,
    saveFile,
    saveMediaInformation,
    left,
    spend,
  };
};

describe('VideoProjectService', () => {
  beforeEach(() => {
    mockRedis.clear();
    process.env.POST0_CREATE_ENABLED = 'true';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    delete process.env.POST0_CREATE_ENABLED;
    jest.restoreAllMocks();
  });

  it('does not exist while the beta switch is off', async () => {
    delete process.env.POST0_CREATE_ENABLED;
    const { service, start, write } = setup();

    await expect(service.getProjects('org')).rejects.toMatchObject(status(404));
    await expect(service.getProject('org', 'x')).rejects.toMatchObject(status(404));
    await expect(
      service.writeScript('org', { format: 'hook', idea: 'An idea' })
    ).rejects.toMatchObject(status(404));
    await expect(service.makeVideo('org', body)).rejects.toMatchObject(status(404));
    expect(write).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });

  describe('credits', () => {
    it('takes 10 for a video and starts making it', async () => {
      const { service, start, left } = setup();
      expect(await left()).toBe(300);

      const { id } = await service.makeVideo('org', body);

      expect(await left()).toBe(290);
      expect(start).toHaveBeenCalledWith(
        'makeVideoWorkflow',
        expect.objectContaining({ args: [{ projectId: id }] })
      );
      expect(await service.getProject('org', id)).toMatchObject({
        status: 'making',
        lines: body.lines,
        recording: { id: 'recording', name: 'app.mov' },
      });
    });

    it('gives Pro a new amount every month and a free workspace only one', async () => {
      const lastMonth = dayjs().subtract(1, 'month').toDate();
      const pro = setup();
      pro.spend(300, lastMonth);
      const free = setup({ pro: false });
      free.spend(30, lastMonth);

      expect(await pro.left()).toBe(300);
      expect(await free.left()).toBe(0);
      await expect(free.service.makeVideo('org', body)).rejects.toMatchObject(
        status(409)
      );
      expect(free.start).not.toHaveBeenCalled();
    });

    it('makes a video with exactly enough and refuses with one less', async () => {
      const enough = setup();
      enough.spend(290);
      await enough.service.makeVideo('org', body);
      expect(await enough.left()).toBe(0);

      mockRedis.clear();
      const short = setup();
      short.spend(291);
      await expect(short.service.makeVideo('org', body)).rejects.toMatchObject(
        status(409)
      );
      expect(await short.left()).toBe(9);
    });

    it('charges once when the button is pressed twice', async () => {
      const { service, left } = setup();

      const results = await Promise.allSettled([
        service.makeVideo('org', body),
        service.makeVideo('org', body),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(await left()).toBe(290);
      await expect(service.makeVideo('org', body)).rejects.toMatchObject(
        status(429)
      );
    });

    it('gives them back once when a video fails, however often it is told', async () => {
      const { service, left } = setup();
      const { id } = await service.makeVideo('org', body);

      await service.failVideo(id, 'ffmpeg exited with /tmp/secret');
      await service.failVideo(id, 'ffmpeg exited with /tmp/secret');

      expect(await left()).toBe(300);
      const project = await service.getProject('org', id);
      expect(project.status).toBe('failed');
      expect(project.error).not.toContain('ffmpeg');
    });

    it('shows the reason when it was written for the customer', async () => {
      const { service } = setup();
      const { id } = await service.makeVideo('org', body);

      await service.failVideo(id, 'Try another recording.', true);

      expect((await service.getProject('org', id)).error).toBe(
        'Try another recording.'
      );
    });

    it('gives them back when the video could not be started', async () => {
      const { service, start, left, projects } = setup();
      start.mockRejectedValue(new Error('no worker'));

      await expect(service.makeVideo('org', body)).rejects.toMatchObject(
        status(503)
      );

      expect(await left()).toBe(300);
      expect(projects[0].status).toBe('failed');
    });

    it('closes a video that never finished, gives them back and allows a new one', async () => {
      const { service, left, projects } = setup();
      await service.makeVideo('org', body);
      projects[0].createdAt = dayjs().subtract(41, 'minute').toDate();

      await service.makeVideo('org', body);

      expect(projects.map((p) => p.status)).toEqual(['making', 'failed']);
      expect(await left()).toBe(290);
    });
  });

  describe('making', () => {
    const video = {
      status: 'completed',
      mediaId: 'media-1',
      path: 'https://files.example.com/made.mp4',
      thumbnail: 'https://files.example.com/made.jpg',
    };

    it('saves the video in the library and ends the project', async () => {
      const { service, saveMediaInformation, left } = setup();
      const { id } = await service.makeVideo('org', body);

      await service.renderVideo(id);

      expect(await service.getProject('org', id)).toMatchObject(video);
      expect(saveMediaInformation).toHaveBeenCalledWith(
        'org',
        expect.objectContaining({ id: 'media-1', thumbnailTimestamp: 2000 })
      );
      expect(await left()).toBe(290);
    });

    it('finishes a saved video on the second attempt instead of making another', async () => {
      const { service, saveMediaInformation, render, library } = setup();
      const { id } = await service.makeVideo('org', body);
      saveMediaInformation.mockRejectedValueOnce(new Error('database away'));

      await expect(service.renderVideo(id)).rejects.toThrow('database away');
      await service.renderVideo(id);

      expect(render).toHaveBeenCalledTimes(1);
      expect([...library.keys()]).toEqual(['recording', 'media-1']);
      expect(await service.getProject('org', id)).toMatchObject(video);
    });

    it('keeps no video that arrives after the credits went back', async () => {
      const { service, render, library, left } = setup();
      const { id } = await service.makeVideo('org', body);
      render.mockImplementationOnce(async () => {
        await service.failVideo(id, 'too slow');
        return { video: '/nowhere/video.mp4', thumbnail: '/nowhere/cover.jpg' };
      });

      await service.renderVideo(id);

      expect([...library.keys()]).toEqual(['recording']);
      expect((await service.getProject('org', id)).status).toBe('failed');
      expect(await left()).toBe(300);
    });

    it('keeps no saved video when the project fails after it', async () => {
      const { service, saveMediaInformation, library } = setup();
      const { id } = await service.makeVideo('org', body);
      saveMediaInformation.mockRejectedValue(new Error('database away'));
      await expect(service.renderVideo(id)).rejects.toThrow();

      await service.failVideo(id, 'database away');

      expect([...library.keys()]).toEqual(['recording']);
      expect(await service.getProject('org', id)).toMatchObject({
        status: 'failed',
        path: null,
      });
    });

    it('has nothing to post once the video is deleted from the library', async () => {
      const { service, library } = setup();
      const { id } = await service.makeVideo('org', body);
      await service.renderVideo(id);

      library.delete('media-1');

      expect(await service.getProject('org', id)).toMatchObject({
        status: 'completed',
        mediaId: null,
        path: null,
        thumbnail: null,
      });
    });
  });

  it('gives the credits back in the same step that fails the project', async () => {
    let count = 1;
    const tx = {
      videoProject: { updateMany: jest.fn(async () => ({ count })) },
      credits: { deleteMany: jest.fn(async () => ({ count: 1 })) },
    };
    const repository = new VideoProjectRepository(
      {} as any,
      { model: { $transaction: (step: any) => step(tx) } } as any
    );

    expect(await repository.failProject('project', 'Reason')).toBe(true);
    expect(tx.credits.deleteMany).toHaveBeenCalledWith({
      where: { id: 'project' },
    });

    count = 0;
    expect(await repository.failProject('project', 'Reason')).toBe(false);
    expect(tx.credits.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('only takes a ready video from the own library', async () => {
    const { service, recording, left } = setup();

    await expect(service.makeVideo('other', body)).rejects.toMatchObject(
      status(400)
    );
    recording.status = 'processing';
    await expect(service.makeVideo('org', body)).rejects.toMatchObject(
      status(409)
    );
    recording.status = 'ready';
    recording.path = 'https://files.example.com/photo.png';
    await expect(service.makeVideo('org', body)).rejects.toMatchObject(
      status(400)
    );
    expect(await left()).toBe(300);
  });

  it('writes and draws the format that was picked', async () => {
    const { service, write, render } = setup();
    write.mockResolvedValue({
      openings: ['Before: screenshots'],
      first: 'Now: paste a link',
      second: 'Get a recipe',
      ending: 'Try it',
      caption: '',
    });

    await service.writeScript('org', { format: 'compare', idea: 'An idea' });
    const { id } = await service.makeVideo('org', { ...body, format: 'compare' });
    await service.renderVideo(id);

    expect(write).toHaveBeenCalledWith('compare', 'An idea');
    expect(render).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'compare' })
    );
  });

  it('puts the voice of the person over the video', async () => {
    const { service, library, render, renderSlides } = setup();
    const wav = Buffer.from('RIFF0000WAVEfmt ');
    const { id: voiceId } = await service.saveVoice('org', wav);
    const { id } = await service.makeVideo('org', { ...body, voiceId });
    await service.renderVideo(id);

    expect((render.mock.calls as any)[0][0].voice).toMatch(/voice$/);
    expect(await service.getProject('org', id)).toMatchObject({
      voice: { id: voiceId },
    });
    expect(renderSlides).not.toHaveBeenCalled();

    await expect(
      service.saveVoice('org', Buffer.from('<html>'))
    ).rejects.toMatchObject(status(400));
    await expect(service.saveVoice('org')).rejects.toMatchObject(status(400));
    // a voice of another workspace, and a file that is no voice
    library.delete(voiceId);
    for (const wrong of [voiceId, 'recording']) {
      await expect(
        service.makeVideo('org', { ...body, voiceId: wrong })
      ).rejects.toMatchObject(status(400));
    }
  });

  describe('a picture for the opening', () => {
    const idea = 'A kitchen full of phones';

    it('costs 5 credits and opens the video', async () => {
      const { service, draw, render, left } = setup();

      const picture = await service.makePicture('org', { idea });
      expect(await left()).toBe(295);
      expect(draw).toHaveBeenCalledWith(
        expect.stringContaining(idea),
        true,
        expect.any(Number)
      );
      const { id } = await service.makeVideo('org', {
        ...body,
        format: 'ai',
        pictures: [picture.id, 'recording'],
        pictureIdea: idea,
      });
      await service.renderVideo(id);

      expect(await left()).toBe(285);
      expect((render.mock.calls as any)[0][0].picture).toMatch(/picture$/);
      expect(await service.getProject('org', id)).toMatchObject({
        pictures: [{ id: picture.id }],
        pictureIdea: idea,
      });
    });

    it('gives the credits back when there is no picture', async () => {
      const { service, draw, left } = setup();
      draw.mockRejectedValue(new Error('rejected by the safety system'));

      await expect(service.makePicture('org', { idea })).rejects.toMatchObject(
        status(422)
      );

      expect(await left()).toBe(300);
    });

    it('is not made without the credits for it', async () => {
      const { service, draw, spend, left } = setup();
      spend(291);

      const results = await Promise.allSettled([
        service.makePicture('org', { idea }),
        service.makePicture('org', { idea }),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      await expect(service.makePicture('org', { idea })).rejects.toMatchObject(
        status(409)
      );
      expect(draw).toHaveBeenCalledTimes(1);
      expect(await left()).toBe(4);
    });

    it('is needed for the video, and any other format goes without', async () => {
      const { service, render, left } = setup();
      for (const pictures of [undefined, [], ['recording']]) {
        await expect(
          service.makeVideo('org', { ...body, format: 'ai', pictures })
        ).rejects.toMatchObject(status(400));
      }
      expect(await left()).toBe(300);

      const { id } = await service.makeVideo('org', body);
      await service.renderVideo(id);
      expect((render.mock.calls as any)[0][0].picture).toBeUndefined();
    });
  });

  describe('slides', () => {
    const slides: MakeVideoDto = {
      ...body,
      format: 'tips',
      recordingId: undefined,
      pictures: ['', 'shot'],
    };
    const shot = { id: 'shot', path: 'https://files.example.com/shot.png' };

    it('saves one picture for each line and needs no recording', async () => {
      const { service, library, render, renderSlides, left } = setup();
      library.set('shot', shot);

      const { id } = await service.makeVideo('org', slides);
      await service.renderVideo(id);

      expect(render).not.toHaveBeenCalled();
      const { pictures } = renderSlides.mock.calls[0][0] as any;
      expect(pictures.map((p: string) => !!p)).toEqual([
        false,
        true,
        false,
        false,
      ]);
      const project = await service.getProject('org', id);
      expect(project).toMatchObject({
        status: 'completed',
        recording: null,
        pictures: [null, { id: 'shot' }],
      });
      expect(project.slides).toHaveLength(4);
      expect(new Set(project.slides.map((p) => p!.id)).size).toBe(4);
      expect(project.mediaId).toBe(project.slides[0]!.id);
      expect(await left()).toBe(290);

      library.delete(project.slides[2]!.id);
      expect(await service.getProject('org', id)).toMatchObject({
        path: null,
        slides: [],
      });
    });

    it('takes only pictures from the own library', async () => {
      const { service, library, left } = setup();
      await expect(service.makeVideo('org', slides)).rejects.toMatchObject(
        status(400)
      );
      library.set('shot', { ...shot, path: 'https://files.example.com/a.mp4' });
      await expect(service.makeVideo('org', slides)).rejects.toMatchObject(
        status(400)
      );
      expect(await left()).toBe(300);
    });

    it('takes every slide away when they were made too late', async () => {
      const { service, library, renderSlides } = setup();
      library.set('shot', shot);
      const { id } = await service.makeVideo('org', slides);
      renderSlides.mockImplementationOnce(async () => {
        await service.failVideo(id, 'Closed');
        return ['/nowhere/0.jpg', '/nowhere/1.jpg'];
      });

      await service.renderVideo(id);

      expect([...library.keys()]).toEqual(['recording', 'shot']);
    });

    it('leaves nothing behind when saving fails halfway, then makes all four', async () => {
      const { service, library, saveFile, left } = setup();
      library.set('shot', shot);
      const { id } = await service.makeVideo('org', slides);
      saveFile.mockImplementationOnce(saveFile.getMockImplementation()!);
      saveFile.mockRejectedValueOnce(new Error('No database'));

      await expect(service.renderVideo(id)).rejects.toThrow('No database');
      expect([...library.keys()]).toEqual(['recording', 'shot']);

      await service.renderVideo(id);
      expect((await service.getProject('org', id)).slides).toHaveLength(4);
      expect(library.size).toBe(6);
      expect(await left()).toBe(290);
    });

    it('finishes saved slides on the second attempt, and deletes all of them when it fails', async () => {
      const { service, library, renderSlides, saveMediaInformation } = setup();
      library.set('shot', shot);
      const { id } = await service.makeVideo('org', slides);
      saveMediaInformation.mockRejectedValue(new Error('No database'));

      await expect(service.renderVideo(id)).rejects.toThrow('No database');
      await expect(service.renderVideo(id)).rejects.toThrow('No database');
      expect(renderSlides).toHaveBeenCalledTimes(1);
      expect(library.size).toBe(6);

      await service.failVideo(id, 'Gave up');
      expect([...library.keys()]).toEqual(['recording', 'shot']);
    });
  });

  it('hides a project from other workspaces', async () => {
    const { service } = setup();
    const { id } = await service.makeVideo('org', body);

    await expect(service.getProject('other', id)).rejects.toMatchObject(
      status(404)
    );
    expect((await service.getProjects('other')).projects).toEqual([]);
  });

  describe('script', () => {
    const script = {
      openings: ['Saved 200 recipes 🍳', 'Two', 'Three', 'Four'],
      first: 'Paste a link',
      second: 'Get a recipe',
      ending: 'b'.repeat(200),
      caption: 'Paste a link and cook.',
    };
    const ask = { format: 'hook' as const, idea: 'Turn a reel into a recipe' };

    it('returns three openings and four lines that fit on the screen', async () => {
      const { service, write } = setup();
      write.mockResolvedValue(script);

      expect(await service.writeScript('org', ask)).toEqual({
        openings: ['Saved 200 recipes', 'Two', 'Three'],
        lines: [
          'Saved 200 recipes',
          'Paste a link',
          'Get a recipe',
          'b'.repeat(90),
        ],
        caption: 'Paste a link and cook.',
      });
    });

    it('fails instead of returning a script with a hole in it', async () => {
      const { service, write } = setup();
      write.mockResolvedValue({ ...script, second: '' });

      await expect(service.writeScript('org', ask)).rejects.toMatchObject(
        status(500)
      );
    });

    it('stops after 50 scripts a day for one workspace', async () => {
      const { service, write } = setup();
      write.mockResolvedValue(script);
      for (let i = 0; i < 50; i++) {
        await service.writeScript('org', ask);
      }

      await expect(service.writeScript('org', ask)).rejects.toMatchObject(
        status(429)
      );
      await service.writeScript('other', ask);
      expect(write).toHaveBeenCalledTimes(51);
    });
  });

  describe('a ranking', () => {
    const row = (name: string) => ({
      name,
      things: [1, 2, 3, 4].map((n) => ({
        name: `${name} ${n} 🍳`,
        shows: `object ${name} ${n}`,
      })),
    });
    const topic = {
      hook: 'Dinner, ranked',
      title: 'Dinner habits',
      best: row('Best'),
      middle: row('Fine'),
      worst: row('Never'),
      caption: 'Which one would you move?',
    };
    const things = Array.from({ length: 12 }, (_value, i) => `object ${i}`);

    it('gives topics to choose from and leaves out a broken one', async () => {
      const { service, writeLists } = setup();
      writeLists.mockResolvedValue({
        ending: 'Tidyroom plans dinner',
        topics: [
          { ...topic, best: { name: 'Best', things: [] } },
          topic,
          // the AI leaves a comma at the end now and then
          { ...topic, hook: 'Be honest, ' },
        ],
      });

      const script: any = await service.writeScript('org', {
        format: 'ranking',
        idea: 'Dinner',
      });

      expect(script).toMatchObject({
        openings: [],
        lines: ['Dinner, ranked', 'Dinner habits'],
        topic: 0,
      });
      expect(script.topics.map((p: any) => p.lines[0])).toEqual([
        'Dinner, ranked',
        'Be honest',
      ]);
      expect(script.topics.map((p: any) => p.list.ending)).toEqual([
        'Tidyroom plans dinner',
        'Tidyroom plans dinner',
      ]);
      expect(script.list.rows).toEqual(['Best', 'Fine', 'Never']);
      expect(script.list.things).toHaveLength(12);
      expect(script.list.things[4]).toEqual({
        name: 'Fine 1',
        shows: 'object Fine 1',
        cell: 4,
      });

      writeLists.mockResolvedValue({ topics: [] });
      await expect(
        service.writeScript('org', { format: 'ranking', idea: 'Dinner' })
      ).rejects.toBeDefined();
    });

    it('draws everything in the list for the price of one picture', async () => {
      const { service, draw, left } = setup();

      await service.makeSheet('org', { things });

      expect(draw).toHaveBeenCalledTimes(1);
      expect(draw.mock.calls[0][0]).toContain('12. object 11');
      expect(await left()).toBe(295);
    });

    it('gives the credits back when something is missing in the picture', async () => {
      const { service, tidySheet, saveFile, left } = setup();
      tidySheet.mockRejectedValue(new Error('Nothing was drawn for thing 8'));

      await expect(service.makeSheet('org', { things })).rejects.toBeDefined();

      expect(saveFile).not.toHaveBeenCalled();
      expect(await left()).toBe(300);
    });

    it('makes two slides of the picked topic and keeps the others', async () => {
      const { service, library, renderSlides } = setup();
      library.set('sheet', { id: 'sheet', path: '/sheet.png', name: 'sheet' });
      const list = {
        rows: ['Best', 'Fine', 'Never'],
        things: things.map((name, cell) => ({ name, shows: name, cell })),
        ending: '',
      };
      const picked = {
        lines: ['Dinner, ranked', 'Dinner habits'],
        caption: 'Which one?',
        list,
      };

      const { id } = await service.makeVideo('org', {
        ...body,
        format: 'ranking',
        recordingId: undefined,
        openings: [],
        ...picked,
        pictures: ['sheet', ''],
        topics: [{ ...picked, pictures: ['sheet', ''] }, picked],
        topic: 0,
      });
      await service.renderVideo(id);

      expect(renderSlides).toHaveBeenCalledWith(
        expect.objectContaining({ list, lines: picked.lines })
      );
      const project: any = await service.getProject('org', id);
      expect(project).toMatchObject({ status: 'completed', list, topic: 0 });
      expect(project.slides).toHaveLength(2);
      expect(project.topics[0].pictures[0]).toMatchObject({ id: 'sheet' });
      expect(project.topics[1].pictures).toEqual([]);
    });
  });
});
