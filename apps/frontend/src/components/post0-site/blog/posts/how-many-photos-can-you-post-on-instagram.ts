import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howManyPhotosOnInstagram: Post0BlogPost = {
  slug: 'how-many-photos-can-you-post-on-instagram',
  title: 'How Many Photos Can You Post on Instagram? (Up to 20)',
  description:
    'You can put up to 20 photos and videos in one Instagram post. See how to post them, what you can change later, and what to do if you have more than 20.',
  keyword: 'how many photos can you post on instagram',
  publishAt: '2027-02-04T14:00:00Z',
  answer:
    'You can post up to 20 photos and videos in one Instagram post. You can mix photos and videos, but they all get the same shape. After you share the post you can change the order or remove photos, but you can’t add new ones.',
  shareLine: 'Up to 20 in one post, photos and videos together.',
  body: `
## The limits

| | Limit |
|---|---|
| Photos and videos in one post | 20 |
| Fewest for a swipe post | 2 |
| Posts a day through a scheduling app | 50 |

A post with more than one photo is called a **carousel**. It counts as one post, however many photos are in it. The limit was 10 until August 2024, so older guides still say 10.

## How to post several photos

On your phone:

1. Tap **+**, then **Post**.
2. Tap the button to select more than one photo, and choose up to 20.
3. Put them in the order you want.
4. Tap **Next**, add filters if you like, and tap **Next** again.
5. Write your caption and tap **Share**.

On a computer, click **Create**, then **Post**, and choose **Select from computer**. You can drag the photos to change their order before you share.

## All photos get the same shape

You choose one shape for the whole post: square, portrait or landscape. Instagram crops every photo to fit it. If one photo is tall and another is wide, one of them loses its edges.

To avoid that, crop all your photos to the same shape first. **Portrait 4:5 (1080×1350 pixels)** is a good choice because it fills more of the phone screen than a square.

Do you have one very wide photo? The free [carousel splitter](/tools/instagram-carousel-splitter) cuts it into slides that join up when people swipe.

## What you can change after you share

| | Can you do it? |
|---|---|
| Change the order | Yes |
| Remove a photo | Yes |
| Edit the caption, location and tags | Yes |
| Add a new photo | No |

Open the post, tap the three dots and tap **Edit**. Press and hold a photo to move it. If you forgot a photo, you have to delete the post and share it again.

## What if you have more than 20?

- **Make two posts.** Write "Part 1" and "Part 2" on the first photos.
- **Put four photos on one slide.** A collage works well for small details.
- **Make a Reel.** Turn the photos into a short video. Here is the right [Reels size](/blog/instagram-reels-size).
- **Use Stories for the extra ones.** They disappear after 24 hours, so keep the best photos in the post.

## Should you use all 20?

Only if every photo adds something. Put the strongest photo first, because it is the one people see in the feed. Not sure whether to make a carousel or a video? See [Reels vs posts](/blog/instagram-reels-vs-posts).

## Schedule a post with many photos

You can [schedule Instagram posts](/blog/how-to-schedule-instagram-posts) in the Instagram app or with a scheduling app. Instagram lets scheduling apps post up to 20 photos and videos too, but some apps still stop at 10, so check first. [Post0](/schedule/instagram) takes up to 20.
`,
  faq: [
    {
      question: 'Can you post more than 10 photos on Instagram?',
      answer:
        'Yes. Instagram raised the limit from 10 to 20 in August 2024. If your app still stops at 10, try updating it.',
    },
    {
      question: 'Can I add a photo to an Instagram post after posting?',
      answer:
        'No. You can remove photos and change their order, but you can’t add new ones. You have to delete the post and share it again.',
    },
    {
      question: 'Can I mix photos and videos in one post?',
      answer:
        'Yes, up to 20 in total. Videos inside a carousel are not Reels, so they don’t show in the Reels tab.',
    },
    {
      question: 'Does a post with 20 photos count as one post?',
      answer: 'Yes. Likes and comments are for the whole post, not for each photo.',
    },
  ],
  sources: [
    {
      label: 'Instagram Help: share a post with multiple photos or videos',
      url: 'https://help.instagram.com/269314186824048',
    },
    {
      label: 'Meta: Instagram content publishing (carousel limits)',
      url: 'https://developers.facebook.com/documentation/instagram-platform/content-publishing',
    },
    {
      label:
        'MacRumors: Instagram allows up to 20 photos and videos in carousels (2024)',
      url: 'https://www.macrumors.com/2024/08/08/instagram-20-photos-carousel-posts/',
    },
  ],
};
