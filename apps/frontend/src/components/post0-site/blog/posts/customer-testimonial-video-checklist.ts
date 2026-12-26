import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const customerTestimonialVideoChecklist: Post0BlogPost = {
  slug: 'customer-testimonial-video-checklist',
  title: 'A Customer Testimonial Video Checklist for a Small Business',
  description:
    'Review testimonial videos for permission, accurate editing, relationship disclosures, outcome claims, and reuse rights before posting to your business accounts.',
  keyword: 'customer testimonial video',
  publishAt: '2027-05-14T14:00:00Z',
  answer:
    "Before you post a customer testimonial video, agree in writing where it will be used and for how long, check it says only what the customer actually experienced, and disclose anything you gave them, like a discount or a free product. If you show your best result, the FTC says you need proof it's typical, or a clear statement of what people usually get.",
  shareLine: 'Permission, honest scope, disclosed incentives.',
  body: `
## Agree on where it will be used

| Agree on | Example |
|---|---|
| Where | Instagram, TikTok, YouTube and our website |
| Ads? | Organic posts only, or paid ads too |
| How long | 2 years, then we ask again |
| What's shown | First name and city, no surname |
| How to remove it | "Email us and we'll take it down within 7 days" |

Get it in writing: a short form or an email reply saying yes is enough for a small business. Keep it with the video file.

## Review the content and context

- Does the customer say only what happened to them?
- Is anything cut so it means something else? "It was fine, not amazing" can't become "amazing".
- Is anything private in the frame: their home, their kids, a screen with their account?
- Do they look and sound how they'd want to? Send them the final cut before posting.

## Don't turn one person's praise into a bigger claim

| What the customer said | Too broad | Fair |
|---|---|---|
| "I lost 5 kg in 2 months" | "Lose 5 kg in 2 months!" | "Results vary. Most clients lose less." |
| "Saved me hours every week" | "Save 10 hours a week" | "One customer's experience" |
| "Best bakery in town" | "Voted best bakery" | Show it as their quote |

The FTC says that if you feature a customer's above-average result, you need proof it's typical, or you must clearly say what people can generally expect.

## Disclose material connections

If the customer got something for the testimonial, like a discount, a free product, a refund or a gift card, say so in the video and caption: "Sarah received a free session for sharing her experience." The FTC's guidance says a free or discounted product needs to be disclosed however it was given. Never offer a reward only for positive reviews.

## Check the final version

Watch it on a phone, muted and with sound:

- The disclosure, if any, is in the video, not only the caption.
- Captions spell the customer's name and the product right.
- The caption doesn't add claims the customer didn't make.

Schedule it with a [publishing workflow](/blog/creator-publishing-workflow), and note the permission end date in your calendar.
`,
  faq: [
    {
      question: 'Do I need written permission for a testimonial video?',
      answer:
        'Yes. A short form or an email saying where and how long you can use it is enough for most small businesses.',
    },
    {
      question: 'Can I give customers a discount for a testimonial?',
      answer:
        'You can offer something for an honest review, not a positive one, and it must be disclosed in the video.',
    },
    {
      question: "Can I show my best customer's results?",
      answer:
        "Only with proof they're typical, or a clear statement of what people usually get.",
    },
  ],
  sources: [
    {
      label: 'FTC: Endorsement Guides, what people are asking',
      url: 'https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking',
    },
  ],
};
