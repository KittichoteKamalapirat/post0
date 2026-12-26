'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import React, { FC, Fragment, useCallback, useMemo, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { orderBy } from 'lodash';
import clsx from 'clsx';
import {
  Ellipsis,
  List,
  LucideIcon,
  Mail,
  Smartphone,
  Users,
} from 'lucide-react';
import SafeImage from '@post0/react/helpers/safe.image';
import { AddProviderComponent } from '@post0/frontend/components/launches/add.provider.component';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  AnyMcpClient,
  CopyButton,
  getMcpConfig,
  isRemoteMcpClient,
  McpAuth,
  McpClient,
  mcpClients,
} from '@post0/frontend/components/public-api/public.component';
import { McpClientIcon } from '@post0/frontend/components/public-api/mcp.client.icons';
import {
  HeardFromSource,
  heardFromSources,
} from '@post0/nestjs-libraries/dtos/users/heard-from.dto';
import {
  CloseGlyph,
  RoundButton,
} from '@post0/frontend/components/design/primitives';

const ArrowGlyph: FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M5 12h14" />
    <path d="m12 5 7 7-7 7" />
  </svg>
);

const CheckGlyph: FC = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path
      d="M2.5 7.5 5.5 10.5 11.5 3.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface OnboardingModalProps {
  onClose: () => void;
  onFirstPost: () => void;
}

