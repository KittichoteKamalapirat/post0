import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const screenRecordingProductDemoChecklist: Post0BlogPost = {
  slug: 'screen-recording-product-demo-checklist',
  title: 'A Screen Recording Checklist for Product Demo Videos',
  description:
    'Prepare a clean demo account, readable interface, accurate cursor movement, and safe export review before publishing a product screen recording.',
  keyword: 'screen recording checklist',
  publishAt: '2027-03-22T14:00:00Z',
  answer:
    'Set up a demo account with made-up data, write the clicks down as a numbered list, then record at 100% browser zoom with notifications off. Crop the active area to 1080 × 1920 for vertical apps, and keep text at least about 40 px tall in the final frame. Mark anything sped up. Then watch the export twice: once for the story, once frame by frame for private data.',
  shareLine: 'A clean demo account, a written click list, two review passes.',
  body: `
## Set up a demo state

| Item | What to set up |
|---|---|
| Account | A separate demo account, never your own or a customer's |
| Data | Made-up names: "Acme Bakery", "Sam Example", "demo@example.com" |
| Browser | A fresh profile: no bookmarks, extensions or other tabs |
| System | Do Not Disturb on, desktop cleared, clock hidden if you can |
| Zoom | 100% browser zoom, a window of 1280 × 800 or similar |

Reset the demo data between takes, so every take starts the same.

## Write the click list first

Before recording, write each step as a numbered line. For a scheduling demo:

1. Click "New post".
2. Drag in the video file.
3. Tick 3 accounts.
4. Pick tomorrow, 9 AM.
5. Click "Schedule".

If a step needs explaining, write the line you'll say next to it. Use the [SaaS demo video script](/blog/saas-demo-video-script) for the words around the clicks.

## Record for a phone screen

Most viewers will watch on a phone. A full desktop screen shrunk to a 1080-wide frame makes 14 px text unreadable.

| Problem | Fix |
|---|---|
| Text too small | Record a smaller window, or crop to the active area and zoom in |
| Cursor hard to follow | Turn on a larger cursor or a click highlight |
| Quick jumps between screens | Pause 1 second on each new screen |
| Dead time while uploading | Cut it, and say "sped up" if you shorten waiting |

## Be honest about editing

Cutting a loading spinner is fine. Cutting out a step the user has to do isn't. If anything is sped up, put "sped up" on screen. If a feature is in beta, say so.

## Review the export twice

**Pass 1, the story:** watch at normal speed. Does each step follow? Can you read every label on a phone?

**Pass 2, private data:** scrub frame by frame. Look for real emails, names in a dropdown, browser autofill, notification pop-ups and anything in a corner of the screen.
`,
  faq: [
    {
      question: 'What resolution should I record a demo in?',
      answer:
        'Record at full resolution, then crop to the active area. For vertical apps, export 1080 × 1920 with readable text.',
    },
    {
      question: 'Can I speed up a screen recording?',
      answer:
        "Speed up waiting, like uploads, and say so on screen. Don't hide steps the user has to do.",
    },
    {
      question: 'How do I stop private data showing?',
      answer:
        'Use a separate demo account with made-up data, a clean browser profile, and check the export frame by frame.',
    },
  ],
};
