import dayjs from 'dayjs';
import { MakeVideoDto } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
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
  UploadFactory: { createStorage: () => ({}) },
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
  const start = jest.fn(async () => ({}));
  const write = jest.fn();

  const service = new VideoProjectService(
    {
      createProject: async (organizationId: string, data: any) => {
        const project = {
          id: `project-${projects.length + 1}`,
          organizationId,
          status: 'making',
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
      endProject: async (id: string, data: any) => {
        const project = projects.find(
          (p) => p.id === id && p.status === 'making'
        );
        return !!project && !!Object.assign(project, data);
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
        charges = charges.filter((c) => c.org !== org || c.id !== id);
      },
    } as any,
    { enabled: () => true, hasActivePro: async () => pro } as any,
    {
      getOwnMedia: async (org: string, id: string) =>
        org === 'org' && id === 'recording' ? recording : null,
    } as any,
    { writeAppVideoScript: write } as any,
    {} as any,
    { client: { getRawClient: () => ({ workflow: { start } }) } } as any
  );

  const left = async (org = 'org') => (await service.getProjects(org)).credits.left;
  const spend = (credits: number, at = new Date()) =>
    charges.push({ id: `spent-${charges.length}`, org: 'org', at, credits });

  return { service, projects, recording, start, write, left, spend };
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
});
