import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToScheduleInstagramStories: Post0BlogPost = {
  slug: 'how-to-schedule-instagram-stories',
  title: 'How to Schedule Instagram Stories: Free and Paid Ways',
  description:
    'Schedule Instagram Stories free in Meta Business Suite, in the Instagram app with a paid plan, or with a scheduling app. Steps, limits and what stickers you lose.',
  keyword: 'how to schedule instagram stories',
  publishAt: '2027-01-26T14:00:00Z',
  answer:
    'The free way is Meta Business Suite: click Create story, choose your Instagram account, add your photos or videos, pick Schedule and set the time. The Instagram app can schedule Stories too, but only for some accounts with a paid Meta One plan. A scheduling app also works, but Instagram doesn’t let other apps add link or poll stickers.',
  shareLine: 'Free in Meta Business Suite, or with a scheduling app.',
  body: `
## Which way should you use?

| | Meta Business Suite | Instagram app | Scheduling app |
|---|---|---|---|
| Cost | Free | Needs a paid Meta One plan | Free or paid, depends on the app |
| Works on a computer | Yes | No | Usually |
| Stickers and links | Yes | Yes | No |
| Also posts to TikTok or YouTube | No | No | Usually |

If your Story needs a link or a poll, use Meta Business Suite. If it is a plain photo or video and you plan everything in one calendar, a scheduling app is easier.

## Schedule Stories in Meta Business Suite

You need full control of the Instagram account, or permission to post content for it.

1. Go to **Meta Business Suite** on your computer.
2. Click **Create story** on the home page or in the **Content** tab.
3. Under **Post to**, choose your Instagram account. You can pick your Facebook Page too.
4. Click **Add photo/video**. You can add up to 10.
5. Click **Edit** on each one to crop it or add text, mentions or stickers. Click **Add link** if you want a link.
6. Under **Scheduling options**, choose **Schedule** and set the date and time.
7. Click **Schedule**.

On your phone, open the Meta Business Suite app, go to **Content**, choose **Stories** and tap **Create**. Add your photo or video, tap **Next**, then **Schedule for later**.

## Schedule Stories in the Instagram app

Instagram offers this only to some accounts with a Meta One plan (Advanced, Expert or Max). Teen accounts can’t use it. You can schedule up to **30 days** ahead.

1. Tap **+**, then **Story**, and choose your photo or video.
2. Tap the **Share** arrow.
3. Tap **Schedule**, then **Share**.
4. Pick a date and time, or a time when your followers are active.
5. Tap **Schedule**.

If you don’t see **Schedule**, your account doesn’t have it. Use Meta Business Suite instead.

## Schedule Stories with another app

Other apps post Stories through Instagram’s official connection. Instagram sets the rules:

- Your account must be **professional** (Creator or Business). Here is [how to switch for free](/blog/switch-instagram-to-professional-account).
- **No link, poll or location stickers.** Put the words on the image or video before you upload it.
- A Story video can be **3 to 60 seconds** long and up to **100 MB**.
- A Story image can be up to **8 MB**.

[Post0](/schedule/instagram) can schedule Stories. Choose **Story** instead of a normal post, add your photo or video and pick a time. Stories have no caption, so put your text on the picture. If you add several photos or videos, each one becomes its own Story.

## Get the size right

Use a tall 9:16 picture or video, such as **1080 × 1920 pixels**. Other shapes can get cropped or show empty space around them. Keep text away from the very top and bottom, where Instagram shows your name and the reply box.

A Story disappears after **24 hours**, so schedule it for a time when your followers are awake. The free [best time to post](/tools/best-time-to-post) tool can help you choose.

## Change or delete a scheduled Story

- **Meta Business Suite:** open **Content**, then **Stories**, then **Scheduled**. Click **...** next to the Story to publish it now, reschedule it or delete it.
- **Instagram app:** go to **Add to story**, open the **Schedule** tab and choose the Story. Tap **⋯** to share it now, reschedule it or delete it.
- **Scheduling app:** change it in that app’s calendar. It won’t show up in Instagram until it is posted.
`,
  faq: [
    {
      question: 'Can you schedule Instagram Stories for free?',
      answer:
        'Yes. Meta Business Suite is free and can schedule Stories to Instagram and Facebook, from a computer or its phone app.',
    },
    {
      question: 'Why can’t I schedule a Story in the Instagram app?',
      answer:
        'Instagram offers it only to some accounts with a paid Meta One plan, and not to teen accounts. Use Meta Business Suite or a scheduling app instead.',
    },
    {
      question: 'Can I schedule a Story with a link sticker?',
      answer:
        'Yes, in Meta Business Suite with Add link. Other scheduling apps can’t publish link, poll or location stickers, because Instagram doesn’t allow it.',
    },
    {
      question: 'How long can a scheduled Story video be?',
      answer:
        'If you schedule it with another app, the video must be 3 to 60 seconds long and no bigger than 100 MB.',
    },
  ],
  sources: [
    {
      label: 'Meta: create and manage Stories in Meta Business Suite',
      url: 'https://www.facebook.com/business/help/972600925713914',
    },
    {
      label: 'Meta: create a Story in the Meta Business Suite app',
      url: 'https://www.facebook.com/business/help/609176706604372',
    },
    {
      label: 'Meta: schedule a Story in the Instagram app',
      url: 'https://www.meta.com/help/subscriptions/1066097999375427/',
    },
    {
      label: 'Meta: Instagram media specifications and Story limits',
      url: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media',
    },
  ],
};
