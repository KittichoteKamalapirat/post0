import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const seasonalProductVideoCalendar: Post0BlogPost = {
  slug: 'seasonal-product-video-calendar',
  title: 'A Seasonal Product Video Calendar That Does Not Go Stale',
  description:
    'Plan seasonal product videos with date-aware captions, stock checks, practical buying answers, and a post-campaign review for an owner-operated business.',
  keyword: 'seasonal social media content',
  publishAt: '2027-04-19T14:00:00Z',
  answer:
    "Plan seasonal product videos backwards from the customer's deadline, not the holiday. If your last shipping date for Mother's Day is May 4, start 3 to 4 weeks earlier. Split the plan into evergreen videos (how it's made, sizes) you can reuse every year, and dated videos (offer, last order day) you delete or archive after. Check every scheduled video when a price, stock level or date changes.",
  shareLine: "Start from the customer's deadline, not the holiday.",
  body: `
## Start from the customer's deadline

Customers don't buy on the holiday. They buy before your last shipping date. Count back from that:

| Holiday | Holiday date | Example last order date | Start posting |
|---|---|---|---|
| Valentine's Day | Feb 14 | Feb 8 | Jan 18 |
| Mother's Day (US) | May 9, 2027 | May 4 | Apr 12 |
| Back to school | Late August | Aug 10 | Jul 19 |
| Christmas | Dec 25 | Dec 15 | Nov 17 |

The order dates are examples. Use your own courier's cut-offs.

## Separate two kinds of content

| Kind | Examples | After the season |
|---|---|---|
| Evergreen | How it's made, sizes, gift wrapping, care | Reuse next year |
| Dated | This year's offer, last order day, stock left | Archive or delete |

Film the evergreen ones once. Next year you only need new dated videos.

## Plan a simple sequence

| Week before last order date | Video |
|---|---|
| 3 weeks | "Gift idea": the product in use. See the [product demo shot list](/blog/product-demonstration-video-shot-list). |
| 2 weeks | Size and options: the [size comparison video](/blog/product-size-comparison-video) |
| 1 week | Gift wrapping and the card |
| 3 days | "Last day to order for delivery by...", with the date on screen |
| After the deadline | "Too late to ship? Here's a digital gift card." |

## Check the queue when facts change

Scheduled videos keep posting even when stock runs out. When a price, product or date changes:

1. Open your scheduler and filter to the season's posts.
2. Check each one for the old fact, on screen and in the caption.
3. Edit, swap or remove before it goes out.

## Review after the season

A week after, note which videos led to orders (link clicks, discount codes, "where did you hear about us?"). Write 3 lines for next year: what to film again, what to skip, and the date you should have started.
`,
  faq: [
    {
      question: 'How early should I post seasonal product videos?',
      answer:
        '3 to 4 weeks before your last order date, not the holiday itself.',
    },
    {
      question: 'Can I reuse seasonal videos next year?',
      answer:
        "The evergreen ones, like how it's made and sizes. Remake anything with a date, price or offer.",
    },
    {
      question: 'What if a product sells out?',
      answer:
        'Check your scheduled posts that day, and swap or remove any that show it.',
    },
  ],
};
