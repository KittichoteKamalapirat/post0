import { Readable } from 'stream';
import { uploadStreamToStorage } from './custom.upload.validation';

// ftyp box of an iPhone export: QuickTime brand, then the start of moov
const quickTimeHeader = Buffer.concat([
  Buffer.from([0, 0, 0, 0x14]),
  Buffer.from('ftypqt  '),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('qt  '),
  Buffer.from([0, 0, 0, 0x08]),
  Buffer.from('wide'),
  Buffer.alloc(4096),
]);

const fakeStorage = () => {
  const calls: { mimetype: string; ext: string; bytes: number }[] = [];
  return {
    calls,
    storage: {
      uploadStream: async (body: Readable, mimetype: string, ext: string) => {
        let bytes = 0;
        for await (const chunk of body) bytes += chunk.length;
        calls.push({ mimetype, ext, bytes });
        return { filename: `a.${ext}`, path: `https://media/a.${ext}`, mimetype };
      },
    } as any,
  };
};

describe('uploadStreamToStorage', () => {
  it('takes a QuickTime-brand video in as mp4', async () => {
    const { storage, calls } = fakeStorage();
    const uploaded = await uploadStreamToStorage(
      storage,
      Readable.toWeb(Readable.from([quickTimeHeader])) as any
    );
    expect(uploaded.ext).toEqual('mp4');
    expect(calls).toEqual([
      { mimetype: 'video/mp4', ext: 'mp4', bytes: quickTimeHeader.length },
    ]);
  });

  it('still refuses files that are not media', async () => {
    const { storage } = fakeStorage();
    await expect(
      uploadStreamToStorage(
        storage,
        Readable.toWeb(Readable.from([Buffer.from('not a video at all')])) as any
      )
    ).rejects.toThrow('Unsupported file type.');
  });
});
