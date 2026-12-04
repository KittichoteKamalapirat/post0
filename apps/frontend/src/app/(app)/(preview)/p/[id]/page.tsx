import { internalFetch } from '@post0/helpers/utils/internal.fetch';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { sanitizePostContent } from '@post0/helpers/utils/sanitize.post.content';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import SafeImage from '@post0/react/helpers/safe.image';
import Link from 'next/link';
import { CommentsComponents } from '@post0/frontend/components/preview/comments.components';
import { PreviewCommentsProvider } from '@post0/frontend/components/preview/preview.comments.context';
import { PostContentClient } from '@post0/frontend/components/preview/post.content.client';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { VideoOrImage } from '@post0/react/helpers/video.or.image';
import { CopyClient } from '@post0/frontend/components/preview/copy.client';
import { getT } from '@post0/react/translation/get.translation.service.backend';
import { RenderPreviewDateClient } from '@post0/frontend/components/preview/render.preview.date.client';
import { CreationMethodBadge } from '@post0/frontend/components/launches/creation.method.badge';
import {
  brandedTitle,
  CUSTOMER_BRAND_NAME,
} from '@post0/helpers/configuration/brand.config';

dayjs.extend(utc);
export const metadata: Metadata = {
  title: brandedTitle('Preview'),
  description: '',
};
export default async function Auth(
  props: {
    params: Promise<{
      id: string;
    }>;
    searchParams?: Promise<{
      share?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;

  const {
    id
  } = params;

  const post = await (await internalFetch(`/public/posts/${id}`)).json();
  const t = await getT();
  if (!post.length) {
    return (
      <div className="text-newTextColor fixed start-0 top-0 w-full h-full flex justify-center items-center text-[20px]">
        {t('post_not_found', 'Post not found')}
      </div>
    );
  }
  return (
    <PreviewCommentsProvider
      previewId={id}
      postIds={post.map((p: any) => p.id)}
      organizationId={post[0].organizationId}
    >
      <div className="mx-auto w-full max-w-[1346px] p-[12px] flex flex-col gap-[8px] text-newTextColor">
        <div className="flex bg-newBgColorInner rounded-[12px] min-h-[80px] px-[20px] py-[12px] items-center gap-[20px] flex-wrap mobile:flex-col mobile:items-stretch mobile:gap-[14px]">
          <Link
            href="/"
            className="flex items-center gap-[10px] text-textColor"
          >
            <div className="w-[44px] dark:hidden">
              <SafeImage
                src={'/logo.svg'}
                width={44}
                height={44}
                alt={`${CUSTOMER_BRAND_NAME} logo`}
              />
            </div>
            <div className="hidden w-[44px] dark:block">
              <SafeImage
                src={'/logo-white.svg'}
                width={44}
                height={44}
                alt={`${CUSTOMER_BRAND_NAME} logo`}
              />
            </div>
            <div className="text-[24px] font-[700] leading-none">
              {CUSTOMER_BRAND_NAME}
            </div>
          </Link>
          <div className="flex-1 mobile:hidden" />
          <div className="flex items-center gap-[20px] text-[14px] text-textItemBlur mobile:flex-col mobile:items-stretch mobile:gap-[12px]">
            <div>
              {t('publication_date', 'Publication date:')}{' '}
              <span className="text-newTextColor font-[500]">
                <RenderPreviewDateClient date={post[0].publishDate} />
              </span>
            </div>
            {!!searchParams?.share && (
              <>
                <div className="w-[1px] h-[20px] bg-blockSeparator mobile:hidden" />
                <CopyClient />
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-[8px]">
          <div className="flex-1 flex flex-col gap-[8px]">
            {post.map((p: any, index: number) => (
              <div
                key={String(p.id)}
                className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[20px]"
              >
                <div className="flex gap-[12px]">
                  <div>
                    <div className="flex shrink-0 rounded-full relative">
                      <div className="w-[50px] h-[50px] z-[20]">
                        <img
                          className="w-full h-full relative z-[20] bg-newBgColor aspect-square rounded-full"
                          alt={post[0].integration.name}
                          src={post[0].integration.picture}
                        />
                      </div>
                      <PlatformIcon
                        identifier={post[0].integration.providerIdentifier}
                        size={20}
                        className="absolute -end-[8px] -bottom-[4px] z-[20]"
                        tileClassName="bg-newBgColor aspect-square rounded-full"
                      />
                    </div>
                  </div>
                  <div className="flex-1 flex flex-col gap-[8px] min-w-0">
                    <div className="flex items-center gap-[8px]">
                      <h2 className="text-[14px] font-[600]">
                        {post[0].integration.name}
                      </h2>
                      <span className="text-[14px] text-textItemBlur">
                        @{post[0].integration.profile}
                      </span>
                      {index === 0 && (
                        <CreationMethodBadge
                          creationMethod={p.creationMethod}
                          size="md"
                        />
                      )}
                    </div>
                    <div className="flex flex-col gap-[16px]">
                      <PostContentClient
                        postId={p.id}
                        html={sanitizePostContent(p.content)}
                      />
                      {!!JSON.parse(p?.image || '[]').length && (
                        <div className="flex w-full gap-[10px]">
                          {JSON.parse(p?.image || '[]').map((p: any) => (
                            <div
                              key={p.name}
                              className="flex-1 rounded-[10px] max-h-[500px] overflow-hidden"
                            >
                              <VideoOrImage
                                isContain={true}
                                src={p.path}
                                autoplay={true}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="w-full lg:w-[380px] lg:flex-shrink-0">
            <div className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[20px] lg:sticky lg:top-[12px]">
              <CommentsComponents previewId={id} />
            </div>
          </div>
        </div>
      </div>
    </PreviewCommentsProvider>
  );
}
