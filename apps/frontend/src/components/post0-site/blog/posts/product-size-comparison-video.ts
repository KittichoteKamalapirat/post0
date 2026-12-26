import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const productSizeComparisonVideo: Post0BlogPost = {
  slug: 'product-size-comparison-video',
  title: 'How to Show Product Size Clearly in a Short Video',
  description:
    'Reduce product-size confusion with accurate measurements, useful reference objects, consistent camera angles, and a simple comparison script.',
  keyword: 'product size comparison video',
  publishAt: '2027-03-15T14:00:00Z',
  answer:
    "Show size in one 15 to 25 second video with four views: the product in a hand, next to an everyday object everyone knows (a phone, a can, an A4 sheet), in the place it'll be used, and with a ruler or tape measure. Use the same camera distance and no wide-angle lens for the comparison shots, and put the exact measurements on screen.",
  shareLine: 'A hand, a known object, the real place, a ruler.',
  body: `
## Start with the size question

Buyers ask different size questions: "Will it fit in my bag?", "Is it big enough for 4 people?", "Will it look tiny on my wall?". Pick the one your buyers ask most, and build the video around it.

## Plan four views

| View | What to film | Answers | Seconds |
|---|---|---|---|
| 1. In a hand | The product held naturally | "How big is it really?" | 3 to 5 |
| 2. Next to a known object | Beside a phone, a soda can or an A4 sheet | "Bigger or smaller than...?" | 4 to 6 |
| 3. In use | In the bag, on the shelf, on the wall | "Will it fit my space?" | 5 to 8 |
| 4. Measured | A tape measure along the longest side | "Exactly how big?" | 3 to 5 |

Total: 15 to 25 seconds.

## Keep the comparison fair

- **Same distance:** put the product and the comparison object side by side, the same distance from the camera.
- **No wide angle:** use the phone's 1x or 2x lens, not 0.5x. Wide lenses make close objects look bigger.
- **Real objects:** a standard 330 ml can or a printed A4 sheet, not a mini version.
- **Straight on:** shoot level with the product, not from above, which shrinks height.

## Write a simple script

| Seconds | On screen text |
|---|---|
| 0 to 4 | "How big is the 1 L bottle?" |
| 4 to 9 | "Next to a phone" |
| 9 to 17 | "In a standard backpack side pocket" |
| 17 to 22 | "26 cm tall, 7.5 cm wide" |

The sizes here are an example. Use your product's measured numbers, and match them to the listing.

## Link to details you keep up to date

If a size changes, the video and the listing can disagree. Put the measurements in the listing as the main source, and say "full sizes on the product page" in the caption. For the other shots in a product video, see the [product demonstration shot list](/blog/product-demonstration-video-shot-list).
`,
  faq: [
    {
      question: 'What should I compare my product to?',
      answer:
        'Something nearly everyone owns in the same size: a phone, a soda can, an A4 or letter sheet, a credit card for small items.',
    },
    {
      question: 'Why does my product look bigger on camera?',
      answer:
        'A wide-angle lens close up exaggerates size. Use the 1x or 2x lens and step back.',
    },
    {
      question: 'Should I add measurements as text?',
      answer:
        'Yes. Many people watch muted, and exact numbers answer the question better than any comparison.',
    },
  ],
};
