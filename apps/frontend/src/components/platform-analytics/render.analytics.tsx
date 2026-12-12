import { FC, useCallback, useMemo } from 'react';
import { Integration } from '@prisma/client';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { ChartSocial } from '@post0/frontend/components/analytics/chart-social';
import { LoadingComponent } from '@post0/frontend/components/layout/loading';
import { useT } from '@post0/react/translation/get.transation.service.client';

interface AnalyticsDataItem {
  label: string;
  data: Array<{ total: number; date: string }>;
  average?: boolean;
  percentageChange?: number;
}

const useAnalytics = (integration: Integration, date: number) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch(`/analytics/${integration.id}?date=${date}`);
    const body = await response.json();
    if (!response.ok) {
      const unavailable =
        body?.code === 'ANALYTICS_UNAVAILABLE' &&
        typeof body.message === 'string';
      throw Object.assign(
        new Error(unavailable ? body.message : 'Analytics request failed'),
        { code: unavailable ? 'ANALYTICS_UNAVAILABLE' : undefined }
      );
    }
    return body;
  }, [fetch, integration.id, date]);

  return useSWR<AnalyticsDataItem[], Error & { code?: string }>(
    `/analytics-${integration.id}-${date}`,
    load,
    {
      refreshInterval: 0,
      refreshWhenHidden: false,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      refreshWhenOffline: false,
      revalidateOnMount: true,
      shouldRetryOnError: (error) => error.code !== 'ANALYTICS_UNAVAILABLE',
    }
  );
};

const TrendIndicator: FC<{ value: number; average?: boolean }> = ({
  value,
  average,
}) => {
  if (value === 0) return null;

  const isPositive = value > 0;
  const displayValue = Math.abs(value).toFixed(1);

  return (
    <div
      className={`flex items-center gap-[4px] text-[13px] font-medium ${
        isPositive ? 'text-[#32d583]' : 'text-[#f97066]'
      }`}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        className={isPositive ? '' : 'rotate-180'}
      >
        <path
          d="M6 2.5L10 7.5H2L6 2.5Z"
          fill="currentColor"
        />
      </svg>
      <span>
        {displayValue}
        {average ? 'pp' : '%'}
      </span>
    </div>
  );
};

