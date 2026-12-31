import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const findEditScheduledFacebookPosts: Post0BlogPost = {
  slug: 'find-edit-scheduled-posts-on-facebook',
  title: 'How to Find Scheduled Posts on Facebook and Edit Them',
  description:
    'Find scheduled Facebook posts for a Page, a profile in professional mode or a Group. How to edit, reschedule or delete them, and what to check if one is missing.',
  keyword: 'how to find scheduled posts on facebook',
  publishAt: '2027-02-09T14:00:00Z',
  answer:
    'For a Facebook Page, open Meta Business Suite on a computer, click Content, then Scheduled. Click the three dots next to a post and choose Manage post to edit, reschedule or delete it. If you scheduled in the Facebook app, tap Manage Posts on your Page or profile. For a Group you run, open Manage, then Scheduled Posts.',
  shareLine: 'Pages, profiles and Groups each keep their own list.',
  body: `
## Where to look

Facebook keeps scheduled posts in different places, depending on where you made them.

| You scheduled | Look in |
|---|---|
| A Page post on a computer | Meta Business Suite, **Content**, then **Scheduled** |
| A Page or professional mode profile post in the Facebook app | **Manage Posts** on that Page or profile |
| A Group post | The Group, **Manage**, then **Scheduled Posts** |
| With a scheduling app | That app’s calendar |

## Find and edit scheduled Page posts

1. Open **Meta Business Suite** (business.facebook.com) and choose your Page at the top left.
2. Click **Content** in the left menu.
3. In the **Posts & reels** tab, click **Scheduled**.
4. Click **...** next to the post, then **Manage post**.
5. Choose **Edit post**, **Reschedule post**, **Move to drafts** or **Delete post**.

Prefer a calendar? Click **Planner** in the left menu, click the post, then **Options**. You can switch between **Week** and **Month** at the top left.

With **Edit post** you can change the text, media, link or location. **Move to drafts** cancels the time but keeps the post.

## Find scheduled posts in the Facebook app

This works for Pages and for profiles in professional mode.

1. Open your Page or profile.
2. Tap **Manage Posts** to see everything you scheduled.

Meta’s steps for changing one of these posts are to **delete it and create it again**. Copy your text first so you don’t lose it.

## Find scheduled posts in a Group

Only admins and moderators can schedule Group posts.

1. Open the Group on a computer.
2. Click **Manage** on the left if you don’t see the admin tools.
3. Click **Scheduled Posts**.
4. Click **Reschedule Post** or **Post Now**, or open **Options** to edit or delete the post.

Recurring posts are set up in **Admin Assist**. Each one shows up in Scheduled Posts only 24 hours before it goes out.

## Can’t find your scheduled post?

Check these in order:

1. **The right Page.** If you manage several, switch to the one you scheduled from.
2. **The right place.** Use the table above. Planner shows posts scheduled in Meta Business Suite.
3. **Your drafts.** A post saved with **Finish later** has no publish time.
4. **Your access.** You need Facebook access or task access to the Page to edit its scheduled posts.
5. **Your Page.** The post may already be live. Times follow your current time zone, which matters if you travel.

## Keep every scheduled post in one place

If the same video also goes to TikTok or YouTube, you have another list to check in each app. A scheduling app shows them all in one calendar. In [Post0](/schedule/facebook), open the calendar and click a post to change its text or time. Post0 publishes to Pages, not to profiles or Groups.

New to scheduling? Start with [how to schedule Facebook posts](/blog/how-to-schedule-facebook-posts). For Instagram, see [where to find scheduled Instagram posts](/blog/find-edit-scheduled-posts-on-instagram).
`,
  faq: [
    {
      question: 'Can you edit a scheduled post on Facebook?',
      answer:
        'Yes, for a Page in Meta Business Suite and for a Group you run. For posts scheduled in the Facebook app, Meta says to open Manage Posts, delete the post and create it again.',
    },
    {
      question: 'How do I cancel a scheduled Facebook post?',
      answer:
        'In Meta Business Suite, open Content, then Scheduled, click the three dots, then Manage post and Delete post. Choose Move to drafts instead if you want to keep it for later.',
    },
    {
      question: 'How far ahead can you schedule a Facebook post?',
      answer:
        'Meta’s help page says from 20 minutes to 29 days ahead for a Page. Some paid Meta One plans allow up to a year.',
    },
  ],
  sources: [
    {
      label: 'Facebook Help: schedule and manage posts for your Page',
      url: 'https://www.facebook.com/help/389849807718635',
    },
    {
      label: 'Meta: create and manage posts in Meta Business Suite',
      url: 'https://www.facebook.com/business/help/942827662903020',
    },
    {
      label: 'Meta: use Planner in Meta Business Suite',
      url: 'https://www.facebook.com/business/help/1678733516458988',
    },
    {
      label: 'Meta: create and schedule Facebook posts, with or without Meta One',
      url: 'https://www.meta.com/help/subscriptions/1978812524283985/',
    },
    {
      label: 'Facebook Help: schedule posts in a Group you manage',
      url: 'https://www.facebook.com/help/124331564818285',
    },
  ],
};
