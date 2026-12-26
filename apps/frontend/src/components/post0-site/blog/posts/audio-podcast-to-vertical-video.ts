import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const audioPodcastToVerticalVideo: Post0BlogPost = {
  slug: 'audio-podcast-to-vertical-video',
  title: 'How to Turn an Audio Podcast into a Useful Vertical Video',
  description:
    'Choose between a new on-camera explanation, a captioned audio excerpt, and a visual demonstration when repurposing an audio-only podcast for short video.',
  keyword: 'audio podcast to video',
  publishAt: '2027-02-22T14:00:00Z',
  answer:
    "Pick one complete excerpt first, under 3 minutes. Then give it a visual: a waveform with large captions, a still photo of the guest with captions, or the host re-recording the point to camera. Burn in captions in every case. Video podcasts are mainstream now: in Edison Research's Infinite Dial 2025, 51% of Americans aged 12 and over had watched a podcast, and YouTube was the service weekly listeners used most (33%).",
  shareLine: 'Pick the excerpt, then the picture, then captions.',
  body: `
## Three ways to show audio

| Treatment | What's on screen | Effort | Best for |
|---|---|---|---|
| Audiogram | A waveform, show artwork and large captions | 15 min | A strong quote that works on sound alone |
| Still with captions | A photo of the guest (with permission), slow zoom, captions | 20 min | An interview where the face builds trust |
| Host to camera | The host retells the point in 45 seconds, filmed fresh | 30 min | A complex idea that needs explaining again |

None of these needs video from the original recording.

## Choose the excerpt first

The picture can't save a weak excerpt. Use the [clip selection worksheet](/blog/podcast-clips-for-social-media): a clear question, a complete answer, a specific example and the caveat. Keep it under 3 minutes, so one file fits TikTok, Reels and YouTube Shorts.

## Build a simple sequence

For a 60-second audiogram:

| Seconds | On screen |
|---|---|
| 0 to 3 | The question as large text: "Why do most first podcasts stop after 7 episodes?" |
| 3 to 55 | Captions, 3 to 5 words at a time, centred. The waveform small at the bottom. |
| 55 to 60 | The show name and "Full episode: link in bio" |

Put captions in the middle third of the 1080 × 1920 frame, inside the [safe zone](/blog/safe-zones-tiktok-reels-shorts). The app's buttons cover the bottom and right edges.

## Check rights and readability

- **Music:** if the episode has a music bed, check that your licence covers social clips, or remove it.
- **Guest photo:** ask the guest for one they're happy with.
- **Captions:** fix names and technical terms by hand. In a 2019 Verizon Media and Publicis survey, 69% of US adults said they watch video with the sound off in public, so the captions are the content for most viewers.
- **Size:** check captions are readable at arm's length on a phone, at least about 60 px tall in a 1080-wide frame.

## Compare formats fairly

Try each treatment on 2 or 3 excerpts of similar strength, on the same app. Compare average watch time and episode-link clicks, not raw views. A host-to-camera clip may get fewer views but more clicks, which is the point. See [podcast clip metrics](/blog/podcast-clip-metrics).
`,
  faq: [
    {
      question: 'Do I need video of the podcast recording?',
      answer:
        'No. An audiogram, a still photo with captions, or the host re-explaining the point to camera all work without any original footage.',
    },
    {
      question: 'How long should a podcast clip be?',
      answer:
        'As long as one complete answer, and under 3 minutes so the same file fits YouTube Shorts, TikTok and Reels. Many land between 30 and 90 seconds.',
    },
    {
      question: 'Are audiograms still worth making?',
      answer:
        "Yes, for strong quotes. They're the quickest option. If a topic needs explaining, a host-to-camera clip usually holds attention better.",
    },
  ],
  sources: [
    {
      label: 'Podnews: Edison Research, The Infinite Dial 2025',
      url: 'https://podnews.net/press-release/edison-research-infinite-dial-2025',
    },
    {
      label:
        '3Play Media: Verizon Media and Publicis find viewers want captions (2019)',
      url: 'https://www.3playmedia.com/blog/verizon-media-and-publicis-media-find-viewers-want-captions/',
    },
  ],
};
