'use client';

import React, {
  FC,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AddEditModalProps } from '@post0/frontend/components/new-launch/add.edit.modal';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  Providers,
  ShowAllProviders,
} from '@post0/frontend/components/new-launch/providers/show.all.providers';
import { useExistingData } from '@post0/frontend/components/launches/helpers/use.existing.data';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { useToaster } from '@post0/react/toaster/toaster';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { makeId } from '@post0/nestjs-libraries/services/make.is';
import { useFormClose, useModals } from '@post0/frontend/components/layout/new-modal';
import { CopilotPopup } from '@copilotkit/react-ui';
import { useClickOutside } from '@mantine/hooks';
import {
  MoreIcon,
  SparkleIcon,
} from '@post0/frontend/components/ui/icons';
import { DummyCodeComponent } from '@post0/frontend/components/new-launch/dummy.code.component';
import { CreationMethodBadge } from '@post0/frontend/components/launches/creation.method.badge';
import { useCalendarLabel } from '@post0/frontend/components/layout/top.menu';
import { useShortlinkPreference } from '@post0/frontend/components/settings/shortlink-preference.component';
import dayjs from 'dayjs';
import { Button } from '@post0/react/form/button';
import {
  getProviderSettingsMeta,
  platformName,
} from '@post0/frontend/components/new-launch/providers/high.order.provider';
import { deriveFollowUpPolicy } from '@post0/frontend/components/new-launch/providers/follow-up-policy';
import {
  CaptionStep,
  ChannelsStep,
  MediaStep,
  PostToStep,
  readLastChannels,
  saveLastChannels,
  WhenStep,
} from '@post0/frontend/components/new-launch/composer.steps';
import {
  ActionStatus,
  ComposerRail,
  usePreflight,
} from '@post0/frontend/components/new-launch/composer.rail';
import { editorSnapshot, hasEditorChanges, postVersion } from './edit-session';
import { PostStart } from '@post0/frontend/components/new-launch/post.start';
import { tikTokDeclaration } from './providers/tiktok/tiktok-publishing-block';

