import type { Post0Faq } from '@gitroom/frontend/components/post0-site/post0-site.config';
import type { Post0PlatformId } from '@gitroom/frontend/components/post0-site/post0-video-specs';

// /cross-post/<from>-to-<to> pages: how to get a video from one platform onto
// another. Limits in the "what changes" table come from post0-video-specs.ts,
// so only write here what the specs table can't say. Keywords were picked from
// OpenSEO (US, 2026-11-13); all are low volume with difficulty near 0.

export type Post0CrossPost = {
  slug: string;
  from: Post0PlatformId;
  to: Post0PlatformId;
  keyword: string;
  title: string;
  description: string;
  answer: string;
  steps: string[];
  watchOut: string[];
  faq: Post0Faq[];
  updatedOn: string;
};

const UPDATED_ON = '2026-11-13';

const youtubeDownload = {
  label: 'YouTube Help: download your own YouTube videos',
  url: 'https://support.google.com/youtube/answer/56100',
};

export const POST0_CROSS_POST_SOURCES: Record<
  Post0PlatformId,
  { label: string; url: string }[]
> = {
  tiktok: [
    {
      label: 'TikTok content sharing guidelines',
      url: 'https://developers.tiktok.com/doc/content-sharing-guidelines',
    },
  ],
  reels: [
    {
      label: 'Meta: Instagram Platform content publishing',
      url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
    },
    {
      label: 'Social Samosa: Instagram limits hashtags to five per post',
      url: 'https://www.socialsamosa.com/news-2/instagram-hashtags-five-per-post-10923075',
    },
  ],
  shorts: [
    {
      label: 'YouTube Help: Shorts up to 3 minutes',
      url: 'https://support.google.com/youtube/answer/15424877',
    },
    youtubeDownload,
  ],
};

