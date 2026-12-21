import {
  CUSTOMER_BRAND_NAME,
  CUSTOMER_LEGAL_LOCATION,
  CUSTOMER_LEGAL_NAME,
} from '@post0/helpers/configuration/brand.config';
import type { Metadata } from 'next';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import {
  Post0EmailLink,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = post0PageMetadata({
  // Lead with the exact app name so the browser-tab title matches it (TikTok review).
  title: `${CUSTOMER_BRAND_NAME} — Terms of Service`,
  description:
    'The terms for using Post0: your account, connected social accounts, content you publish, subscriptions, acceptable use and how to contact us.',
  path: '/terms',
});

const LegalEmail = () => (
  <Post0EmailLink className="underline hover:text-post0-accent" />
);

export default function TermsPage() {
  const lastUpdated = 'December 20, 2026';
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl leading-relaxed">
        <h1 className="mb-2 text-4xl font-bold leading-tight md:text-5xl">
          Terms of Service
        </h1>
        <p className="text-sm text-post0-muted mb-8">Last updated: {lastUpdated}</p>

        <p className="mb-6">
          These Terms of Service (&quot;Terms&quot;) govern your access to and
          use of {CUSTOMER_BRAND_NAME}, a social media scheduling service
          (&quot;Service&quot;) owned and operated by {CUSTOMER_LEGAL_NAME}{' '}
          (&quot;we&quot;, &quot;us&quot;, or &quot;our&quot;), an individual
          based in {CUSTOMER_LEGAL_LOCATION}. By creating an account, signing
          in with a third-party identity provider, or otherwise using the
          Service, you agree to be bound by these Terms.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">1. Eligibility</h2>
        <p className="mb-6">
          You must be at least 13 years old (or the minimum age of digital
          consent in your jurisdiction) to use the Service. By using the
          Service, you represent that you meet this requirement and that you
          have the legal authority to enter into these Terms on your own behalf
          or on behalf of the organization you represent.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">2. Account</h2>
        <p className="mb-6">
          You may create an account using email and password or by signing in
          with Google. You are responsible for keeping your credentials secure
          and for all activity that occurs under your account. Notify us at{' '}
          <LegalEmail /> if you suspect unauthorized use.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          3. Connecting Third-Party Accounts
        </h2>
        <p className="mb-6">
          The Service lets you connect third-party accounts (such as Instagram,
          TikTok, and YouTube) so that {CUSTOMER_BRAND_NAME} can publish content
          and read analytics on your behalf. When you connect such an account,
          you authorize {CUSTOMER_BRAND_NAME} to access and use the data and
          perform the actions described on the authorization screen of that
          third-party provider. You remain bound by the terms of service and
          policies of each third-party provider (for example, Instagram&apos;s
          Platform Terms, TikTok&apos;s Terms of Service and YouTube&apos;s API
          Services Terms), and you are
          solely responsible for the content you publish through those
          accounts.
        </p>
        <p className="mb-6">
          {CUSTOMER_BRAND_NAME} uses YouTube API Services. If you connect a
          YouTube channel, you agree to be bound by the{' '}
          <a
            href="https://www.youtube.com/t/terms"
            className="underline hover:text-post0-accent"
          >
            YouTube Terms of Service
          </a>{' '}
          and acknowledge the{' '}
          <a
            href="https://policies.google.com/privacy"
            className="underline hover:text-post0-accent"
          >
            Google Privacy Policy
          </a>
          .
        </p>
        <p className="mb-6">
          If you connect a TikTok account, you agree to be bound by the{' '}
          <a
            href="https://www.tiktok.com/legal/page/global/terms-of-service/en"
            className="underline hover:text-white"
          >
            TikTok Terms of Service
          </a>{' '}
          and the{' '}
          <a
            href="https://www.tiktok.com/community-guidelines/en"
            className="underline hover:text-white"
          >
            TikTok Community Guidelines
          </a>
          . Content you publish to TikTok is also subject to TikTok&apos;s{' '}
          <a
            href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
            className="underline hover:text-white"
          >
            Music Usage Confirmation
          </a>{' '}
          and, for branded content, its{' '}
          <a
            href="https://www.tiktok.com/legal/page/global/bc-policy/en"
            className="underline hover:text-white"
          >
            Branded Content Policy
          </a>
          .
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">4. Acceptable Use</h2>
        <p className="mb-4">You agree not to use the Service to:</p>
        <ul className="list-disc ml-6 mb-6 space-y-2">
          <li>
            publish content that is unlawful, infringing, defamatory, harassing,
            or otherwise harmful;
          </li>
          <li>
            publish intimate or sexual images or videos of a person without
            their consent, including AI-generated or altered imagery
            (non-consensual intimate imagery, or NCII), or any sexual content
            involving minors;
          </li>
          <li>
            send spam, automated promotional content, or any content that
            violates the terms of the connected third-party platforms;
          </li>
          <li>
            attempt to gain unauthorized access to the Service, its underlying
            infrastructure, or other users&apos; accounts;
          </li>
          <li>
            resell access to your {CUSTOMER_BRAND_NAME} account or to the
            hosted Service except as expressly permitted in a separate written
            agreement with us.
          </li>
        </ul>
        <p className="mb-6">
          These rules cover your use of the hosted Service. They do not limit
          what you may do with the {CUSTOMER_BRAND_NAME} source code under its
          license, described in section 5.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          5. Open Source Software
        </h2>
        <p className="mb-6">
          The software that runs the Service, including the{' '}
          {CUSTOMER_BRAND_NAME} web app and iPhone app, is open source. It is a
          modified version of Postiz and is licensed under the GNU Affero
          General Public License v3.0 (AGPL-3.0). You can get the complete
          source code of the version we run, free of charge, at{' '}
          <a href={POST0_SITE.sourceUrl} className="underline hover:text-post0-accent">
            {POST0_SITE.sourceUrl.replace('https://', '')}
          </a>
          . Your rights to copy, change and share that code come from the
          AGPL-3.0, and nothing in these Terms limits them. The AGPL-3.0 does
          not grant rights to the {CUSTOMER_BRAND_NAME} name or logo, so a copy
          you run yourself must use a different name.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          6. Your Content
        </h2>
        <p className="mb-6">
          You retain ownership of the content (text, images, video, etc.) you
          upload, schedule, or publish through the Service. You grant{' '}
          {CUSTOMER_BRAND_NAME} a worldwide, non-exclusive, royalty-free
          license to store, transmit, and process that content solely to
          operate and improve the Service, including delivering it to the
          third-party platforms you have connected.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          7. Service Availability
        </h2>
        <p className="mb-6">
          We provide the Service on an &quot;as-is&quot; and &quot;as-available&quot;
          basis. We do not guarantee uninterrupted access, error-free
          operation, or that scheduled posts will always reach their
          destination — third-party platforms may rate-limit, reject, or delay
          posts for reasons outside our control.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">8. Termination</h2>
        <p className="mb-6">
          You may stop using the Service at any time and delete your account by
          emailing <LegalEmail />. We may suspend or terminate your
          access if you breach these Terms, if required by law, or if
          continuing to provide the Service to you exposes us or other users
          to harm.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          9. Disclaimer and Limitation of Liability
        </h2>
        <p className="mb-6">
          To the maximum extent permitted by law, {CUSTOMER_LEGAL_NAME}{' '}
          disclaims all warranties, express or implied. In no event shall{' '}
          {CUSTOMER_LEGAL_NAME} be liable for any indirect, incidental, special,
          consequential, or punitive damages, or for lost profits, revenue,
          data, or goodwill arising out of or in connection with your use of
          the Service.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">10. Changes</h2>
        <p className="mb-6">
          We may update these Terms from time to time. If we make a material
          change, we will notify you via email or via the Service. Continued
          use of the Service after a change takes effect constitutes acceptance
          of the updated Terms.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          11. Governing Law
        </h2>
        <p className="mb-6">
          These Terms are governed by the laws of {CUSTOMER_LEGAL_LOCATION},
          without regard to its conflict-of-laws rules. Any dispute arising
          under these Terms shall be resolved in the competent courts of{' '}
          {CUSTOMER_LEGAL_LOCATION}.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">12. Contact</h2>
        <p className="mb-12">
          Questions about these Terms or the source code? Email{' '}
          <LegalEmail />.
          <br />
          {CUSTOMER_LEGAL_NAME}, {CUSTOMER_LEGAL_LOCATION}.
        </p>
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
