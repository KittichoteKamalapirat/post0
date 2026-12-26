'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { PlusIcon } from '@post0/frontend/components/ui/icons';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';
import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { Input } from '@post0/react/form/input';
import { FieldValues, FormProvider, useForm } from 'react-hook-form';
import { Button } from '@post0/react/form/button';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { ApiKeyDto } from '@post0/nestjs-libraries/dtos/integrations/api.key.dto';
import { useRouter } from 'next/navigation';
import { TopTitle } from '@post0/frontend/components/launches/helpers/top.title.component';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useToaster } from '@post0/react/toaster/toaster';
import { object, string } from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { web3List } from '@post0/frontend/components/launches/web3/web3.list';
import { useT } from '@post0/react/translation/get.transation.service.client';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import { capitalize } from 'lodash';
import {
  PINTEREST_OAUTH_CHANNEL,
  PINTEREST_OAUTH_TAB_KEY,
  PinterestOAuthMessage,
} from './pinterest-oauth';
import type { ChannelAbout } from '@post0/frontend/components/new-launch/providers/high.order.provider';
const resolver = classValidatorResolver(ApiKeyDto);

export const useAddProvider = (update?: () => void, invite?: boolean) => {
  const modal = useModals();
  const fetch = useFetch();
  const t = useT();
  return useCallback(async () => {
    const data = await (await fetch('/integrations')).json();
    modal.openModal({
      title: t('add_channel', 'Add channel'),
      withCloseButton: true,
      children: (
        <AddProviderComponent invite={!!invite} update={update} {...data} />
      ),
    });
  }, []);
};
// The first thing to do with no channel: one black pill. Inviting a customer
// to connect theirs lives with the channels, not in a first-run screen.
export const AddProviderButton: FC<{
  update?: () => void;
}> = (props) => {
  const { update } = props;
  const add = useAddProvider(update);
  const t = useT();

  return (
    <button
      type="button"
      onClick={add}
      className={`h-[44px] ps-[16px] pe-[20px] text-[14px] flex gap-[8px] ${pillPrimaryClassName}`}
    >
      <PlusIcon size={16} />
      {t('add_channel', 'Add channel')}
    </button>
  );
};

