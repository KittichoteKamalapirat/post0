import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { YouTubeTagGenerator } from '@post0/frontend/components/post0-site/youtube-tag-generator';
import {
  SOCIAL_TOOLS_CHECKED_ON,
  YOUTUBE_TAGS_LIMIT,
} from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/youtube-tag-generator';
const title = 'YouTube Tag Generator: Free Tags Within the 500-Character Limit';
const description =
  'Free YouTube tag generator: turn your topic into a short list of tags, remove the ones you do not want and copy them within the 500-character limit. No signup.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const answerText = `Type what your video is about and a few words people might search for, and the tool turns them into tags you can copy into YouTube Studio. YouTube allows ${YOUTUBE_TAGS_LIMIT} characters of tags in total. YouTube also says tags play a minimal role in discovery, so a short, accurate list is enough; your title, thumbnail and description matter more.`;

export default function YouTubeTagGeneratorPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={SOCIAL_TOOLS_CHECKED_ON}
      faq={[
        {
          question: 'Do YouTube tags still matter?',
          answer:
            'Only a little. YouTube’s own help says tags are useful if your topic is often misspelled, and otherwise play a minimal role in discovery. Spend more time on the title, thumbnail and the first seconds of the video.',
        },
        {
          question: 'What is the YouTube tag character limit?',
          answer: `${YOUTUBE_TAGS_LIMIT} characters for all tags together. The comma between tags counts, and a tag with a space counts two extra characters for the quote marks YouTube adds around it. The counter above uses the same rule.`,
        },
        {
          question: 'How many tags should I use?',
          answer:
            'There is no official number. Five to ten tags that describe the video well are plenty. Unrelated tags break YouTube’s rules on misleading metadata.',
        },
        {
          question: 'Do Shorts use tags?',
          answer:
            'Yes, you can add tags to Shorts in YouTube Studio the same way. Hashtags in the title or description show on the Short; tags stay hidden.',
        },
      ]}
      sources={[
        {
          label: 'YouTube Help: add tags to your video',
          url: 'https://support.google.com/youtube/answer/146402',
        },
        {
          label: 'YouTube Data API: video tags limit',
          url: 'https://developers.google.com/youtube/v3/docs/videos',
        },
      ]}
    >
      <YouTubeTagGenerator />

      <H2>How to add tags in YouTube Studio</H2>
      <UL
        items={[
          'Open the video in YouTube Studio and click Details.',
          'Click Show more and find the Tags box.',
          'Paste the tags you copied. YouTube splits them at each comma.',
          'Click Save.',
        ]}
      />

      <H2>What to put in tags</H2>
      <UL
        items={[
          'The main topic, the way people search for it.',
          'Common misspellings of that topic. This is the case YouTube says tags help with most.',
          'Words that describe the video but do not fit in the title.',
        ]}
      />

      <H2>Post the same video everywhere</H2>
      <P>
        Post0 asks for the YouTube title, description and tags next to your
        TikTok and Instagram caption. See{' '}
        <A href="/schedule/youtube">how to schedule YouTube Shorts</A>, or check
        your title with the{' '}
        <A href="/tools/youtube-title-checker">YouTube title checker</A>.
      </P>
    </Post0Article>
  );
}
