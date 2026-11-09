'use client';

import React, {
  FC,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
} from 'react';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { IsOptional } from 'class-validator';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { GeneralPreviewComponent } from '@gitroom/frontend/components/launches/general.preview.component';
import { IntegrationContext } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { InternalChannels } from '@gitroom/frontend/components/launches/internal.channels';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import SafeImage from '@gitroom/react/helpers/safe.image';
import type { FollowUpCapability } from '@gitroom/frontend/components/new-launch/providers/follow-up-policy';
import {
  normalizeFollowUpCapability,
  projectFollowUpValues,
} from '@gitroom/frontend/components/new-launch/providers/follow-up-policy';
import { useMediaSettingsValues } from '@gitroom/frontend/components/new-launch/media.settings.section';

class Empty {
  @IsOptional()
  empty: string;
}

export { PostComment } from '@gitroom/frontend/components/new-launch/providers/post-comment.enum';
import { PostComment } from '@gitroom/frontend/components/new-launch/providers/post-comment.enum';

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
    const t = useT();
    const fetch = useFetch();
    const {
      current,
      selectedIntegration,
      setCurrent,
      internal,
      global,
      date,
      isGlobal,
      tab,
      setTotalChars,
      justCurrent,
      allIntegrations,
      setPostComment,
      setEditor,
      setInlineImages,
      dummy,
      setChars,
      setComments,
      setHide,
    } = useLaunchStore(
      useShallow((state) => ({
        date: state.channelDates[props.id] || state.date,
        tab: state.tab,
        global: state.global,
        dummy: state.dummy,
        internal: state.internal.find((p) => p.integration.id === props.id),
        integrations: state.selectedIntegrations,
        setHide: state.setHide,
        allIntegrations: state.integrations,
        justCurrent: state.current,
        current: state.current === props.id,
        isGlobal: state.current === 'global',
        setCurrent: state.setCurrent,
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

    const hasMediaSettings = useMediaSettingsValues().some(
      (p) => p.media?.length
    );

    const getInternalPlugs = useCallback(async () => {
      return (
        await fetch(
          `/integrations/${selectedIntegration.integration.identifier}/internal-plugs`
        )
      ).json();
    }, [selectedIntegration.integration.identifier]);
    const { data, isLoading } = useSWR(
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

    // the post settings can turn inline images on, like an X article
    const values = useWatch({
      control: form.control,
      disabled: typeof params.inlineImages !== 'function',
    });
    const inlineImages =
      typeof params.inlineImages === 'function'
        ? params.inlineImages(values)
        : !!params.inlineImages;
    useEffect(() => {
      if (current) {
        setInlineImages(inlineImages);
      }
    }, [current, inlineImages]);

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
          setCurrent(props.id);
          setHide(true);
          form.trigger();
        },
        preview: () => {
          setCurrent(props.id);
          setHide(true);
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
          <div
            className={clsx(
              'border border-borderPreview rounded-[12px] shadow-previewShadow',
              !current && 'hidden'
            )}
          >
            {current &&
              (tab === 0 ||
                (!SettingsComponent && !data?.internalPlugs?.length)) &&
              !value?.[0]?.content?.length && (
                <div>
                  {t(
                    'start_writing_your_post',
                    'Start writing your post for a preview'
                  )}
                </div>
              )}
            {current &&
              (tab === 0 ||
                (!SettingsComponent && !data?.internalPlugs?.length)) &&
              !!value?.[0]?.content?.length &&
              (CustomPreviewComponent ? (
                <CustomPreviewComponent
                  maximumCharacters={
                    typeof maximumCharacters === 'number'
                      ? maximumCharacters
                      : maximumCharacters(
                          JSON.parse(
                            selectedIntegration.integration
                              .additionalSettings || '[]'
                          )
                        )
                  }
                />
              ) : (
                <GeneralPreviewComponent
                  maximumCharacters={
                    typeof maximumCharacters === 'number'
                      ? maximumCharacters
                      : maximumCharacters(
                          JSON.parse(
                            selectedIntegration.integration
                              .additionalSettings || '[]'
                          )
                        )
                  }
                />
              ))}
            {(SettingsComponent || !!data?.internalPlugs?.length) &&
              createPortal(
                <div data-id={props.id} className={isGlobal ? 'bg-newSettings pb-[12px] px-[12px] mobile:bg-transparent mobile:px-[16px]' : 'hidden bg-newSettings px-[12px] pb-[12px] mobile:bg-transparent mobile:px-[16px]'}>
                  {isGlobal && (
                    <style>{`#wrapper-settings {display: flex !important} #social-empty {display: block !important;}`}</style>
                  )}
                  {isGlobal && (
                    <div className="flex py-[20px] items-center gap-[15px]">
                      <div className="relative">
                        <SafeImage
                          alt={selectedIntegration?.integration.name!}
                          width={42}
                          height={42}
                          className="min-w-[42px] min-h-[42px] w-[42px] h-[42px] rounded-full"
                          src={selectedIntegration?.integration.picture}
                        />
                        <SafeImage
                          alt={selectedIntegration?.integration.identifier}
                          width={16}
                          height={16}
                          className="rounded-[16px] min-w-[16px] min-h-[16px] w-[16px] h-[16px] absolute bottom-0 end-0"
                          src={`/icons/platforms/${selectedIntegration?.integration.identifier}.png`}
                        />
                      </div>
                      <div className="text-[20px]">
                        {selectedIntegration?.integration.name}
                      </div>
                    </div>
                  )}
                  <SettingsComponent />
                  {!!data?.internalPlugs?.length && !dummy && (
                    <InternalChannels plugs={data?.internalPlugs} />
                  )}
                </div>,
                document.querySelector('#social-settings') ||
                  document.createElement('div')
              )}
            {current &&
              !SettingsComponent &&
              !hasMediaSettings &&
              createPortal(
                <style>{`#wrapper-settings {display: none !important;} #social-empty {display: block !important;}`}</style>,
                document.querySelector('#social-settings') ||
                  document.createElement('div')
              )}
          </div>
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
  };

  return Wrapped;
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
      }
    | undefined;
};