export const UrlModal: FC<{
  gotoUrl(url: string): void;
}> = (props) => {
  const { gotoUrl } = props;
  const methods = useForm({
    mode: 'onChange',
  });

  const t = useT();

  const submit = useCallback(async (data: FieldValues) => {
    gotoUrl(data.url);
  }, []);
  return (
    <div className="rounded-[4px] border border-customColor6 bg-sixth px-[16px] pb-[16px] relative">
      <TopTitle title={`Instance URL`} />
      <button
        onClick={close}
        className="outline-none absolute end-[20px] top-[20px] mantine-UnstyledButton-root mantine-ActionIcon-root hover:bg-tableBorder cursor-pointer mantine-Modal-close mantine-1dcetaa"
        type="button"
      >
        <svg
          viewBox="0 0 15 15"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
        >
          <path
            d="M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z"
            fill="currentColor"
            fillRule="evenodd"
            clipRule="evenodd"
          ></path>
        </svg>
      </button>
      <FormProvider {...methods}>
        <form
          className="gap-[8px] flex flex-col"
          onSubmit={methods.handleSubmit(submit)}
        >
          <div className="pt-[10px]">
            <Input label="URL" name="url" />
          </div>
          <div>
            <Button type="submit">{t('connect', 'Connect')}</Button>
          </div>
        </form>
      </FormProvider>
    </div>
  );
};
export const CustomVariables: FC<{
  variables: Array<{
    key: string;
    label: string;
    defaultValue?: string;
    validation: string;
    type: 'text' | 'password';
    hint?: string;
  }>;
  close?: () => void;
  identifier: string;
  gotoUrl(url: string): void;
  onboarding?: boolean;
}> = (props) => {
  const { close, gotoUrl, identifier, variables, onboarding } = props;
  const fetch = useFetch();
  const modals = useModals();
  const schema = useMemo(() => {
    return object({
      ...variables.reduce((aIcc, item) => {
        const splitter = item.validation.split('/');
        const regex = new RegExp(
          splitter.slice(1, -1).join('/'),
          splitter.pop()
        );
        return {
          ...aIcc,
          [item.key]: string()
            .matches(regex, `${item.label} is invalid`)
            .required(),
        };
      }, {}),
    });
  }, [variables]);
  const methods = useForm({
    mode: 'onChange',
    resolver: yupResolver(schema),
    values: variables.reduce(
      (acc, item) => ({
        ...acc,
        ...(item.defaultValue
          ? {
              [item.key]: item.defaultValue,
            }
          : {}),
      }),
      {}
    ),
  });
  const submit = useCallback(
    async (data: FieldValues) => {
      const response = await fetch(
        `/integrations/social/${identifier}${
          onboarding ? '?onboarding=true' : ''
        }`
      );
      if (response.status === 402) {
        return;
      }
      const { url } = await response.json();
      modals.closeAll();
      gotoUrl(
        `/integrations/social/${identifier}?state=${url}&code=${Buffer.from(
          JSON.stringify(data)
        ).toString('base64')}${onboarding ? '&onboarding=true' : ''}`
      );
    },
    [variables, onboarding]
  );

  const t = useT();

  return (
    <div className="rounded-[4px] relative">
      <FormProvider {...methods}>
        <form
          className="gap-[8px] flex flex-col pt-[10px]"
          onSubmit={methods.handleSubmit(submit)}
        >
          {variables.map((variable) => (
            <div key={variable.key}>
              {variable.hint ? (
                <div className="flex flex-col gap-[6px]">
                  <div className="text-[14px] flex items-center gap-[6px]">
                    <span>{variable.label}</span>
                    <span
                      data-tooltip-id="tooltip"
                      data-tooltip-content={variable.hint}
                      className="w-[16px] h-[16px] rounded-full border border-textColor/60 text-textColor/60 flex items-center justify-center text-[11px] leading-none cursor-help select-none"
                    >
                      i
                    </span>
                  </div>
                  <Input
                    label=""
                    name={variable.key}
                    type={variable.type == 'text' ? 'text' : 'password'}
                  />
                </div>
              ) : (
                <Input
                  label={variable.label}
                  name={variable.key}
                  type={variable.type == 'text' ? 'text' : 'password'}
                />
              )}
            </div>
          ))}
          <div>
            <Button type="submit">{t('connect', 'Connect')}</Button>
          </div>
        </form>
      </FormProvider>
    </div>
  );
};
const ExtensionNotFound: FC = () => {
  const modals = useModals();
  const t = useT();
  return (
    <div className="flex flex-col gap-[16px] pt-[8px]">
      <p className="text-[14px] text-textColor/80">
        {t(
          'extension_not_available',
          'The Post0 browser extension is not installed. You need to install it before connecting this channel.'
        )}
      </p>
      <div className="flex gap-[10px]">
        <Button
          type="button"
          className="flex-1 !bg-transparent border border-tableBorder text-textColor"
          onClick={() => modals.closeCurrent()}
        >
          {t('cancel', 'Cancel')}
        </Button>
      </div>
    </div>
  );
};

const ChromeExtensionWarning: FC<{
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ onConfirm, onCancel }) => {
  const modals = useModals();
  const t = useT();
  return (
    <div className="flex flex-col gap-[16px] pt-[8px]">
      <p className="text-[14px] text-textColor/80">
        {t(
          'chrome_extension_warning_intro',
          'This channel connects via the browser extension. Please be aware of the following:'
        )}
      </p>
      <ul className="flex flex-col gap-[8px] list-disc ps-[20px] text-[14px] text-textColor/80">
        <li>
          {t(
            'chrome_extension_warning_tos',
            'Using a browser extension to interact with a platform may violate its terms of service and could result in your account being suspended or banned.'
          )}
        </li>
        <li>
          {t(
            'chrome_extension_warning_unstable',
            'This method is not as reliable as native integrations and may experience random disconnections.'
          )}
        </li>
        <li>
          {t(
            'chrome_extension_warning_reconnect',
            'You may need to reconnect periodically if the session expires.'
          )}
        </li>
        <li>
          We will store your cookies securely to facilitate the connection.
        </li>
        <li>
          Post0 does not take responsibility for any issues arising or account
          termination due to the use of this method.
        </li>
      </ul>
      <div className="flex gap-[10px] mt-[8px]">
        <Button
          type="button"
          className="flex-1"
          onClick={() => {
            modals.closeCurrent();
            onConfirm();
          }}
        >
          {t('i_understand_continue', 'I understand, continue')}
        </Button>
        <Button
          type="button"
          className="flex-1 !bg-transparent border border-tableBorder text-textColor"
          onClick={() => {
            modals.closeCurrent();
            onCancel();
          }}
        >
          {t('cancel', 'Cancel')}
        </Button>
      </div>
    </div>
  );
};

