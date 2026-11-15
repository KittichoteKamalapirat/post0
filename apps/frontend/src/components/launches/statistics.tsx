import React, { FC, Fragment, useCallback, useMemo, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { ChartSocial } from '@gitroom/frontend/components/analytics/chart-social';
import { Select } from '@gitroom/react/form/select';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { MissingReleaseModal } from '@gitroom/frontend/components/launches/missing-release.modal';
import type { PostPublication } from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';

interface AnalyticsData {
  label: string;
  data: Array<{ total: number; date: string }>;
  percentageChange: number;
  average?: boolean;
}

const usePostPublication = (postId: string) => {
  const fetch = useFetch();
  const loadPublication = useCallback(async () => {
    const response = await fetch(`/posts/${postId}/publication`);
    if (!response.ok) {
      throw new Error('Could not load publication');
    }
    return (await response.json()) as PostPublication;
  }, [fetch, postId]);

  return useSWR<PostPublication>(
    `/posts/${postId}/publication`,
    loadPublication,
    {
      revalidateOnFocus: false,
    }
  );
};

export const StatisticsModal: FC<{
  postId: string;
}> = (props) => {
  const { postId } = props;
  const t = useT();
  const fetch = useFetch();
  const [dateRange, setDateRange] = useState(7);
  const { data: publication, isLoading: isLoadingPublication } =
    usePostPublication(postId);

  const loadStatistics = useCallback(async () => {
    return (await fetch(`/posts/${postId}/statistics`)).json();
  }, [postId, fetch]);

  const loadPostAnalytics = useCallback(async () => {
    return (await fetch(`/analytics/post/${postId}?date=${dateRange}`)).json();
  }, [postId, dateRange, fetch]);

  const { data: statisticsData, isLoading: isLoadingStatistics } = useSWR(
    `/posts/${postId}/statistics`,
    loadStatistics
  );

  const {
    data: analyticsData,
    isLoading: isLoadingAnalytics,
    mutate: mutateAnalytics,
  } = useSWR(`/analytics/post/${postId}?date=${dateRange}`, loadPostAnalytics, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });

  const isMissing =
    analyticsData && !Array.isArray(analyticsData) && analyticsData.missing;

  const dateOptions = useMemo(() => {
    return [
      { key: 7, value: t('7_days', '7 Days') },
      { key: 30, value: t('30_days', '30 Days') },
      { key: 90, value: t('90_days', '90 Days') },
    ];
  }, [t]);

  const totals = useMemo(() => {
    if (!analyticsData || !Array.isArray(analyticsData)) return [];
    return analyticsData.map((p: AnalyticsData) => {
      const value =
        (p?.data?.reduce(
          (acc: number, curr: any) => acc + Number(curr.total),
          0
        ) || 0) / (p.average ? p.data.length : 1);
      if (p.average) {
        return value.toFixed(2) + '%';
      }
      return Math.round(value);
    });
  }, [analyticsData]);

  const isLoading = isLoadingStatistics || isLoadingAnalytics;
  const verifiedPost =
    publication?.kind === 'published' &&
    publication.readback.kind === 'verified'
      ? publication.readback.post
      : null;
  const publishedUrl =
    verifiedPost?.permalinkUrl ||
    (publication?.kind === 'published' ? publication.url : null);

  return (
    <div className="relative min-h-[200px] flex flex-col gap-[24px]">
      {isLoadingPublication ? (
        <div className="text-gray-400">
          {t('loading_post_details', 'Loading post details...')}
        </div>
      ) : publication?.kind === 'published' ? (
        <section className="rounded-[12px] border border-newTableBorder bg-newTableHeader p-[20px]">
          <div className="flex flex-wrap items-start justify-between gap-[12px]">
            <div>
              <h3 className="text-[18px] font-[500]">
                {t('published_post', 'Published post')}
              </h3>
              <p className="mt-[6px] text-[14px] text-gray-400">
                {verifiedPost
                  ? t('verified_on_facebook', 'Verified on Facebook')
                  : t('published_in_post0', 'Marked published in Post0')}
              </p>
            </div>
            {publishedUrl && (
              <a
                href={publishedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-[8px] bg-btnPrimary px-[14px] py-[9px] text-[14px] font-medium text-white"
              >
                {publication.provider === 'facebook'
                  ? t('open_on_facebook', 'Open on Facebook')
                  : t('open_published_post', 'Open published post')}
              </a>
            )}
          </div>
          {verifiedPost?.message && (
            <p className="mt-[16px] whitespace-pre-wrap break-words text-[15px]">
              {verifiedPost.message}
            </p>
          )}
          {verifiedPost?.publishedAt && (
            <p className="mt-[12px] text-[13px] text-gray-400">
              {t('published_on_facebook_at', 'Published on Facebook at')}{' '}
              {new Date(verifiedPost.publishedAt).toLocaleString()}
            </p>
          )}
          {publication.provider === 'facebook' &&
            publication.readback.kind === 'unavailable' && (
              <p className="mt-[12px] text-[14px] text-gray-400">
                {t(
                  'facebook_post_check_unavailable',
                  'Could not check this post on Facebook right now.'
                )}
              </p>
            )}
          {publication.provider === 'facebook' &&
            publication.readback.kind === 'unsupported' && (
              <p className="mt-[12px] text-[14px] text-gray-400">
                {t(
                  'facebook_post_check_unsupported',
                  'Live verification currently supports Page feed posts.'
                )}
              </p>
            )}
        </section>
      ) : publication?.kind === 'not_published' ? (
        <p className="text-gray-400">
          {t('post_not_published_yet', 'This post has not been published yet.')}
        </p>
      ) : null}
      {isLoading ? (
        <div className="flex items-center justify-center py-[40px]">
          <LoadingComponent />
        </div>
      ) : isMissing ? (
        <MissingReleaseModal
          postId={postId}
          onSuccess={() => mutateAnalytics()}
        />
      ) : (
        <div className="flex flex-col gap-[24px]">
          {/* Post Analytics Section */}
          {analyticsData &&
            Array.isArray(analyticsData) &&
            analyticsData.length > 0 && (
              <div className="flex flex-col gap-[14px]">
                <div className="flex items-center justify-between">
                  <h3 className="text-[18px] font-[500]">
                    {t('post_analytics', 'Post Analytics')}
                  </h3>
                  <div className="max-w-[150px]">
                    <Select
                      label=""
                      name="date"
                      disableForm={true}
                      hideErrors={true}
                      value={dateRange}
                      onChange={(e) => setDateRange(+e.target.value)}
                    >
                      {dateOptions.map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.value}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[16px]">
                  {analyticsData.map((p: AnalyticsData, index: number) => {
                    const colorVariants = ['purple', 'green', 'blue'] as const;
                    const color = colorVariants[index % colorVariants.length];
                    return (
                      <div key={`analytics-${index}`} className="group">
                        <div className="flex flex-col h-full bg-newTableHeader border border-newTableBorder rounded-[12px] overflow-hidden transition-all duration-200 hover:border-post0-ink/50">
                          <div className="flex items-center justify-between px-[16px] pt-[14px] pb-[8px]">
                            <div className="flex items-center gap-[10px]">
                              <div
                                className={`w-[8px] h-[8px] rounded-full ${
                                  color === 'purple' ? 'bg-btnPrimary' : ''
                                } ${color === 'green' ? 'bg-[#32d583]' : ''} ${
                                  color === 'blue' ? 'bg-[#1d9bf0]' : ''
                                }`}
                              />
                              <span className="text-[15px] font-medium text-newTableText">
                                {p.label}
                              </span>
                            </div>
                          </div>
                          <div className="flex-1 px-[12px] py-[8px]">
                            <div className="h-[120px] relative">
                              <ChartSocial
                                data={p.data}
                                color={color}
                                key={`chart-${index}`}
                              />
                            </div>
                          </div>
                          <div className="px-[16px] pb-[14px]">
                            <div className="text-[36px] leading-[42px] font-semibold tracking-tight">
                              {totals[index]}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Short Links Statistics Section */}
          <div className="flex flex-col gap-[14px]">
            <h3 className="text-[18px] font-[500]">
              {t('short_links_statistics', 'Short Links Statistics')}
            </h3>
            {statisticsData?.clicks?.length === 0 ? (
              <div className="text-gray-400">
                {t('no_short_link_results', 'No short link results')}
              </div>
            ) : (
              <div className="grid grid-cols-3">
                <div className="bg-forth p-[4px] rounded-tl-lg">
                  {t('short_link', 'Short Link')}
                </div>
                <div className="bg-forth p-[4px]">
                  {t('original_link', 'Original Link')}
                </div>
                <div className="bg-forth p-[4px] rounded-tr-lg">
                  {t('clicks', 'Clicks')}
                </div>
                {statisticsData?.clicks?.map((p: any) => (
                  <Fragment key={p.short}>
                    <div className="p-[4px] py-[10px] bg-customColor6">
                      {p.short}
                    </div>
                    <div className="p-[4px] py-[10px] bg-customColor6">
                      {p.original}
                    </div>
                    <div className="p-[4px] py-[10px] bg-customColor6">
                      {p.clicks}
                    </div>
                  </Fragment>
                ))}
              </div>
            )}
          </div>

          {/* No analytics available message */}
          {(!analyticsData ||
            !Array.isArray(analyticsData) ||
            analyticsData.length === 0) &&
            (!statisticsData?.clicks || statisticsData.clicks.length === 0) && (
              <div className="text-center text-gray-400 py-[20px]">
                {publication?.kind === 'published' &&
                publication.provider === 'facebook'
                  ? t(
                      'facebook_performance_unavailable',
                      'Performance metrics are not available for this Facebook post.'
                    )
                  : t(
                      'no_statistics_available',
                      'No statistics available for this post'
                    )}
              </div>
            )}
        </div>
      )}
    </div>
  );
};
