import { minifyPosts } from '../../../../../helpers/src/utils/posts.list.minify';
import { projectPostFailure } from './post.failure-code';

describe('calendar post failure projection', () => {
  const post = (error: string) => ({
    id: 'post-1',
    state: 'ERROR',
    error,
    integration: { id: 'tiktok-1', providerIdentifier: 'tiktok' },
  });

  it('maps the TikTok unaudited-client failure without exposing the stored error', () => {
    const projected = projectPostFailure(
      post('{"message":"App not approved for public posting, contact support","secret":"token"}')
    );

    expect(projected).toEqual({
      id: 'post-1',
      state: 'ERROR',
      failureCode: 'tiktok_public_posting_unavailable',
      integration: { id: 'tiktok-1', providerIdentifier: 'tiktok' },
    });
  });

  it('maps privacy mismatch and unknown failures to stable sanitized codes', () => {
    expect(
      projectPostFailure(
        post('{"publicCode":"tiktok_public_posting_unavailable"}')
      ).failureCode
    ).toBe('tiktok_public_posting_unavailable');
    expect(
      projectPostFailure(
        post('{"publicCode":"tiktok_privacy_mismatch"}')
      ).failureCode
    ).toBe('tiktok_privacy_mismatch');
    expect(
      projectPostFailure(post('unrecognized provider detail')).failureCode
    ).toBeUndefined();
  });

  it('minifies only the sanitized failure code', () => {
    const result = minifyPosts({
      posts: [
        {
          ...post('raw secret'),
          failureCode: 'tiktok_public_posting_unavailable',
        },
      ],
    });

    expect(result.p[0].f).toBe('tiktok_public_posting_unavailable');
    expect(result.p[0].error).toBeUndefined();
    expect(result.p[0].failureCode).toBeUndefined();
  });
});
