import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const customerTestimonialVideoChecklist: Post0BlogPost = {
  slug: 'customer-testimonial-video-checklist',
  title: 'A Customer Testimonial Video Checklist for a Small Business',
  description:
    'Review testimonial videos for permission, accurate editing, relationship disclosures, outcome claims, and reuse rights before posting to your business accounts.',
  keyword: 'customer testimonial video',
  publishAt: '2027-05-14T14:00:00Z',
  answer:
    'Use testimonial videos only when the customer has appropriately agreed to the intended publication and the edit accurately represents their experience. Check relationship disclosures, claims, and reuse permissions instead of treating a positive quote as permission for every marketing use.',
  shareLine: 'A positive comment is not a blanket permission.',
  body: `
## Agree on the intended use

Explain where the video may appear, whether it will be edited, and whether paid promotion is involved. Keep a record of the permission appropriate to your situation. A public comment or private thank-you message is not automatically approval for a video advertisement.

Use the customer's own experience. Do not script a result they did not have or ask them to say something they cannot honestly support.

## Review the content and context

| Check | Question |
|---|---|
| Permission | Does the intended use match what was agreed? |
| Accuracy | Does the edit preserve the customer's meaning? |
| Relationship | Was there a payment, gift, discount, or other relevant connection? |
| Claims | Are objective outcomes supported and appropriately described? |
| Scope | Could viewers mistake an individual result for a general promise? |
| Rights | Are footage, music, and other materials cleared for this use? |

This is a practical checklist, not legal advice. Requirements differ by jurisdiction and product category; use appropriate professional guidance for your business.

## Avoid turning praise into a broader claim

"I found the setup straightforward" describes a person's experience. "Everyone can set this up instantly" is a different claim. Do not transform the first into the second through a title or on-screen caption.

If a customer mentions a measurable outcome, verify what the statement means before using it. A disclaimer does not automatically solve an unsupported or misleading message.

## Handle material connections clearly

The FTC's [endorsement guidance](https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking) explains why relevant connections matter for US advertising. If you provide an incentive or another connection exists, assess how it should be disclosed in the actual post.

Do not require a positive review as the condition for an incentive. Review the applicable rules rather than assuming a disclosure makes every arrangement acceptable.

## Check the final version

Show the permitted final edit where appropriate, confirm name and role spelling, and keep the approved file with the permission record. If the customer's circumstances or the product change, review whether the testimonial remains accurate in context.

Use the [publishing workflow](/blog/creator-publishing-workflow) to check every destination and record live links. Testimonial review and distribution are separate responsibilities; a successful upload does not establish a truthful advertisement.
`,
  faq: [
    {
      question:
        'Can I turn a private thank-you message into a testimonial video?',
      answer:
        "Do not assume so. Obtain appropriate permission and make sure the final presentation accurately reflects the person's experience and intended use.",
    },
    {
      question:
        'Does a disclaimer make an exceptional result safe to advertise?',
      answer:
        'Not automatically. Review the overall message, evidence, and applicable guidance rather than relying on fine print to correct a misleading impression.',
    },
  ],
  sources: [
    {
      label: 'FTC endorsement guidance',
      url: 'https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking',
    },
  ],
};