const TikTokNotice = () => {
  const t = useT();
  const declaration = useLaunchStore(({ selectedIntegrations, channelState }) =>
    tikTokDeclaration(
      selectedIntegrations
        .filter(({ integration }) =>
          ['tiktok', 'tiktok-business'].includes(integration.identifier)
        )
        .map(({ integration }) => channelState[integration.id]?.settings || {})
    )
  );
  if (!declaration) return null;
  return (
    <div className="max-w-[1020px] mx-auto px-[28px] pt-[10px] text-[13px] text-post0-ink mobile:px-[12px]">
      <div>
        {t(
          'by_posting_you_agree_to_tiktoks',
          "By posting, you agree to TikTok's"
        )}{' '}
        {declaration === 'branded' && (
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
      <div className="text-post0-muted">
        After publishing, TikTok may take a few minutes to process and
        display your post.
      </div>
    </div>
  );
};

export const ManageModal: FC<AddEditModalProps> = (props) => {
  const t = useT();
  const fetch = useFetch();
  const ref = useRef(null);
  const existingData = useExistingData();
  const [loading, setLoading] = useState(false);
  const toaster = useToaster();
  const modal = useModals();
  const { data: shortlinkPreferenceData } = useShortlinkPreference();

  const { addEditSets, mutate, customClose, dummy, onSaved } = props;
  const calendarLabel = useCalendarLabel();
  // a new post starts from "What are you posting?"
  const [started, setStarted] = useState(() => {
    const first = useLaunchStore.getState().global[0];
    return (
      !!existingData.integration ||
      !!addEditSets ||
      !!dummy ||
      !!first?.content ||
      !!first?.media?.length
    );
  });
  const [postNow, setPostNow] = useState(false);
  // the assistant opens by remounting its popup, run is part of the key
  const [assistant, setAssistant] = useState({ open: false, run: 0 });
  const openAssistant = useCallback(
    () => setAssistant((a) => ({ open: true, run: a.run + 1 })),
    []
  );
  // phones keep the secondary actions in a menu
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useClickOutside(() => setMenuOpen(false));
  // the checks only turn red once the person tried to schedule
  const [attempted, setAttempted] = useState(false);

  const {
    selectedIntegrations,
    publishingBlocks,
    date,
    setDate,
    repeater,
    tags,
    integrations,
    setSelectedIntegrations,
    locked,
    current,
    setCurrent,
    activateExitButton,
    channelDates,
    setChannelDate,
  } = useLaunchStore(
    useShallow((state) => ({
      date: state.date,
      setDate: state.setDate,
      channelDates: state.channelDates,
      setChannelDate: state.setChannelDate,
      current: state.current,
      setCurrent: state.setCurrent,
      repeater: state.repeater,
      tags: state.tags,
      selectedIntegrations: state.selectedIntegrations,
      publishingBlocks: state.publishingBlocks,
      integrations: state.integrations,
      setSelectedIntegrations: state.setSelectedIntegrations,
      locked: state.locked,
      activateExitButton: state.activateExitButton,
    }))
  );
  // the other channels of an existing post show and move only their own date
  const channelDate = channelDates[current];
  const pickerDate = channelDate || date;
  const setPickerDate = useCallback(
    (newDate: dayjs.Dayjs) => {
      if (channelDate) {
        return setChannelDate(current, newDate);
      }

      setDate(newDate);
    },
    [channelDate, current]
  );

  // the channels the post already has, each with its own post
  const existingPosts = [existingData, ...(existingData.siblings || [])];
  // the channel in view, or the one that was opened
  const channel =
    existingPosts.find((p) => p.integration === current) || existingData;

  const publishingBlockReason = useMemo(
    () =>
      selectedIntegrations
        .map(({ integration }) => publishingBlocks[integration.id])
        .find(Boolean) || '',
    [publishingBlocks, selectedIntegrations]
  );

  const publishingDisabled =
    selectedIntegrations.length === 0 ||
    loading ||
    locked ||
    Boolean(publishingBlockReason);

  const globalFollowUpPolicy = useMemo(
    () =>
      deriveFollowUpPolicy(
        selectedIntegrations.map(({ integration }) => {
          const provider = Providers.find(
            ({ identifier }) => identifier === integration.identifier
          );

          return {
            name: platformName(integration.identifier),
            comments:
              getProviderSettingsMeta(provider?.component)?.comments ?? true,
          };
        })
      ),
    [selectedIntegrations]
  );

  // a new post starts with the channels used last time
  useEffect(() => {
    if (existingData.integration || dummy || addEditSets || props.selectedChannels) {
      return;
    }
    // the shared caption is step 3, a channel's own is in its row
    if (current !== 'global') {
      setCurrent('global');
    }
    if (useLaunchStore.getState().selectedIntegrations.length) {
      return;
    }
    const last = readLastChannels();
    const available = integrations.filter(
      (p) => !p.disabled && !p.inBetweenSteps
    );
    // with only one channel there is nothing to choose
    const usual =
      available.length === 1 && !available[0].refreshNeeded
        ? available
        : available.filter((p) => last.includes(p.id));
    if (usual.length) {
      setSelectedIntegrations(
        usual.map((p) => ({ selectedIntegrations: p, settings: {} }))
      );
    }
  }, []);

  // Capture the defaults after restoring the last used channels.
  const initial = useRef('');
  useEffect(() => {
    initial.current = editorSnapshot(useLaunchStore.getState());
  }, []);

  const askClose = useFormClose(
    customClose ?? modal.closeAll,
    () => postNow || hasEditorChanges(useLaunchStore.getState(), initial.current),
    !activateExitButton || dummy,
    addEditSets
      ? t('discard_changes_title', 'Discard changes?')
      : t('discard_post_title', 'Discard this post?')
  );

  const deletePost = useCallback(async () => {
    setLoading(true);
    if (existingData.siblings?.length) {
      const groups = await new Promise<string[]>((resolve) => {
        modal.openModal({
          id: 'delete-post-channels',
          title: t('delete_post', 'Delete Post'),
          onClose: () => resolve([]),
          children: (
            <div className="flex flex-col">
              <div className="text-[20px] mb-[20px]">
                {t(
                  'delete_post_from_all_channels_question',
                  'This post was created for more than one channel. Do you want to delete it from all of them?'
                )}
              </div>
              <div className="flex w-full gap-[10px]">
                <div className="flex-1 flex">
                  <Button
                    type="button"
                    className="flex-1"
                    onClick={() => {
                      modal.closeById('delete-post-channels');
                      resolve(existingPosts.map((p) => p.group!));
                    }}
                  >
                    {t('delete_from_all_channels', 'Delete from all channels')}
                  </Button>
                </div>
                <div className="flex-1 flex">
                  <Button
                    type="button"
                    secondary
                    className="flex-1"
                    onClick={() => {
                      modal.closeById('delete-post-channels');
                      resolve([channel.group!]);
                    }}
                  >
                    {t('delete_only_from', 'Only from')}{' '}
                    {
                      integrations.find((p) => p.id === channel.integration)
                        ?.name
                    }
                  </Button>
                </div>
              </div>
            </div>
          ),
        });
      });

      if (!groups.length) {
        setLoading(false);
        return;
      }

      const results = await Promise.allSettled(
        groups.map((group) => fetch(`/posts/${group}`, { method: 'DELETE' }))
      );
      mutate();
      if (results.some((result) => result.status === 'rejected' || !result.value.ok)) {
        toaster.show(t('post_delete_partial', 'Some channels could not be deleted. Check the calendar before trying again.'), 'warning');
        setLoading(false);
        return;
      }
      modal.closeAll();
      return;
    }

    if (
      !(await deleteDialog(
        t(
          'delete_post_text',
          "This removes the post from Post0. It can't be undone."
        ),
        undefined,
        t('delete_post_title', 'Delete this post?'),
        undefined,
        true
      ))
    ) {
      setLoading(false);
      return;
    }
    const response = await fetch(`/posts/${existingData.group}`, {
      method: 'DELETE',
    }).catch(() => null);
    mutate();
    if (!response?.ok) {
      toaster.show(t('post_delete_failed', 'Could not delete the post. Check the calendar and try again.'), 'warning');
      setLoading(false);
      return;
    }
    modal.closeAll();
    return;
  }, [existingData, mutate, modal, current, integrations]);

  const schedule = useCallback(
    (requested: 'draft' | 'now' | 'schedule' | 'update') => async () => {
      let type = requested;
      if (type !== 'draft') {
        setAttempted(true);
      }
      let republish = false;
      // the channels saved as another type, the rest are saved as `type`
      const saveAs: Record<string, 'draft' | 'schedule' | 'update'> = {};
      const saveTypeOf = (id: string) => saveAs[id] || type;
      // the channels that already went out, or are going out right now
      const published = existingPosts.filter(
        (p) =>
          p.posts?.[0]?.state === 'PUBLISHED' ||
          (p.posts?.[0]?.state === 'QUEUE' &&
            dayjs().isAfter((channelDates[p.integration] || date).utc()))
      );
      const others = existingPosts.filter((p) => p !== channel);

      // a time that already passed would publish the post right away, so ask
      // first instead of quietly posting it now
      if (
        type === 'schedule' &&
        !published.includes(channel) &&
        dayjs().isAfter(pickerDate.utc())
      ) {
        const postNow = await deleteDialog(
          t(
            'scheduled_time_passed_question',
            'The time you picked ({{time}}) has already passed. Do you want to post it now, or go back and pick a later time?',
            { time: pickerDate.format('ddd D MMM, h:mm A') }
          ),
          t('post_now', 'Post now'),
          t('scheduled_time_passed', 'This time has passed'),
          t('pick_another_time', 'Pick another time')
        );
        if (!postNow) {
          return;
        }
        type = 'now';
      }

      // another channel whose date already passed would go out right away, it
      // only gets its details saved
      if (type === 'schedule') {
        for (const p of others) {
          if (
            !published.includes(p) &&
            dayjs().isAfter((channelDates[p.integration] || date).utc())
          ) {
            saveAs[p.integration] = 'update';
          }
        }
      }

      // a draft of a post with other channels leaves the published ones as they are
      if (type === 'draft' && existingData.siblings?.length) {
        for (const p of published) {
          if (p.posts[0].state === 'PUBLISHED') {
            saveAs[p.integration] = 'update';
          }
        }
      }

      // the save that leaves a channel in its state
      const asItIs = (p: (typeof existingPosts)[number]) =>
        p.posts?.[0]?.state === 'DRAFT'
          ? 'draft'
          : p.posts?.[0]?.state === 'QUEUE' && !published.includes(p)
          ? 'schedule'
          : 'update';

      // like the delete, a save that changes the state of the other channels
      // (scheduling their drafts, moving them to drafts) can do it only for
      // the channel in view, the others keep their state
      if (
        type !== 'update' &&
        others.some(
          (p) =>
            !saveAs[p.integration] &&
            // the republish question covers the published ones
            (type === 'draft' || !published.includes(p)) &&
            asItIs(p) !== type
        )
      ) {
        const question =
          type === 'draft'
            ? t(
                'draft_post_in_all_channels_question',
                'This post was created for more than one channel. Do you want to move all of them to drafts?'
              )
            : type === 'now'
            ? t(
                'post_now_in_all_channels_question',
                'This post was created for more than one channel. Do you want to post all of them now?'
              )
            : t(
                'schedule_post_in_all_channels_question',
                'This post was created for more than one channel. Do you want to schedule all of them?'
              );

        const allChannels =
          type === 'draft'
            ? t('draft_all_channels', 'Move all channels to drafts')
            : type === 'now'
            ? t('post_now_all_channels', 'Post all channels now')
            : t('schedule_all_channels', 'Schedule all channels');

        const whichChannels = await new Promise((resolve) => {
          modal.openModal({
            id: 'change-post-channels',
            title: t('what_do_you_want_to_do', 'What do you want to do?'),
            onClose: () => resolve(undefined),
            children: (
              <div className="flex flex-col">
                <div className="text-[20px] mb-[20px]">{question}</div>
                <div className="flex w-full gap-[10px]">
                  <div className="flex-1 flex">
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={() => {
                        modal.closeById('change-post-channels');
                        resolve('all');
                      }}
                    >
                      {allChannels}
                    </Button>
                  </div>
                  {/* a published channel in view stays published on a draft */}
                  {!saveAs[channel.integration] && (
                    <div className="flex-1 flex">
                      <Button
                        type="button"
                        secondary
                        className="flex-1"
                        onClick={() => {
                          modal.closeById('change-post-channels');
                          resolve('only');
                        }}
                      >
                        {t('only_channel', 'Only')}{' '}
                        {
                          integrations.find((p) => p.id === channel.integration)
                            ?.name
                        }
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ),
          });
        });

        if (!whichChannels) {
          return;
        }

        if (whichChannels === 'only') {
          for (const p of others) {
            saveAs[p.integration] = asItIs(p);
          }
        }
      }

      // the published channels that would go out again
      const republishing = published.filter((p) => !saveAs[p.integration]);

      if ((type === 'now' || type === 'schedule') && republishing.length) {
        const channels = republishing
          .map(
            (p) =>
              `${integrations.find((i) => i.id === p.integration)?.name} ${t(
                'republish_at',
                'at'
              )} ${(channelDates[p.integration] || date).format(
                'DD/MM/YYYY HH:mm'
              )}`
          )
          .join(', ');
        const isRecurring =
          !!repeater || !!existingData?.posts?.[0]?.intervalInDays;

        // it closes on a choice, so a save that then fails its checks shows
        // the channel to fix
        const whatToDo = await new Promise((resolve) => {
          modal.openModal({
            id: 'republish-post',
            title: t('what_do_you_want_to_do', 'What do you want to do?'),
            onClose: () => resolve(undefined),
            children: (
              <div className="flex flex-col">
                <div className="text-[20px] mb-[20px]">
                  {t(
                    'post_already_published_republish_warning',
                    'This post was already published. Republishing will publish it again to'
                  )}{' '}
                  {channels}.
                  {isRecurring && (
                    <div className="mt-[10px]">
                      {t(
                        'republish_recurring_note',
                        'This is a recurring post: your changes apply to all future recurrences starting now.'
                      )}
                    </div>
                  )}
                </div>
                <div className="flex w-full gap-[10px]">
                  <div className="flex-1 flex">
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={() => {
                        modal.closeById('republish-post');
                        resolve('update');
                      }}
                    >
                      {t(
                        'just_update_post_details',
                        'Just update the post details'
                      )}
                    </Button>
                  </div>
                  <div className="flex-1 flex">
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={() => {
                        modal.closeById('republish-post');
                        resolve('republish');
                      }}
                    >
                      {t('republish_the_post', 'Republish the post')}
                    </Button>
                  </div>
                </div>
              </div>
            ),
          });
        });

        if (!whatToDo) {
          return;
        }

        if (whatToDo === 'update') {
          for (const p of republishing) {
            saveAs[p.integration] = 'update';
          }
        }

        if (whatToDo === 'republish') {
          republish = true;
        }
      }

      setLoading(true);

      // Pull the local values to build the payload, but rely on the server
      // (`/posts/valid`) for the actual validation — checkValidity now lives
      // server-side so it can't be bypassed.
      const allValues = await ref.current.getAllValues();

      const integrationById = (id: string) =>
        selectedIntegrations.find((p) => p.integration.id === id);

      const group = existingData.group || makeId(10);

      const posts = allValues.map((post: any) => ({
        integration: {
          id: post.id,
        },
        // every channel of an existing post updates its own post
        group:
          existingPosts.find((p) => p.integration === post.id)?.group || group,
        ...(channelDates[post.id]
          ? {
              date: channelDates[post.id].utc().format('YYYY-MM-DDTHH:mm:ss'),
            }
          : {}),
        settings: { ...(post.settings || {}) },
        value: post.values.map((value: any) => ({
          ...(value.id ? { id: value.id } : {}),
          ...postVersion(existingPosts, post.id, value.id, republish),
          content: value.content,
          delay: value.delay || 0,
          image:
            (value?.media || []).map(
              ({ id, path, alt, thumbnail, thumbnailTimestamp }: any) => ({
                id,
                path,
                alt,
                thumbnail,
                thumbnailTimestamp,
              })
            ) || [],
        })),
      }));

      if (!dummy && type !== 'draft') {
        // Post0: browser-side provider checks (TikTok account limits, video
        // duration) and publishing blocks run before the server validation
        if (publishingBlockReason) {
          toaster.show(publishingBlockReason, 'warning');
          setLoading(false);
          return;
        }
        for (const post of allValues) {
          const result = await integrationById(
            post.id
          )?.ref?.current?.clientCheck?.();
          if (result && result !== true) {
            const item = integrationById(post.id)?.integration;
            toaster.show(
              `${platformName(item?.identifier || '')} (${
                item?.name || ''
              }): ${result}`,
              'warning'
            );
            integrationById(post.id)?.ref?.current?.fix?.();
            setLoading(false);
            return;
          }
        }
      }

      if (!dummy) {
        const validResponse = await fetch('/posts/valid', {
          method: 'POST',
          body: JSON.stringify({ type, posts }),
        });

        if (!validResponse.ok) {
          if (validResponse.status !== 402) {
            const { message } = await validResponse.json().catch(() => ({}));
            toaster.show(
              typeof message === 'string'
                ? message
                : t('post_save_failed', 'Could not save the post'),
              'warning'
            );
          }
          setLoading(false);
          return;
        }

        const checkAllValid = await validResponse.json();

        const focus = (id: string, where: 'fix' | 'preview') => {
          integrationById(id)?.ref?.current?.[where]?.();
        };

        const notEnoughChars = checkAllValid.filter((p: any) => p.emptyContent);

        for (const item of notEnoughChars) {
          toaster.show(
            `${platformName(item.identifier)} (${item.name}):` +
              ' ' +
              t(
                'post_needs_content_or_image',
                'Your post should have at least one character or one image.'
              ),
            'warning'
          );
          setLoading(false);
          focus(item.id, 'preview');
          return;
        }

        // a channel saved as a draft gets these checks once it's scheduled
        const notDrafts = checkAllValid.filter(
          (p: any) => saveTypeOf(p.id) !== 'draft'
        );

        for (const item of notDrafts) {
          if (item.valid === false) {
            toaster.show(
              `${platformName(item.identifier)} (${item.name}): ${
                item.settingsError ||
                t('please_fix_your_settings', 'Please fix your settings')
              }`,
              'warning'
            );
            focus(item.id, 'fix');
            setLoading(false);
            return;
          }

          if (item.errors !== true) {
            toaster.show(
              `${platformName(item.identifier)} (${item.name}): ${
                item.errors
              }`,
              'warning'
            );
            focus(item.id, 'preview');
            setLoading(false);
            return;
          }

          if (item.tooLong) {
            toaster.show(
              `${item.name} (${item.identifier}) ${t(
                'post_is_too_long',
                'post is too long, please fix it'
              )}`,
              'warning'
            );
            focus(item.id, 'preview');
            setLoading(false);
            return;
          }
        }
      }

      const shortlinkPreference = shortlinkPreferenceData?.shortlink || 'ASK';

      let shortLink = false;

      if (!dummy && shortlinkPreference !== 'NO') {
        const shortLinkUrl = await (
          await fetch('/posts/should-shortlink', {
            method: 'POST',
            body: JSON.stringify({
              messages: allValues
                // platforms that remove links won't keep shortlinks either
                .filter(
                  (p: any) => !integrationById(p.id)?.integration?.stripLinks
                )
                .flatMap((p: any) => p.values.flatMap((a: any) => a.content)),
            }),
          })
        ).json();

        if (shortLinkUrl.ask) {
          if (shortlinkPreference === 'YES') {
            // Automatically shortlink without asking
            shortLink = true;
          } else {
            // ASK: Show the dialog
            shortLink = await deleteDialog(
              t(
                'shortlink_urls_question',
                'Do you want to shortlink the URLs? it will let you get statistics over clicks'
              ),
              t('yes_shortlink_it', 'Yes, shortlink it!'),
              undefined,
              t('no_original_urls', 'No, original URLs')
            );
          }
        }
      }

      const data = {
        type,
        ...(republish ? { republish } : {}),
        ...(repeater ? { inter: repeater } : {}),
        tags,
        shortLink,
        date: date.utc().format('YYYY-MM-DDTHH:mm:ss'),
        posts,
      };

      if (dummy) {
        modal.openModal({
          title: '',
          children: <DummyCodeComponent code={data} />,
          classNames: {
            modal: 'w-[100%] bg-transparent text-textColor',
          },
          size: '100%',
          withCloseButton: false,
          closeOnEscape: true,
          closeOnClickOutside: true,
        });

        setLoading(false);
      }

      if (!dummy) {
        if (addEditSets) {
          addEditSets(data);
        } else {
          // every type of save is its own request, the drafts last, since a
          // draft save skips the checks the others still run
          let saved = false;
          for (const requestType of ['update', 'schedule', 'now', 'draft']) {
            const request = {
              type: requestType,
              posts: posts.filter(
                (p: any) => saveTypeOf(p.integration.id) === requestType
              ),
            };
            if (!request.posts.length) {
              continue;
            }

            const response = await fetch('/posts', {
              method: 'POST',
              body: JSON.stringify({ ...data, ...request }),
            });

            if (!response.ok) {
              if (response.status === 409) {
                toaster.show(
                  t('post_version_conflict', 'This post changed on another device. Copy your edits and reopen the post to see the latest version.'),
                  'warning'
                );
                mutate();
              } else if (response.status !== 402) {
                const { message } = await response.json().catch(() => ({}));
                toaster.show(
                  typeof message === 'string'
                    ? message
                    : t('post_save_failed', 'Could not save the post'),
                  'warning'
                );
              }
              // the channels saved before the failure show in the calendar
              if (saved && response.status !== 409) {
                mutate();
              }
              setLoading(false);
              return;
            }
            saved = true;
            if (onSaved) {
              onSaved(await response.json(), requestType);
            }
          }
        }

        if (!addEditSets) {
          mutate();
          const onlyDrafts = posts.length > 0 && posts.every(
            (p: any) => saveTypeOf(p.integration.id) === 'draft'
          );
          toaster.show(
            onlyDrafts
              ? t('post0_draft_saved', 'Draft saved')
              : !existingData.integration
              ? type === 'now'
                ? t('submitted_for_publishing', 'Submitted for publishing')
                : t('added_successfully', 'Added successfully')
              : t('updated_successfully', 'Updated successfully')
          );
        }
        if (customClose) {
          setTimeout(() => {
            customClose();
          }, 2000);
        }

        if (!addEditSets) {
          modal.closeAll();
        }
      }
    },
    [
      ref,
      repeater,
      tags,
      date,
      pickerDate,
      channelDates,
      current,
      integrations,
      selectedIntegrations,
      onSaved,
      addEditSets,
      dummy,
      shortlinkPreferenceData,
      publishingBlockReason,
    ]
  );

  const checks = usePreflight();

  const title = dummy
    ? t('create_output', 'Create output')
    : addEditSets
    ? props.set
      ? t('edit_set', 'Edit set')
      : t('new_set', 'New set')
    : existingData?.integration
    ? t('edit_post', 'Edit post')
    : t('new_post', 'New post');

  const primary = addEditSets
    ? { label: t('save_set', 'Save set'), type: 'draft' as const }
    : dummy
    ? { label: t('create_output', 'Create output'), type: 'schedule' as const }
    : postNow
    ? { label: t('post_now', 'Post now'), type: 'now' as const }
    : existingData?.integration && existingData?.posts?.[0]?.state !== 'DRAFT'
    ? { label: t('update', 'Update'), type: 'schedule' as const }
    : {
        label: `${t('schedule_for', 'Schedule for')} ${pickerDate.format(
          'ddd h:mm A'
        )}`,
        // phones have no room for the date, step 5 shows it
        shortLabel: t('schedule', 'Schedule'),
        type: 'schedule' as const,
      };

  const runPrimary = () => {
    if (!existingData?.integration && !dummy) {
      saveLastChannels(selectedIntegrations.map((p) => p.integration.id));
    }
    return schedule(primary.type)();
  };

  const disabled = selectedIntegrations.length === 0 || loading || locked;

  return (
    <div className="w-full h-full mobile:h-dvh flex-1 flex flex-col min-h-0 bg-post0-canvas text-post0-ink">
      <header className="h-[60px] shrink-0 flex items-center gap-[12px] px-[28px] border-b border-post0-hair mobile:h-[56px] mobile:px-[16px]">
        <button
          type="button"
          onClick={askClose}
          aria-label={t('back', 'Back')}
          className="flex items-center gap-[6px] text-post0-muted hover:text-post0-ink mobile:w-[40px] mobile:h-[40px] mobile:-ms-[10px] mobile:justify-center"
        >
          ←
          <span className="mobile:hidden">
            {addEditSets ? t('settings', 'Settings') : calendarLabel}
          </span>
        </button>
        <span className="text-post0-hair-strong mobile:hidden">/</span>
        <h2 className="text-[15px] font-[600] truncate min-w-0 mobile:text-[16px] mobile:-ms-[4px]">
          {title}
        </h2>
        <CreationMethodBadge
          creationMethod={existingData?.posts?.[0]?.creationMethod}
          size="sm"
        />
        <div className="flex-1" />
        {started && (
          <div className="shrink-0 flex items-center gap-[4px] whitespace-nowrap">
            {/* the floating assistant button is hidden on phones */}
            <button
              type="button"
              onClick={openAssistant}
              aria-label={t('post0_assistant_title', 'Post0 assistant')}
              className="hidden mobile:flex w-[40px] h-[40px] items-center justify-center rounded-full text-post0-ink"
            >
              <SparkleIcon size={20} />
            </button>
            {existingData?.integration && (
              <div ref={menuRef} className="relative hidden mobile:block">
                <button
                  type="button"
                  onClick={() => setMenuOpen(!menuOpen)}
                  aria-label={t('more_actions', 'More actions')}
                  aria-expanded={menuOpen}
                  className="w-[40px] h-[40px] flex items-center justify-center rounded-full text-post0-ink"
                >
                  <MoreIcon />
                </button>
                {menuOpen && (
                  <div className="absolute end-0 top-[44px] z-[460] w-[200px] p-[6px] rounded-[12px] bg-white border border-post0-line shadow-[0_8px_28px_rgba(36,43,46,0.14)] flex flex-col">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setMenuOpen(false);
                        deletePost();
                      }}
                      className="h-[44px] px-[12px] rounded-[8px] text-start text-[14px] font-[500] text-post0-accent hover:bg-post0-hover disabled:opacity-50"
                    >
                      {t('delete', 'Delete')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </header>
      {started ? (
        <div
          id="social-content"
          className="flex-1 min-h-0 overflow-y-auto scrollbar scrollbar-thumb-post0-fill-strong scrollbar-track-transparent"
        >
          <div className="flex justify-center gap-[40px] px-[28px] pt-[28px] pb-[40px] mobile:flex-col mobile:gap-[14px] mobile:px-[12px] mobile:pt-[14px] mobile:pb-[24px]">
            <div className="w-[640px] min-w-0 flex flex-col gap-[14px] mobile:w-auto">
              <MediaStep n={1} />
              <PostToStep n={2} />
              <CaptionStep n={3} globalFollowUpPolicy={globalFollowUpPolicy} />
              <ChannelsStep n={4} globalFollowUpPolicy={globalFollowUpPolicy} />
              <WhenStep
                n={selectedIntegrations.length ? 5 : 4}
                date={pickerDate}
                setDate={setPickerDate}
                now={postNow}
                setNow={setPostNow}
                showRepeat={!dummy}
                showNow={!dummy && !addEditSets}
              />
            </div>
            <ComposerRail checks={checks} attempted={attempted} />
          </div>
        </div>
      ) : (
        <PostStart
          onStart={(agent) => {
            setStarted(true);
            if (agent) {
              openAssistant();
            }
          }}
        />
      )}
      {started && (
        <footer className="shrink-0 border-t border-post0-hair bg-white">
          {!dummy && !addEditSets && <TikTokNotice />}
          <div className="max-w-[1020px] mx-auto h-[68px] px-[28px] flex items-center gap-[10px] mobile:h-auto mobile:flex-wrap mobile:px-[12px] mobile:pt-[10px] mobile:pb-[calc(10px+env(safe-area-inset-bottom))]">
            <ActionStatus checks={checks} attempted={attempted} />
            <div className="flex-1 mobile:hidden" />
            {existingData?.integration && (
              <button
                type="button"
                onClick={deletePost}
                disabled={loading}
                className="h-[40px] px-[12px] text-[13px] font-[600] text-post0-accent mobile:hidden"
              >
                {t('delete', 'Delete')}
              </button>
            )}
            {!addEditSets && !dummy && (
              <button
                type="button"
                disabled={disabled}
                onClick={schedule('draft')}
                className="h-[40px] px-[18px] rounded-full bg-white border border-post0-line text-[14px] font-[600] whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed mobile:flex-1"
              >
                {t('save_draft', 'Save draft')}
              </button>
            )}
            <button
              type="button"
              disabled={
                primary.type === 'draft' ? disabled : publishingDisabled
              }
              title={publishingBlockReason || undefined}
              onClick={runPrimary}
              className="relative h-[40px] px-[20px] rounded-full bg-black text-white text-[14px] font-[600] whitespace-nowrap flex items-center justify-center gap-[8px] disabled:opacity-60 disabled:cursor-not-allowed mobile:flex-[2]"
            >
              {loading && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="animate-spin h-[16px] w-[16px] border-[3px] border-white border-t-transparent rounded-full" />
                </span>
              )}
              <span className={clsx(loading && 'invisible')}>
                {'shortLabel' in primary ? (
                  <>
                    <span className="mobile:hidden">{primary.label}</span>
                    <span className="hidden mobile:inline">
                      {primary.shortLabel}
                    </span>
                  </>
                ) : (
                  primary.label
                )}
              </span>
            </button>
          </div>
        </footer>
      )}
      <div className="hidden">
        <ShowAllProviders ref={ref} />
      </div>
      <CopilotPopup
        key={`assistant-${assistant.run}`}
        defaultOpen={assistant.open}
        className="post0-assistant mobile:!z-[460]"
        hitEscapeToClose={false}
        clickOutsideToClose={true}
        instructions={`
You are an assistant that help the user to schedule their social media posts,
Here are the things you can do:
- Add a new comment / post to the list of posts
- Delete a comment / post from the list of posts
- Add content to the comment / post
- Activate or deactivate the comment / post

Post content can be added using the addPostContentFor{num} function.
After using the addPostFor{num} it will create a new addPostContentFor{num+ 1} function.
`}
        icons={{ openIcon: <SparkleIcon size={24} /> }}
        labels={{
          title: t('post0_assistant_title', 'Post0 assistant'),
          initial: t(
            'post0_assistant_intro',
            "Tell me what this post is about and I'll draft a caption."
          ),
          placeholder: t(
            'post0_assistant_placeholder',
            'Ask for a caption, hashtags or a rewrite'
          ),
        }}
      />
    </div>
  );
};
