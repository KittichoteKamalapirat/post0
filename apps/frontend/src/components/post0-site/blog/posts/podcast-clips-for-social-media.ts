import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const podcastClipsForSocialMedia: Post0BlogPost = {
  slug: 'podcast-clips-for-social-media',
  title: 'How to Choose Podcast Clips That Work Without the Full Episode',
  description:
    'Select podcast clips with a complete idea, enough context, and a clear payoff, using a scoring worksheet and an example of a stronger excerpt.',
  keyword: 'podcast clips',
  publishAt: '2027-01-13T14:00:00Z',
  answer:
    "Choose a podcast clip that answers one question or tells one complete story without requiring the rest of the episode. Preserve the speaker's meaning, add missing context briefly, and stop after the payoff rather than at an arbitrary timestamp.",
  shareLine: 'Choose a complete idea, not a loud moment.',
  body: `
## Look for a useful unit of meaning

A surprising sentence can catch attention and still make a poor clip. It may depend on a qualification that comes later, a question viewers never hear, or a story that has no ending in the excerpt.

While reviewing the recording, mark moments with a question, explanation, example, and conclusion. They do not need all four elements in separate sentences, but a new viewer should understand what the speaker is answering and why it matters.

## Use this selection worksheet

| Check | Question |
|---|---|
| Context | Can someone identify the subject without the episode title? |
| Completeness | Does the clip reach an answer or meaningful ending? |
| Specificity | Is there an example, distinction, or concrete detail? |
| Accuracy | Does the excerpt preserve qualifications and meaning? |
| Relevance | Is this useful to the audience the show wants? |
| Permissions | Is this material appropriate and cleared for publication? |

Reject a candidate with a serious accuracy or permission problem rather than averaging it into a high score. Those are prerequisites, not optional bonuses.

## A stronger excerpt in practice

Imagine an interview about running a small bakery. "I stopped doing everything" is dramatic but vague. A better clip might include the specific task the owner stopped doing, why it consumed time, what they changed, and one limitation of the new process.

Introduce the subject with a short accurate line: "A bakery owner explains how she reduced custom-order admin." Keep any qualification that makes the account truthful. This is a hypothetical example, not a customer story or an earnings claim.

## Edit for understanding

Remove dead space when it does not change meaning. Avoid stitching separate answers together to create a position the guest did not express. Correct captions, especially names and technical terms. If the speaker refers to a chart or object, show it clearly or choose a different excerpt.

For vertical distribution, check whether both speakers need to remain visible. A close-up that removes the listener's reaction can change how a joke or disagreement is understood.

## Save the editorial decision

Record the source timestamp, working title, intended audience, and any guest review requirement beside the export. This makes it easier to resolve a question later and prevents the same moment being edited repeatedly.

Use [Post0's guides](/guides) for publishing the finished video. Clip selection, editing, and permissions happen before distribution; a publishing app does not decide whether an excerpt fairly represents the conversation.
`,
  faq: [
    {
      question: 'How long should a podcast clip be?',
      answer:
        "Long enough to deliver one complete idea within the destination's current limits. Do not cut away the answer merely to hit a preferred duration.",
    },
    {
      question: 'Should I always choose the most controversial moment?',
      answer:
        'No. Choose a moment that is useful and representative. Controversy without context can attract the wrong audience or misrepresent the guest.',
    },
  ],
};
