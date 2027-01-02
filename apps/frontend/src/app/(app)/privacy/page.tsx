import {
  CUSTOMER_BRAND_NAME,
  CUSTOMER_LEGAL_LOCATION,
  CUSTOMER_LEGAL_NAME,
} from '@post0/helpers/configuration/brand.config';
import type { Metadata } from 'next';
import {
  Post0EmailLink,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = post0PageMetadata({
  // Lead with the exact app name so the browser-tab title matches it (TikTok review).
  title: `${CUSTOMER_BRAND_NAME} — Privacy Policy`,
  description:
    'How Post0 collects, uses, stores and deletes your data, including data from connected social accounts and subscription purchases.',
  path: '/privacy',
});

const LegalEmail = () => (
  <Post0EmailLink className="underline hover:text-post0-accent" />
);

export default function PrivacyPage() {
  const lastUpdated = 'January 2, 2027';
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl leading-relaxed">
        <h1 className="mb-2 text-4xl font-bold leading-tight md:text-5xl">
          Privacy Policy
        </h1>
        <p className="text-sm text-post0-muted mb-8">
          Last updated: {lastUpdated}
        </p>

        <p className="mb-6">
          This Privacy Policy explains how {CUSTOMER_LEGAL_NAME} (&quot;we&quot;,
          &quot;us&quot;, or &quot;our&quot;), an individual based in{' '}
          {CUSTOMER_LEGAL_LOCATION} and the owner and operator of{' '}
          {CUSTOMER_BRAND_NAME} (the &quot;Service&quot;), collects, uses, and
          shares your information when you use the Service.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          1. Information We Collect
        </h2>
        <p className="mb-3">
          <strong>Account information.</strong> When you create an account, we
          collect your email address and, if you set one, a password (stored as
          a salted hash). If you sign in with Google, we receive your name,
          email address, and profile picture from Google in accordance with the
          permissions you grant on Google&apos;s consent screen.
        </p>
        <p className="mb-3">
          <strong>Sign in with Apple.</strong> We use your Apple sign-in
          identifier and any name and email address Apple shares with us,
          including a relay address if you choose Hide My Email, to create
          and authenticate your account.
        </p>
        <p className="mb-3">
          <strong>Subscriptions.</strong> Apple processes purchases on iOS.
          We use RevenueCat to verify purchases, restore access and keep
          your plan in sync across devices. RevenueCat processes a workspace
          identifier, purchase records, subscription status and technical
          information about your device and app version for these purposes.
        </p>
        <p className="mb-3">
          <strong>Connected social accounts.</strong> When you connect a
          third-party social account (such as Instagram, Facebook, Threads,
          TikTok, YouTube, LinkedIn, X, or Pinterest) to the Service, we
          receive an OAuth access token and, where provided, a refresh token
          from that provider, together with basic account metadata such as the
          account ID, username, display name, and profile picture URL. We store
          these so we can publish content and read analytics on your behalf as
          described in your authorization.
        </p>
        <p className="mb-3">
          <strong>Content you create.</strong> We store the posts, captions,
          media files, comments, schedules, and other content you upload or
          schedule through the Service.
        </p>
        <p className="mb-3">
          <strong>Analytics data from connected platforms.</strong> When you
          view analytics in the Service, we retrieve metrics (such as follower
          count, reach, impressions, likes, comments, shares, and saves) from
          the connected platform&apos;s API on your behalf and display them to
          you.
        </p>
        <p className="mb-6">
          <strong>Technical information.</strong> Our servers automatically log
          standard request data (IP address, user agent, timestamps) for
          security, debugging, and abuse-prevention purposes.
        </p>
        <p className="mb-6">
          <strong>Product analytics.</strong> We use PostHog to count visits
          and to learn how people find Post0. It stores a cookie in your
          browser and records the pages you view, the site or campaign that
          referred you, and, once you sign in, your Post0 account ID and your
          answer if you tell us how you heard about Post0. We do not send
          PostHog your email address, your content or your connected
          accounts.
        </p>
        <p className="mb-6">
          <strong>Account emails.</strong> We use Customer.io to decide which
          getting-started and product emails to send you and when. It receives
          your email address, your Post0 account ID, when you signed up, and
          whether you have connected a channel or scheduled a post (with the
          platform name and number of channels). It does not receive your
          content, your media or your connected accounts&apos; credentials.
          Every such email has an unsubscribe link.
        </p>
        <p className="mb-6">
          <strong>AI features.</strong> Most AI features in Post0 use
          models from OpenAI. When you use one, or turn on one that runs on
          a schedule, we send OpenAI what that feature needs to work: the text,
          ideas and pictures you give it, the transcript of a video you ask us
          to clip, or the web pages, public posts and search answers we read
          for you. If you use the AI assistant, OpenAI also receives your
          conversation and what the assistant looks up to answer you, such as
          the names, platforms and profile picture links of your channels,
          your posts and their settings, lists from a connected platform (for
          example your Pinterest boards), and the names and links of your
          media files. We do not send OpenAI your Post0 password or your
          connected accounts&apos; credentials.
        </p>
        <p className="mb-6">
          <strong>Free ChatGPT check.</strong> Our free tool that shows whether
          ChatGPT recommends a website needs no account. We send the question
          you type to DataForSEO, which asks ChatGPT for us, and we send
          ChatGPT&apos;s answer to OpenAI to list the brands in it. We keep the
          website, the question and the answer for one day to show the result.
          What you type can also appear in our error logs.
        </p>
        <p className="mb-6">
          <strong>SEO and AI search.</strong> If you use the SEO section, we
          send the brand name, website, questions and keywords you enter to
          DataForSEO, which looks them up on Google, ChatGPT and Gemini for us.
          We send the answers to OpenAI to list the brands and sources in them
          and to suggest what to do next. Our site check reads the public pages
          of the website you enter. When you type a website in the SEO section,
          we open its home page right away to show its icon. When you add a
          website to &quot;Website strength&quot;, we send only that
          website&apos;s name to Ahrefs to read its Domain Rating, once when you
          add it and once a day after. We send Ahrefs nothing about you or your
          account. We keep the
          results in your workspace so you can see how they change over time.
          If you ask for SEO results from an AI app you connected to Post0,
          such as Claude or ChatGPT, the results are sent to that app and
          handled under its own terms.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          2. How We Use Your Information
        </h2>
        <ul className="list-disc ml-6 mb-6 space-y-2">
          <li>To create and operate your account.</li>
          <li>
            To publish posts and comments to the third-party social accounts you
            have connected, at the times you have scheduled.
          </li>
          <li>
            To retrieve and display analytics from your connected accounts.
          </li>
          <li>To provide customer support and respond to your inquiries.</li>
          <li>
            To detect, prevent, and respond to fraud, abuse, and security
            incidents.
          </li>
          <li>To comply with legal obligations.</li>
        </ul>
        <p className="mb-6">
          We do <strong>not</strong> sell your personal information. We do
          <strong> not</strong> use your content or your connected-account data
          to train machine-learning models, and we do not share it with
          advertising networks.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          3. Data from Meta Platforms
        </h2>
        <p className="mb-3">
          When you connect an Instagram Business or Creator account, we request
          the following permissions via the Instagram Business Login flow:
        </p>
        <ul className="list-disc ml-6 mb-3 space-y-1">
          <li>
            <code>instagram_business_basic</code> — to retrieve your account ID,
            username, display name, and profile picture so we can show the
            connected channel in the Service.
          </li>
          <li>
            <code>instagram_business_content_publish</code> — to publish images,
            videos, Reels, carousels, and stories on your behalf at the time you
            schedule.
          </li>
          <li>
            <code>instagram_business_manage_comments</code> — to publish a
            follow-up &quot;first comment&quot; on your own newly-published
            posts when you choose to add one in the post composer.
            We also show you the comments on your posts and send the replies
            you write. We do not store these comments.
          </li>
          <li>
            <code>instagram_business_manage_insights</code> — to show the
            views, reach, likes, comments, shares, saves and Reels watch
            metrics of your posts, and your account&apos;s followers and reach,
            in Post0 analytics.
          </li>
        </ul>
        <p className="mb-3">
          When you connect a Facebook Page, we request the following permissions
          through Facebook Login for Business:
        </p>
        <ul className="list-disc ml-6 mb-3 space-y-1">
          <li>
            <code>pages_show_list</code> — to show the Pages you manage so you
            can choose which Page to connect.
          </li>
          <li>
            <code>pages_manage_posts</code> — to publish the posts you create to
            your selected Page.
          </li>
          <li>
            <code>pages_read_engagement</code> — to read the published Page post
            and confirm its status in Post0.
          </li>
          <li>
            <code>read_insights</code> — to show your Page&apos;s views,
            engagement and follows, and each published post&apos;s views,
            reactions and clicks, in Post0 analytics.
          </li>
        </ul>
        <p className="mb-3">
          When you connect a Threads profile, we request the following
          permissions through Threads authorization:
        </p>
        <ul className="list-disc ml-6 mb-3 space-y-1">
          <li>
            <code>threads_basic</code> — to identify the connected profile in
            Post0.
          </li>
          <li>
            <code>threads_content_publish</code> — to publish the posts you
            create for that profile.
          </li>
          <li>
            <code>threads_manage_replies</code> — to publish an optional closing
            reply you enter for your own Threads post.
          </li>
          <li>
            <code>threads_manage_insights</code> — to show your profile&apos;s
            and each published post&apos;s views, likes, replies, reposts and
            quotes in Post0 analytics.
          </li>
        </ul>
        <p className="mb-6">
          We use data received from Meta to connect the accounts you choose,
          publish the content you create, and confirm published posts. We do not
          use Meta data for advertising or model training. We share it only with
          service providers that operate Post0 on our behalf, as described in
          Section 7, or when required by law. Disconnecting a channel stops new
          publishing through that connection. To request deletion of the stored
          connection data, contact us as described in Section 11.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">4. Data from TikTok</h2>
        <p className="mb-3">
          When you connect a TikTok account, we request the following scopes via
          TikTok&apos;s Login Kit and Content Posting API:
        </p>
        <ul className="list-disc ml-6 mb-3 space-y-1">
          <li>
            <code>user.info.basic</code> — to retrieve your open ID, avatar, and
            display name so we can show the connected channel in the Service.
          </li>
          <li>
            <code>user.info.profile</code> — to read your profile username so we
            can display the connected TikTok handle next to your channel and
            confirm which account is linked.
          </li>
          <li>
            <code>user.info.stats</code> — to display account analytics such as
            follower count, following count, likes count, and video count.
          </li>
          <li>
            <code>video.list</code> — to list your own videos and read their
            public engagement metrics (views, likes, comments, shares) for the
            analytics we show you.
          </li>
          <li>
            <code>video.upload</code> — to upload a video to your TikTok inbox
            as a draft for you to finish and post inside the TikTok app.
          </li>
          <li>
            <code>video.publish</code> — to directly publish the content you
            schedule to your TikTok profile, at the time you choose.
          </li>
        </ul>
        <p className="mb-6">
          Data we receive from TikTok is used only to provide the features
          described above and to show analytics to you. We do not share TikTok
          data with third parties except service providers operating Post0 on
          our behalf or as required by law, and we do not use it for advertising
          or model training. Disconnecting a TikTok channel stops new publishing
          through that connection. To request deletion of the stored connection
          data, contact us as described in Section 11.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          5. Data from Google and YouTube
        </h2>
        <p className="mb-3">
          When you connect a YouTube channel, we request the following Google
          OAuth scopes:
        </p>
        <ul className="list-disc ml-6 mb-3 space-y-1">
          <li>
            <code>userinfo.profile</code> — to retrieve your Google account ID,
            display name, and profile picture so we can identify the connected
            account.
          </li>
          <li>
            <code>youtube.readonly</code> — to retrieve your YouTube channel,
            video details, and video statistics.
          </li>
          <li>
            <code>youtube.upload</code> — to upload videos and custom thumbnails
            to your YouTube channel when you ask us to publish or schedule
            content.
          </li>
          <li>
            <code>yt-analytics.readonly</code> — to retrieve and display
            read-only YouTube Analytics reports for your channel and content.
          </li>
        </ul>
        <p className="mb-3">
          If you choose Sign in with Google, we request{' '}
          <code>userinfo.profile</code> and <code>userinfo.email</code> to
          retrieve your name, email address, and profile picture so we can
          create and sign in to your {CUSTOMER_BRAND_NAME} account. Sign in with
          Google does not request any YouTube scopes.
        </p>
        <p className="mb-3">
          We use Google and YouTube data only to provide the connected-channel,
          publishing, and analytics features described above. We do not sell
          this data, use it for advertising or model training, or share it with
          third parties except infrastructure providers acting on our behalf,
          OpenAI as described below, or where required by law.
        </p>
        <p className="mb-3">
          If you use the AI assistant in {CUSTOMER_BRAND_NAME}, it can send
          your YouTube channel&apos;s name, handle, ID and profile picture link
          to OpenAI, so it can show you your channels and prepare posts for the
          one you choose. It does not send your YouTube Analytics data or video
          statistics.
        </p>
        <p className="mb-6">
          Our use and transfer of information received from Google APIs complies
          with the{' '}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            className="underline hover:text-post0-accent"
          >
            Google API Services User Data Policy
          </a>
          , including its Limited Use requirements. Disconnecting a YouTube
          channel stops new publishing through that connection. To request
          deletion of the stored connection data, contact us as described in
          Section 11.
        </p>
        <p className="mb-6">
          {CUSTOMER_BRAND_NAME} uses YouTube API Services. By connecting a
          YouTube channel you agree to be bound by the{' '}
          <a
            href="https://www.youtube.com/t/terms"
            className="underline hover:text-post0-accent"
          >
            YouTube Terms of Service
          </a>
          , and Google&apos;s handling of your data is described in the{' '}
          <a
            href="https://policies.google.com/privacy"
            className="underline hover:text-post0-accent"
          >
            Google Privacy Policy
          </a>
          . You can revoke {CUSTOMER_BRAND_NAME}&apos;s access to your Google
          account at any time from the{' '}
          <a
            href="https://security.google.com/settings/security/permissions"
            className="underline hover:text-post0-accent"
          >
            Google security settings page
          </a>
          . To have your stored YouTube data deleted, follow the steps in
          Section 11.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          6. Data from Pinterest
        </h2>
        <p className="mb-3">
          When you connect a Pinterest account, we request these permissions through Pinterest
          authorization:
        </p>
        <ul className="list-disc ml-6 mb-3 space-y-1">
          <li>
            <code>user_accounts:read</code> — to identify your connected
            Pinterest account and display account analytics to you.
          </li>
          <li>
            <code>boards:read</code> — to list your boards so you can choose
            where to publish a Pin.
          </li>
          <li>
            <code>boards:write</code> to create public boards you request in
            Post0 and support publishing Pins to your boards.
          </li>
          <li>
            <code>pins:write</code> — to publish the image or video Pins you
            create or schedule to the board you choose.
          </li>
          <li>
            <code>pins:read</code> — to read your published Pins and display
            their performance data to you.
          </li>
        </ul>
        <p className="mb-6">
          We use Pinterest data to show your connected account, let you
          create a public board in Post0 at your request or select an existing
          board, publish your Pins through Post0 or an MCP client you authorize,
          and display analytics. We store the connection credentials,
          account and board identifiers, published Pin identifiers, and content
          needed to provide those features. We share Pinterest data only as
          described in Section 7. You can disconnect the channel to stop new
          publishing. To request deletion of stored connection data, follow
          Section 11.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          7. Sharing and Disclosure
        </h2>
        <p className="mb-3">
          We share information only in the following limited cases:
        </p>
        <ul className="list-disc ml-6 mb-6 space-y-2">
          <li>
            <strong>With the third-party platforms you have connected</strong>,
            when you publish a post or comment through the Service — by design,
            the post becomes visible on that platform.
          </li>
          <li>
            <strong>With RevenueCat</strong> to verify subscriptions and
            provide access to paid features as described above.
          </li>
          <li>
            <strong>With our infrastructure providers</strong> (for example, our
            hosting provider Railway, our object storage provider Cloudflare,
            our email-sending provider, our lifecycle email provider
            Customer.io and our product analytics provider PostHog), strictly
            to operate the Service.
            These providers are contractually bound to use the data only on our
            behalf.
          </li>
          <li>
            <strong>With OpenAI</strong>, when you use an AI feature, to
            produce the result you asked for, as described in Section 1.
          </li>
          <li>
            <strong>With DataForSEO</strong>, when you use the SEO section or
            the free ChatGPT check, to look up what you entered, as described
            in Section 1.
          </li>
          <li>
            <strong>With Ahrefs</strong>, when you add a website to
            &quot;Website strength&quot;. We send only that website&apos;s name,
            to read its Domain Rating once when you add it and once a day
            after, and nothing about you or your account.
          </li>
          <li>
            <strong>When required by law</strong>, such as in response to a
            subpoena, court order, or other valid legal process.
          </li>
          <li>
            <strong>
              In connection with a merger, acquisition, or sale of assets
            </strong>
            , in which case we will notify you and give you the opportunity to
            delete your account before the transfer takes effect.
          </li>
        </ul>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          8. Data Security and Protection
        </h2>
        <p className="mb-3">
          We use reasonable technical and organizational safeguards designed to
          protect personal information, sensitive data, and Google user data
          against unauthorized access, use, alteration, disclosure, or
          destruction. These safeguards include:
        </p>
        <ul className="list-disc ml-6 mb-3 space-y-2">
          <li>
            encryption in transit using HTTPS/TLS and encryption at rest for
            data stored in our production databases and object storage;
          </li>
          <li>
            storing OAuth access and refresh tokens only in server-side,
            access-controlled systems and limiting access to authorized
            personnel and service providers who need it to operate the Service;
          </li>
          <li>
            hashing account passwords with a one-way salted hashing algorithm
            rather than storing passwords in plain text;
          </li>
          <li>
            authentication and authorization controls, secure session cookies,
            network restrictions, logging, monitoring, and routine software
            updates; and
          </li>
          <li>
            procedures for investigating and responding to suspected security
            incidents and for revoking affected credentials when appropriate.
          </li>
        </ul>
        <p className="mb-6">
          We periodically review these safeguards and restrict each service
          provider to the access needed to perform services on our behalf. No
          method of transmission or storage is completely secure, so we cannot
          guarantee absolute security. If you believe your information or
          account has been compromised, contact us immediately at{' '}
          <LegalEmail />.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">9. Data Retention</h2>
        <p className="mb-6">
          We retain your account information and content for as long as your
          account is active. Disconnecting a social channel removes it from your
          active connections, but may leave connection records and publishing
          history in our systems. You can request deletion of that data as
          described in Section 11. We may retain information when required to
          comply with legal obligations or resolve disputes.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">10. Your Rights</h2>
        <p className="mb-6">
          Depending on your jurisdiction, you may have the right to access,
          correct, delete, or export your personal information, and to object to
          or restrict certain processing. To exercise any of these rights, email
          us at <LegalEmail /> from the address associated with your
          account.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">11. Data Deletion</h2>
        <p className="mb-6">
          On iOS, open Settings in Post0, tap General, then tap Delete account.
          Deleting your account does not cancel App Store renewals.
          Manage those in your Apple Account subscriptions.
        </p>
        <p className="mb-6">
          You can also request deletion of all data associated with your account at
          any time by emailing <LegalEmail /> from your account&apos;s
          email address. We will confirm and complete the deletion within 30
          days. If you used Sign in with Google or connected a Meta-platform or
          YouTube account or Pinterest account, deletion includes the OAuth
          tokens, account metadata, scheduled posts, published-post records, and
          cached analytics associated with those connections.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">12. Cookies</h2>
        <p className="mb-6">
          We use a small number of essential cookies to keep you signed in and
          to remember your language preference. We do not use advertising
          cookies.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">13. Children</h2>
        <p className="mb-6">
          The Service is not directed to children under the age of 13 (or the
          minimum age of digital consent in your jurisdiction). We do not
          knowingly collect personal information from children. If you believe a
          child has provided us with personal information, please contact us so
          we can delete it.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">
          14. Changes to this Policy
        </h2>
        <p className="mb-6">
          We may update this Privacy Policy from time to time. If we make a
          material change, we will notify you via email or via the Service. The
          &quot;Last updated&quot; date at the top of this page reflects the
          most recent revision.
        </p>

        <h2 className="text-xl font-semibold mt-8 mb-3">15. Contact</h2>
        <p className="mb-12">
          Questions about this Privacy Policy or your data? Email{' '}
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
