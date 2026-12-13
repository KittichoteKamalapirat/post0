import type { MediaFit } from '@post0/frontend/components/new-launch/providers/high.order.provider';

const NINE_SIXTEEN = 9 / 16;
// iPhone and most Android screen recordings are about 19.5:9 to 20:9
// (0.45-0.46 wide per unit of height). Full-screen feeds show them full
// screen, trimming a sliver at most, so they count as vertical.
const TALLEST_FULL_SCREEN = 0.44;

// How a full-screen vertical feed (TikTok, Reels, Shorts, Stories) shows a
// video or photo of this size. Only real letterboxing is a warning.
export const verticalFeedFit = (
  media: { width: number; height: number; video: boolean },
  platform: string
): MediaFit => {
  const ratio = media.width / media.height;
  const noun = media.video ? 'video' : 'photo';

  if (Math.abs(ratio - NINE_SIXTEEN) < 0.02) {
    return { status: 'fits', message: 'Fills the screen.' };
  }
  if (ratio < NINE_SIXTEEN && ratio >= TALLEST_FULL_SCREEN) {
    return {
      status: 'fits',
      message:
        'Vertical and taller than 9:16. Fills the screen, with at most a sliver trimmed on some phones.',
    };
  }
  if (ratio < TALLEST_FULL_SCREEN) {
    return {
      status: 'cropped',
      frame: NINE_SIXTEEN,
      message: `Much taller than 9:16, so ${platform} may cut off the top and bottom of the ${noun}.`,
    };
  }
  if (ratio < 1) {
    return {
      status: 'bars',
      frame: NINE_SIXTEEN,
      message: `Vertical but wider than 9:16, so ${platform} adds bars above and below the ${noun}.`,
    };
  }
  return {
    status: 'bars',
    frame: NINE_SIXTEEN,
    message: `Not vertical, so ${platform} adds black bars around the ${noun}.`,
  };
};
