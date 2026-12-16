import { ValidationPipe } from '@nestjs/common';
import { Post0BatchesController } from './post0-batches.controller';

jest.mock('@gitroom/nestjs-libraries/database/prisma/post0/post0-batch.service', () => ({
  Post0BatchService: class {},
}));

describe('Post0 mobile request validation', () => {
  it('accepts iOS settings before the service resolves the provider from the integration', async () => {
    const request = {
      type: 'now', date: new Date().toISOString(), tags: [], shortLink: false,
      posts: [{
        integration: { id: 'instagram-account' },
        value: [{ content: 'Weekend', image: [{ id: 'cover', path: '/media/cover.jpg' }] }],
        settings: { post_type: 'post' },
      }],
    } as const;
    const types = Reflect.getMetadata('design:paramtypes', Post0BatchesController.prototype, 'create');
    const pipe = new ValidationPipe({ transform: true });
    await expect(pipe.transform(request, { type: 'body', metatype: types[3] })).resolves.toEqual(request);
  });
});
