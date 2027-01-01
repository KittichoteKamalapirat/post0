import type { Metadata } from 'next';
import {
  assertLaunchpad,
  launchpadMetadata,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadPage } from '@post0/frontend/components/launchpad/launchpad.page';
import {
  LaunchpadSection,
  LaunchpadText,
} from '@post0/frontend/components/launchpad/launchpad.text';
import { LAUNCHPAD_NAME } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import {
  CUSTOMER_BRAND_NAME,
  CUSTOMER_CONTACT_EMAIL,
  CUSTOMER_LEGAL_LOCATION,
  CUSTOMER_LEGAL_NAME,
} from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = launchpadMetadata(
  'Privacy',
  `What ${LAUNCHPAD_NAME} keeps about you, and who can see it.`
);

const linkClassName = 'font-[800] underline';
const listClassName = 'list-disc space-y-[6px] ps-[22px]';

export default function LaunchpadPrivacyPage() {
  assertLaunchpad();
  return (
    <LaunchpadPage>
      <LaunchpadText
        title="Privacy"
        intro={
          <>
            {LAUNCHPAD_NAME} is part of {CUSTOMER_BRAND_NAME} and uses its
            accounts. Both are run by {CUSTOMER_LEGAL_NAME}, an individual based
            in {CUSTOMER_LEGAL_LOCATION}. The{' '}
            <a
              href={`${process.env.FRONTEND_URL}/privacy`}
              className={linkClassName}
            >
              {CUSTOMER_BRAND_NAME} privacy policy
            </a>{' '}
            and{' '}
            <a
              href={`${process.env.FRONTEND_URL}/terms`}
              className={linkClassName}
            >
              terms
            </a>{' '}
            cover {LAUNCHPAD_NAME} too. This page says what is special here.
          </>
        }
      >
        <LaunchpadSection title="What everybody can see">
          <p>
            What you enter for a launch: the product’s name, texts, pictures,
            links, price and offer, and your name and X name if you add them.
            Also the number of votes. Your email address is never shown.
          </p>
        </LaunchpadSection>
        <LaunchpadSection title="What we keep">
          <ul className={listClassName}>
            <li>Your launches, and the workspace they belong to.</li>
            <li>
              Which products you voted for, so that each person votes once. We
              do not show this to anybody.
            </li>
          </ul>
        </LaunchpadSection>
        <LaunchpadSection title="Who helps us">
          <p>
            When you paste a link, our server reads that page and sends its text
            to OpenAI to suggest a short line, categories and a price. We email
            the owner of the workspace when a launch is received, when it is
            live and when its week is over.
          </p>
        </LaunchpadSection>
        <LaunchpadSection title="If you connect an AI app">
          <p>
            An app such as Claude or ChatGPT gets the launches of this week and
            last week, your own launches and the name of your workspace, when
            you ask it something that needs them. It handles them under its own
            terms. We do not receive your conversation, only what the app sends
            to do what you asked. We count which tools your account uses and from
            which app, not what was in them.
          </p>
        </LaunchpadSection>
        <LaunchpadSection title="Taking things off">
          <p>
            A launch that is not live yet is deleted when you take it off. One
            that has been live is hidden from the site, and we keep it so that
            the same product does not launch twice. Its pictures stay in your
            Post0 media library until you delete them there. To have a launch
            deleted, or for
            any question, write to{' '}
            <a
              href={`mailto:${CUSTOMER_CONTACT_EMAIL}`}
              className={linkClassName}
            >
              {CUSTOMER_CONTACT_EMAIL}
            </a>
            .
          </p>
        </LaunchpadSection>
      </LaunchpadText>
    </LaunchpadPage>
  );
}
