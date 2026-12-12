import { InstagramProvider } from './instagram.provider';
import { InstagramStandaloneProvider } from './instagram.standalone.provider';

// Pixel sizes per stored path, standing in for the real image reads
const sizes: Record<string, { width: number; height: number }> = {
  'wide.png': { width: 721, height: 142 },
  'landscape.png': { width: 519, height: 331 },
  'tall.jpg': { width: 1080, height: 1920 },
  'portrait.jpg': { width: 1080, height: 1350 },
};

describe.each([
  ['instagram', () => new InstagramProvider()],
  ['instagram-standalone', () => new InstagramStandaloneProvider()],
])('%s feed image shape', (_, create) => {
  beforeEach(() => {
    jest
      .spyOn(InstagramProvider.prototype as any, 'getImageDimensions')
      .mockImplementation(async (path: any) => sizes[path]);
  });
  afterEach(() => jest.restoreAllMocks());

  const check = (paths: string[], settings: any = { post_type: 'post' }) =>
    create().checkValidity([paths.map((path) => ({ path }))], settings, []);

  it('accepts images from 4:5 to 1.91:1', async () => {
    await expect(check(['landscape.png', 'portrait.jpg'])).resolves.toBe(true);
  });

  it('names the carousel slide that is too wide', async () => {
    await expect(check(['landscape.png', 'wide.png'])).resolves.toBe(
      'Image 2 is 721x142 (5.08:1). Instagram only accepts feed images from 4:5 (tall) to 1.91:1 (wide), so crop it first.'
    );
  });

  it('refuses a single image that is too tall', async () => {
    await expect(check(['tall.jpg'])).resolves.toBe(
      'The image is 1080x1920 (1:1.78). Instagram only accepts feed images from 4:5 (tall) to 1.91:1 (wide), so crop it first.'
    );
  });

  it('lets stories and videos through', async () => {
    await expect(check(['tall.jpg'], { post_type: 'story' })).resolves.toBe(
      true
    );
    await expect(check(['reel.mp4'])).resolves.toBe(true);
  });
});
