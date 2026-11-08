import type { PublicPostFailureCode } from '@gitroom/nestjs-libraries/integrations/public.post.failure';

type PostWithFailure = {
  state: string;
  error?: string | null;
  integration?: {
    providerIdentifier?: string | null;
  } | null;
};

export function projectPostFailure<T extends PostWithFailure>(
  post: T
): Omit<T, 'error'> & { failureCode?: PublicPostFailureCode } {
  const { error, ...safePost } = post;
  if (post.state !== 'ERROR') {
    return safePost;
  }
  const failureCode = classifyPostFailure(
    post.integration?.providerIdentifier,
    error
  );

  return {
    ...safePost,
    ...(failureCode ? { failureCode } : {}),
  };
}

function classifyPostFailure(
  providerIdentifier: string | null | undefined,
  error: string | null | undefined
): PublicPostFailureCode | undefined {
  if (providerIdentifier !== 'tiktok' || !error) {
    return undefined;
  }
  if (
    error.includes('"publicCode":"tiktok_public_posting_unavailable"') ||
    error.includes('App not approved for public posting')
  ) {
    return 'tiktok_public_posting_unavailable';
  }
  if (
    error.includes('"publicCode":"tiktok_privacy_mismatch"') ||
    error.includes('Privacy level mismatch')
  ) {
    return 'tiktok_privacy_mismatch';
  }
  return undefined;
}
