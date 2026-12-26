import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const validateProductMessagingWithVideos: Post0BlogPost = {
  slug: 'validate-product-messaging-with-videos',
  title:
    'Use Short Videos to Test Product Messaging Without Pretending It Is Proof',
  description:
    'Test how people understand a product with distinct problem, demo, and fit videos, while separating qualitative feedback from validated market demand.',
  keyword: 'product messaging testing',
  publishAt: '2027-04-28T14:00:00Z',
  answer:
    'Use short videos to test which way of describing your product people understand, not whether they\'ll buy. Write one question ("do people get that it posts to 3 apps at once?"), make 2 or 3 videos that show the same demo with a different opening line, and post them to the same audience a few days apart. Read the comments for what people think it does. Treat the result as a hint, not proof.',
  shareLine: "Test what people understand, not what they'll buy.",
  body: `
## Write a question you can test

"Which message is best?" is too vague. Write the question as something comments and replies can answer:

| Vague | Testable |
|---|---|
| "Does our message work?" | "Do people understand it posts to 3 apps at once?" |
| "Which hook is better?" | "Do people get that it's for solo creators, not agencies?" |
| "Is it clear?" | "Can someone say what it does after one watch?" |

## Compare clearly different messages

Small wording changes won't show a difference. Make each opening line say something different:

| Version | First 3 seconds |
|---|---|
| A: The task | "Post one video to TikTok, Reels and Shorts at once." |
| B: The time | "Cut 15 minutes of uploading to 2." |
| C: The person | "For creators who post the same clip to 3 apps." |

## Keep the demo the same

Change only the first line. Keep the demo, length, music, captions and posting time the same. If anything else changes, you won't know what made the difference.

## Read replies for understanding

Views and likes tell you who stopped. Comments and DMs tell you what they understood. Sort them:

| Comment | Understood? |
|---|---|
| "So I upload once and it goes everywhere?" | Yes |
| "Does it edit the video for each app?" | Partly: thinks it edits |
| "Is this an AI video maker?" | No |

Count each kind per version. 15 to 20 comments per version is enough to see a pattern; fewer is a guess.

## Make one change

Pick the version people understood best, and change one place: the homepage headline, the App Store subtitle, or the first line of your demo. Check the [customer objection videos](/blog/customer-objection-video-ideas) to answer what people still got wrong.

Remember the limits. Different days bring different viewers, and the app decides who sees each video. A short-video test shows what's clear, not what sells.
`,
  faq: [
    {
      question: 'Can short videos validate a product idea?',
      answer:
        "They can show what people understand and what they ask about. They can't prove people will pay.",
    },
    {
      question: 'How many versions should I test?',
      answer:
        'Two or three clearly different opening lines, with everything else the same.',
    },
    {
      question: 'How do I measure message clarity?',
      answer:
        'Sort comments and replies by whether the person understood what the product does, and count per version.',
    },
  ],
};
