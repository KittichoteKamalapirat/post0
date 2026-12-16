import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import {
  CreatePostDto,
  Post,
} from '@gitroom/nestjs-libraries/dtos/posts/create.post.dto';
import { PostsService } from './posts.service';

test('saving through the validated API persists a closing reply in the normal thread chain without duplicating edits', async () => {
  const body = await new ValidationPipe({ transform: true }).transform(
    {
      type: 'draft',
      shortLink: false,
      date: '2026-11-06T12:00:00Z',
      tags: [],
      posts: [
        {
          integration: { id: 'threads-account' },
          value: [{ content: '<p>Main post</p>', image: [] }],
          settings: {
            __type: 'threads',
            active_thread_finisher: true,
            thread_finisher: '<p>Follow for more<script>bad()</script></p>',
          },
        },
      ],
    },
    { type: 'body', metatype: CreatePostDto }
  );

  const saved: Post[] = [];
  const service = Object.assign(Object.create(PostsService.prototype), {
    _post0Batches: { getPostContext: async () => undefined },
    _integrationManager: { getSocialIntegration: () => ({}) },
    _postRepository: {
      createOrUpdatePost: async (
        _type: string,
        _org: string,
        _date: string,
        post: Post
      ) => {
        saved.push(post);
        return {
          posts: post.value.map((value, index) => ({
            ...value,
            id: `post-${index}`,
            state: 'DRAFT',
          })),
        };
      },
    },
    startWorkflow: async () => undefined,
  }) as PostsService;

  assert.deepEqual(await service.createPost('org', body, 'AUTOPOST'), [
    { postId: 'post-0', integration: 'threads-account' },
  ]);
  assert.deepEqual(
    saved[0].value.map(({ content }) => content),
    ['<p>Main post</p>', '<p>Follow for more</p>']
  );
  assert.deepEqual(saved[0].settings, {
    __type: 'threads',
    active_thread_finisher: false,
    thread_finisher: '<p>Follow for more<script>bad()</script></p>',
  });

  await service.createPost('org', { ...body, posts: [saved[0]] }, 'AUTOPOST');
  assert.deepEqual(
    saved[1].value.map(({ content }) => content),
    ['<p>Main post</p>', '<p>Follow for more</p>']
  );
});