type PinterestConnection =
  | { status: 'idle' }
  | { status: 'waiting'; states: string[]; tab: Window };

export const AddProviderComponent: FC<{
  social: Array<{
    identifier: string;
    name: string;
    toolTip?: string;
    isExternal: boolean;
    isWeb3: boolean;
    isChromeExtension?: boolean;
    extensionCookies?: Array<{
      name: string;
      domain: string;
    }>;
    customFields?: Array<{
      key: string;
      label: string;
      validation: string;
      type: 'text' | 'password';
      hint?: string;
    }>;
  }>;
  article: Array<{
    identifier: string;
    name: string;
  }>;
  invite: boolean;
  update?: () => void;
  onboarding?: boolean;
  isMobile?: boolean;
  // the channels page shows each platform as a card with a Connect button,
  // described by `about`
  cards?: boolean;
  about?: (identifier: string) => ChannelAbout | undefined;
}> = (props) => {
  const { update, social, article, onboarding, isMobile, cards } = props;
  const { isGeneral, extensionId } = useVariables();
  const toaster = useToaster();
  const router = useRouter();
  const fetch = useFetch();
  const modal = useModals();
  const [pinterestConnection, setPinterestConnection] =
    useState<PinterestConnection>({ status: 'idle' });
  // the platform whose sign-in page is on its way
  const [connecting, setConnecting] = useState('');

  // coming back with the browser's back button can restore this page as it was
  useEffect(() => {
    const restored = () => setConnecting('');
    window.addEventListener('pageshow', restored);
    return () => window.removeEventListener('pageshow', restored);
  }, []);

  useEffect(() => {
    if (
      pinterestConnection.status !== 'waiting' ||
      typeof BroadcastChannel === 'undefined'
    ) {
      return;
    }

    const channel = new BroadcastChannel(PINTEREST_OAUTH_CHANNEL);
    channel.onmessage = (event: MessageEvent<PinterestOAuthMessage>) => {
      if (
        event.data?.type !== 'connected' ||
        !pinterestConnection.states.includes(event.data.state)
      ) {
        return;
      }
      pinterestConnection.tab.close();
      modal.closeAll();
      update?.();
      router.refresh();
      toaster.show('Pinterest channel connected', 'success');
      setPinterestConnection({ status: 'idle' });
    };
    return () => channel.close();
  }, [pinterestConnection, modal, router, toaster, update]);

  const getSocialLink = useCallback(
    (
        invite: boolean,
        identifier: string,
        isExternal: boolean,
        isWeb3: boolean,
        isChromeExtension?: boolean,
        customFields?: Array<{
          key: string;
          label: string;
          validation: string;
          defaultValue?: string;
          type: 'text' | 'password';
          hint?: string;
        }>
      ) =>
      async () => {
        const onboardingParam = onboarding ? 'onboarding=true' : '';
        const openWeb3 = async () => {
          const { component: Web3Providers } = web3List.find(
            (item) => item.identifier === identifier
          )!;
          const response = await fetch(
            `/integrations/social/${identifier}${
              onboarding ? '?onboarding=true' : ''
            }`
          );
          if (response.status === 402) {
            return;
          }
          const { url } = await response.json();
          modal.openModal({
            title: `Add ${capitalize(identifier)}`,
            withCloseButton: true,
            ...(isMobile ? { removeLayout: true, fullScreen: true } : {}),
            classNames: {
              modal: 'bg-transparent text-textColor',
            },
            children: (
              <div
                {...(isMobile ? { className: 'h-full bg-black p-[20px]' } : {})}
              >
                <Web3Providers
                  onComplete={(code, newState) => {
                    window.location.href = `/integrations/social/${identifier}?code=${encodeURIComponent(
                      code
                    )}&state=${newState}${
                      onboarding ? '&onboarding=true' : ''
                    }`;
                  }}
                  nonce={url}
                />
              </div>
            ),
          });
          return;
        };
        const gotoIntegration = async (externalUrl?: string) => {
          const isPinterestTab =
            identifier === 'pinterest' && !isMobile && !invite;
          const previousTab =
            pinterestConnection.status === 'waiting' &&
            !pinterestConnection.tab.closed
              ? pinterestConnection.tab
              : null;
          const pinterestTab = isPinterestTab
            ? previousTab || window.open('', '_blank')
            : null;
          if (pinterestTab && !previousTab) {
            try {
              pinterestTab.sessionStorage.setItem(PINTEREST_OAUTH_TAB_KEY, '1');
            } catch {
              // The tab can still finish OAuth without closing itself.
            }
          }
          // Mobile WebView: reuse the existing `externalUrl` param to
          // carry the `post0://` deep link so the backend redirects
          // back to the iOS/Android app after OAuth completes, instead
          // of the default web redirect.
          const params = [
            `externalUrl=${encodeURIComponent(externalUrl)}`,
            onboardingParam,
            isMobile
              ? `redirectUrl=${encodeURIComponent('post0://integrations')}`
              : '',
          ]
            .filter(Boolean)
            .join('&');
          const response = await fetch(
            `/integrations/social/${identifier}${params ? `?${params}` : ''}`
          ).catch(() => null);
          if (!response) {
            if (pinterestTab && !previousTab) pinterestTab.close();
            toaster.show('Could not start channel authorization', 'warning');
            return;
          }
          if (response.status === 402) {
            if (pinterestTab && !previousTab) pinterestTab.close();
            return;
          }
          const { url, err } = await response.json().catch(() => ({}));
          if (err || !url) {
            if (pinterestTab && !previousTab) pinterestTab.close();
            toaster.show(
              t(
                'could_not_connect_to_platform',
                'Could not connect to the platform'
              ),
              'warning'
            );
            return;
          }

          if (isPinterestTab) {
            if (!pinterestTab) {
              window.location.href = url;
              return;
            }
            const state = new URL(url).searchParams.get('state');
            if (!state) {
              if (!previousTab) pinterestTab.close();
              toaster.show(
                'Could not start Pinterest authorization',
                'warning'
              );
              return;
            }
            setPinterestConnection((current) => ({
              status: 'waiting',
              states: [
                ...(current.status === 'waiting' ? current.states : []),
                state,
              ],
              tab: pinterestTab,
            }));
            if (pinterestTab.closed) {
              window.location.href = url;
              return;
            }
            pinterestTab.location.href = url;
            pinterestTab.focus();
            return;
          }

          if (invite) {
            toaster.show(
              'Invite link copied to clipboard, link will be available for 1 hour',
              'success'
            );
            modal.closeAll();
            copy(url);
            return;
          }

          if (isMobile) {
            // In the mobile WebView the OAuth provider (Google, Facebook,
            // etc.) typically refuses in-WebView sign-in. Post the URL
            // out to React Native so it can open the system browser;
            // `window.open`/`location.href` aren't reliable here because
            // RN WebView doesn't always route them through the native
            // navigation intercept. The backend redirects back to the
            // app via `post0://` once OAuth completes.
            const rn = (window as any).ReactNativeWebView;
            if (rn && typeof rn.postMessage === 'function') {
              rn.postMessage(JSON.stringify({ type: 'open-external', url }));
              return;
            }
            window.open(url, '_blank');
            return;
          }

          window.location.href = url;
          return true;
        };
        if (isWeb3) {
          openWeb3();
          return;
        }
        if (isChromeExtension) {
          const confirmed = await new Promise<boolean>((resolve) => {
            modal.openModal({
              title: t('chrome_extension_notice', 'Browser Extension Notice'),
              withCloseButton: true,
              onClose: () => resolve(false),
              children: (
                <ChromeExtensionWarning
                  onConfirm={() => {
                    resolve(true);
                  }}
                  onCancel={() => {
                    resolve(false);
                  }}
                />
              ),
            });
          });
          if (!confirmed) {
            return;
          }
          if (
            !extensionId ||
            typeof chrome === 'undefined' ||
            !chrome?.runtime?.sendMessage
          ) {
            modal.openModal({
              title: t('extension_not_available_title', 'Extension Not Found'),
              withCloseButton: true,
              children: <ExtensionNotFound />,
            });
            return;
          }
          try {
            await new Promise<void>((resolve, reject) => {
              chrome.runtime.sendMessage(
                extensionId,
                { type: 'PING' },
                (response: any) => {
                  if (chrome.runtime.lastError || !response?.status) {
                    reject(new Error('Extension not reachable'));
                  } else {
                    resolve();
                  }
                }
              );
            });
          } catch {
            toaster.show(
              t(
                'extension_not_installed',
                'Post0 browser extension is not installed or not reachable.'
              ),
              'warning'
            );
            return;
          }
          try {
            const cookieResponse = await new Promise<any>((resolve, reject) => {
              chrome.runtime.sendMessage(
                extensionId,
                { type: 'GET_COOKIES', provider: identifier },
                (response: any) => {
                  if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                  } else {
                    resolve(response);
                  }
                }
              );
            });
            if (!cookieResponse.success) {
              toaster.show(
                cookieResponse.error ||
                  t(
                    'extension_cookies_missing',
                    'Could not get cookies. Please log in to the platform first.'
                  ),
                'warning'
              );
              return;
            }
            const response = await fetch(
              `/integrations/social/${identifier}${
                onboarding ? '?onboarding=true' : ''
              }`
            );
            if (response.status === 402) {
              return;
            }
            const { url } = await response.json();
            modal.closeAll();
            window.location.href = `/integrations/social/${identifier}?state=${url}&code=${Buffer.from(
              JSON.stringify(cookieResponse.cookies)
            ).toString('base64')}${onboarding ? '&onboarding=true' : ''}`;
          } catch {
            toaster.show(
              t(
                'extension_communication_error',
                'Failed to communicate with the browser extension.'
              ),
              'warning'
            );
          }
          return;
        }
        if (isExternal) {
          modal.openModal({
            title: 'URL',
            withCloseButton: true,
            ...(isMobile ? { removeLayout: true, fullScreen: true } : {}),
            classNames: {
              modal: 'bg-transparent text-textColor',
            },
            children: <UrlModal gotoUrl={gotoIntegration} />,
          });
          return;
        }
        if (customFields) {
          modal.openModal({
            title: t('add_provider_title', 'Add Provider'),
            withCloseButton: true,
            ...(isMobile ? { removeLayout: true, fullScreen: true } : {}),
            classNames: {
              modal: 'bg-transparent text-textColor',
            },
            children: (
              <div
                {...(isMobile ? { className: 'h-full bg-black p-[20px]' } : {})}
              >
                <CustomVariables
                  identifier={identifier}
                  gotoUrl={(url: string) => router.push(url)}
                  variables={customFields}
                  onboarding={onboarding}
                />
              </div>
            ),
          });
          return;
        }
        if (connecting) {
          return;
        }
        setConnecting(identifier);
        // stays on until the browser leaves for the platform
        if (!(await gotoIntegration())) {
          setConnecting('');
        }
      },
    [onboarding, pinterestConnection, connecting]
  );

  const t = useT();

  return (
    <div className="w-full flex flex-col gap-[20px] rounded-[4px] relative]">
      <div className="flex flex-col">
        <div
          className={clsx(
            cards
              ? 'grid grid-cols-3 gap-[12px] tablet:grid-cols-2 mobile:!grid-cols-1'
              : isMobile
              ? 'gap-[20px] flex flex-col'
              : clsx(
                  'grid gap-[10px] justify-items-center justify-center mobile:!grid-cols-3',
                  onboarding ? 'grid-cols-4' : 'grid-cols-5'
                )
          )}
        >
          {cards &&
            social.map((item) => {
              const about = props.about?.(item.identifier);
              return (
                <div
                  key={item.identifier}
                  className="relative bg-white border border-post0-line rounded-[12px] p-[16px] flex flex-col gap-[10px] text-post0-ink transition-colors hover:bg-post0-hover"
                >
                  <div className="flex items-center gap-[10px] text-[15px] font-[600]">
                    {/* a fixed box, so the wider YouTube logo lines up */}
                    <span className="w-[32px] h-[32px] shrink-0 flex items-center justify-center">
                      <PlatformIcon
                        identifier={item.identifier}
                        size={32}
                      />
                    </span>
                    {item.name}
                  </div>
                  {!!about && (
                    <div className="text-[13px] text-post0-muted">
                      {about.text}
                    </div>
                  )}
                  <div className="mt-auto flex items-center gap-[6px] pt-[4px]">
                    {about?.kinds.map((kind) => (
                      <span
                        key={kind}
                        className="h-[22px] px-[9px] rounded-full bg-post0-fill text-[11.5px] text-post0-muted flex items-center"
                      >
                        {kind}
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={getSocialLink(
                        false,
                        item.identifier,
                        item.isExternal,
                        item.isWeb3,
                        item.isChromeExtension,
                        item.customFields
                      )}
                      className="ms-auto h-[32px] px-[16px] rounded-full bg-white border border-post0-line text-post0-ink text-[13px] font-[600] outline-none hover:bg-post0-fill focus-visible:ring-2 focus-visible:ring-post0-ink after:content-[''] after:absolute after:inset-0 after:rounded-[12px]"
                    >
                      {connecting === item.identifier
                        ? t('opening', 'Opening…')
                        : t('connect', 'Connect')}
                    </button>
                  </div>
                </div>
              );
            })}
          {!cards &&
            social
            .filter((item) => {
              if (!props.invite) {
                return true;
              }

              return (
                !item.isExternal &&
                !item.isWeb3 &&
                !item.isChromeExtension &&
                !item.customFields
              );
            })
            .map((item) => (
              <div
                key={item.identifier}
                onClick={getSocialLink(
                  props.invite,
                  item.identifier,
                  item.isExternal,
                  item.isWeb3,
                  item.isChromeExtension,
                  item.customFields
                )}
                aria-busy={connecting === item.identifier}
                className={clsx(
                  !!connecting && connecting !== item.identifier && 'opacity-50',
                  isMobile
                    ? 'flex-row h-[72px] p-[16px]'
                    : 'flex-col p-[10px] h-[100px] justify-center mobile:text-[13px] mobile:leading-[1.2]',
                  'w-full text-[14px] rounded-[8px] bg-newTableHeader text-textColor relative items-center flex gap-[10px] cursor-pointer'
                )}
              >
                {/* a fixed box, so every label lines up whatever the logo's shape */}
                <div className="w-[32px] h-[32px] shrink-0 flex items-center justify-center">
                  <PlatformIcon
                    identifier={item.identifier}
                    size={32}
                  />
                </div>
                <div
                  className={clsx(
                    isMobile ? '' : 'whitespace-pre-wrap',
                    'text-center'
                  )}
                >
                  {connecting === item.identifier
                    ? t('opening', 'Opening…')
                    : item.name}
                </div>
              </div>
            ))}
        </div>
        {/* notes for platforms that need something first, in plain sight */}
        {!cards && social.some((item) => !!item.toolTip) && (
          <ul className="mt-[16px] flex flex-col gap-[4px] text-[12.5px] leading-[1.4] text-post0-muted">
            {social
              .filter((item) => !!item.toolTip)
              .map((item) => (
                <li key={item.identifier}>
                  <span className="font-[600] text-post0-ink">{item.name}</span>
                  {': '}
                  {item.toolTip}
                </li>
              ))}
          </ul>
        )}
        {pinterestConnection.status === 'waiting' && (
          <div className="mt-[20px] rounded-[8px] border border-tableBorder p-[16px] text-textColor">
            <div className="font-semibold">Connect Pinterest</div>
            <p className="mt-[8px] text-sm">
              Finish approving Post0 in the Pinterest tab. If signing in takes
              you to Pinterest Business Hub instead, come back here to continue.
            </p>
            <div className="mt-[12px] flex flex-wrap gap-[8px]">
              <Button
                type="button"
                onClick={getSocialLink(false, 'pinterest', false, false)}
              >
                Continue connecting Pinterest
              </Button>
              <Button
                type="button"
                className="!bg-transparent border border-tableBorder text-textColor"
                onClick={() => {
                  update?.();
                  router.refresh();
                  modal.closeAll();
                }}
              >
                Back to channels
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
