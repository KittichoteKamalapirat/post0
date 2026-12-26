import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';

// 1200×630 share image (Open Graph and X cards) in the site's style. Used by
// /og.png (site default) and /og/<slug>.png (one per blog post).
export const POST0_SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

// The mark from public/logo.svg, inlined because ImageResponse can't load
// files from public/.
const POST0_LOGO_PATHS = [
  'M815.736 477.713C809.551 487.861 802.709 497.069 795.253 505.853C792.86 508.672 791.127 509.219 787.904 506.761C761.619 486.713 731.335 476.1 699.27 469.952C674.348 465.174 649.142 463.31 623.797 463.977C591.977 464.815 560.497 468.684 529.377 475.449C463.198 489.834 401.216 514.627 343.796 550.578C288.811 585.004 241.391 627.585 204.559 681.352C201.836 685.328 199.252 686.289 194.641 684.932C165.492 676.359 141.925 660.449 126.566 633.694C115.564 614.528 112.382 593.725 114.724 571.993C119.92 523.773 143.666 484.321 174.227 448.388C214.458 401.085 263.641 364.851 317.4 334.453C355.361 312.989 395.145 295.657 436.527 281.964C472.286 270.131 508.824 261.53 546.137 256.451C572.396 252.877 598.833 251.144 625.331 252.415C674.04 254.752 721.11 264.014 764.36 287.785C789.589 301.651 811.131 319.726 825.684 345.064C836.784 364.388 840.738 385.254 839.092 407.472C837.217 432.799 828.612 455.736 815.736 477.713Z',
  'M850.722 556.241C864.359 561.872 877.159 568.208 888.578 577.1C911.324 594.812 916.487 618.257 902.438 643.389C888.685 667.989 868.418 686.377 844.754 701.111C814.471 719.967 781.172 730.466 746.115 736.011C721.87 739.846 697.494 741.469 672.992 740.61C632.118 739.177 592.024 732.366 552.39 722.521C532.555 717.595 512.667 712.821 492.365 710.225C469.843 707.344 447.3 707.368 424.648 709.39C368.223 714.426 316.393 734.593 265.122 756.812C255.344 761.049 245.49 765.115 235.615 769.124C231.295 770.877 226.077 773.137 222.554 769.262C219.132 765.498 222.9 761.065 224.797 757.386C251.207 706.151 290.141 666.011 336.572 632.828C404.473 584.302 480.379 554.516 561.864 538.218C591.894 532.211 622.199 528.577 652.828 527.051C683.192 525.538 713.366 526.617 743.53 530.131C780.224 534.406 815.91 542.684 850.722 556.241Z',
];

const chips = ['Photos and videos', 'Scheduling', 'Channel analytics'];

// The photo panel on the right of a share image.
const PHOTO_WIDTH = 520;

// A site photo (post0-art.ts) as a JPEG data URL sized for the photo panel.
// ImageResponse can't draw WebP, so it is converted here. Returns undefined
// when the file is missing, and the share image is drawn without a photo.
export const post0SharePhoto = async (src: string) => {
  try {
    const file = await readFile(path.join(process.cwd(), 'public', src));
    const jpeg = await sharp(file)
      .resize(PHOTO_WIDTH * 2, POST0_SHARE_IMAGE_SIZE.height * 2, {
        fit: 'cover',
        // The og/ photos keep their subject on the right; others centre it.
        position: src.includes('/art/og/') ? 'right' : 'centre',
      })
      .jpeg({ quality: 82 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  } catch {
    return undefined;
  }
};

export const post0ShareImageResponse = ({
  headline,
  subline,
  photo,
}: {
  headline: string;
  subline: string;
  // JPEG data URL from post0SharePhoto, drawn on the right.
  photo?: string;
}) => {
  const headlineSize = photo
    ? headline.length > 60
      ? 46
      : headline.length > 35
      ? 54
      : 62
    : headline.length > 70
    ? 56
    : headline.length > 45
    ? 66
    : 76;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex' }}>
        <div
          style={{
            flex: 1,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: photo ? '64px 56px 64px 72px' : '72px 80px',
            background:
              'linear-gradient(110deg, #fff7ed 0%, #fbfaf7 45%, #ecfeff 100%)',
            color: '#151515',
            fontFamily: 'sans-serif',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <svg width={80} height={80} viewBox="0 0 1024 1024">
              {POST0_LOGO_PATHS.map((d) => (
                <path key={d} d={d} fill="#151515" />
              ))}
            </svg>
            <div style={{ fontSize: 40, fontWeight: 700 }}>
              {POST0_SITE.name}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
            <div
              style={{
                fontSize: headlineSize,
                fontWeight: 700,
                lineHeight: 1.05,
                maxWidth: photo ? 640 : 980,
              }}
            >
              {headline}
            </div>
            <div
              style={{
                fontSize: photo ? 28 : 32,
                color: '#625f58',
                maxWidth: photo ? 640 : 900,
              }}
            >
              {subline}
            </div>
          </div>

          <div style={{ display: 'flex', gap: photo ? 12 : 16 }}>
            {(photo ? chips.slice(0, 2) : chips).map((chip) => (
              <div
                key={chip}
                style={{
                  display: 'flex',
                  padding: '12px 24px',
                  borderRadius: 999,
                  border: '2px solid #ded8ce',
                  background: '#ffffff',
                  fontSize: photo ? 22 : 26,
                  color: '#3f3b35',
                }}
              >
                {chip}
              </div>
            ))}
          </div>
        </div>
        {photo && (
          <img
            src={photo}
            alt=""
            width={PHOTO_WIDTH}
            height={POST0_SHARE_IMAGE_SIZE.height}
            style={{ objectFit: 'cover' }}
          />
        )}
      </div>
    ),
    POST0_SHARE_IMAGE_SIZE
  );
};
