'use client';

import DevtoProvider from '@post0/frontend/components/new-launch/providers/devto/devto.provider';
import XProvider from '@post0/frontend/components/new-launch/providers/x/x.provider';
import LinkedinProvider from '@post0/frontend/components/new-launch/providers/linkedin/linkedin.provider';
import RedditProvider from '@post0/frontend/components/new-launch/providers/reddit/reddit.provider';
import MediumProvider from '@post0/frontend/components/new-launch/providers/medium/medium.provider';
import HashnodeProvider from '@post0/frontend/components/new-launch/providers/hashnode/hashnode.provider';
import FacebookProvider from '@post0/frontend/components/new-launch/providers/facebook/facebook.provider';
import InstagramProvider from '@post0/frontend/components/new-launch/providers/instagram/instagram.collaborators';
import YoutubeProvider from '@post0/frontend/components/new-launch/providers/youtube/youtube.provider';
import TiktokProvider from '@post0/frontend/components/new-launch/providers/tiktok/tiktok.provider';
import PinterestProvider from '@post0/frontend/components/new-launch/providers/pinterest/pinterest.provider';
import DribbbleProvider from '@post0/frontend/components/new-launch/providers/dribbble/dribbble.provider';
import ThreadsProvider from '@post0/frontend/components/new-launch/providers/threads/threads.provider';
import DiscordProvider from '@post0/frontend/components/new-launch/providers/discord/discord.provider';
import SlackProvider from '@post0/frontend/components/new-launch/providers/slack/slack.provider';
import KickProvider from '@post0/frontend/components/new-launch/providers/kick/kick.provider';
import TwitchProvider from '@post0/frontend/components/new-launch/providers/twitch/twitch.provider';
import MastodonProvider from '@post0/frontend/components/new-launch/providers/mastodon/mastodon.provider';
import BlueskyProvider from '@post0/frontend/components/new-launch/providers/bluesky/bluesky.provider';
import LemmyProvider from '@post0/frontend/components/new-launch/providers/lemmy/lemmy.provider';
import WarpcastProvider from '@post0/frontend/components/new-launch/providers/warpcast/warpcast.provider';
import TelegramProvider from '@post0/frontend/components/new-launch/providers/telegram/telegram.provider';
import NostrProvider from '@post0/frontend/components/new-launch/providers/nostr/nostr.provider';
import VkProvider from '@post0/frontend/components/new-launch/providers/vk/vk.provider';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import React, { FC, forwardRef, useEffect, useImperativeHandle } from 'react';
import { Button } from '@post0/react/form/button';
import { PostComment } from '@post0/frontend/components/new-launch/providers/high.order.provider';
import WordpressProvider from '@post0/frontend/components/new-launch/providers/wordpress/wordpress.provider';
import ListmonkProvider from '@post0/frontend/components/new-launch/providers/listmonk/listmonk.provider';
import GmbProvider from '@post0/frontend/components/new-launch/providers/gmb/gmb.provider';
import MoltbookProvider from '@post0/frontend/components/new-launch/providers/moltbook/moltbook.provider';
import SkoolProvider from '@post0/frontend/components/new-launch/providers/skool/skool.provider';
import WhopProvider from '@post0/frontend/components/new-launch/providers/whop/whop.provider';
import MeweProvider from '@post0/frontend/components/new-launch/providers/mewe/mewe.provider';
import TumblrProvider from '@post0/frontend/components/new-launch/providers/tumblr/tumblr.provider';

export const Providers = [
  {
    identifier: 'devto',
    component: DevtoProvider,
  },
  {
    identifier: 'x',
    component: XProvider,
  },
  {
    identifier: 'linkedin',
    component: LinkedinProvider,
  },
  {
    identifier: 'linkedin-page',
    component: LinkedinProvider,
  },
  {
    identifier: 'reddit',
    component: RedditProvider,
  },
  {
    identifier: 'medium',
    component: MediumProvider,
  },
  {
    identifier: 'hashnode',
    component: HashnodeProvider,
  },
  {
    identifier: 'facebook',
    component: FacebookProvider,
  },
  {
    identifier: 'instagram',
    component: InstagramProvider,
  },
  {
    identifier: 'instagram-standalone',
    component: InstagramProvider,
  },
  {
    identifier: 'youtube',
    component: YoutubeProvider,
  },
  {
    identifier: 'tiktok',
    component: TiktokProvider,
  },
  {
    identifier: 'tiktok-business',
    component: TiktokProvider,
  },
  {
    identifier: 'pinterest',
    component: PinterestProvider,
  },
  {
    identifier: 'dribbble',
    component: DribbbleProvider,
  },
  {
    identifier: 'threads',
    component: ThreadsProvider,
  },
  {
    identifier: 'discord',
    component: DiscordProvider,
  },
  {
    identifier: 'slack',
    component: SlackProvider,
  },
  {
    identifier: 'kick',
    component: KickProvider,
  },
  {
    identifier: 'twitch',
    component: TwitchProvider,
  },
  {
    identifier: 'mastodon',
    component: MastodonProvider,
  },
  {
    identifier: 'bluesky',
    component: BlueskyProvider,
  },
  {
    identifier: 'lemmy',
    component: LemmyProvider,
  },
  {
    identifier: 'wrapcast',
    component: WarpcastProvider,
  },
  {
    identifier: 'telegram',
    component: TelegramProvider,
  },
  {
    identifier: 'nostr',
    component: NostrProvider,
  },
  {
    identifier: 'vk',
    component: VkProvider,
  },
  {
    identifier: 'wordpress',
    component: WordpressProvider,
  },
  {
    identifier: 'listmonk',
    component: ListmonkProvider,
  },
  {
    identifier: 'gmb',
    component: GmbProvider,
  },
  {
    identifier: 'moltbook',
    component: MoltbookProvider,
  },
  {
    identifier: 'skool',
    component: SkoolProvider,
  },
  {
    identifier: 'whop',
    component: WhopProvider,
  },
  {
    identifier: 'mewe',
    component: MeweProvider,
  },
  {
    identifier: 'tumblr',
    component: TumblrProvider,
  },
];
export const ShowAllProviders = forwardRef((props, ref) => {
  const selectedIntegrations = useLaunchStore(
    (state) => state.selectedIntegrations
  );

  useImperativeHandle(ref, () => ({
    checkAllValid: async () => {
      return Promise.all(
        selectedIntegrations.map(async (p) => await p.ref?.current.isValid())
      );
    },
    getAllValues: async () => {
      return Promise.all(
        selectedIntegrations.map(async (p) => await p.ref?.current.getValues())
      );
    },
    triggerAll: () => {
      return selectedIntegrations.map(
        async (p) => await p.ref?.current.trigger()
      );
    },
  }));

  return (
    <>
      {selectedIntegrations.map((integration) => {
        const { component: ProviderComponent } = Providers.find(
          (provider) =>
            provider.identifier === integration.integration.identifier
        ) || {
          component: Empty,
        };

        return (
          <ProviderComponent
            ref={integration.ref}
            key={integration.integration.id}
            id={integration.integration.id}
          />
        );
      })}
    </>
  );
});

export const Empty: FC = () => {
  return null;
};
