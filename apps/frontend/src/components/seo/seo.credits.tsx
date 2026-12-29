'use client';

import { FC, useEffect, useState } from 'react';
import { useSWRConfig } from 'swr';
import { useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { timer } from '@post0/helpers/utils/timer';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import {
  RowButton,
  SectionLabel,
  SettingsCard,
  SettingsEmpty,
  SettingsRow,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  useMounted,
  useSeoCreditPacks,
} from '@post0/frontend/components/seo/use.seo';
import {
  LoadFailed,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import { Problem } from '@post0/frontend/components/seo/seo.form';
import { SeoCredits } from '@post0/frontend/components/seo/seo.types';

// What a workspace has left, buying more, and coming back from paying

// in the currency's minor units, as Stripe counts them
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(amount / 100);

const CreditPacks: FC<{ monthly: boolean }> = ({ monthly }) => {
  const t = useT();
  const fetch = useFetch();
  const { data, error, mutate } = useSeoCreditPacks();
  const [buying, setBuying] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const buy = async (pack: string) => {
    setFailed(false);
    setBuying(pack);
    try {
      const response = await fetch('/seo/credits/checkout', {
        method: 'POST',
        body: JSON.stringify({ pack }),
      });
      if (response.ok) {
        const { url } = await response.json();
        // the buttons stay off while the browser leaves
        window.location.assign(url);
        return;
      }
    } catch {
      // said below
    }
    setFailed(true);
    setBuying(null);
  };

  if (!data) {
    return error ? (
      <LoadFailed
        text={t('seo_packs_load_failed', 'Could not load the credit packs.')}
        onRetry={() => mutate()}
      />
    ) : (
      <div className="flex flex-col gap-[12px]" aria-busy="true">
        <Skeleton className="h-[40px]" />
        <Skeleton className="h-[120px] rounded-[12px]" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[20px] text-post0-ink">
      <p className="text-[14px] leading-[1.45] text-post0-muted">
        {monthly
          ? t(
              'seo_packs_note',
              'One-time payment. Extra credits do not expire and are used after your monthly credits.'
            )
          : t(
              'seo_packs_note_free',
              'One-time payment. Extra credits do not expire and are used after your free credits.'
            )}
      </p>
      <SettingsCard>
        {data.packs.map((pack) => {
          const credits = pack.credits.toLocaleString('en-US');
          const price = money(pack.price * 100, 'usd');
          return (
            <SettingsRow
              key={pack.id}
              label={t('seo_pack_credits', '{{credits}} credits', { credits })}
              description={price}
            >
              <RowButton
                aria-label={t(
                  'seo_buy_pack',
                  'Buy {{credits}} credits for {{price}}',
                  { credits, price }
                )}
                disabled={!!buying}
                onClick={() => void buy(pack.id)}
              >
                {t('seo_buy', 'Buy')}
              </RowButton>
            </SettingsRow>
          );
        })}
      </SettingsCard>
      <Problem
        text={
          failed &&
          t(
            'seo_buy_failed',
            'Could not open the payment page. Please try again.'
          )
        }
      />
      {!!data.purchases.length && (
        <section
          aria-label={t('seo_past_purchases', 'Past purchases')}
          className="flex flex-col gap-[10px]"
        >
          <SectionLabel className="px-[4px]">
            {t('seo_past_purchases', 'Past purchases')}
          </SectionLabel>
          <SettingsCard>
            {data.purchases.map((purchase) => {
              const credits = purchase.credits.toLocaleString('en-US');
              const removed = purchase.removedCredits.toLocaleString('en-US');
              return (
                <SettingsRow
                  key={purchase.id}
                  label={seoDate(purchase.createdAt)}
                  description={
                    purchase.status === 'refunded'
                      ? t(
                          'seo_purchase_refunded',
                          '{{credits}} credits · Refunded',
                          { credits }
                        )
                      : purchase.status === 'partly_refunded'
                      ? t(
                          'seo_purchase_partly_refunded',
                          '{{credits}} credits · Partly refunded, {{removed}} removed',
                          { credits, removed }
                        )
                      : t('seo_pack_credits', '{{credits}} credits', {
                          credits,
                        })
                  }
                >
                  <div className="shrink-0 text-[13px] text-post0-muted tabular-nums">
                    {money(purchase.amount, purchase.currency)}
                  </div>
                </SettingsRow>
              );
            })}
          </SettingsCard>
        </section>
      )}
    </div>
  );
};

// nothing where packs are not sold, so it can stand next to any way to a plan
export const BuyCredits: FC<{ credits: SeoCredits }> = ({
  credits: { monthly, canBuy },
}) => {
  const t = useT();
  const user = useUser();
  const modals = useModals();

  // the same people who manage billing
  if (
    !canBuy ||
    user?.post0Guest ||
    !['ADMIN', 'SUPERADMIN'].includes(user?.role ?? '')
  ) {
    return null;
  }

  return (
    <RowButton
      onClick={() =>
        modals.openModal({
          title: t('seo_get_more_credits', 'Get more credits'),
          withCloseButton: true,
          size: 460,
          children: <CreditPacks monthly={monthly} />,
        })
      }
    >
      {t('seo_get_more_credits', 'Get more credits')}
    </RowButton>
  );
};

export const CreditsLeft: FC<{
  credits: SeoCredits;
  className?: string;
}> = ({ credits, className }) => {
  const t = useT();
  const { left, limit, monthly, extra } = credits;

  const text = () => {
    // bought credits do not renew, so they are told apart from the plan's
    if (extra) {
      const values = {
        left: left - extra,
        limit,
        extra: extra.toLocaleString('en-US'),
      };
      return monthly
        ? t(
            'seo_credits_month_extra',
            '{{left}} of {{limit}} monthly credits left · {{extra}} extra',
            values
          )
        : t(
            'seo_credits_once_extra',
            '{{left}} of {{limit}} free credits left · {{extra}} extra',
            values
          );
    }
    return monthly
      ? t(
          'seo_credits_month',
          '{{left}} of {{limit}} credits left this month',
          { left, limit }
        )
      : t('seo_credits_once', '{{left}} of {{limit}} credits left', {
          left,
          limit,
        });
  };

  return (
    <div className={clsx('flex flex-wrap items-center gap-[8px]', className)}>
      <div className="rounded-full bg-post0-fill px-[12px] py-[6px] text-[13px] font-[600] tabular-nums">
        {text()}
      </div>
      <BuyCredits credits={credits} />
    </div>
  );
};

// Back from the payment page. The webhook may not have arrived yet, so the
// server is asked about the checkout until the payment is through
export const PackReturn: FC<{ session: string }> = ({ session }) => {
  const t = useT();
  const fetch = useFetch();
  const mounted = useMounted();
  const { mutate } = useSWRConfig();
  const router = useRouter();
  const returning = useSearchParams().get('session');
  const [outcome, setOutcome] = useState<
    'checking' | 'added' | 'refused' | 'later'
  >('checking');
  const answered = outcome === 'added' || outcome === 'refused';

  // answered, so a refresh must not say it all again. One not confirmed yet
  // keeps its address, and a refresh asks again. A buyer who has moved on
  // stays where they are
  useEffect(() => {
    if (answered && returning) {
      router.replace('/seo');
    }
  }, [answered, returning]);

  useEffect(() => {
    const confirm = async () => {
      for (let tries = 0; tries < 10 && mounted.current; tries++) {
        try {
          const response = await fetch('/seo/credits/confirm', {
            method: 'POST',
            body: JSON.stringify({ session }),
          });
          if (response.ok) {
            const { paid, added } = await response.json();
            if (paid) {
              return added ? 'added' : 'refused';
            }
          } else if (response.status === 404) {
            break;
          }
        } catch {
          // asked again below
        }
        await timer(2000);
      }
      return 'later';
    };

    void confirm().then(async (result) => {
      setOutcome(result);
      // the balance, and what it pauses, is on every read of the page
      await mutate((key) => typeof key === 'string' && key.startsWith('/seo/'));
    });
  }, [session]);

  const text = {
    checking: t('seo_pack_checking', 'Adding your extra credits...'),
    added: t(
      'seo_pack_added',
      'Thank you. Your extra credits were added. A paused weekly check starts again by itself, usually within an hour.'
    ),
    refused: t(
      'seo_pack_refused',
      'We got your payment but could not add the credits. Please contact support and we will fix it.'
    ),
    later: t(
      'seo_pack_later',
      'Your payment is not confirmed yet. Your credits will show here as soon as it is. If they do not, contact support.'
    ),
  };

  return (
    <SettingsEmpty>
      <span role="status">{text[outcome]}</span>
    </SettingsEmpty>
  );
};
