const mockStorage = {
  publicUrl: (key: string) => `https://media.example.com/${key}`,
  removeFile: jest.fn(),
  uploadStream: jest.fn(),
};

jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => mockStorage },
}));
jest.mock('@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator', () => ({
  isSafePublicHttpsUrl: async () => true,
}));
jest.mock('file-type', () => ({
  fileTypeFromBuffer: async () => ({ mime: 'image/png', ext: 'png' }),
}));

import { OpenAiFileIngestionService } from './openai-file-ingestion.service';

describe('OpenAiFileIngestionService', () => {
  const libraryMedia = {
    id: 'media-1',
    name: 'slide1.jpg',
    path: 'https://media.example.com/orgs/org-1/slide1.jpg',
    status: 'ready',
  };
  let mediaService: { getMediaByPath: jest.Mock; toUploadStatus: jest.Mock };
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mediaService = {
      getMediaByPath: jest.fn(),
      toUploadStatus: jest.fn((media) => ({
        id: media.id,
        path: media.path,
        status: media.status,
      })),
    };
    fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: false, body: null } as any);
  });

  afterEach(() => fetchSpy.mockRestore());

  it('reuses a file already in the workspace media library without copying or removing it', async () => {
    mediaService.getMediaByPath.mockResolvedValue(libraryMedia);
    const service = new OpenAiFileIngestionService(mediaService as any);

    await expect(
      service.ingestImage('org-1', {
        download_url: libraryMedia.path,
        file_id: 'slide1',
      })
    ).resolves.toEqual({
      id: libraryMedia.id,
      name: libraryMedia.name,
      path: libraryMedia.path,
    });
    expect(mediaService.getMediaByPath).toHaveBeenCalledWith(
      'org-1',
      libraryMedia.path
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockStorage.removeFile).not.toHaveBeenCalled();
  });

  it('rejects a library image passed as a video', async () => {
    mediaService.getMediaByPath.mockResolvedValue(libraryMedia);
    const service = new OpenAiFileIngestionService(mediaService as any);

    await expect(
      service.ingestVideo('org-1', {
        download_url: libraryMedia.path,
        file_id: 'slide1',
      })
    ).rejects.toThrow('Only MP4 video uploads are supported.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('asks to wait while a library file is still being prepared', async () => {
    mediaService.getMediaByPath.mockResolvedValue({
      ...libraryMedia,
      status: 'processing',
    });
    const service = new OpenAiFileIngestionService(mediaService as any);

    await expect(
      service.ingestImage('org-1', {
        download_url: libraryMedia.path,
        file_id: 'slide1',
      })
    ).rejects.toThrow('This file is still being prepared.');
  });

  it("downloads a storage URL that belongs to another workspace instead of reusing it", async () => {
    const service = new OpenAiFileIngestionService(mediaService as any);

    await expect(
      service.ingestImage('org-2', {
        download_url: libraryMedia.path,
        file_id: 'slide1',
      })
    ).rejects.toThrow('Could not download the uploaded file.');
    expect(mediaService.getMediaByPath).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('downloads an outside URL as before', async () => {
    const service = new OpenAiFileIngestionService(mediaService as any);

    await expect(
      service.ingestImage('org-1', {
        download_url: 'https://files.example.org/slide1.jpg',
        file_id: 'slide1',
      })
    ).rejects.toThrow('Could not download the uploaded file.');
    expect(mediaService.getMediaByPath).not.toHaveBeenCalled();
  });

  it('keeps the library copy of an upload link file in the workspace folder, so the next post can reuse it', async () => {
    const uploadUrl = 'https://media.example.com/orgs/org-1/upload.png';
    fetchSpy.mockResolvedValue(new Response('image bytes'));
    mediaService.getMediaByPath.mockResolvedValue(null);
    mockStorage.uploadStream.mockResolvedValue({
      filename: 'copy.png',
      originalname: 'copy.png',
      path: 'https://media.example.com/orgs/org-1/copy.png',
    });
    mockStorage.removeFile.mockResolvedValue(undefined);
    const saveFile = jest.fn().mockResolvedValue(libraryMedia);
    const service = new OpenAiFileIngestionService({
      ...mediaService,
      saveFile,
    } as any);

    await expect(
      service.ingestImage('org-1', {
        download_url: uploadUrl,
        file_id: 'slide1',
      })
    ).resolves.toEqual(libraryMedia);
    expect(mockStorage.uploadStream).toHaveBeenCalledWith(
      expect.anything(),
      'image/png',
      'png',
      'org-1'
    );
    expect(mockStorage.removeFile).toHaveBeenCalledWith(
      'orgs/org-1/upload.png'
    );
  });
});
