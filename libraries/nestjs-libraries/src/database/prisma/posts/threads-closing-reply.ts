import { BadRequestException } from '@nestjs/common';
import type { Post } from '@gitroom/nestjs-libraries/dtos/posts/create.post.dto';
import { sanitizePostContent } from '@gitroom/helpers/utils/sanitize.post.content';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';

type ClosingReplySettings = {
  active_thread_finisher?: boolean;
  thread_finisher?: string;
};

export function materializeThreadsClosingReply(post: Post): Post {
  const settings = post.settings as Post['settings'] & ClosingReplySettings;
  if (settings?.__type !== 'threads' || !settings.active_thread_finisher) {
    return post;
  }

  const content = sanitizePostContent(settings.thread_finisher);
  const text = stripHtmlValidation(
    'normal',
    content,
    true,
    false,
    !/<\/?[a-z][\s\S]*>/i.test(content)
  );
  if ([...text].length > 500) {
    throw new BadRequestException(
      'The Threads closing reply must be at most 500 characters.'
    );
  }

  const consumedSettings = { ...settings, active_thread_finisher: false };
  return {
    ...post,
    settings: consumedSettings,
    value: stripHtmlValidation('none', content).trim()
      ? [...post.value, { id: undefined, content, image: [], delay: 0 }]
      : post.value,
  };
}