const AnalyticsCard: FC<{
  item: AnalyticsDataItem;
  total: string | number;
  index: number;
}> = ({ item, total, index }) => {
  const colorVariants = ['purple', 'green', 'blue'] as const;
  const color = colorVariants[index % colorVariants.length];

  const hasDataPoints = item.data.length >= 1;

  return (
    <div className="group relative">
      <div
        className={`
          flex flex-col h-full
          bg-newTableHeader
          border border-newTableBorder
          rounded-[12px]
          overflow-hidden
          transition-all duration-200
          hover:border-btnPrimary/50
        `}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-[16px] pt-[14px] pb-[8px]">
          <div className="flex items-center gap-[10px]">
            <div
              className={`
                w-[8px] h-[8px] rounded-full
                ${color === 'purple' ? 'bg-btnPrimary' : ''}
                ${color === 'green' ? 'bg-[#32d583]' : ''}
                ${color === 'blue' ? 'bg-[#1d9bf0]' : ''}
              `}
            />
            <span className="text-[15px] font-medium text-newTableText">
              {item.label}
            </span>
          </div>
          {item.percentageChange !== undefined && (
            <TrendIndicator value={item.percentageChange} average={item.average} />
          )}
        </div>

        {/* Content */}
        {hasDataPoints ? (
          <>
            {/* Chart */}
            <div className="flex-1 px-[12px] py-[8px]">
              <div className="h-[120px] relative">
                <ChartSocial data={item.data} color={color} key={`chart-${index}`} />
              </div>
            </div>

            {/* Value */}
            <div className="px-[16px] pb-[14px]">
              <div className="text-[36px] leading-[42px] font-semibold tracking-tight">
                {total}
              </div>
            </div>
          </>
        ) : (
          /* Single value display */
          <div className="flex-1 flex flex-col items-center justify-center py-[32px] px-[16px]">
            <div className="text-[48px] leading-[56px] font-semibold tracking-tight">
              {total}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const EmptyState: FC<{ refreshNeeded: boolean; onRefresh: () => void }> = ({
  refreshNeeded,
  onRefresh,
}) => {
  const t = useT();

  return (
    <div className="col-span-full flex flex-col items-center justify-center py-[48px] px-[24px] bg-newTableHeader border border-newTableBorder rounded-[12px] text-center text-post0-ink">
      <div className="w-[48px] h-[48px] mb-[16px] rounded-full bg-post0-fill flex items-center justify-center text-post0-muted">
        {refreshNeeded ? (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M23 4v6h-6M1 20v-6h6" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
        ) : (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 3v18h18" />
            <path d="m7 15 4-4 3 3 5-6" />
          </svg>
        )}
      </div>
      {refreshNeeded ? (
        <>
          <p className="text-[15px] text-post0-muted mb-[16px]">
            {t(
              'this_channel_needs_to_be_refreshed',
              'This channel needs to be refreshed to show analytics.'
            )}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="h-[40px] px-[20px] rounded-full bg-post0-ink text-white text-[14px] font-[600] hover:opacity-90 transition-opacity"
          >
            {t('refresh_channel', 'Refresh channel')}
          </button>
        </>
      ) : (
        <>
          <p className="text-[15px] font-[600]">
            {t('no_analytics_data_period', 'No data for this period yet')}
          </p>
          <p className="text-[13.5px] text-post0-muted mt-[4px]">
            {t(
              'no_analytics_data_hint',
              "The platform hasn't reported anything for this channel yet."
            )}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-[8px] inline-flex h-[40px] items-center text-[14px] text-post0-muted underline underline-offset-4 outline-none transition-colors hover:text-post0-ink focus-visible:ring-2 focus-visible:ring-post0-ink"
          >
            {t('refresh_channel', 'Refresh channel')}
          </button>
        </>
      )}
    </div>
  );
};

export const RenderAnalytics: FC<{
  integration: Integration;
  date: number;
}> = (props) => {
  const { integration, date } = props;
  const fetch = useFetch();
  const { data, error, isLoading } = useAnalytics(integration, date);
  const t = useT();

  const refreshChannel = useCallback(
    (
        integrationData: Integration & {
          identifier: string;
        }
      ) =>
      async () => {
        const { url } = await (
          await fetch(
            `/integrations/social/${integrationData.identifier}?refresh=${integrationData.internalId}`,
            {
              method: 'GET',
            }
          )
        ).json();
        window.location.href = url;
      },
    []
  );

  const totals = useMemo(() => {
    return data?.map((p: AnalyticsDataItem) => {
      const value =
        (p?.data.reduce((acc: number, curr: { total: number }) => acc + curr.total, 0) || 0) /
        (p.average ? p.data.length : 1);
      if (p.average) {
        return value.toFixed(2) + '%';
      }
      return new Intl.NumberFormat().format(Math.round(value));
    });
  }, [data]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-[48px]">
        <LoadingComponent />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="status"
        className="py-[48px] px-[24px] text-center text-[15px] text-newTableText bg-newTableHeader border border-newTableBorder rounded-[12px]"
      >
        {error.code === 'ANALYTICS_UNAVAILABLE'
          ? error.message
          : t(
              'analytics_load_failed',
              'Analytics could not be loaded. Try again later.'
            )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[16px]">
      {data?.length === 0 && (
        <EmptyState
          refreshNeeded={!!integration.refreshNeeded}
          onRefresh={refreshChannel(integration as any)}
        />
      )}
      {data?.map((item: AnalyticsDataItem, index: number) => (
        <AnalyticsCard
          key={`analytics-${index}`}
          item={item}
          total={totals[index]}
          index={index}
        />
      ))}
    </div>
  );
};