export const OnboardingModal: FC<OnboardingModalProps> = ({
  onClose,
  onFirstPost,
}) => {
  const [step, setStep] = useState(1);
  const modals = useModals();
  const t = useT();
  const user = useUser();
  // Connecting a channel reloads this modal, so the question is asked once
  const heardFromKey = `heard-from-${user?.id}`;
  const [heardFromDone, setHeardFromDone] = useState(
    () => localStorage.getItem(heardFromKey) === '1'
  );
  const finishHeardFrom = useCallback(() => {
    localStorage.setItem(heardFromKey, '1');
    setHeardFromDone(true);
  }, [heardFromKey]);

  const steps = useMemo(
    () => [
      t('connect_channels', 'Connect Channels'),
      t('connect_agents', 'Connect Agents'),
    ],
    [t]
  );

  return (
    <div className="w-full min-h-full flex-1 p-[24px] mobile:p-0 flex items-center justify-center mobile:items-stretch relative">
      <style>{`#support-discord {display: none}`}</style>
      <div className="flex w-full max-w-[760px] min-w-0 min-h-[640px] bg-newBgColorInner rounded-[20px] shadow-[0_24px_64px_rgba(36,43,46,0.12)] flex-col relative mobile:max-w-none mobile:min-h-full mobile:rounded-none mobile:shadow-none">
        <RoundButton
          label={t('close', 'Close')}
          onClick={modals.closeAll}
          className="absolute end-[20px] top-[20px] mobile:end-[12px] mobile:top-[12px] mobile:w-[40px] mobile:h-[40px]"
        >
          <CloseGlyph />
        </RoundButton>
        <div className="flex-1 flex min-w-0 p-[32px] mobile:px-[16px] mobile:pt-[64px] mobile:pb-[calc(16px+env(safe-area-inset-bottom))]">
          <div className="flex flex-col gap-[24px] flex-1 min-w-0">
            {!heardFromDone ? (
              <OnboardingHeardFrom onDone={finishHeardFrom} />
            ) : (
              <>
                {/* Step indicators: the current step is ink, finished steps a check */}
                <div className="flex flex-wrap items-center justify-center gap-[16px] mobile:gap-[10px]">
                  {steps.map((label, index) => {
                    const current = step === index + 1;
                    const done = step > index + 1;
                    return (
                      <Fragment key={label}>
                        {index > 0 && (
                          <div className="w-[40px] mobile:w-[16px] h-[2px] bg-post0-line" />
                        )}
                        <div
                          className="flex items-center gap-[8px]"
                          aria-current={current ? 'step' : undefined}
                        >
                          <div
                            className={clsx(
                              'w-[32px] h-[32px] rounded-full flex items-center justify-center text-[14px] font-[600] transition-colors',
                              current
                                ? 'bg-post0-ink text-white'
                                : done
                                ? 'bg-post0-fill-strong text-post0-ink'
                                : 'bg-post0-fill text-post0-muted'
                            )}
                          >
                            {done ? <CheckGlyph /> : index + 1}
                          </div>
                          <span
                            className={clsx(
                              'text-[14px]',
                              current
                                ? 'font-[600] text-post0-ink'
                                : 'text-post0-muted'
                            )}
                          >
                            {label}
                          </span>
                        </div>
                      </Fragment>
                    );
                  })}
                </div>

                {/* Step content */}
                {step === 1 && (
                  <OnboardingStep1
                    onNext={() => setStep(2)}
                    onSkip={() => setStep(2)}
                    onFirstPost={onFirstPost}
                  />
                )}
                {step === 2 && (
                  <OnboardingStep2
                    onBack={() => setStep(1)}
                    onNext={onClose}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// Platforms show their app-icon tile, AI apps and Google their mark, and the
// answers with no brand a neutral symbol.
const neutralHeardFromIcons: Partial<Record<HeardFromSource, LucideIcon>> = {
  app_store: Smartphone,
  directory: List,
  friend: Users,
  message: Mail,
  other: Ellipsis,
};

const HeardFromIcon: FC<{ source: HeardFromSource }> = ({ source }) => {
  switch (source) {
    case 'tiktok':
    case 'instagram':
    case 'youtube':
    case 'x':
    case 'reddit':
      return <PlatformIcon identifier={source} size={29} />;
    default: {
      const Glyph = neutralHeardFromIcons[source];
      return (
        <span className="w-[29px] h-[29px] rounded-[6px] bg-post0-canvas flex items-center justify-center shrink-0">
          {source === 'google' ? (
            <img
              src="/icons/brands/google.svg"
              alt=""
              className="w-[18px] h-[18px]"
            />
          ) : source === 'chatgpt' ? (
            <McpClientIcon client="ChatGPT" size={18} />
          ) : source === 'claude' ? (
            <McpClientIcon client="Claude" size={18} />
          ) : Glyph ? (
            <Glyph size={16} />
          ) : null}
        </span>
      );
    }
  }
};

const OnboardingHeardFrom: FC<{ onDone: () => void }> = ({ onDone }) => {
  const fetch = useFetch();
  const t = useT();

  const labels: Record<HeardFromSource, string> = {
    google: t('heard_from_google', 'Google or another search'),
    chatgpt: 'ChatGPT',
    claude: 'Claude',
    tiktok: 'TikTok',
    instagram: 'Instagram',
    youtube: 'YouTube',
    x: 'X',
    reddit: 'Reddit',
    app_store: 'App Store',
    directory: t('heard_from_directory', 'A list of tools or apps'),
    friend: t('heard_from_friend', 'A friend or colleague'),
    message: t('heard_from_message', 'An email or message from us'),
    other: t('heard_from_other', 'Somewhere else'),
  };

  const answer = useCallback(
    (source: HeardFromSource) => () => {
      // the answer is only for our own numbers, so setup never waits for it
      fetch('/user/heard-from', {
        method: 'POST',
        body: JSON.stringify({ source }),
      }).catch(() => {});
      onDone();
    },
    [fetch, onDone]
  );

  return (
    <div className="flex flex-col gap-[24px] flex-1 min-w-0">
      <div className="flex gap-[4px] flex-col text-center mobile:pt-0 pt-[32px]">
        <div className="text-[24px] font-[700] tracking-[-0.025em] text-post0-ink">
          {t('how_did_you_hear', 'How did you hear about Post0?')}
        </div>
        <div className="text-[14px] text-post0-muted">
          {t(
            'how_did_you_hear_description',
            'One tap. It helps us know where to spend our time.'
          )}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-[10px] w-full max-w-[560px] mx-auto">
        {heardFromSources.map((source) => (
          <button
            key={source}
            type="button"
            onClick={answer(source)}
            className="cursor-pointer flex items-center gap-[10px] ps-[8px] pe-[18px] h-[44px] mobile:h-[48px] rounded-full text-[15px] font-[600] bg-post0-fill text-post0-ink transition-colors hover:bg-post0-fill-strong"
          >
            <HeardFromIcon source={source} />
            {labels[source]}
          </button>
        ))}
      </div>
      <div className="flex justify-end pt-[24px] mt-auto">
        <button
          type="button"
          onClick={onDone}
          className="px-[16px] h-[44px] mobile:h-[48px] rounded-full text-[15px] font-[600] text-post0-muted transition-colors hover:text-post0-ink hover:bg-post0-hover"
        >
          {t('skip', 'Skip')}
        </button>
      </div>
    </div>
  );
};

const OnboardingStep1: FC<{
  onNext: () => void;
  onSkip: () => void;
  onFirstPost: () => void;
}> = ({ onNext, onSkip, onFirstPost }) => {
  const fetch = useFetch();
  const t = useT();

  const getIntegrations = useCallback(async () => {
    return (await fetch('/integrations')).json();
  }, []);

  const load = useCallback(async (path: string) => {
    const list = (await (await fetch(path)).json()).integrations;
    return list;
  }, []);

  const { data: integrations } = useSWR('/integrations/list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });

  const sortedIntegrations = useMemo(() => {
    return orderBy(
      integrations,
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [integrations]);

  const { data } = useSWR('get-all-integrations-onboarding', getIntegrations);

  return (
    <div className="flex flex-col gap-[24px] flex-1 min-w-0">
      <div className="flex gap-[4px] flex-col text-center">
        <div className="text-[24px] font-[700] tracking-[-0.025em] text-post0-ink">
          {t('connect_your_channels', 'Connect your channels')}
        </div>
        <div className="text-[14px] text-post0-muted">
          {t(
            'connect_social_media_to_start',
            'Connect your social media accounts to start scheduling posts'
          )}
        </div>
      </div>

      {/* Connected channels */}
      {sortedIntegrations.length > 0 && (
        <div className="bg-white border border-post0-line rounded-[12px] p-[16px]">
          <div className="text-[14px] font-[600] mb-[12px]">
            {t('connected_channels', 'Connected channels')} (
            {sortedIntegrations.length})
          </div>
          <div className="flex flex-wrap gap-[12px]">
            {sortedIntegrations.map((integration: any) => (
              <div
                key={integration.id}
                className="flex items-center gap-[8px] bg-post0-fill rounded-[10px] px-[12px] py-[8px]"
              >
                <div className="relative w-[44px] h-[44px] me-[4px]">
                  <SafeImage
                    src={integration.picture}
                    className="rounded-full"
                    alt={integration.identifier}
                    width={44}
                    height={44}
                  />
                  <PlatformIcon
                    identifier={integration.identifier}
                    size={20}
                    className="absolute -bottom-[4px] -end-[8px]"
                    tileClassName="border border-fifth"
                  />
                </div>
                <span className="text-[13px]">{integration.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available platforms - using AddProviderComponent */}
      <div className="flex flex-col gap-[12px]">
        <div className="text-[14px] font-[600]">
          {t('click_channel_to_add', 'Click a channel to add it')}
        </div>
        {data && (
          <AddProviderComponent
            invite={false}
            social={data.social || []}
            article={data.article || []}
            onboarding={true}
          />
        )}
      </div>

      {/* Action buttons: the first post once a channel is connected, else a quiet skip */}
      <div className="flex flex-wrap justify-end gap-[8px] pt-[24px] mt-auto mobile:sticky mobile:bottom-0 mobile:pt-[12px] mobile:pb-[8px] mobile:bg-newBgColorInner">
        {sortedIntegrations.length > 0 ? (
          <>
            <button
              onClick={onNext}
              className="px-[16px] h-[44px] mobile:h-[48px] rounded-full text-[15px] font-[600] text-post0-muted transition-colors hover:text-post0-ink hover:bg-post0-hover mobile:order-last mobile:w-full"
            >
              {t('connect_an_ai_agent', 'Connect an AI agent')}
            </button>
            <button
              onClick={onFirstPost}
              className="group flex items-center justify-center gap-[10px] bg-post0-ink text-white font-[600] px-[24px] h-[44px] mobile:h-[48px] rounded-full text-[15px] transition-opacity hover:opacity-90 mobile:w-full"
            >
              {t('make_your_first_post', 'Make your first post')}
              <ArrowGlyph className="group-hover:translate-x-1 transition-transform" />
            </button>
          </>
        ) : (
          <button
            onClick={onSkip}
            className="px-[16px] h-[44px] mobile:h-[48px] rounded-full text-[15px] font-[600] text-post0-muted transition-colors hover:text-post0-ink hover:bg-post0-hover"
          >
            {t('skip_for_now', 'Skip for now')}
          </button>
        )}
      </div>
    </div>
  );
};

const onboardingAgents = [
  'Claude',
  'ChatGPT',
  'Claude Code',
  'Cursor',
  'Codex',
] as const;

type OnboardingAgent = (typeof onboardingAgents)[number];

// Every other MCP client, grouped under one tab with its own picker
const otherTab = 'Other agents' as const;
const otherAgents = mcpClients.filter(
  (client) => !(onboardingAgents as readonly string[]).includes(client)
);

// Not an agent, a tab showing the raw API key for people integrating by hand
const apiTab = 'API' as const;
type OnboardingTab = OnboardingAgent | typeof otherTab | typeof apiTab;

const OnboardingStep2: FC<{ onBack: () => void; onNext: () => void }> = ({
  onBack,
  onNext,
}) => {
  const t = useT();
  const user = useUser();
  const { backendUrl, mcpUrl } = useVariables();
  const [tab, setTab] = useState<OnboardingTab>('Claude');
  const [otherAgent, setOtherAgent] = useState<McpClient>(otherAgents[0]);
  // The client the cards describe: the tab itself, or the pick inside "Other agents"
  const agent: AnyMcpClient | typeof apiTab =
    tab === otherTab ? otherAgent : tab;
  const [auth, setAuth] = useState<McpAuth>('oauth');
  const [revealed, setRevealed] = useState(false);
  const mcpBase = mcpUrl || backendUrl;
  const apiKey = user?.publicApi || '';
  const available = !!apiKey && !!user?.tier?.public_api;

  const { config, hint } =
    agent === apiTab
      ? { config: '', hint: '' }
      : getMcpConfig(agent, auth, mcpBase, apiKey);

  const maskedConfig =
    revealed || auth === 'oauth' || !apiKey
      ? config
      : config.replace(
          new RegExp(apiKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
          '*'.repeat(apiKey.length)
        );

  const remote = agent !== apiTab && isRemoteMcpClient(agent);

  const maskedApiKey = revealed ? apiKey : '*'.repeat(apiKey.length);

  const apiSection = (
    <>
      <div className="bg-white rounded-[12px] border border-post0-line overflow-hidden">
        <div className="bg-white px-[20px] py-[14px] border-b border-post0-hair">
          <div className="text-[15px] font-[600]">
            {t('api_key', 'API key')}
          </div>
          <div className="text-[13px] text-post0-muted mt-[2px]">
            {t(
              'api_key_onboarding_description',
              'Send it as the Authorization header on every request'
            )}
          </div>
        </div>
        <div className="p-[20px] flex flex-col gap-[8px]">
          <pre className="bg-post0-canvas border border-post0-line rounded-[8px] p-[12px] text-[12px] whitespace-pre-wrap break-all overflow-x-auto leading-[1.5]">
            {maskedApiKey}
          </pre>
          <div className="flex gap-[8px]">
            <button
              type="button"
              onClick={() => setRevealed(!revealed)}
              className="cursor-pointer px-[16px] h-[36px] mobile:h-[40px] bg-white border border-post0-line text-post0-ink hover:bg-post0-hover transition-colors rounded-full text-[13px] font-[600] flex items-center gap-[6px]"
            >
              {revealed ? t('hide', 'Hide') : t('reveal', 'Reveal')}
            </button>
            <CopyButton text={apiKey} label={t('copy', 'Copy')} />
          </div>
        </div>
      </div>
    </>
  );

  const mcpSection = (
    <div className="bg-white rounded-[12px] border border-post0-line overflow-hidden flex flex-col">
      <div className="bg-white px-[20px] py-[14px] border-b border-post0-hair">
        <div className="text-[15px] font-[600]">{t('mcp', 'MCP')}</div>
        <div className="text-[13px] text-post0-muted mt-[2px]">
          {t(
            'mcp_onboarding_description',
            'Give your agent Post0 tools to create, schedule and manage posts'
          )}
        </div>
      </div>
      <div className="p-[20px] flex flex-col gap-[16px] flex-1">
        {!remote && (
          <div className="flex flex-col gap-[6px]">
            <div className="text-[13px] font-[600] text-post0-muted">
              {t('auth_method', 'Authentication')}
            </div>
            <div className="flex flex-wrap gap-[6px]">
              {(['oauth', 'apikey'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={clsx(
                    'cursor-pointer px-[14px] h-[36px] mobile:h-[40px] text-[13px] font-[600] rounded-full transition-colors',
                    auth === m
                      ? 'bg-post0-ink text-white'
                      : 'bg-post0-fill text-post0-muted hover:bg-post0-fill-strong hover:text-post0-ink'
                  )}
                  onClick={() => setAuth(m)}
                >
                  {m === 'oauth'
                    ? t('sign_in_no_api_key', 'Sign in with Post0 (no API key)')
                    : t('api_key', 'API Key')}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-col gap-[8px]">
          <div className="text-[12px] text-post0-muted font-[500]">
            {hint}
            {(auth === 'oauth' || remote) &&
              ` ${t(
                'oauth_sign_in_hint',
                'Your agent will open a browser window to sign in to Post0.'
              )}`}
          </div>
          <pre className="bg-post0-canvas border border-post0-line rounded-[8px] p-[12px] text-[12px] whitespace-pre-wrap break-all overflow-x-auto leading-[1.5]">
            {maskedConfig}
          </pre>
          <div className="flex gap-[8px]">
            {auth === 'apikey' && !remote && (
              <button
                type="button"
                onClick={() => setRevealed(!revealed)}
                className="cursor-pointer px-[16px] h-[36px] mobile:h-[40px] bg-white border border-post0-line text-post0-ink hover:bg-post0-hover transition-colors rounded-full text-[13px] font-[600] flex items-center gap-[6px]"
              >
                {revealed ? t('hide', 'Hide') : t('reveal', 'Reveal')}
              </button>
            )}
            <CopyButton text={config} label={t('copy', 'Copy')} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-[24px] flex-1 min-w-0">
      <div className="flex gap-[4px] flex-col text-center">
        <div className="text-[24px] font-[700] tracking-[-0.025em] text-post0-ink">
          {t('connect_your_ai_agent', 'Connect your AI agent')}
        </div>
        <div className="text-[14px] text-post0-muted">
          {t(
            'connect_agent_description',
            'Pick the agent you use and let it create and schedule posts for you'
          )}
        </div>
      </div>

      {available ? (
        <div className="flex flex-col gap-[16px] w-full min-w-0 max-w-[1100px] mx-auto">
          <div className="flex flex-wrap justify-center gap-[6px]">
            {[...onboardingAgents, otherTab, apiTab].map((item) => (
              <button
                key={item}
                type="button"
                className={clsx(
                  'cursor-pointer px-[14px] h-[36px] mobile:h-[40px] text-[13px] font-[600] rounded-full transition-colors flex items-center gap-[8px]',
                  tab === item
                    ? 'bg-post0-ink text-white'
                    : 'bg-post0-fill text-post0-muted hover:bg-post0-fill-strong hover:text-post0-ink'
                )}
                onClick={() => setTab(item)}
              >
                <McpClientIcon client={item} />
                {item}
              </button>
            ))}
          </div>
          {tab === otherTab && (
            <div className="flex flex-wrap justify-center gap-[6px]">
              {otherAgents.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={clsx(
                    'cursor-pointer px-[12px] h-[32px] mobile:h-[40px] text-[12px] font-[600] rounded-full transition-colors flex items-center gap-[6px]',
                    otherAgent === item
                      ? 'bg-post0-ink text-white'
                      : 'bg-post0-fill text-post0-muted hover:bg-post0-fill-strong hover:text-post0-ink'
                  )}
                  onClick={() => setOtherAgent(item)}
                >
                  <McpClientIcon client={item} size={14} />
                  {item}
                </button>
              ))}
            </div>
          )}

          {agent === apiTab ? apiSection : mcpSection}
        </div>
      ) : (
        <div className="bg-post0-fill rounded-[12px] p-[16px] text-[14px] text-post0-muted text-center w-full max-w-[860px] mx-auto">
          {t(
            'agent_access_unavailable',
            'Agent access is not available for your current plan or role. You can set it up later under Settings > Agents / Dev.'
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex justify-between items-center gap-[12px] pt-[8px] mt-auto w-full max-w-[1100px] mx-auto mobile:flex-wrap">
        <button
          onClick={onBack}
          className="group flex items-center gap-[8px] bg-transparent text-post0-ink font-[600] px-[16px] h-[44px] mobile:h-[48px] rounded-full text-[15px] transition-colors hover:bg-post0-hover"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="group-hover:-translate-x-1 transition-transform"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          {t('back', 'Back')}
        </button>
        <div className="text-[13px] text-post0-muted text-center mobile:order-first mobile:w-full">
          {t(
            'agent_settings_later',
            'More agents and full instructions are available under Settings > Agents / Dev'
          )}
        </div>
        <button
          onClick={onNext}
          className="flex items-center bg-post0-ink text-white font-[600] px-[24px] h-[44px] mobile:h-[48px] rounded-full text-[15px] transition-opacity hover:opacity-90"
        >
          {t('done', 'Done')}
        </button>
      </div>
    </div>
  );
};
