import Image from 'next/image';

// Hand-drawn infographics for blog posts, one per post, in one ink-sketch
// style with a red accent. Every word in a picture is taken from its post, and
// `alt` repeats all of it for screen readers and search. Every file is
// 1600×1063.
export type Post0Infographic = {
  src: string;
  alt: string;
  caption: string;
};

const POST0_INFOGRAPHIC_SIZE = { width: 1600, height: 1063 };

const POST0_PAGE_INFOGRAPHIC: Record<string, Post0Infographic> = {
  '/blog/youtube-shorts-monetization': {
    src: '/post0/infographics/youtube-shorts-monetization.webp',
    alt: "How a YouTube Short earns money, YouTube's own example for one month in one country. 1, ads fill a pool: ads run between Shorts, so money goes into one shared pool of $90,000. 2, music is paid first: Shorts with songs give part of their share to music licensing. 3, your 1% share: your Short got 1% of engaged views, $900. 4, you keep 45%: creators keep 45% of what is allocated to them, $405. From Feb 1, 2027, you only earn in months where you had 10M qualified Shorts views in the last 90 days.",
    caption:
      "YouTube's own worked example: a $90,000 pool becomes $405 for a Short with 1% of engaged views.",
  },
  '/blog/how-many-youtube-shorts-a-day': {
    src: '/post0/infographics/how-many-youtube-shorts-a-day.webp',
    alt: 'How many Shorts should you post? 1, 3 a week: just starting, little time. 2, 1 a day: filming regularly, have a format. 3, 2–3 a day: content is your job, clips from long videos. No daily number unlocks more reach. Each Short is tested on its own. Pick the lowest number you can keep for 3 months.',
    caption: 'Three steady paces. Pick the one you can keep for three months.',
  },
  '/blog/how-often-to-post-on-tiktok': {
    src: '/post0/infographics/how-often-to-post-on-tiktok.webp',
    alt: 'How often should you post on TikTok? 1, 3 a week: just starting, little time. 2, 1 a day on weekdays: filming regularly, have a format. 3, 1–2 a day: content is your job, if quality holds. Every video is tested with some viewers. More videos means more tests, only if they stay good. Pick the lowest number you can keep for 3 months.',
    caption: 'Three steady paces. Pick the one you can keep for three months.',
  },
  '/blog/youtube-shorts-algorithm': {
    src: '/post0/infographics/youtube-shorts-algorithm.webp',
    alt: 'How YouTube tests a Short. 1, you post a Short. 2, it is shown to some viewers. 3, did they watch or swipe away? 4, watched: shown to more people. 5, swiped away: shown much less. What YouTube looks at: choosing to watch, watch time, likes, comments and shares, and relevance. One flop does not hurt the next. Each Short is tested on its own.',
    caption:
      'Each Short gets its own small test, and what viewers do decides how far it goes.',
  },
  '/blog/how-to-get-more-views-on-tiktok': {
    src: '/post0/infographics/how-to-get-more-views-on-tiktok.webp',
    alt: 'How TikTok decides who sees your video. 1, new video. 2, shown to a small group. 3, do they watch to the end, rewatch, like, comment, share or follow? 4, yes: shown to more people, and again. If they swipe away, it stops. There is no secret setting. Views follow watch time and reactions.',
    caption:
      'Every video starts with a small group. Their watching decides whether it spreads.',
  },
  '/blog/batch-film-short-videos': {
    src: '/post0/infographics/batch-film-short-videos.webp',
    alt: 'One session, a week of videos. 1, plan, 30 min. 2, set up, 15 min. 3, film, 1–2 h. 4, edit, 1–2 h. 5, schedule, 15 min. The week: Monday a tip, Wednesday a before and after, Friday an answer to a comment, Saturday behind the scenes, Sunday a myth busted. Start with 3 videos a batch if 5 feels like a lot.',
    caption: 'One filming session, spread across the week.',
  },
  '/blog/repurpose-tiktok-to-reels-and-shorts': {
    src: '/post0/infographics/repurpose-tiktok-to-reels-and-shorts.webp',
    alt: 'One video, three platforms. Your original file: 1080×1920 vertical, 3 minutes or less, no watermark. TikTok: hook in the first line, 3–5 hashtags. Instagram Reels: first line before "more", up to 5 hashtags. YouTube Shorts: a title up to 100 characters. Same file everywhere. Rewrite the text for each platform.',
    caption:
      'Post the same original file to each app, with text written for each one.',
  },
  '/blog/post-bridge-alternatives': {
    src: '/post0/infographics/post-bridge-alternatives.webp',
    alt: 'Which Post Bridge alternative fits you? What do you mostly do? Post your own short videos: Post0. Post a bit of everything on a tight budget: Publer. Reply to comments and DMs every day: OneUp. Run accounts for clients: SocialPilot or Vista Social.',
    caption:
      'Start from what you mostly do, then compare the one or two tools that fit.',
  },
  '/blog/how-to-make-youtube-shorts': {
    src: '/post0/infographics/how-to-make-youtube-shorts.webp',
    alt: 'How to make a Short people watch. 1, one idea per Short. 2, film vertical, 9:16. 3, hook in the first second. 4, edit tight. 5, title and upload. 6, learn from retention. If people swipe early, the first second needs work.',
    caption: 'Six steps from idea to a Short you can learn from.',
  },
  '/blog/podcast-content-repurposing-map': {
    src: '/post0/infographics/podcast-content-repurposing-map.webp',
    alt: 'One episode, many useful pieces. From the episode: 1, one complete explanation becomes a short clip. 2, a decision with tradeoffs becomes a Q&A post. 3, a repeatable sequence becomes a checklist. 4, a personal story becomes a story excerpt. 5, a confusing distinction becomes a fresh explanation. Link every piece back to the original recording.',
    caption: 'Each kind of moment in an episode has a format that suits it.',
  },
  '/blog/podcast-clip-metrics': {
    src: '/post0/infographics/podcast-clip-metrics.webp',
    alt: "Three layers of podcast clip results. 1, clip attention: views, retention, replies. Doesn't prove they listened. 2, episode interest: episode-page visits, listen clicks. Doesn't prove a listen happened. 3, listening: downloads or listens from your host. Doesn't prove which clip caused it. Keep the three apart. Don't add them up as one number.",
    caption:
      'Each layer answers a different question, so read them separately.',
  },
  '/blog/creator-publishing-workflow': {
    src: '/post0/infographics/creator-publishing-workflow.webp',
    alt: 'A finished edit is not a finished post. Production: 1, film. 2, edit. 3, watch the export. Publishing: 1, check each destination: account, caption, privacy, time, crop. 2, publish or schedule. 3, check it went live. 4, retry only what failed. Statuses: ready for review, scheduled, published, needs attention.',
    caption: 'Publishing is its own lane, with its own checks and statuses.',
  },
  '/blog/solo-creator-content-calendar': {
    src: '/post0/infographics/solo-creator-content-calendar.webp',
    alt: 'Plan from your hours, not an empty month. Hours you can really spend each week: 2 hours, videos you can record in one setup; 6 hours, add demos or location footage. Build the week in four passes: 1, choose 3 questions. 2, record together. 3, edit and review. 4, publish and check. Keep one spare evergreen video for a week when a shoot falls through.',
    caption:
      'Start from the hours you have, then fill the week in four passes.',
  },
  '/blog/content-pillars-for-solo-creators': {
    src: '/post0/infographics/content-pillars-for-solo-creators.webp',
    alt: "Three content pillars for a beginner sewing creator. A pillar is what the video helps someone do. 1, fit fixes. Problem: clothes don't sit right. First video: a sleeve adjustment. 2, machine confidence. Problem: the machine feels scary. First video: thread it slowly. 3, small projects. Problem: big patterns overwhelm. First video: a simple pouch. Checks: same viewer? Real experience? 5+ distinct questions?",
    caption:
      'Each pillar names a problem the same viewer has, with a first video for it.',
  },
  '/blog/short-video-hook-examples': {
    src: '/post0/infographics/short-video-hook-examples.webp',
    alt: "Write the answer before the hook. 1, the answer: moving the lamp to the side makes the object easier to see. 2, the hook: your desk video is dark because the light is behind you. 3, the first shot: bad shot beside corrected shot. Not this: 'Nobody tells you this secret.' Suspense without the subject gives viewers no reason to trust you.",
    caption: 'The hook names the problem, and the first shot shows it.',
  },
};

export const post0PageInfographic = (path: string) =>
  POST0_PAGE_INFOGRAPHIC[path];

export const Post0InfographicFigure = ({
  infographic,
}: {
  infographic: Post0Infographic;
}) => (
  <figure className="mt-8 rounded-[14px] border border-[#e5dfd5] bg-[#fbfaf7] p-3 sm:p-4">
    <Image
      src={infographic.src}
      alt={infographic.alt}
      {...POST0_INFOGRAPHIC_SIZE}
      sizes="(min-width: 768px) 720px, 100vw"
      className="block h-auto w-full"
    />
    <figcaption className="mt-3 px-1 text-sm leading-6 text-[#625f58]">
      {infographic.caption}
    </figcaption>
  </figure>
);