export const POST0_CROSS_POSTS: Post0CrossPost[] = [
  {
    slug: 'tiktok-to-instagram',
    from: 'tiktok',
    to: 'reels',
    keyword: 'how to post tiktok on instagram',
    title: 'How to Post a TikTok on Instagram Reels (No Watermark)',
    description:
      'Post your TikTok to Instagram Reels without the TikTok watermark: upload the original file, fix the caption and hashtags, and switch to a Professional account.',
    answer:
      'Upload your original video file to Instagram as a Reel, not the copy you save from TikTok, which carries the TikTok watermark. Rewrite the caption with up to five hashtags and pick a new cover. To post to both at once, use a cross-posting app such as Post0 with an Instagram Professional account.',
    steps: [
      'Find the original file in your camera roll or editor (CapCut, your phone’s editor). Do not use TikTok’s Save video, which adds the watermark.',
      'If you added text or effects inside TikTok, redo them in a separate editor so the clean file has them too.',
      'Open Instagram, tap +, choose Reel and select the file.',
      'Add a sound from Instagram’s library if the TikTok sound did not come with your file.',
      'Rewrite the caption for Instagram: up to five hashtags, and pick a cover frame.',
      'Share. Next time, post the same file to both apps at once from Post0.',
    ],
    watchOut: [
      'Instagram is limiting captions to five hashtags, so trim a long TikTok hashtag list.',
      'Instagram only lets apps publish to Professional (Creator or Business) accounts. Switching is free in Instagram’s settings; posting by hand works on any account.',
      'Sounds from TikTok’s library are not part of your original file. Add a sound in Instagram or use audio you own.',
    ],
    faq: [
      {
        question: 'Can I share a TikTok to Instagram without the watermark?',
        answer:
          'Yes, by uploading your original file instead of a TikTok download. Any copy saved from TikTok carries the TikTok logo and your username.',
      },
      {
        question: 'Does Instagram reduce reach for TikTok reposts?',
        answer:
          'Instagram says it favours original content and has said Reels with other apps’ watermarks are less discoverable. Posting your own clean file avoids the problem.',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'tiktok-to-youtube',
    from: 'tiktok',
    to: 'shorts',
    keyword: 'how to post tiktok on youtube',
    title: 'How to Post a TikTok on YouTube Shorts (2026)',
    description:
      'Post your TikTok as a YouTube Short: upload the original vertical file under 3 minutes, add a title, and set the audience. Steps, limits and common mistakes.',
    answer:
      'Upload your original vertical video to YouTube as a Short: it must be square or vertical and 3 minutes or shorter. Add a title of up to 100 characters, which TikTok never asked for, and choose whether it is made for kids. Use the clean file, not a TikTok download with the watermark.',
    steps: [
      'Find your original file, not the TikTok download.',
      'Check the length: YouTube only counts videos of 3 minutes or less as Shorts. Trim longer TikToks.',
      'In the YouTube app, tap Create (+), then Upload a video, and choose the file.',
      'Write a title of up to 100 characters. Your TikTok caption can become the description.',
      'Choose whether the video is made for kids, then upload.',
      'Next time, publish to TikTok and YouTube in one step from Post0.',
    ],
    watchOut: [
      'Some TikTok accounts can post up to 10 minutes. Anything over 3 minutes will not be a Short.',
      'A horizontal (16:9) video becomes a regular YouTube video, not a Short.',
      'YouTube needs a title; TikTok uses only a caption. Write a short, searchable title.',
    ],
    faq: [
      {
        question: 'Can I upload TikToks to YouTube Shorts?',
        answer:
          'Yes, if it is your own video. Upload the original vertical file of 3 minutes or less. YouTube classifies it as a Short automatically.',
      },
      {
        question: 'Do I need to add #Shorts to the title?',
        answer:
          'No. YouTube treats any square or vertical video of 3 minutes or less as a Short. The hashtag is optional.',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'instagram-to-tiktok',
    from: 'reels',
    to: 'tiktok',
    keyword: 'instagram to tiktok',
    title: 'How to Post Instagram Reels on TikTok (2026)',
    description:
      'Post your Instagram Reels on TikTok: upload the original file, keep it under 3 minutes, and set TikTok’s privacy and disclosure options. Steps and limits.',
    answer:
      'Upload the original video file to TikTok instead of a copy saved or screen-recorded from Instagram, which is re-compressed. Keep it to 3 minutes or less if your account has the standard limit, and set TikTok’s privacy, comments, Duet and Stitch options. Post0 can send the same file to both at once.',
    steps: [
      'Find the original file in your camera roll or editor.',
      'Check the length. Reels can run 15 minutes; many TikTok accounts can only post 3 minutes through apps.',
      'Open TikTok, tap +, then Upload, and select the file.',
      'Add a sound from TikTok’s library if the Instagram sound did not come with your file.',
      'Write a TikTok caption and choose who can watch, comment, Duet and Stitch.',
      'Turn on the branded content toggle if the video promotes a brand, then post.',
    ],
    watchOut: [
      'Instagram does not give you back your original file. A saved or screen-recorded copy loses quality.',
      'TikTok asks every app that posts for you to show privacy, interaction and disclosure settings before posting.',
      'Sounds from Instagram’s library are not in your file. Pick a TikTok sound or use audio you own.',
    ],
    faq: [
      {
        question: 'Can I post the same video on Instagram and TikTok?',
        answer:
          'Yes. Posting your own video on both is normal. Upload the original file to each app and adjust the caption.',
      },
      {
        question: 'Why does my Reel look blurry on TikTok?',
        answer:
          'Usually because it was saved or screen-recorded from Instagram, so it was compressed twice. Upload the original export instead.',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'instagram-to-youtube',
    from: 'reels',
    to: 'shorts',
    keyword: 'instagram reels to youtube shorts',
    title: 'How to Post Instagram Reels on YouTube Shorts',
    description:
      'Turn an Instagram Reel into a YouTube Short: use the original vertical file, keep it to 3 minutes, and add a title. Steps, limits and what changes.',
    answer:
      'Upload the original vertical file of your Reel to YouTube; it becomes a Short if it is 3 minutes or less and square or vertical. Add a title of up to 100 characters and choose the audience setting. Reels can be up to 15 minutes, so trim longer ones first.',
    steps: [
      'Find the original file, not a copy saved from Instagram.',
      'Trim it to 3 minutes or less if needed.',
      'In the YouTube app, tap Create (+), then Upload a video, and choose the file.',
      'Write a title (up to 100 characters). Reuse your Reel caption as the description.',
      'Choose whether the video is made for kids, then upload.',
      'Next time, publish to Reels and Shorts in one step from Post0.',
    ],
    watchOut: [
      'A Reel longer than 3 minutes will upload as a regular YouTube video, not a Short.',
      'YouTube needs a title; Instagram does not.',
      'Instagram sounds do not carry over. Add a sound in YouTube or use audio you own.',
    ],
    faq: [
      {
        question: 'Can I post the same Reel on YouTube Shorts?',
        answer:
          'Yes, if it is your own video and 3 minutes or less. Upload the original file rather than a copy saved from Instagram.',
      },
      {
        question: 'Is there a way to post to Reels and Shorts at the same time?',
        answer:
          'Not with the official apps. A cross-posting app like Post0 publishes one video to both, and TikTok, in one batch.',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'youtube-to-tiktok',
    from: 'shorts',
    to: 'tiktok',
    keyword: 'youtube shorts to tiktok',
    title: 'How to Post YouTube Shorts on TikTok (2026)',
    description:
      'Post your YouTube Shorts on TikTok: use the original file, move the title into the caption, and set TikTok’s privacy options. Steps, limits and pitfalls.',
    answer:
      'Upload the original file of your Short to TikTok. Shorts are already vertical and 3 minutes or less, so they fit TikTok. Move the key words from your YouTube title into the TikTok caption, and set who can watch, comment, Duet and Stitch.',
    steps: [
      'Find the original file. A copy downloaded from YouTube Studio can be lower resolution.',
      'Open TikTok, tap +, then Upload, and select the file.',
      'Add a sound from TikTok’s library if needed.',
      'Turn your YouTube title and description into one TikTok caption.',
      'Choose who can watch, comment, Duet and Stitch, and disclose branded content if it applies.',
      'Post. Next time, send the video to both from Post0 at once.',
    ],
    watchOut: [
      'TikTok has no title field. The first line of the caption does that job.',
      'TikTok shows privacy, interaction and disclosure settings before every post made through an app.',
      'YouTube Studio lets you download your own videos, but the copy may not match your original quality.',
    ],
    faq: [
      {
        question: 'Can I upload my YouTube Shorts to TikTok?',
        answer:
          'Yes, if they are your videos. Upload the original file. Shorts fit TikTok’s format already.',
      },
      {
        question: 'Can I download my own Shorts from YouTube?',
        answer:
          'Yes, YouTube Studio lets you download your own videos, but the original export from your editor is usually better quality.',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'youtube-to-instagram',
    from: 'shorts',
    to: 'reels',
    keyword: 'youtube shorts to instagram reels',
    title: 'How to Post YouTube Shorts on Instagram Reels',
    description:
      'Post your YouTube Shorts as Instagram Reels: upload the original file, rewrite the caption with up to five hashtags, and pick a cover. Steps and limits.',
    answer:
      'Upload the original file of your Short to Instagram as a Reel. Shorts are vertical and 3 minutes or less, which Reels accept. Rewrite the YouTube title as a caption with up to five hashtags and choose a cover frame.',
    steps: [
      'Find the original file rather than a YouTube Studio download.',
      'Open Instagram, tap +, choose Reel and select the file.',
      'Add a sound from Instagram’s library if needed.',
      'Write a caption from your title and description, with up to five hashtags.',
      'Pick a cover frame or upload a cover image, then share.',
      'Next time, post to Shorts and Reels in one step from Post0.',
    ],
    watchOut: [
      'Instagram is limiting captions to five hashtags.',
      'Apps can only publish to Instagram Professional accounts. Posting by hand works on any account.',
      'YouTube sounds do not carry over unless they are in your own file.',
    ],
    faq: [
      {
        question: 'Can I post YouTube Shorts on Instagram?',
        answer:
          'Yes, if they are your videos. Upload the original file as a Reel and rewrite the caption.',
      },
      {
        question: 'Will a YouTube Short fit Instagram Reels?',
        answer:
          'Yes. Shorts are vertical and 3 minutes or less, inside Reels’ 3 seconds to 15 minutes. A Short under 3 seconds is too short for a Reel.',
      },
    ],
    updatedOn: UPDATED_ON,
  },
];

export const findPost0CrossPost = (slug: string) =>
  POST0_CROSS_POSTS.find((item) => item.slug === slug);
