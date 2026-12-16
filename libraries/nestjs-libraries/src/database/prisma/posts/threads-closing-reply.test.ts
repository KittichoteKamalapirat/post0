import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Post } from '@gitroom/nestjs-libraries/dtos/posts/create.post.dto';
import { materializeThreadsClosingReply } from './threads-closing-reply';

function post(
  text = '<p>Thanks for reading!</p>',
  active = true,
  replies = true
): Post {
  return {
    integration: { id: 'channel' },
    settings: {
      __type: 'threads',
      active_thread_finisher: active,
      thread_finisher: text,
    },
    value: [
      { id: 'main', content: 'Main post', image: [], delay: 0 },
      ...(replies
        ? [{ id: 'reply', content: 'User reply', image: [], delay: 0 }]
        : []),
    ],
  } as Post;
}

test('closing reply becomes the last normal reply after all user replies', () => {
  const result = materializeThreadsClosingReply(post());
  assert.deepEqual(
    result.value.map(({ content }) => content),
    ['Main post', 'User reply', '<p>Thanks for reading!</p>']
  );
  assert.deepEqual(result.value[2].image, []);
  assert.equal(result.value[2].delay, 0);
  assert.deepEqual(materializeThreadsClosingReply(result), result);
});

test('single post gets a closing reply and disabled or blank settings keep the original thread', () => {
  assert.deepEqual(
    materializeThreadsClosingReply(post('Closing', true, false)).value.map(
      ({ content }) => content
    ),
    ['Main post', 'Closing']
  );
  for (const original of [
    post('Closing', false),
    post('<p><br>&nbsp;</p>'),
    post(' <script>bad()</script> '),
  ]) {
    assert.deepEqual(
      materializeThreadsClosingReply(original).value,
      original.value
    );
  }
});

test('closing reply uses the same sanitizer as ordinary post content', () => {
  const result = materializeThreadsClosingReply(
    post('<p onclick="bad()">Thanks<script>bad()</script></p>')
  );
  assert.equal(result.value[2].content, '<p>Thanks</p>');
});

test('Threads length limit is checked on visible text with Unicode characters', () => {
  assert.equal(
    materializeThreadsClosingReply(post(`<p>${'😀'.repeat(500)}</p>`)).value
      .length,
    3
  );
  assert.throws(
    () => materializeThreadsClosingReply(post('a'.repeat(501))),
    /at most 500 characters/
  );
  assert.throws(
    () =>
      materializeThreadsClosingReply(
        post(`<p>${'a'.repeat(250)}</p><p>${'b'.repeat(250)}</p>`)
      ),
    /at most 500 characters/
  );
});

test('other channels are not changed', () => {
  const original = post();
  original.settings.__type = 'bluesky';
  assert.deepEqual(materializeThreadsClosingReply(original), original);
});
