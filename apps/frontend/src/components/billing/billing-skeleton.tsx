import { SettingsHeader, Skeleton } from '../design/primitives';

export function BillingSkeleton({ free }: { free: boolean }) {
  return (
    <div role="status" aria-label="Loading billing details" className="flex flex-col gap-5">
      <SettingsHeader
        title="Billing & plans"
        description={free
          ? 'You are on the free plan. Upgrade for unlimited videos.'
          : 'Manage your workspace subscription.'}
      />
      {free ? (
        <>
          <Skeleton className="h-11 w-56 self-center rounded-full" />
          <div className="grid gap-4 sm:grid-cols-2">
            {[0, 1].map(i => (
              <div key={i} className="space-y-6 rounded-2xl border border-post0-line bg-white p-6">
                <Skeleton className="w-1/3 h-5" />
                <Skeleton className="w-2/3 h-10" />
                <Skeleton className="w-1/2 h-4" />
                {[0, 1, 2, 3, 4].map(j => <Skeleton key={j} className="h-4 w-4/5" />)}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="rounded-2xl border border-post0-line bg-white p-5 sm:p-7">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </div>
            <div className="my-6 grid grid-cols-2 gap-5 sm:grid-cols-4">
              {['w-1/2', 'w-2/3', 'w-3/4', 'w-4/5'].map(width => (
                <div key={width} className="py-1 space-y-3">
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className={'h-4 ' + width} />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-post0-line pt-5">
              <div className="w-full max-w-[350px] space-y-2">
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-11 w-44 rounded-full" />
            </div>
          </div>
          {['w-28', 'w-44'].map(width => (
            <div key={width} className="flex items-center justify-between rounded-2xl border border-post0-line bg-white p-5">
              <Skeleton className={'h-5 ' + width} />
              <Skeleton className="h-4 w-4" />
            </div>
          ))}
        </>
      )}
    </div>
  );
}
