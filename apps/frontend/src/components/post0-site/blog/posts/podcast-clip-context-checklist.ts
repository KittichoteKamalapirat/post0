import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const podcastClipContextChecklist: Post0BlogPost = {
  slug: 'podcast-clip-context-checklist',
  title: 'A Context Checklist Before Publishing a Podcast Clip',
  description:
    'Check podcast excerpts for missing questions, removed qualifications, unclear pronouns, misleading titles, and guest permissions before publishing.',
  keyword: 'podcast clip editing',
  publishAt: '2027-03-08T14:00:00Z',
  answer:
    "Before publishing a podcast excerpt, compare it with the surrounding conversation and verify that the title, edit, and caption preserve the speaker's meaning. Restore the question or qualification when removing it would change what a reasonable viewer understands.",
  shareLine: 'A shorter edit should keep the same meaning.',
  body: `
## Listen beyond the selected timestamps

Review what comes before and after the excerpt. The speaker may be answering a hypothetical question, quoting someone else, describing an old view, or adding an important exception a few seconds later.

A transcript helps locate the passage, but listen to the recording too. Tone, laughter, pauses, and the other speaker's response can change how the words should be understood.

## Use five checks

| Check | What to look for |
|---|---|
| Question | Is it clear what the speaker is answering? |
| Qualification | Was a condition or exception removed? |
| Reference | Do words such as "that" or "they" still make sense? |
| Attribution | Is a quote or example mistaken for the speaker's own view? |
| Presentation | Does the title promise a stronger claim than the excerpt supports? |

If the clip fails a check, add context, choose a wider excerpt, record an accurate introduction, or reject it. Not every moment can be repaired with a line of text.

## Watch the title as carefully as the edit

A balanced answer can become misleading under a headline such as "Guest says all launches fail." If the speaker discussed one specific launch, the title should reflect that scope.

Write the title after reviewing the final excerpt. Ask whether someone who sees only the clip would describe the guest's position fairly. Strong wording is useful only when it is accurate.

## Preserve necessary uncertainty

If the guest says "in my experience" or "we do not know yet," consider why. Those words may carry an important limit, especially for technical, scientific, health, or business claims. Removing them can create confidence the speaker did not express.

Similarly, do not attach unrelated reaction footage to manufacture agreement or disagreement. A listener's expression from another moment is not evidence of how they responded to this statement.

## Keep a review record

Save the source timestamps, final title, approved export, and guest feedback where applicable. If the guest flags a concern, revisit the source before defending the shorter edit.

The [guest promotion kit](/blog/podcast-guest-promotion-kit) should contain only the final reviewed versions. If you correct one, update the kit and the published destinations that used it.

A clip's purpose is to help the right people discover the conversation. Misrepresenting the conversation can undermine that goal even if the edit earns attention.
`,
  faq: [
    {
      question: 'Can I remove pauses and repeated words?',
      answer:
        'Yes, when doing so preserves meaning and tone. Be more careful when a pause signals uncertainty or when removing words changes the strength of the claim.',
    },
    {
      question:
        'Is adding a disclaimer in the caption enough to fix a misleading clip?',
      answer:
        'Usually the edit and headline should be corrected directly. Many viewers will not read a caption that contradicts what the clip appears to say.',
    },
  ],
};
