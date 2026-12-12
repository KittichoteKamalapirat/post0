'use client';

import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import {
  PostComment,
  withProvider,
} from '@post0/frontend/components/new-launch/providers/high.order.provider';
import { TikTokDto } from '@post0/nestjs-libraries/dtos/posts/providers-settings/tiktok.dto';
import { useSettings } from '@post0/frontend/components/launches/helpers/use.values';
import { Select } from '@post0/react/form/select';
import { Checkbox } from '@post0/react/form/checkbox';
import { Slider } from '@post0/react/form/slider';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useIntegration } from '@post0/frontend/components/launches/helpers/use.integration';
import { Input } from '@post0/react/form/input';
import { TiktokPreview } from '@post0/frontend/components/new-launch/providers/tiktok/tiktok.preview';
import { useCustomProviderFunction } from '@post0/frontend/components/launches/helpers/use.custom.provider.function';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import {
  getTikTokDisclosureLabel,
  getTikTokPublishingBlock,
  TIKTOK_DISCLOSURE_REQUIRED_MESSAGE,
} from '@post0/frontend/components/new-launch/providers/tiktok/tiktok-publishing-block';
import { verticalFeedFit } from '@post0/frontend/components/new-launch/providers/vertical-fit';
import { readVideoDuration } from '@post0/frontend/components/new-launch/video-duration';

type TikTokPrivacyLevel =
  | 'PUBLIC_TO_EVERYONE'
  | 'MUTUAL_FOLLOW_FRIENDS'
  | 'FOLLOWER_OF_CREATOR'
  | 'SELF_ONLY';

