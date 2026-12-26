import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const whyWontMyTiktokPost: Post0BlogPost = {
  slug: 'why-wont-my-tiktok-post',
  title: 'Why Won’t My TikTok Post? How to Find the Cause and Fix It',
  description:
    'TikTok video stuck, missing or blocked? Match what you see to the cause: connection, cache, privacy setting, posting limit or account restriction, then fix it.',
  keyword: 'why won’t my tiktok post',
  publishAt: '2027-01-21T14:00:00Z',
  answer:
    'Most of the time it is the connection or the app. Switch between Wi-Fi and mobile data, clear TikTok’s cache, restart the app and your phone, and update TikTok. If it still fails, open Account check in TikTok Studio to see if your account is restricted from posting. If the upload finished but you can’t see the video, check whether it was posted as private.',
  shareLine: 'Connection, cache, privacy, limits, then account check.',
  body: `
## Match what you see to the cause

| What you see | Likely cause | Start with |
|---|---|---|
| Upload stops or fails partway | Connection, cache or an old app version | The four quick fixes below |
| It uploaded, but it isn’t on your profile | The video is private | Its privacy setting |
| Posted, but almost no views | It may be ineligible for the For You feed | The post’s analytics |
| Every video fails, even on good Wi-Fi | Your account may be restricted | Account check |
| It fails after many posts in one day | TikTok’s daily post limit | Wait until tomorrow |
| It only fails from a scheduling app | The file, the login or a limit | The scheduler section below |

## The four quick fixes

TikTok’s own help page lists these steps for upload problems:

1. **Switch your connection.** Go from Wi-Fi to mobile data, or the other way round.
2. **Clear the cache.** Go to **Profile**, the **Menu ☰**, **Settings and privacy**, then **Free up space**. Tap **Clear** next to **Cache**.
3. **Restart** TikTok, then your phone.
4. **Update TikTok** to the latest version.

On the **Free up space** screen, only clear the **Cache**. **Drafts** is a separate option there, and deleting drafts removes videos you haven’t posted yet.

Before you try again, make sure the original video is saved outside TikTok, so you still have it if the draft goes wrong.

## It uploaded, but you can’t see it

Only public videos show under the posts tab on your profile. Tap the **Lock** icon on your profile to find private ones.

This catches people out because TikTok **remembers the privacy setting from your last post**. If your last video was set to **Only you**, the next one will be too, unless you change it.

## Check if your account is restricted

TikTok can stop an account from posting. To check:

1. Tap **Profile**, then the **Menu ☰**, and open **TikTok Studio**.
2. Under **More tools**, tap **Account check**.
3. Look at **Posts**. A checkmark means there is no issue. A warning sign means there is one.

If TikTok removed a video, the notice is in your inbox under **System notifications**, then **Account updates**. You can appeal if you think it was a mistake. If the appeal is approved, the video comes back and the strike is removed. Strikes expire after 90 days.

## You posted a lot today

TikTok has a daily limit on posts sent through other apps, and it blocks new ones once you reach it. Trying again and again won’t help. Wait until the next day and spread your videos out. Most people don’t need that many anyway: see [how often to post on TikTok](/blog/how-often-to-post-on-tiktok).

## It fails when you use a scheduler

A scheduling app sends your video through TikTok’s official connection, so a few more things can go wrong:

- **The file doesn’t fit.** TikTok accepts MP4, MOV and WebM from other apps. Drop yours into the free [video spec checker](/tools/video-spec-checker), or read the full [TikTok video size](/blog/tiktok-video-size) limits.
- **The video is too long for your account.** The limit is not the same for everyone. See [how long a TikTok can be](/blog/how-long-can-a-tiktok-video-be).
- **The login expired.** Reconnect your TikTok account in the scheduler.
- **It was sent to your TikTok inbox.** Some schedulers send the video to the TikTok app for you to finish. It isn’t live until you open it there and post it.

[Post0](/schedule/tiktok) can publish straight to TikTok or send the video to your TikTok inbox to finish. If TikTok refuses a post, Post0 shows you the reason, such as a daily limit or a file problem.

## Still stuck?

Post a short, simple test video set to **Only you**. If the test works, the problem is the first video, so export it again as an MP4. If the test fails too, the problem is the app or your account. Send TikTok a report with **Need more help?** at the bottom of its help page, and add a screenshot.
`,
  faq: [
    {
      question: 'Why won’t TikTok let me post?',
      answer:
        'Usually a weak connection, a full cache or an old app version. If those are fine, open TikTok Studio and tap Account check to see if your account is restricted from posting.',
    },
    {
      question: 'Why is my TikTok video under review?',
      answer:
        'TikTok checks videos when they are uploaded, when they become popular and when someone reports them. If it finds a problem, it tells you under System notifications.',
    },
    {
      question: 'Will clearing the TikTok cache delete my drafts?',
      answer:
        'Cache and Drafts are separate options on TikTok’s Free up space screen, so clear only the Cache. Save important videos to your phone first to be safe.',
    },
    {
      question: 'Why did my TikTok post as private?',
      answer:
        'TikTok reuses the privacy setting from your last post. Change who can view the video before you tap Post.',
    },
  ],
  sources: [
    {
      label: 'TikTok Support: making a post and troubleshooting',
      url: 'https://www.tiktok.com/support/faq_detail?id=7581826684085606968&category=web_posts',
    },
    {
      label: 'TikTok Support: first troubleshooting steps',
      url: 'https://support.tiktok.com/en/log-in-troubleshoot/troubleshooting/first-steps',
    },
    {
      label: 'TikTok Support: account check',
      url: 'https://support.tiktok.com/en/safety-hc/account-and-user-safety/account-status',
    },
    {
      label: 'TikTok Support: content violations and bans',
      url: 'https://support.tiktok.com/en/safety-hc/account-and-user-safety/content-violations-and-bans',
    },
    {
      label: 'TikTok Content Posting API: direct post errors',
      url: 'https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post',
    },
  ],
};
