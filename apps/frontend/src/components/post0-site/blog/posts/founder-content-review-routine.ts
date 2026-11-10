import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const founderContentReviewRoutine: Post0BlogPost = {
  slug: 'founder-content-review-routine',
  title: 'A Monthly Founder Content Review That Leads to Better Decisions',
  description:
    'Review founder videos by audience fit, product accuracy, useful inquiries, and production effort, with a monthly table and a clear decision process.',
  keyword: 'founder content strategy',
  publishAt: '2027-05-21T14:00:00Z',
  answer:
    'Review founder content by asking who it reached, what they understood, and what useful action followed. Combine that evidence with product accuracy and production effort, then choose a small number of changes rather than chasing the most-viewed format.',
  shareLine: 'Review the business question behind the post.',
  body: `
## Start with the original purpose

Group videos into problem explanations, demos, feature announcements, and decision stories. A demo should help someone understand a workflow; a decision story may build trust in your judgment. Evaluate each against its purpose.

Do not judge a technical peer discussion as a failed customer-acquisition video if you intentionally made it for peers. Instead, decide whether that audience deserves the time you spend serving it.

## Use this review table

| Field | Question |
|---|---|
| Intended audience | Who was this made for? |
| Actual response | Who asked questions or took a visible action? |
| Understanding | Did they describe the product correctly? |
| Business action | Were there suitable inquiries, signups, or conversations? |
| Accuracy | Does the video still match the product? |
| Effort | How much production and follow-up time did it require? |
| Decision | Keep, revise, retire, or test a follow-up? |

Record uncertainty when source attribution is incomplete. A signup after a video publishes is not automatically caused by that video.

## Look for repeated mismatches

If many viewers expect unsupported team features, the message may be too broad. If they recognize the problem but cannot explain the product, improve the demonstration. If they understand and still prefer a different workflow, that may be a product-fit insight rather than a copywriting failure.

Use concrete examples from comments and conversations, while removing unnecessary identifying information from your content notes.

## Review accuracy before performance

Check videos showing old interfaces, prices, access conditions, or launch dates. Correct misleading material even if it performed well. A popular outdated tutorial can create support work and false expectations.

Keep a product-version or recording-date note for each demo using the [screen-recording checklist](/blog/screen-recording-product-demo-checklist). That makes the maintenance review faster.

## Choose a bounded next month

Keep one effective format, revise one unclear explanation, and test one new angle. Reserve production time before filling the calendar. A strategy that only works when you stop building is unlikely to suit an indie founder.

Use the [founder idea system](/blog/founder-video-idea-capture) to gather the next questions. Let customer relevance and accurate evidence guide the plan, with views as one input rather than the final decision.
`,
  faq: [
    {
      question: 'Should I stop a format after one weak post?',
      answer:
        'Usually you need more context. Review the topic, execution, audience, and conditions before deciding whether the format itself is the problem.',
    },
    {
      question: 'What is the best metric for founder content?',
      answer:
        'There is no single metric for every purpose. Use audience fit, comprehension, relevant actions, accuracy, and effort together.',
    },
  ],
};
