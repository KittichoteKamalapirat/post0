import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const evergreenVideoBacklog: Post0BlogPost = {
  slug: 'evergreen-video-backlog',
  title: 'How to Build an Evergreen Video Backlog for Busy Weeks',
  description:
    'Create a small reserve of useful short videos with an expiration check, a five-topic starter list, and a simple system for finding the right clip later.',
  keyword: 'evergreen content ideas',
  publishAt: '2027-03-29T14:00:00Z',
  answer:
    'Keep a reserve of 5 finished videos that will still be true in 6 months, like how-tos, answers to common questions and your process. Store each with its caption, cover and a "check before posting" note. Use one only when a planned post falls through, and refill it within 2 weeks. If you\'re using the reserve more than twice a month, the plan is too big, not the reserve too small.',
  shareLine: 'Five finished videos for the week a plan falls through.',
  body: `
## Decide what can stay useful

A video is evergreen if it's still true and useful in 6 months.

| Evergreen | Not evergreen |
|---|---|
| "How to clean a cast-iron pan" | "Our holiday hours" |
| "Why we use this paper" | "20% off this weekend" |
| "3 mistakes beginners make" | A reaction to this week's news |
| Answers to your top 5 customer questions | Anything showing a price that will change |

## Build a five-video reserve

| Slot | Type | Example (a home coffee roaster) |
|---|---|---|
| 1 | How-to | "Dial in a pour-over in 3 tries" |
| 2 | Common question | "Light or dark roast for espresso?" |
| 3 | Process | Roasting one batch, start to finish |
| 4 | Mistake | "Why your coffee tastes sour" |
| 5 | Story | Why you started |

Pull them from your [content pillars](/blog/content-pillars-for-solo-creators) so the reserve matches what you normally post. Filming 5 extra on a normal batch day takes about an hour.

## Store the context with the file

Each reserve video needs:

| Item | Example |
|---|---|
| File name | reserve_03_roast-process_2027-03.mp4 |
| Caption | Written and ready |
| Cover | Chosen frame or image |
| Check before posting | "Still selling this bean? Price on screen?" |
| Filmed on | March 2027 |

## Use a reserve slot on purpose

Use a reserve video when a planned post can't go out: you're sick, a shoot failed, or a busy week. Run the check line first. Then mark it as used, and film a replacement within 2 weeks. Keep the regular plan in the [solo creator content calendar](/blog/solo-creator-content-calendar).

## Notice what the backlog tells you

| What happens | What it means |
|---|---|
| Reserve used 0 times in 2 months | Fine. Refresh any video older than 6 months. |
| Used 1 to 2 times a month | Normal. Keep refilling. |
| Used 3 or more times a month | The plan is too big. Post less often, on purpose. |
`,
  faq: [
    {
      question: 'How many evergreen videos should I keep in reserve?',
      answer:
        'Five is enough for most solo creators: about 2 weeks of posts at 2 or 3 a week.',
    },
    {
      question: 'When should I check an evergreen video before posting?',
      answer:
        'Every time. Check the price, the product and any date on screen, using the note stored with the file.',
    },
    {
      question: 'Do evergreen videos perform worse?',
      answer:
        "There is no fixed rule. A how-to or an answer people search for can keep being found long after posting, which a reaction to news can't.",
    },
  ],
};
