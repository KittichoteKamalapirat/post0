import type { Metadata } from 'next';
import {
  assertLaunchpad,
  launchpadCardClassName,
  launchpadMetadata,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadPage } from '@post0/frontend/components/launchpad/launchpad.page';
import {
  LaunchpadCode,
  LaunchpadSection,
  LaunchpadText,
} from '@post0/frontend/components/launchpad/launchpad.text';
import {
  LAUNCHPAD_NAME,
  launchpadMcpUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { CUSTOMER_CONTACT_EMAIL } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = launchpadMetadata(
  'Launch from Claude, ChatGPT or Codex',
  'Connect your AI app, give it your link, and it prepares the launch for you.'
);

const ID = LAUNCHPAD_NAME.toLowerCase();

const ASKS = [
  'Launch my product: https://',
  'What is launching this week?',
  'How many votes does my product have?',
  'Write a post to share my launch.',
  'Take my launch off the site.',
];

export default function LaunchpadConnectPage() {
  assertLaunchpad();
  const address = launchpadMcpUrl();
  return (
    <LaunchpadPage>
      <LaunchpadText
        title="Launch from your AI app"
        intro="Connect it once. Then give it your link: it reads your page, shows you what it wants to send, and launches when you say yes."
      >
        <LaunchpadSection title="Claude and ChatGPT">
          <p>
            Add this address as a custom connector (Claude) or a custom app in
            developer mode (ChatGPT). Then sign in with your Post0 account, or
            make a free one.
          </p>
          <LaunchpadCode>{address}</LaunchpadCode>
        </LaunchpadSection>
        <LaunchpadSection title="Claude Code">
          <p>Run this, then type /mcp and choose {ID} to sign in.</p>
          <LaunchpadCode>{`claude mcp add --scope user --transport http ${ID} ${address}`}</LaunchpadCode>
        </LaunchpadSection>
        <LaunchpadSection title="Codex">
          <p>Run these two, one after the other. The second one signs you in.</p>
          <LaunchpadCode>{`codex mcp add ${ID} --url ${address}`}</LaunchpadCode>
          <LaunchpadCode>{`codex mcp login ${ID}`}</LaunchpadCode>
        </LaunchpadSection>
        <LaunchpadSection title="What you can ask">
          <ul className={`space-y-[8px] p-[18px] ${launchpadCardClassName}`}>
            {ASKS.map((ask) => (
              <li key={ask}>“{ask}”</li>
            ))}
          </ul>
        </LaunchpadSection>
        <LaunchpadSection title="What it can and cannot do">
          <ul className="list-disc space-y-[6px] ps-[22px]">
            <li>
              It can read a product page, launch a product, list the launches of
              this week and last week, list your own launches, and take yours
              off the site.
            </li>
            <li>It cannot vote. Only people can, on the site.</li>
            <li>It cannot see or post to your social channels in Post0.</li>
            <li>
              To disconnect it, remove it in your AI app, or in Post0 under
              Settings, Apps.
            </li>
          </ul>
        </LaunchpadSection>
        <LaunchpadSection title="Good to know">
          <ul className="list-disc space-y-[6px] ps-[22px]">
            <li>
              Launching is free. A product goes live the next Monday at 00:00
              UTC, and people can vote until the end of that Sunday.
            </li>
            <li>
              Each product launches once. You can have three launches waiting at
              a time.
            </li>
            <li>
              Something not working? Write to{' '}
              <a
                href={`mailto:${CUSTOMER_CONTACT_EMAIL}`}
                className="font-[800] underline"
              >
                {CUSTOMER_CONTACT_EMAIL}
              </a>
              .
            </li>
          </ul>
        </LaunchpadSection>
      </LaunchpadText>
    </LaunchpadPage>
  );
}
