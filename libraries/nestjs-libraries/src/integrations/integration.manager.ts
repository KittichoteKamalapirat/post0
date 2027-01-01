import 'reflect-metadata';

import { Injectable } from '@nestjs/common';
import { SocialProvider } from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import { YoutubeProvider } from '@post0/nestjs-libraries/integrations/social/youtube.provider';
import { TiktokProvider } from '@post0/nestjs-libraries/integrations/social/tiktok.provider';
import { InstagramStandaloneProvider } from '@post0/nestjs-libraries/integrations/social/instagram.standalone.provider';
import { FacebookProvider } from '@post0/nestjs-libraries/integrations/social/facebook.provider';
import { ThreadsProvider } from '@post0/nestjs-libraries/integrations/social/threads.provider';
import { LinkedinProvider } from '@post0/nestjs-libraries/integrations/social/linkedin.provider';
import { XProvider } from '@post0/nestjs-libraries/integrations/social/x.provider';
import { PinterestProvider } from '@post0/nestjs-libraries/integrations/social/pinterest.provider';
import { SocialAbstract } from '@post0/nestjs-libraries/integrations/social.abstract';
import {
  POST0_PLATFORM_IDENTIFIERS,
  Post0PlatformIdentifier,
} from '@post0/nestjs-libraries/integrations/post0-platform.policy';

const post0Providers: Record<
  Post0PlatformIdentifier,
  SocialAbstract & SocialProvider
> = {
  'instagram-standalone': new InstagramStandaloneProvider(),
  tiktok: new TiktokProvider(),
  youtube: new YoutubeProvider(),
  facebook: new FacebookProvider(),
  threads: new ThreadsProvider(),
  linkedin: new LinkedinProvider(),
  x: new XProvider(),
  pinterest: new PinterestProvider(),
};

export const socialIntegrationList = POST0_PLATFORM_IDENTIFIERS.map(
  (identifier) => post0Providers[identifier]
);

@Injectable()
export class IntegrationManager {
  // Both are env-driven so cloud and self-hosted instances can differ:
  // HIDDEN_PROVIDERS ("tiktok,x") hides providers from the add-channel screen,
  // MIGRATE_PROVIDERS ("tiktok:tiktok-business") routes a reconnect of the old
  // provider through the new provider's OAuth and migrates the channel in
  // place, keeping its id, scheduled posts and settings.
  isHiddenProvider(identifier: string) {
    return (process.env.HIDDEN_PROVIDERS || '')
      .split(',')
      .map((p) => p.trim())
      .includes(identifier);
  }

  // Note: a target provider that implements `reConnect` is not supported - the
  // connect callback would run reConnect with the old app-scoped id before the
  // migration is attempted.
  getMigrationTarget(identifier: string): string | undefined {
    const [, target] =
      (process.env.MIGRATE_PROVIDERS || '')
        .split(',')
        .map((p) => p.trim().split(':'))
        .find(([from, to]) => from === identifier && !!to) || [];

    return target &&
      target !== identifier &&
      this.getAllowedSocialsIntegrations().includes(target)
      ? target
      : undefined;
  }

  // Reverse lookup of MIGRATE_PROVIDERS: the providers whose channels a fresh
  // connect of `identifier` should adopt instead of creating a duplicate.
  getMigrationSources(identifier: string): string[] {
    return (process.env.MIGRATE_PROVIDERS || '')
      .split(',')
      .map((p) => p.trim().split(':'))
      .filter(
        ([from, to]) =>
          to === identifier &&
          !!from &&
          from !== identifier &&
          this.getAllowedSocialsIntegrations().includes(from)
      )
      .map(([from]) => from);
  }

