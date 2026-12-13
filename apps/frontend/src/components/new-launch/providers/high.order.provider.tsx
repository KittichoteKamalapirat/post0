'use client';

import React, {
  FC,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from 'react';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { IsOptional } from 'class-validator';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { capitalize } from 'lodash';
import { IntegrationContext } from '@post0/frontend/components/launches/helpers/use.integration';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { InternalChannels } from '@post0/frontend/components/launches/internal.channels';
import { createPortal } from 'react-dom';
import type { FollowUpCapability } from '@post0/frontend/components/new-launch/providers/follow-up-policy';
import {
  normalizeFollowUpCapability,
  projectFollowUpValues,
} from '@post0/frontend/components/new-launch/providers/follow-up-policy';

class Empty {
  @IsOptional()
  empty: string;
}

export { PostComment } from '@post0/frontend/components/new-launch/providers/post-comment.enum';
import { PostComment } from '@post0/frontend/components/new-launch/providers/post-comment.enum';

interface CharacterCondition {
  format: 'no-pictures' | 'with-pictures';
  type: 'post' | 'comment';
  maximumCharacters: number;
}

/**
 * How a channel will show one media item: in full, cropped in the feed,
 * with bars around it, as a different format (info), or rejected.
 * `frame` is the aspect ratio (width / height) of what the feed shows.
 */
export interface MediaFit {
  status: 'fits' | 'cropped' | 'bars' | 'info' | 'rejected';
  message: string;
  frame?: number;
}

// One media item of a post as the composer knows it. Sizes arrive once the
// browser has read the file.
export interface MediaInfo {
  video: boolean;
  width?: number;
  height?: number;
  duration?: number;
}

// What a channel will publish, in plain words: the format it picks from the
// media and settings, and where the shared caption ends up. `formats` lists
// the formats the person can switch between, with the settings each sets.
export interface ChannelBrief {
  format: string;
  caption: string;
  // the format publishes no caption, like a Story
  captionHidden?: boolean;
  formats?: Array<{
    label: string;
    settings: Record<string, any>;
    active: boolean;
  }>;
}

export interface ChannelAbout {
  text: string;
  // the kinds of posts it takes, like Video or Images
  kinds: string[];
}

export type DescribeChannel = (input: {
  settings: Record<string, any>;
  media: MediaInfo[];
}) => ChannelBrief;

export interface MediaFitInput {
  width: number;
  height: number;
  video: boolean;
  // seconds, only known for videos
  duration?: number;
}

export const withProvider = function <T extends object>(params: {
  comments?: FollowUpCapability;
  postComment: PostComment;
  minimumCharacters: CharacterCondition[];
  SettingsComponent: FC<{
    values?: any;
  }> | null;
  CustomPreviewComponent?: FC<{
    maximumCharacters?: number;
  }>;
  dto?: any;
  maximumCharacters?: number | ((settings: any) => number);
  inlineImages?: boolean | ((values: any) => boolean);
  // Post0: checks that need the browser (e.g. reading a video's duration)
  // run before the server validation in the composer.
  checkValidity?: (
    value: Array<Array<{ path: string; thumbnail?: string }>>,
    settings: any,
    additionalSettings: any
  ) => Promise<string | true>;
  // Post0: how this channel displays a media item, shown in the media viewer.
  // `total` is the number of media items in the post.
  mediaFit?: (media: MediaFitInput, total: number, settings: any) => MediaFit;
  describe?: DescribeChannel;
  // Post0: what the platform posts, shown on its Connect card
  about?: ChannelAbout;
  // Post0: what a setting that is still missing is called in the composer,
  // like { privacy_level: 'an audience' }. Settings that share a name are
  // counted once. A setting with no name is its field name in words.
  fieldLabels?: Record<string, string>;
}) {
  const {
    postComment,
    SettingsComponent,
    CustomPreviewComponent,
    dto,
    maximumCharacters,
    checkValidity,
  } = params;
  const comments = normalizeFollowUpCapability(params.comments);

  const Wrapped = forwardRef((props: { id: string }, ref) => {
    const fetch = useFetch();
    const {
      current,
      selectedIntegration,
      internal,
      global,
      date,
      isGlobal,
      setTotalChars,
      justCurrent,
      allIntegrations,
      setPostComment,
      setEditor,
      setInlineImages,
      dummy,
      setChars,
      setComments,
      setChannelState,
      setOpenChannel,
    } = useLaunchStore(
      useShallow((state) => ({
        date: state.channelDates[props.id] || state.date,
        global: state.global,
        dummy: state.dummy,
        internal: state.internal.find((p) => p.integration.id === props.id),
        integrations: state.selectedIntegrations,
        allIntegrations: state.integrations,
        setChannelState: state.setChannelState,
        setOpenChannel: state.setOpenChannel,
        justCurrent: state.current,
        current: state.current === props.id,
        isGlobal: state.current === 'global',
        setComments: state.setComments,
        setTotalChars: state.setTotalChars,
        setPostComment: state.setPostComment,
        setEditor: state.setEditor,
        setInlineImages: state.setInlineImages,
        setChars: state.setChars,
        selectedIntegration: state.selectedIntegrations.find(
          (p) => p.integration.id === props.id
        ),
      }))
    );

    useEffect(() => {
      if (!setTotalChars) {
        return;
      }

      setChars(
        props.id,
        typeof maximumCharacters === 'number'
          ? maximumCharacters
          : maximumCharacters(
              JSON.parse(
                selectedIntegration.integration.additionalSettings || '[]'
              )
            )
      );

      if (isGlobal) {
        setPostComment(PostComment.ALL);
        setTotalChars(0);
        setEditor('normal');
        setInlineImages(false);
      }

      if (current) {
        setComments(comments);
        setEditor(selectedIntegration?.integration.editor);
        setPostComment(postComment);
        setTotalChars(
          typeof maximumCharacters === 'number'
            ? maximumCharacters
            : maximumCharacters(
                JSON.parse(
                  selectedIntegration.integration.additionalSettings || '[]'
                )
              )
        );
      }
    }, [justCurrent, current, isGlobal, setTotalChars]);

    // the composer renders a place for each channel's settings, in its row
    const [settingsTarget, setSettingsTarget] = useState<Element | null>(null);
    useEffect(() => {
      setSettingsTarget(
        document.getElementById(`channel-settings-${props.id}`)
      );
    });

    const getInternalPlugs = useCallback(async () => {
      return (
        await fetch(
          `/integrations/${selectedIntegration.integration.identifier}/internal-plugs`
        )
      ).json();
    }, [selectedIntegration.integration.identifier]);
    const { data } = useSWR(
      `internal-${selectedIntegration.integration.identifier}`,
      getInternalPlugs,
      {
        revalidateOnReconnect: true,
      }
    );

    const value = useMemo(() => {
      if (internal?.integrationValue?.length) {
        return internal.integrationValue;
      }

      return global;
    }, [internal, global, isGlobal]);
    const providerValue = useMemo(
      () => projectFollowUpValues(value, comments),
      [value, comments]
    );

    const form = useForm({
      resolver: classValidatorResolver(dto || Empty),
      ...(Object.keys(selectedIntegration.settings).length > 0
        ? { values: { ...selectedIntegration.settings } }
        : {}),
      mode: 'all',
      criteriaMode: 'all',
      reValidateMode: 'onChange',
    });

    const { isDirty } = form.formState;
    const values = useWatch({ control: form.control });

    // the composer shows each channel's format and what it still needs
    // without marking the form's fields as wrong
    useEffect(() => {
      let active = true;
      const settings = { ...values };
      const check = dto
        ? classValidatorResolver(dto)(settings, undefined, {
            fields: {},
            shouldUseNativeValidation: false,
          })
        : Promise.resolve({ errors: {} });
      check.then(({ errors }) => {
        if (active) {
          setChannelState(props.id, {
            dirty: isDirty,
            settings,
            missing: Object.keys(errors || {}),
          });
        }
      });
      return () => {
        active = false;
      };
    }, [values, isDirty]);

    // the post settings can turn inline images on, like an X article
    const inlineImages =
      typeof params.inlineImages === 'function'
        ? params.inlineImages(values)
        : !!params.inlineImages;
    useEffect(() => {
      if (current) {
        setInlineImages(inlineImages);
      }
    }, [current, inlineImages]);

    const showRow = () => {
      setOpenChannel(props.id);
      document
        .getElementById(`channel-row-${props.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    useImperativeHandle(
      ref,
      () => ({
        isValid: async () => {
          const settings = form.getValues();
          return {
            id: props.id,
            identifier: selectedIntegration.integration.identifier,
            integration: selectedIntegration.integration,
            valid: await form.trigger(),
            err: form.formState.errors,
            settings,
            values: providerValue,
            maximumCharacters:
              typeof maximumCharacters === 'number'
                ? maximumCharacters
                : maximumCharacters(
                    JSON.parse(
                      selectedIntegration.integration.additionalSettings || '[]'
                    )
                  ),
          };
        },
        getValues: () => {
          return {
            id: props.id,
            identifier: selectedIntegration.integration.identifier,
            values: providerValue,
            settings: form.getValues(),
          };
        },
        trigger: () => {
          return form.trigger();
        },
        clientCheck: async (): Promise<string | true> => {
          if (!checkValidity) {
            return true;
          }
          try {
            return await checkValidity(
              providerValue.map((p) => p.media || []),
              form.getValues(),
              JSON.parse(
                selectedIntegration.integration.additionalSettings || '[]'
              )
            );
          } catch (e: any) {
            return e?.message ?? 'Provider validation could not be completed.';
          }
        },
        // a save that failed on this channel brings it into view, with its
        // settings showing what is wrong
        fix: () => {
          showRow();
          form.trigger();
        },
        preview: showRow,
        // the composer switches a channel's format from outside its form
        setSettings: (settings: Record<string, any>) => {
          for (const [name, value] of Object.entries(settings)) {
            form.setValue(name, value, {
              shouldDirty: true,
              shouldValidate: true,
            });
          }
        },
      }),
      [providerValue]
    );

    return (
      <IntegrationContext.Provider
        value={{
          date,
          integration: selectedIntegration.integration,
          allIntegrations,
          value: providerValue.map((p) => ({
            id: p.id,
            content: p.content,
            image: p.media,
          })),
        }}
      >
        <FormProvider {...form}>
          {!!settingsTarget &&
            (SettingsComponent || !!data?.internalPlugs?.length) &&
            createPortal(
              <div data-id={props.id} className="flex flex-col">
                {SettingsComponent && <SettingsComponent />}
                {!!data?.internalPlugs?.length && !dummy && (
                  <InternalChannels plugs={data?.internalPlugs} />
                )}
              </div>,
              settingsTarget
            )}
        </FormProvider>
      </IntegrationContext.Provider>
    );
  });

  // Expose the settings configuration as static metadata so the preview /
  // mobile settings page can render <SettingsComponent /> in isolation
  // without pulling the launch store + DOM portals.
  (Wrapped as any).__settings = {
    SettingsComponent,
    CustomPreviewComponent,
    dto,
    postComment,
    comments,
    maximumCharacters,
    mediaFit: params.mediaFit,
    describe: params.describe,
    about: params.about,
    fieldLabels: params.fieldLabels,
  };

  return Wrapped;
};

// how a platform spells its name, from its channel's identifier
// ("instagram-standalone" is Instagram). Where the backend's provider list is
// at hand, its `name` is the one to show; this is the fallback everywhere else.
const PLATFORM_NAMES: Record<string, string> = {
  tiktok: 'TikTok',
  'tiktok-business': 'TikTok Business',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  gmb: 'Google Business',
};
export const platformName = (identifier: string) => {
  const platform = identifier.split('-')[0];
  return (
    PLATFORM_NAMES[identifier] ||
    PLATFORM_NAMES[platform] ||
    capitalize(platform)
  );
};

/** Pulls the settings metadata off a withProvider-wrapped component. */
export const getProviderSettingsMeta = (component: unknown) => {
  return (component as any)?.__settings as
    | {
        SettingsComponent: FC<{ values?: any }> | null;
        CustomPreviewComponent?: FC<{ maximumCharacters?: number }>;
        dto?: any;
        postComment: PostComment;
        comments: FollowUpCapability;
        maximumCharacters?: number | ((settings: any) => number);
        mediaFit?: (
          media: MediaFitInput,
          total: number,
          settings: any
        ) => MediaFit;
        describe?: DescribeChannel;
        about?: ChannelAbout;
        fieldLabels?: Record<string, string>;
      }
    | undefined;
};
