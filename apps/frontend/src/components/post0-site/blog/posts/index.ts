import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';
import { howLongCanYoutubeShortsBe } from '@post0/frontend/components/post0-site/blog/posts/how-long-can-youtube-shorts-be';
import { howLongCanInstagramReelsBe } from '@post0/frontend/components/post0-site/blog/posts/how-long-can-instagram-reels-be';
import { howLongCanATiktokVideoBe } from '@post0/frontend/components/post0-site/blog/posts/how-long-can-a-tiktok-video-be';
import { youtubeShortsSizeAspectRatio } from '@post0/frontend/components/post0-site/blog/posts/youtube-shorts-size-aspect-ratio';
import { instagramReelsSize } from '@post0/frontend/components/post0-site/blog/posts/instagram-reels-size';
import { tiktokVideoSize } from '@post0/frontend/components/post0-site/blog/posts/tiktok-video-size';
import { postTiktokWithoutWatermark } from '@post0/frontend/components/post0-site/blog/posts/post-tiktok-without-watermark';
import { changeYoutubeShortsThumbnail } from '@post0/frontend/components/post0-site/blog/posts/change-youtube-shorts-thumbnail';
import { howToUploadYoutubeShorts } from '@post0/frontend/components/post0-site/blog/posts/how-to-upload-youtube-shorts';
import { howToScheduleTiktokPosts } from '@post0/frontend/components/post0-site/blog/posts/how-to-schedule-tiktok-posts';
import { howToScheduleInstagramReels } from '@post0/frontend/components/post0-site/blog/posts/how-to-schedule-instagram-reels';
import { howToScheduleYoutubeShorts } from '@post0/frontend/components/post0-site/blog/posts/how-to-schedule-youtube-shorts';
import { youtubeShortsMonetization } from '@post0/frontend/components/post0-site/blog/posts/youtube-shorts-monetization';
import { howManyHashtagsOnInstagram } from '@post0/frontend/components/post0-site/blog/posts/how-many-hashtags-on-instagram';
import { switchInstagramToProfessionalAccount } from '@post0/frontend/components/post0-site/blog/posts/switch-instagram-to-professional-account';
import { safeZonesTiktokReelsShorts } from '@post0/frontend/components/post0-site/blog/posts/safe-zones-tiktok-reels-shorts';
import { instagramReelsVsTiktok } from '@post0/frontend/components/post0-site/blog/posts/instagram-reels-vs-tiktok';
import { youtubeShortsVsTiktok } from '@post0/frontend/components/post0-site/blog/posts/youtube-shorts-vs-tiktok';
import { bestTimeToPostYoutubeShorts } from '@post0/frontend/components/post0-site/blog/posts/best-time-to-post-youtube-shorts';
import { bestTimeToPostReels } from '@post0/frontend/components/post0-site/blog/posts/best-time-to-post-reels';
import { howOftenToPostOnTiktok } from '@post0/frontend/components/post0-site/blog/posts/how-often-to-post-on-tiktok';
import { howToPostAReelOnInstagram } from '@post0/frontend/components/post0-site/blog/posts/how-to-post-a-reel-on-instagram';
import { howToMakeYoutubeShorts } from '@post0/frontend/components/post0-site/blog/posts/how-to-make-youtube-shorts';
import { shortVideoIdeas } from '@post0/frontend/components/post0-site/blog/posts/short-video-ideas';
import { howToGetMoreViewsOnTiktok } from '@post0/frontend/components/post0-site/blog/posts/how-to-get-more-views-on-tiktok';
import { howToGetMoreViewsOnYoutubeShorts } from '@post0/frontend/components/post0-site/blog/posts/how-to-get-more-views-on-youtube-shorts';
import { tiktokCaptionTips } from '@post0/frontend/components/post0-site/blog/posts/tiktok-caption-tips';
import { youtubeShortsAlgorithm } from '@post0/frontend/components/post0-site/blog/posts/youtube-shorts-algorithm';
import { repurposeTiktokToReelsAndShorts } from '@post0/frontend/components/post0-site/blog/posts/repurpose-tiktok-to-reels-and-shorts';
import { batchFilmShortVideos } from '@post0/frontend/components/post0-site/blog/posts/batch-film-short-videos';

// Every post, in publishing order. Add a post by creating its file in this
// folder and listing it here; post0-blog.ts hides it until its publishAt.
// Only link to posts that publish earlier, or the link 404s until then.
export const POST0_BLOG_POSTS: Post0BlogPost[] = [
  howLongCanYoutubeShortsBe,
  howLongCanInstagramReelsBe,
  howLongCanATiktokVideoBe,
  youtubeShortsSizeAspectRatio,
  instagramReelsSize,
  tiktokVideoSize,
  postTiktokWithoutWatermark,
  changeYoutubeShortsThumbnail,
  howToUploadYoutubeShorts,
  howToScheduleTiktokPosts,
  howToScheduleInstagramReels,
  howToScheduleYoutubeShorts,
  youtubeShortsMonetization,
  howManyHashtagsOnInstagram,
  switchInstagramToProfessionalAccount,
  safeZonesTiktokReelsShorts,
  instagramReelsVsTiktok,
  youtubeShortsVsTiktok,
  bestTimeToPostYoutubeShorts,
  bestTimeToPostReels,
  howOftenToPostOnTiktok,
  howToPostAReelOnInstagram,
  howToMakeYoutubeShorts,
  shortVideoIdeas,
  howToGetMoreViewsOnTiktok,
  howToGetMoreViewsOnYoutubeShorts,
  tiktokCaptionTips,
  youtubeShortsAlgorithm,
  repurposeTiktokToReelsAndShorts,
  batchFilmShortVideos,
];