  async getAllIntegrations() {
    return {
      social: await Promise.all(
        socialIntegrationList
          .filter(
            (p) => p.isConnectable() && !this.isHiddenProvider(p.identifier)
          )
          .map(async (p) => ({
            name: p.name,
            identifier: p.identifier,
            toolTip: p.toolTip,
            editor: p.editor,
            isExternal: !!p.externalUrl,
            isWeb3: !!p.isWeb3,
            isChromeExtension: !!p.isChromeExtension,
            ...(p.extensionCookies
              ? { extensionCookies: p.extensionCookies }
              : {}),
            ...(p.customFields ? { customFields: await p.customFields() } : {}),
          }))
      ),
      article: [] as any[],
    };
  }

  getAllTools(): {
    [key: string]: {
      description: string;
      dataSchema: any;
      methodName: string;
    }[];
  } {
    return socialIntegrationList.reduce(
      (all, current) => ({
        ...all,
        [current.identifier]:
          Reflect.getMetadata('custom:tool', current.constructor.prototype) ||
          [],
      }),
      {}
    );
  }

  // POST /integrations/function runs a provider method by name with the
  // channel's token as its first argument, so only @Tool methods and the ones
  // marked @DashboardFunction may be run that way.
  isDashboardCallable(provider: SocialProvider, methodName: string) {
    if (typeof (provider as any)[methodName] !== 'function') {
      return false;
    }

    const isTool = this.getAllTools()[provider.identifier]?.some(
      (p) => p.methodName === methodName
    );

    return (
      isTool ||
      !!Reflect.getMetadata(
        'custom:dashboard_function',
        provider.constructor.prototype,
        methodName
      )
    );
  }

  getAllRulesDescription(): {
    [key: string]: string;
  } {
    return socialIntegrationList.reduce(
      (all, current) => ({
        ...all,
        [current.identifier]:
          Reflect.getMetadata(
            'custom:rules:description',
            current.constructor
          ) || '',
      }),
      {}
    );
  }

  getAllPlugs() {
    return socialIntegrationList
      .map((p) => {
        return {
          name: p.name,
          identifier: p.identifier,
          plugs: (
            Reflect.getMetadata('custom:plug', p.constructor.prototype) || []
          )
            .filter((f: any) => !f.disabled)
            .map((p: any) => ({
              ...p,
              fields: p.fields.map((c: any) => ({
                ...c,
                validation: c?.validation?.toString(),
              })),
            })),
        };
      })
      .filter((f) => f.plugs.length);
  }

  getInternalPlugs(providerName: string) {
    const p = socialIntegrationList.find((p) => p.identifier === providerName)!;
    return {
      internalPlugs:
        (
          Reflect.getMetadata(
            'custom:internal_plug',
            p.constructor.prototype
          ) || []
        ).filter((f: any) => !f.disabled) || [],
    };
  }

  getAllowedSocialsIntegrations() {
    return socialIntegrationList.map((p) => p.identifier);
  }
  // Names of the platforms whose channels Post0 may grade, each once
  getGradeAccountPlatforms() {
    return [
      ...new Set(
        socialIntegrationList
          .filter(
            (p) => !!p.gradeAccount && !this.isHiddenProvider(p.identifier)
          )
          .map((p) => p.name)
      ),
    ];
  }
  getViewMilestoneProviders() {
    return socialIntegrationList
      .filter((p) => !!p.viewMilestones && !this.isHiddenProvider(p.identifier))
      .map((p) => p.identifier);
  }
  // Names of the platforms whose comments Post0 can read and answer, each once
  getCommentPlatforms() {
    return [
      ...new Set(
        socialIntegrationList
          .filter(
            (p) =>
              !!p.getComments &&
              p.commentsOpen() &&
              !this.isHiddenProvider(p.identifier)
          )
          // the second line of a name says how the channel is connected
          .map((p) => p.name.split('\n')[0])
      ),
    ];
  }
  getChannelInformationProviders() {
    return socialIntegrationList
      .filter((p) => !!p.channelInformation)
      .map((p) => p.identifier);
  }
  getLinkInformationProviders() {
    return socialIntegrationList.filter((p) => !!p.linkInformation);
  }
  getSocialIntegration(integration: string): SocialProvider {
    return socialIntegrationList.find((i) => i.identifier === integration)!;
  }
}
