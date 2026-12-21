import { Readable } from 'stream';
import { uploadStreamToStorage } from './custom.upload.validation';

// file-type is ESM-only and stubbed under jest, so the spec sets what the
// sniffer reports. Real detection of an iPhone export (ftyp "qt  ") gives
// { ext: 'mov', mime: 'video/quicktime' }
let mockSniffed: { mime: string; ext: string } | undefined;
jest.mock('file-type', () => ({
  fileTypeStream: async (stream: any) =>
    Object.assign(stream, { fileType: mockSniffed }),
}));

const body = Buffer.alloc(4096, 1);

const fakeStorage = () => {
  const calls: { mimetype: string; ext: string; bytes: number }[] = [];
  return {
    calls,
    storage: {
      uploadStream: async (stream: Readable, mimetype: string, ext: string) => {
        let bytes = 0;
        for await (const chunk of stream) bytes += chunk.length;
        calls.push({ mimetype, ext, bytes });
        return { filename: `a.${ext}`, path: `https://media/a.${ext}`, mimetype };
      },
    } as any,
  };
};

const webStream = () => Readable.toWeb(Readable.from([body])) as any;

describe('uploadStreamToStorage', () => {
  it('takes a QuickTime-brand video in as mp4', async () => {
    mockSniffed = { mime: 'video/quicktime', ext: 'mov' };
    const { storage, calls } = fakeStorage();
    const uploaded = await uploadStreamToStorage(storage, webStream());
    expect(uploaded.ext).toEqual('mp4');
    expect(calls).toEqual([
      { mimetype: 'video/mp4', ext: 'mp4', bytes: body.length },
    ]);
  });

  it('still refuses files that are not media', async () => {
    mockSniffed = undefined;
    const { storage, calls } = fakeStorage();
    await expect(uploadStreamToStorage(storage, webStream())).rejects.toThrow(
      'Unsupported file type.'
    );
    expect(calls).toEqual([]);
  });
});
