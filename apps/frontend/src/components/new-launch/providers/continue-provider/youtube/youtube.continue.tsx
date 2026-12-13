'use client';

import { useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { Button } from '@post0/react/form/button';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { withContinueProvider } from '../with-continue-provider';

interface YoutubeItem {
  id: string;
  name: string;
  username?: string;
  subscriberCount?: string;
  picture?: {
    data: {
      url: string;
    };
  };
}

interface YoutubeSelection {
  id: string;
}

export const YoutubeContinue = withContinueProvider<
  YoutubeItem,
  YoutubeSelection
>({
  endpoint: 'pages',
  swrKey: 'load-youtube-channels',
  titleKey: 'choose_youtube_channel',
  titleDefault: 'Choose a YouTube channel',
  EmptyState: function YoutubeEmpty({
    alreadyConnected,
    retry,
    checking,
    failed,
  }) {
    const fetch = useFetch();
    const t = useT();
    const [opening, setOpening] = useState(false);
    const [authFailed, setAuthFailed] = useState(false);

    async function switchAccount() {
      setOpening(true);
      setAuthFailed(false);
      try {
        const response = await fetch('/integrations/social/youtube');
        const { url, err } = await response.json();
        if (!response.ok || err || !url)
          throw new Error('Authorization failed');
        window.location.assign(url);
      } catch {
        setOpening(false);
        setAuthFailed(true);
      }
    }

    return (
      <div className="flex flex-col items-center gap-4 py-2 text-center text-textColor">
        <h2
          role="status"
          className="text-[22px] font-bold leading-tight tracking-tight"
        >
          {checking
            ? t('checking_youtube', 'Checking for YouTube channels…')
            : failed
            ? t('youtube_check_failed', 'Couldn’t load YouTube channels')
            : alreadyConnected
            ? t('youtube_all_connected', 'These channels are already connected')
            : t('youtube_none_available', 'No YouTube channels found')}
        </h2>
        {!checking && (
          <>
            <p className="max-w-sm text-base leading-6">
              {retry
                ? t(
                    'youtube_owner_account',
                    'Choose the Google account that manages the channel you want to add.'
                  )
                : t(
                    'youtube_return_to_app',
                    'Return to Post0 and try again with the Google account that manages your channel.'
                  )}
            </p>
            {authFailed && (
              <p role="alert">
                {t(
                  'youtube_auth_error',
                  'Couldn’t open Google. Please try again.'
                )}
              </p>
            )}
            {retry && (
              <>
                <Button
                  className="min-h-12 w-full"
                  disabled={opening}
                  loading={opening}
                  onClick={switchAccount}
                >
                  {t('youtube_switch_account', 'Use another Google account')}
                </Button>
                <button
                  type="button"
                  className="min-h-11 font-semibold underline"
                  disabled={opening}
                  onClick={retry}
                >
                  {t('youtube_check_again', 'Check again')}
                </button>
              </>
            )}
            {!alreadyConnected && !failed && (
              <a
                href="https://support.google.com/youtube/answer/164686"
                target="_blank"
                rel="noopener noreferrer"
                className={
                  retry
                    ? 'text-sm underline'
                    : 'flex min-h-12 w-full items-center justify-center rounded-full bg-black font-semibold text-white'
                }
              >
                {t('youtube_create_help', 'How to create a YouTube channel')}
              </a>
            )}
          </>
        )}
      </div>
    );
  },
  getItemId: (item) => item.id,
  getSelectionValue: (item) => ({ id: item.id }),
  transformSaveData: (selection) => selection,
  isSelected: (item, selection) => selection?.id === item.id,
});
