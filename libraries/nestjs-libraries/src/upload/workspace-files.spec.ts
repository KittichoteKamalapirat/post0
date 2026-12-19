import { relocateWorkspaceFiles } from './workspace-files';

jest.mock('./upload.factory', () => ({ UploadFactory: {} }));

const base = 'https://cdn.example/';
const source = base + 'orgs/old/';
const target = base + 'orgs/new/merged/old/';

function setup(path = source + 'a.jpg', status = 'ready') {
  const table = (row: unknown) => ({
    findMany: jest.fn().mockResolvedValue([row]),
    update: jest.fn(),
  });
  const tx = {
    media: table({
      id: 'm',
      name: 'orgs/old/a.jpg',
      path,
      thumbnail: source + 'thumb.jpg',
      status,
    }),
    integration: table({ id: 'i', picture: source + 'channel.png' }),
    inspiration: {
      // the guest saved three links, the account already saved one of them
      findMany: jest.fn(({ where }) =>
        Promise.resolve(
          where.organizationId === 'new'
            ? [{ url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' }]
            : [
                { id: 'n1', url: 'https://www.instagram.com/reel/bbbbbbbbbbb/', cover: source + 'cover.jpg' },
                { id: 'n2', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', cover: source + 'dup.jpg' },
                { id: 'n3', url: 'https://www.youtube.com/watch?v=ccccccccccc', cover: 'https://i.ytimg.com/vi/ccccccccccc/hqdefault.jpg' },
              ]
        )
      ),
      update: jest.fn(),
    },
    post: table({
      id: 'p',
      image: JSON.stringify([{ path }]),
      settings: JSON.stringify({
        cover: source + 'thumb.jpg',
        external: 'https://another.example/orgs/old/avatar.png',
      }),
    }),
  };
  const storage = {
    copyFile: jest.fn(),
    removeOrganizationFiles: jest.fn(),
    publicUrl: (key: string) => base + key,
  };
  return {
    tx,
    storage,
    run: () => relocateWorkspaceFiles(tx as any, 'old', 'new', storage as any),
  };
}

describe('guest workspace file relocation', () => {
  it('copies referenced assets only once and updates media and draft URLs before reassignment', async () => {
    const { tx, storage, run } = setup();
    await run();
    expect(storage.copyFile.mock.calls).toEqual(
      ['a.jpg', 'thumb.jpg', 'channel.png', 'cover.jpg'].map((name) => [
        'orgs/old/' + name,
        'orgs/new/merged/old/' + name,
      ])
    );
    expect(tx.media.update.mock.calls[0][0].data).toEqual({
      path: target + 'a.jpg',
      name: 'orgs/new/merged/old/a.jpg',
      thumbnail: target + 'thumb.jpg',
    });
    expect(tx.integration.update.mock.calls[0][0].data.picture).toBe(
      target + 'channel.png'
    );
    const data = tx.post.update.mock.calls[0][0].data;
    expect(JSON.parse(data.image)).toEqual([{ path: target + 'a.jpg' }]);
    expect(JSON.parse(data.settings)).toEqual({
      cover: target + 'thumb.jpg',
      external: 'https://another.example/orgs/old/avatar.png',
    });
    expect(storage.removeOrganizationFiles).not.toHaveBeenCalled();
  });
  it('moves the covers of the links the account has not saved, and leaves the others where they are', async () => {
    const { tx, run } = setup();
    await run();
    expect(tx.inspiration.update.mock.calls).toEqual([
      [{ where: { id: 'n1' }, data: { cover: target + 'cover.jpg' }, select: { id: true } }],
    ]);
  });
  it('aborts the transaction on copy failure without erasing originals', async () => {
    const { storage, run } = setup();
    storage.copyFile.mockRejectedValue(new Error('unavailable'));
    await expect(run()).rejects.toThrow('unavailable');
    expect(storage.removeOrganizationFiles).not.toHaveBeenCalled();
  });
  it('rejects traversal and unfinished uploads before copying', async () => {
    for (const { storage, run } of [
      setup(source + '../other/key'),
      setup(undefined, 'processing'),
    ]) {
      await expect(run()).rejects.toThrow();
      expect(storage.copyFile).not.toHaveBeenCalled();
    }
  });
});
