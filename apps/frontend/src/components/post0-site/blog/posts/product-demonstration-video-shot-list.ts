import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const productDemonstrationVideoShotList: Post0BlogPost = {
  slug: 'product-demonstration-video-shot-list',
  title: 'A Product Demonstration Video Shot List for a One-Person Brand',
  description:
    "Show a product's size, operation, detail, and limitations with a practical shot list and a script that connects features to a real use case.",
  keyword: 'product demonstration video',
  publishAt: '2027-02-03T14:00:00Z',
  answer:
    "Shoot 6 shots for one use case: the whole product next to a size reference, the setup, the main action, a close detail, the result and one honest limitation. Each shot answers a question a buyer would otherwise email you about. In Wyzowl's 2027 survey, 89% of people said a video had convinced them to buy, and 59% would rather learn about a product from a short video than any other way.",
  shareLine: 'Six shots, six buyer questions answered.',
  body: `
## One video, one use case

A bag that works as a laptop bag and a gym bag needs two videos. Pick the most common use case first, which is the one customers ask about most. Write it down: "Carrying a 14-inch laptop and a charger to work."

## Copy this shot list

| Shot | What it shows | Buyer question | Example (a laptop bag) | Seconds |
|---|---|---|---|---|
| 1. Overall | The whole product beside something everyone knows the size of | How big is it? | The bag next to an A4 sheet and a 14-inch laptop | 3 |
| 2. Setup | What's needed before use | Do I need anything else? | Adjusting the strap length | 4 |
| 3. Main action | The product doing the job | Does it work? | Laptop, charger and bottle going in, zip closing | 6 |
| 4. Close detail | The part buyers inspect | Is it well made? | Stitching on the strap anchor, the zip pull | 4 |
| 5. Result | The job done | What does success look like? | Worn on the shoulder, fully packed | 3 |
| 6. Limitation | Where it stops working | When is it not for me? | "A 16-inch laptop doesn't fit" | 4 |

About 25 seconds before voice-over. Film in 9:16 at 1080 × 1920, so one file fits TikTok, Reels and Shorts.

## Why include the limitation

It feels risky, but it heads off returns and one-star reviews from people it was never right for. It also makes shots 1 to 5 more believable. Viewers trust a seller who says what the product can't do.

## Keep it fair

- Show the product at normal speed for the main action. Speed it up only for long, dull steps, and say so on screen.
- Use the colour and size you actually sell. If the one in the video is a prototype, label it.
- Don't use a filter that changes the product's colour. Film by a window, or under one light with a known colour temperature.

## Explain what the viewer sees

Add on-screen text for anything a muted viewer would miss: sizes in cm and inches, the weight, "fits up to 14-inch". In a 2019 Verizon Media and Publicis survey, 69% of US adults said they watch video with the sound off in public.

## Review it as a buyer

Watch the final cut on a phone with the sound off, and ask: could I answer the 6 questions from this video alone? If one shot leaves you guessing, reshoot that shot only.

More ideas for small shops: [social media for an owner-operated business](/blog/social-media-for-owner-operated-business).
`,
  faq: [
    {
      question: 'How long should a product demo video be?',
      answer:
        'Long enough to show one use case from start to finish, usually 20 to 60 seconds for social media. Keep it under 3 minutes so it fits YouTube Shorts as well as TikTok and Reels.',
    },
    {
      question: 'Should I use music or a voice-over?',
      answer:
        'Either works, but put the key facts on screen as text, because many viewers watch muted. Only use music you have the rights to.',
    },
    {
      question: 'Do I really need to show a limitation?',
      answer:
        "It's the shot most sellers skip and the one buyers trust most. It also cuts down on returns from people the product was never right for.",
    },
  ],
  sources: [
    {
      label: 'Wyzowl: video marketing statistics 2027',
      url: 'https://wyzowl.com/video-marketing-statistics/',
    },
    {
      label:
        '3Play Media: Verizon Media and Publicis find viewers want captions (2019)',
      url: 'https://www.3playmedia.com/blog/verizon-media-and-publicis-media-find-viewers-want-captions/',
    },
  ],
};
