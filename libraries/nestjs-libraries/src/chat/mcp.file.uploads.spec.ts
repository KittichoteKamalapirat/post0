import { Readable } from 'stream';
import { McpFileUploadService } from './mcp.file.uploads';
import { runWithContext } from './async.storage';

// the jest stub of file-type sniffs nothing, the type check needs a real sniff
jest.mock('file-type', () => ({
  fileTypeFromBuffer: async (body: Buffer) =>
    body.subarray(1, 4).toString() === 'PNG'
      ? { mime: 'image/png', ext: 'png' }
      : undefined,
}));

const FILES = 'io.modelcontextprotocol/files';

const callContext = (
  declared: Record<string, unknown> | undefined,
  requestState?: string
) => ({
  mcpReq: {
    envelope: {
      'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      'io.modelcontextprotocol/clientCapabilities': declared
        ? { extensions: { [FILES]: declared } }
        : {},
    },
    requestState: () => requestState,
  },
});

const asOrg = <T>(id: string, fn: () => Promise<T>) =>
  runWithContext({ requestId: 't', auth: { id } }, fn);

// a sealed value starts with a random character, which can already be an x
const changed = (sealed: string) =>
  `${sealed[0] === 'x' ? 'y' : 'x'}${sealed.slice(1)}`;

describe('McpFileUploadService', () => {
  // a real 1x1 PNG, so the type check sees PNG bytes
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
    'base64'
  );
  const createUploadUrl = jest.fn(async () => ({
    uploadUrl: 'https://storage.example.com/put?sig=1',
    fileUrl: 'https://media.example.com/orgs/org1/a.png',
    method: 'PUT',
    headers: {},
    expiresAt: '',
  }));
  const service = new McpFileUploadService({ createUploadUrl } as any);
  const params = {
    name: 'uploadPost0Files',
    arguments: {
      files: [
        {
          id: 'file-1',
          name: 'a.png',
          mimeType: 'image/png',
          size: png.length,
        },
      ],
    },
  };
  const realFetch = global.fetch;

  beforeAll(() => {
    process.env.JWT_SECRET = 'mcp-files-test-secret';
    process.env.NEXT_PUBLIC_BACKEND_URL = 'https://post0.example/api';
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  const firstCall = () =>
    asOrg('org1', () => service.handle(params, callContext({ upload: {} })));

  it('answers the first call with an upload target and a sealed requestState', async () => {
    const result = await firstCall();

    expect(result.resultType).toBe('input_required');
    expect(typeof result.requestState).toBe('string');
    expect(result.requestState).not.toContain('org1');
    const [target] = result._meta[FILES].uploads;
    expect(target).toMatchObject({
      fileId: 'file-1',
      headers: { 'Content-Type': 'application/octet-stream' },
      credentials: 'omit',
    });
    // our own host, never the storage provider's shared one
    expect(target.url).toMatch(
      /^https:\/\/post0\.example\/api\/mcp-files\/upload\/[\w-]+$/
    );
    expect(target.url).not.toContain('storage.example.com');
  });

  it('streams a file sent to the upload link into the presigned storage url', async () => {
    const { _meta } = await firstCall();
    const token = _meta[FILES].uploads[0].url.split('/').pop();
    const put = jest.fn(async () => new Response(null, { status: 200 }));
    global.fetch = put as any;

    await service.relayUpload(token, png.length, Readable.from([png]));

    expect(put).toHaveBeenCalledWith(
      'https://storage.example.com/put?sig=1',
      expect.objectContaining({
        method: 'PUT',
        headers: {
          'Content-Type': 'image/png',
          'Content-Length': String(png.length),
        },
      })
    );
  });

  it('refuses an upload link that was changed or a body of another size', async () => {
    const { _meta } = await firstCall();
    const token = _meta[FILES].uploads[0].url.split('/').pop();
    global.fetch = jest.fn() as any;

    await expect(
      service.relayUpload(
        changed(token),
        png.length,
        Readable.from([png])
      )
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      service.relayUpload(token, png.length + 1, Readable.from([png]))
    ).rejects.toMatchObject({ status: 400 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns the download links on the second call once the bytes arrived', async () => {
    const { requestState } = await firstCall();
    global.fetch = jest.fn(async (_url: any, init?: any) =>
      init?.method === 'HEAD'
        ? new Response(null, {
            headers: { 'content-length': String(png.length) },
          })
        : new Response(png)
    ) as any;

    const result = await asOrg('org1', () =>
      service.handle(params, callContext({ upload: {} }, requestState))
    );

    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toEqual({
      files: [
        {
          name: 'a.png',
          mimeType: 'image/png',
          download_url: 'https://media.example.com/orgs/org1/a.png',
        },
      ],
    });
  });

  it('refuses the second call when the file did not arrive', async () => {
    const { requestState } = await firstCall();
    global.fetch = jest.fn(
      async () => new Response(null, { status: 404 })
    ) as any;

    const result = await asOrg('org1', () =>
      service.handle(params, callContext({ upload: {} }, requestState))
    );

    expect(result.isError).toBe(true);
  });

  it('rejects a requestState used by another account or with other arguments', async () => {
    const { requestState } = await firstCall();

    await expect(
      asOrg('org2', () =>
        service.handle(params, callContext({ upload: {} }, requestState))
      )
    ).rejects.toMatchObject({ code: -32602 });
    await expect(
      asOrg('org1', () =>
        service.handle(
          {
            ...params,
            arguments: {
              files: [{ ...params.arguments.files[0], name: 'b.png' }],
            },
          },
          callContext({ upload: {} }, requestState)
        )
      )
    ).rejects.toMatchObject({ code: -32602 });
    await expect(
      asOrg('org1', () =>
        service.handle(
          params,
          callContext({ upload: {} }, changed(requestState))
        )
      )
    ).rejects.toMatchObject({ code: -32602 });
  });

  it('answers -32021 when the app does not declare uploads', async () => {
    await expect(
      asOrg('org1', () => service.handle(params, callContext(undefined)))
    ).rejects.toMatchObject({ code: -32021 });
  });

  it('refuses MOV videos before asking for the bytes', async () => {
    const result = await asOrg('org1', () =>
      service.handle(
        {
          ...params,
          arguments: {
            files: [
              {
                id: 'f',
                name: 'IMG_1.MOV',
                mimeType: 'video/quicktime',
                size: 10,
              },
            ],
          },
        },
        callContext({ upload: {} })
      )
    );

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('MP4');
  });
});
