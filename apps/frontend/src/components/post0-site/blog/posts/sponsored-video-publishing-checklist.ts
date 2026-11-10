import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const sponsoredVideoPublishingChecklist: Post0BlogPost = {
  slug: 'sponsored-video-publishing-checklist',
  title: 'A Sponsored Video Publishing Checklist for Solo Creators',
  description:
    'Review a sponsored short video before publishing: claims, disclosure, music permissions, platform settings, caption accuracy, and campaign records.',
  keyword: 'sponsored content checklist',
  publishAt: '2027-03-17T14:00:00Z',
  answer:
    "Before publishing sponsored work, verify what you can claim, how the relationship is disclosed, and which rights cover the footage and music. Then review each destination's settings and record the final published links rather than assuming one approval covers every platform.",
  shareLine: 'Check the relationship, rights, and final post.',
  body: `
## Keep the brief and the published version together

Save the agreed brief, final approved file, captions, usage terms, and publication dates in one campaign folder. A last-minute caption change can alter a product claim or remove a disclosure, so approval should refer to the version you actually plan to publish.

This checklist is a practical review aid, not a substitute for local legal advice or the campaign agreement. US disclosure guidance is useful for understanding the issue, but jurisdiction and context matter.

## Review the claims

Mark every statement that sounds objective: performance, price, materials, savings, or a customer result. Ask what supports it. Your own experience can support a truthful description of that experience; it does not establish a universal outcome.

Replace "this will double your productivity" with a specific account of what you actually did and observed, if accurate. If the brand requires a claim you cannot verify, resolve it before publishing rather than burying a qualification in a caption.

## Review disclosure and settings

The FTC advises making a material connection easy to notice and understand. For video, do not assume a caption alone will be seen. Use clear language suited to the relationship and review the [official disclosure guidance](https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers).

TikTok also has its own [commercial-content disclosure settings](https://support.tiktok.com/en/business-and-creator/creator-and-business-accounts/promoting-a-brand-product-or-service). Platform tools and a creator's legal obligations are separate checks.

| Check | Question before publishing |
|---|---|
| Relationship | Is it paid, gifted, affiliate, or my own business? |
| Disclosure | Will someone understand that relationship while watching? |
| Destination settings | Have I selected the required commercial-content options? |
| Caption | Did edits preserve the disclosure and approved claims? |
| Evidence | Can I identify the final file and approval? |

## Review rights for each destination

A song available inside one app is not automatically licensed for an exported sponsored video elsewhere. Keep a clean master with your own speech and use audio whose license covers the intended commercial use and distribution.

Check people, locations, artwork, and third-party clips as well as music. An agreement for a creator's organic post may differ from permission for a brand to run the same video as an advertisement.

## Check what went live

After publication, open each post. Check the visible disclosure, caption, crop, sound, and link destination. Record the live URL and publication time. If one destination fails, investigate it before resending the whole campaign and creating duplicates.

Keep the review in your [content calendar](/blog/solo-creator-content-calendar). A publishing checklist is most useful when it is attached to the actual campaign, not saved somewhere you forget to open.
`,
  faq: [
    {
      question: "Is a platform's paid-partnership label enough?",
      answer:
        'Do not assume it is sufficient by itself. Review the applicable guidance and whether viewers can clearly understand the relationship in the actual post.',
    },
    {
      question: 'Can I use the same sponsored video on all platforms?',
      answer:
        'Only when your agreement, media rights, disclosures, and platform requirements cover those uses. Check the final version separately for each destination.',
    },
  ],
  sources: [
    {
      label: 'FTC influencer disclosure guidance',
      url: 'https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers',
    },
    {
      label: 'TikTok commercial-content disclosure',
      url: 'https://support.tiktok.com/en/business-and-creator/creator-and-business-accounts/promoting-a-brand-product-or-service',
    },
  ],
};