type TikTokCreatorInfo = {
  creator_nickname: string;
  creator_username: string;
  privacy_level_options: TikTokPrivacyLevel[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
  can_post: boolean;
};

const TikTokSettings: FC<{
  values?: any;
}> = (props) => {
  const { watch, register, setValue } = useSettings();
  const { value, integration } = useIntegration();
  const { get } = useCustomProviderFunction();
  const setPublishingBlock = useLaunchStore(
    (state) => state.setPublishingBlock
  );
  const t = useT();
  const [creatorInfo, setCreatorInfo] = useState<TikTokCreatorInfo>();
  const [creatorInfoError, setCreatorInfoError] = useState('');
  const [creatorInfoAttempt, setCreatorInfoAttempt] = useState(0);
  const [reconnecting, setReconnecting] = useState(false);
  const fetch = useFetch();
  const setIntegrationRuntime = useLaunchStore(
    (state) => state.setIntegrationRuntime
  );

  const isTitle = useMemo(() => {
    return value?.[0]?.image?.some(
      (p) => (p?.path?.indexOf?.('mp4') ?? -1) === -1
    );
  }, [value]);

  const hasMedia = (value?.[0]?.image?.length ?? 0) > 0;
  const isVideo = hasMedia && !isTitle;

  const disclose = watch('disclose');
  const brand_organic_toggle = watch('brand_organic_toggle');
  const brand_content_toggle = watch('brand_content_toggle');
  const content_posting_method = watch('content_posting_method');
  const isUploadMode = content_posting_method === 'UPLOAD';
  const privacy_level = watch('privacy_level');
  const publishingBlock = getTikTokPublishingBlock({
    content_posting_method,
    disclose,
    brand_organic_toggle,
    brand_content_toggle,
  });
  const disclosureLabel = getTikTokDisclosureLabel({
    disclose,
    brand_organic_toggle,
    brand_content_toggle,
  });
  const mediaNoun = isTitle ? 'photo' : isVideo ? 'video' : 'photo/video';
  const brandedContentPrivateMessage = t(
    'tiktok_branded_content_private_tooltip',
    'Branded content visibility cannot be set to private.'
  );

  useEffect(() => {
    if (!integration?.id) return;
    setPublishingBlock(integration.id, publishingBlock);
  }, [integration?.id, publishingBlock, setPublishingBlock]);

  useEffect(() => {
    if (!integration?.id) return;
    return () => setPublishingBlock(integration.id, null);
  }, [integration?.id, setPublishingBlock]);

  useEffect(() => {
    if (!integration?.id) return;

    let active = true;
    setCreatorInfo(undefined);
    setCreatorInfoError('');
    setIntegrationRuntime(integration.id, {
      videoDuration: { status: 'loading' },
    });
    setValue('creator_info_loaded', false, { shouldValidate: true });

    get('creatorInfo')
      .then((data: TikTokCreatorInfo) => {
        if (!active) return;
        if (
          !Array.isArray(data?.privacy_level_options) ||
          typeof data.can_post !== 'boolean' ||
          (data.can_post && !data.creator_nickname)
        ) {
          throw new Error('Invalid TikTok creator information');
        }
        // When TikTok says the creator can't post right now it sends no
        // profile, so name the account from the connected channel instead.
        setCreatorInfo({
          ...data,
          creator_nickname: data.creator_nickname || integration.name,
        });
        setIntegrationRuntime(integration.id, {
          videoDuration: {
            status: 'ready',
            maximumSeconds: data.max_video_post_duration_sec,
          },
        });
        setValue('creator_info_loaded', true, { shouldValidate: true });
        setValue('creator_can_post', data.can_post, { shouldValidate: true });
        setValue(
          'max_video_post_duration_sec',
          data.max_video_post_duration_sec,
          { shouldValidate: true }
        );

        if (data.comment_disabled) {
          setValue('comment', false, { shouldValidate: true });
        }
        if (data.duet_disabled) {
          setValue('duet', false, { shouldValidate: true });
        }
        if (data.stitch_disabled) {
          setValue('stitch', false, { shouldValidate: true });
        }
      })
      .catch(() => {
        if (!active) return;
        setCreatorInfoError(
          'Unable to load the latest TikTok account permissions. Reconnect the account or try again.'
        );
        setIntegrationRuntime(integration.id, {
          videoDuration: { status: 'error' },
        });
      });

    return () => {
      active = false;
    };
  }, [get, integration?.id, setIntegrationRuntime, setValue, creatorInfoAttempt]);

  // Reconnecting opens TikTok in a new tab so the post being written here is
  // kept. Once the user comes back to this tab, load the permissions again.
  useEffect(() => {
    if (!reconnecting) return;
    const onFocus = () => {
      setReconnecting(false);
      setCreatorInfoAttempt((attempt) => attempt + 1);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [reconnecting]);

  const reconnect = useCallback(async () => {
    if (!integration) return;
    const tab = window.open('', '_blank');
    try {
      const internalId = (integration as { internalId?: string }).internalId;
      const { url } = await (
        await fetch(
          `/integrations/social/${integration.identifier}${
            internalId ? `?refresh=${encodeURIComponent(internalId)}` : ''
          }`,
          { method: 'GET' }
        )
      ).json();
      if (tab) {
        tab.location.href = url;
      } else {
        window.open(url, '_blank');
      }
      setReconnecting(true);
    } catch {
      tab?.close();
    }
  }, [fetch, integration]);

  useEffect(() => {
    if (
      (creatorInfo &&
        privacy_level &&
        !creatorInfo.privacy_level_options.includes(privacy_level)) ||
      (brand_content_toggle && privacy_level === 'SELF_ONLY')
    ) {
      setValue('privacy_level', '', { shouldValidate: true });
    }
  }, [brand_content_toggle, creatorInfo, privacy_level, setValue]);

  const tiktokRestrictionNotice = useMemo(() => {
    if (!hasMedia || !isVideo || !isUploadMode) return null;
    return t(
      'tiktok_restriction_upload_video',
      'TikTok restriction: For upload-only video, TikTok does not accept a caption from other apps. You add the caption in the TikTok app before publishing.'
    );
  }, [hasMedia, isUploadMode, isVideo, t]);

  const privacyLevel = (
    [
      {
        value: 'PUBLIC_TO_EVERYONE',
        label: t('public_to_everyone', 'Everyone'),
      },
      {
        value: 'MUTUAL_FOLLOW_FRIENDS',
        label: t('mutual_follow_friends', 'Friends'),
      },
      {
        value: 'FOLLOWER_OF_CREATOR',
        label: t('follower_of_creator', 'Followers'),
      },
      {
        value: 'SELF_ONLY',
        label: t('self_only', 'Only me'),
      },
    ] satisfies Array<{
      value: TikTokPrivacyLevel;
      label: string;
    }>
  ).filter((item) => creatorInfo?.privacy_level_options.includes(item.value));
  const changeDisclose = (value: 'on' | 'off') => {
    const options = { shouldValidate: true, shouldDirty: true };
    setValue('disclose', value === 'on', options);
    if (value === 'off') {
      setValue('brand_organic_toggle', false, options);
      setValue('brand_content_toggle', false, options);
    }
  };
  const contentPostingMethod = [
    {
      value: 'DIRECT_POST',
      label: t(
        'post_content_directly_to_tiktok',
        'Post content directly to TikTok'
      ),
    },
    {
      value: 'UPLOAD',
      label: t(
        'upload_content_to_tiktok_without_posting',
        'Upload content to TikTok without posting it'
      ),
    },
  ];
  const yesNo = [
    {
      value: 'yes',
      label: t('yes', 'Yes'),
    },
    {
      value: 'no',
      label: t('no', 'No'),
    },
  ];

  return (
    <div className="flex flex-col">
      <input type="hidden" {...register('creator_info_loaded')} />
      <input type="hidden" {...register('creator_can_post')} />
      <input type="hidden" {...register('max_video_post_duration_sec')} />
      <input type="hidden" {...register('disclose', { value: false })} />
      <div className="mb-[18px] rounded-[10px] border border-tableBorder bg-newBgColorInner p-[12px] text-[13px]">
        {!creatorInfo && !creatorInfoError && (
          <div>Loading the latest TikTok account permissions…</div>
        )}
        {creatorInfoError && (
          <div className="flex flex-col gap-[10px]">
            <div className="text-red-600">{creatorInfoError}</div>
            <div className="flex flex-wrap items-center gap-[8px]">
              <button
                type="button"
                onClick={reconnect}
                className="rounded-[8px] bg-textColor px-[12px] py-[6px] text-[13px] font-[600] text-newBgColorInner"
              >
                {t('reconnect_tiktok', 'Reconnect TikTok')}
              </button>
              <button
                type="button"
                onClick={() => setCreatorInfoAttempt((attempt) => attempt + 1)}
                className="rounded-[8px] border border-tableBorder px-[12px] py-[6px] text-[13px] font-[600]"
              >
                {t('try_again', 'Try again')}
              </button>
              {reconnecting && (
                <span className="text-textColor/70">
                  {t(
                    'tiktok_reconnect_waiting',
                    'Finish in the new tab, then come back here.'
                  )}
                </span>
              )}
            </div>
          </div>
        )}
        {creatorInfo && (
          <>
            <div className="text-textColor/70">Posting to TikTok account</div>
            <div className="mt-[3px] font-[600]">
              {creatorInfo.creator_nickname}
              {creatorInfo.creator_username
                ? ` (@${creatorInfo.creator_username})`
                : ''}
            </div>
            {!creatorInfo.can_post && (
              <div className="mt-[8px] text-red-600">
                TikTok says this account cannot publish another post right now.
                Please try again later.
              </div>
            )}
          </>
        )}
      </div>
      {/*<CheckTikTokValidity picture={props?.values?.[0]?.image?.[0]?.path} />*/}
      {tiktokRestrictionNotice && (
        <div className="bg-post0-fill p-[10px] mb-[18px] rounded-[10px] flex gap-[10px] items-start text-[13px] text-balance">
          <div className="shrink-0 mt-[2px]">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M22.201 17.6335L14.0026 3.39569C13.7977 3.04687 13.5052 2.75764 13.1541 2.55668C12.803 2.35572 12.4055 2.25 12.001 2.25C11.5965 2.25 11.199 2.35572 10.8479 2.55668C10.4968 2.75764 10.2043 3.04687 9.99944 3.39569L1.80101 17.6335C1.60388 17.9709 1.5 18.3546 1.5 18.7454C1.5 19.1361 1.60388 19.5199 1.80101 19.8572C2.00325 20.2082 2.29523 20.499 2.64697 20.6998C2.99871 20.9006 3.39755 21.0043 3.80257 21.0001H20.1994C20.6041 21.0039 21.0026 20.9001 21.354 20.6993C21.7054 20.4985 21.997 20.2079 22.1991 19.8572C22.3965 19.52 22.5007 19.1364 22.5011 18.7456C22.5014 18.3549 22.3978 17.9711 22.201 17.6335ZM11.251 9.75006C11.251 9.55115 11.33 9.36038 11.4707 9.21973C11.6113 9.07908 11.8021 9.00006 12.001 9.00006C12.1999 9.00006 12.3907 9.07908 12.5313 9.21973C12.672 9.36038 12.751 9.55115 12.751 9.75006V13.5001C12.751 13.699 12.672 13.8897 12.5313 14.0304C12.3907 14.171 12.1999 14.2501 12.001 14.2501C11.8021 14.2501 11.6113 14.171 11.4707 14.0304C11.33 13.8897 11.251 13.699 11.251 13.5001V9.75006ZM12.001 18.0001C11.7785 18.0001 11.561 17.9341 11.376 17.8105C11.191 17.6868 11.0468 17.5111 10.9616 17.3056C10.8765 17.1 10.8542 16.8738 10.8976 16.6556C10.941 16.4374 11.0482 16.2369 11.2055 16.0796C11.3628 15.9222 11.5633 15.8151 11.7815 15.7717C11.9998 15.7283 12.226 15.7505 12.4315 15.8357C12.6371 15.9208 12.8128 16.065 12.9364 16.25C13.06 16.4351 13.126 16.6526 13.126 16.8751C13.126 17.1734 13.0075 17.4596 12.7965 17.6706C12.5855 17.8815 12.2994 18.0001 12.001 18.0001Z"
                fill="currentColor"
              />
            </svg>
          </div>
          <div>{tiktokRestrictionNotice}</div>
        </div>
      )}
      {isVideo && !isUploadMode && (
        <div className="mb-[18px] text-[14px] text-balance">
          {t(
            'tiktok_caption_direct_video',
            'Your post text is used as the TikTok caption. You can edit it before posting.'
          )}
        </div>
      )}
      {isTitle && <Input label="Title" {...register('title')} maxLength={89} />}
      <Select
        label={t('label_who_can_see_this_video', 'Who can see this video?')}
        disabled={isUploadMode || !creatorInfo || !creatorInfo.can_post}
        {...register('privacy_level', {
          value: '',
        })}
      >
        <option value="">{t('select', 'Select')}</option>
        {privacyLevel.map((item) => (
          <option
            key={item.value}
            value={item.value}
            disabled={brand_content_toggle && item.value === 'SELF_ONLY'}
            title={
              brand_content_toggle && item.value === 'SELF_ONLY'
                ? brandedContentPrivateMessage
                : undefined
            }
          >
            {item.label}
          </option>
        ))}
      </Select>
      {brand_content_toggle && (
        <div className="text-[13px] text-balance">
          {brandedContentPrivateMessage}
        </div>
      )}
      <div className="text-[14px] mt-[10px] mb-[18px] text-balance">
        {t(
          'choose_upload_without_posting_description',
          `Choose upload without posting if you want to review and edit your content within TikTok's app before publishing.
        This gives you access to TikTok's built-in editing tools and lets you make final adjustments before posting.`
        )}
      </div>
      <Select
        label={t('label_content_posting_method', 'Content posting method')}
        {...register('content_posting_method', {
          value: 'DIRECT_POST',
        })}
      >
        <option value="">{t('select', 'Select')}</option>
        {contentPostingMethod.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
      {isUploadMode && (
        <div className="-mt-[23px] mb-[23px] text-red-600">
          After uploading, you will find a notification in your TikTok inbox
          about your post (not in Content Studio).
        </div>
      )}
      <Select
        label={t('label_auto_add_music', 'Auto add music')}
        {...register('autoAddMusic', {
          value: 'no',
        })}
      >
        <option value="">{t('select', 'Select')}</option>
        {yesNo.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
      <div className="text-[14px] mt-[10px] mb-[24px] text-balance">
        {t(
          'this_feature_available_only_for_photos',
          'This feature available only for photos, it will add a default music that\n        you can change later.'
        )}
      </div>
      <hr className="mb-[15px] border-tableBorder" />
      <div className="text-[14px] mb-[10px]">
        {t('allow_user_to', 'Allow User To:')}
      </div>
      <div className="flex gap-[40px]">
        <Checkbox
          label={t('label_comments', 'Comments')}
          disabled={
            isUploadMode || !creatorInfo || creatorInfo.comment_disabled
          }
          {...register('comment', {
            value: false,
          })}
        />
        {!isTitle && (
          <>
            <Checkbox
              label={t('label_duet', 'Duet')}
              disabled={
                isUploadMode || !creatorInfo || creatorInfo.duet_disabled
              }
              {...register('duet', {
                value: false,
              })}
            />
            <Checkbox
              label={t('label_stitch', 'Stitch')}
              disabled={
                isUploadMode || !creatorInfo || creatorInfo.stitch_disabled
              }
              {...register('stitch', {
                value: false,
              })}
            />
          </>
        )}
      </div>
      <hr className="my-[15px] mb-[25px] border-tableBorder" />
      <div className="flex flex-col gap-[20px]">
        <Checkbox
          label={t('video_made_with_ai', 'Video made with AI')}
          {...register('video_made_with_ai', {
            value: false,
          })}
        />
        <div
          className={clsx(
            'flex items-center gap-[12px]',
            isUploadMode && 'pointer-events-none opacity-50'
          )}
        >
          <Slider
            value={disclose ? 'on' : 'off'}
            onChange={changeDisclose}
          />
          <div>
            {t('label_disclose_video_content', 'Disclose video content')}
          </div>
        </div>
        <div className="text-[14px] my-[10px] text-balance">
          {t(
            'turn_on_to_disclose_video_promotes',
            'Turn this on if your content promotes yourself, your own business, a brand, product, or service. Choose Your brand, Branded content, or both below.'
          )}
        </div>
      </div>
      <div
        className={clsx(
          !disclose && 'invisible h-0 overflow-hidden',
          'mt-[20px]'
        )}
      >
        <Checkbox
          label={t('label_your_brand', 'Your brand')}
          disabled={isUploadMode}
          {...register('brand_organic_toggle', {
            value: false,
          })}
        />
        <div className="text-balance my-[10px] text-[14px]">
          {t(
            'you_are_promoting_yourself',
            'You are promoting yourself or your own brand.'
          )}
          <br />
          {t(
            'this_video_will_be_classified_brand_organic',
            'This video will be classified as Brand Organic.'
          )}
        </div>
        <Checkbox
          label={t('label_branded_content', 'Branded content')}
          disabled={isUploadMode || privacy_level === 'SELF_ONLY'}
          {...register('brand_content_toggle', {
            value: false,
          })}
        />
        <div className="text-balance my-[10px] text-[14px]">
          {t(
            'you_are_promoting_another_brand',
            'You are promoting another brand or a third party.'
          )}
          <br />
          {t(
            'this_video_will_be_classified_branded_content',
            'This video will be classified as Branded Content.'
          )}
          {privacy_level === 'SELF_ONLY' && (
            <span className="mt-[8px] block text-red-600">
              {t(
                'tiktok_branded_content_private_unavailable',
                'Branded content is unavailable because TikTok does not allow it for private (Self only) posts. Choose another audience to enable it.'
              )}
            </span>
          )}
        </div>
        {disclosureLabel && (
          <div className="bg-post0-fill p-[10px] mt-[10px] rounded-[10px] flex gap-[20px] items-center">
            <div>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M22.201 17.6335L14.0026 3.39569C13.7977 3.04687 13.5052 2.75764 13.1541 2.55668C12.803 2.35572 12.4055 2.25 12.001 2.25C11.5965 2.25 11.199 2.35572 10.8479 2.55668C10.4968 2.75764 10.2043 3.04687 9.99944 3.39569L1.80101 17.6335C1.60388 17.9709 1.5 18.3546 1.5 18.7454C1.5 19.1361 1.60388 19.5199 1.80101 19.8572C2.00325 20.2082 2.29523 20.499 2.64697 20.6998C2.99871 20.9006 3.39755 21.0043 3.80257 21.0001H20.1994C20.6041 21.0039 21.0026 20.9001 21.354 20.6993C21.7054 20.4985 21.997 20.2079 22.1991 19.8572C22.3965 19.52 22.5007 19.1364 22.5011 18.7456C22.5014 18.3549 22.3978 17.9711 22.201 17.6335ZM11.251 9.75006C11.251 9.55115 11.33 9.36038 11.4707 9.21973C11.6113 9.07908 11.8021 9.00006 12.001 9.00006C12.1999 9.00006 12.3907 9.07908 12.5313 9.21973C12.672 9.36038 12.751 9.55115 12.751 9.75006V13.5001C12.751 13.699 12.672 13.8897 12.5313 14.0304C12.3907 14.171 12.1999 14.2501 12.001 14.2501C11.8021 14.2501 11.6113 14.171 11.4707 14.0304C11.33 13.8897 11.251 13.699 11.251 13.5001V9.75006ZM12.001 18.0001C11.7785 18.0001 11.561 17.9341 11.376 17.8105C11.191 17.6868 11.0468 17.5111 10.9616 17.3056C10.8765 17.1 10.8542 16.8738 10.8976 16.6556C10.941 16.4374 11.0482 16.2369 11.2055 16.0796C11.3628 15.9222 11.5633 15.8151 11.7815 15.7717C11.9998 15.7283 12.226 15.7505 12.4315 15.8357C12.6371 15.9208 12.8128 16.065 12.9364 16.25C13.06 16.4351 13.126 16.6526 13.126 16.8751C13.126 17.1734 13.0075 17.4596 12.7965 17.6706C12.5855 17.8815 12.2994 18.0001 12.001 18.0001Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <div>
              {`Your ${mediaNoun} will be labeled as "${
                disclosureLabel === 'paid'
                  ? 'Paid partnership'
                  : 'Promotional content'
              }".`}
              <br />
              {t(
                'this_cannot_be_changed_once_posted',
                'This cannot be changed once your video is posted.'
              )}
            </div>
          </div>
        )}
        {publishingBlock && (
          <div className="mb-[10px] text-[14px] text-red-600" role="alert">
            {publishingBlock}
          </div>
        )}
      </div>
      {!isUploadMode && (
        <div className="my-[10px] rounded-[8px] border border-tableBorder p-[12px] text-[14px] text-balance">
          <div>
            {t(
              'by_posting_you_agree_to_tiktoks',
              "By posting, you agree to TikTok's"
            )}{' '}
            {brand_content_toggle && (
              <>
                <a
                  target="_blank"
                  rel="noreferrer"
                  className="font-[500] text-post0-ink underline underline-offset-2"
                  href="https://www.tiktok.com/legal/page/global/bc-policy/en"
                >
                  {t('branded_content_policy', 'Branded Content Policy')}
                </a>{' '}
                {t('and', 'and')}{' '}
              </>
            )}
            <a
              target="_blank"
              rel="noreferrer"
              className="font-[500] text-post0-ink underline underline-offset-2"
              href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
            >
              {t('music_usage_confirmation', 'Music Usage Confirmation')}
            </a>
            .
          </div>
          <div className="mt-[8px] text-textColor/70">
            After publishing, TikTok may take a few minutes to process and
            display your post.
          </div>
        </div>
      )}
    </div>
  );
};
export default withProvider({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: TikTokSettings,
  comments: false,
  CustomPreviewComponent: TiktokPreview,
  dto: TikTokDto,
  about: {
    text: 'Videos and photo posts, or drafts you finish in the app.',
    kinds: ['Video', 'Images'],
  },
  // the account settings come from TikTok, only the audience is the person's
  fieldLabels: {
    privacy_level: 'an audience',
    creator_info_loaded: 'account permissions',
    creator_can_post: 'account permissions',
    max_video_post_duration_sec: 'account permissions',
    duet: 'account permissions',
    stitch: 'account permissions',
    comment: 'account permissions',
  },
  describe: ({ settings, media }) => {
    if (settings.content_posting_method === 'UPLOAD') {
      return {
        format: 'Draft',
        caption:
          'Goes to your TikTok drafts. TikTok ignores the caption and settings, and you finish the post in the app.',
        captionHidden: true,
      };
    }
    if (media.length && !media.some((item) => item.video)) {
      return {
        format: 'Photo',
        caption: 'Your caption is the description. The title is optional.',
      };
    }
    return { format: 'Video', caption: 'Your caption is what viewers see.' };
  },
  checkValidity: async (items, settings: TikTokDto) => {
    const [firstItems] = items ?? [];
    if ((firstItems?.length ?? 0) === 0) {
      return 'No video / images selected';
    }
    if (
      (firstItems?.length ?? 0) > 1 &&
      firstItems?.some((p) => (p?.path?.indexOf?.('mp4') ?? -1) > -1)
    ) {
      return 'Only pictures are supported when selecting multiple items';
    } else if (
      firstItems?.length !== 1 &&
      (firstItems?.[0]?.path?.indexOf?.('mp4') ?? -1) > -1
    ) {
      return 'You need one media';
    }

    if (settings.content_posting_method === 'DIRECT_POST') {
      if (!settings.creator_info_loaded) {
        return 'Wait for the latest TikTok account permissions to load.';
      }
      if (!settings.creator_can_post) {
        return 'TikTok says this account cannot publish another post right now. Please try again later.';
      }
      if (!settings.privacy_level) {
        return 'Choose who can see this TikTok post.';
      }
      if (
        settings.disclose &&
        !settings.brand_organic_toggle &&
        !settings.brand_content_toggle
      ) {
        return TIKTOK_DISCLOSURE_REQUIRED_MESSAGE;
      }
      if (
        settings.brand_content_toggle &&
        settings.privacy_level === 'SELF_ONLY'
      ) {
        return 'Branded content visibility cannot be set to private.';
      }

      const maxDuration = settings.max_video_post_duration_sec;
      if (maxDuration) {
        for (const media of firstItems ?? []) {
          if ((media.path?.indexOf?.('mp4') ?? -1) > -1) {
            const duration = await readVideoDuration(media.path);
            if (duration > maxDuration) {
              return `TikTok limits this account to videos of ${maxDuration} seconds or less.`;
            }
          }
        }
      }
    }
    return true;
  },
  maximumCharacters: 2000,
  mediaFit: (media) => verticalFeedFit(media, 'TikTok'),
});
