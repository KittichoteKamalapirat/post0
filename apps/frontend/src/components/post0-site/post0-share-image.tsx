import { ImageResponse } from 'next/og';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';

// 1200×630 share image (Open Graph and X cards) in the site's style. Used by
// /og.png (site default) and /og/<slug>.png (one per blog post).
export const POST0_SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

const chips = ['Photos and videos', 'Scheduling', 'Channel analytics'];

export const post0ShareImageResponse = ({
  headline,
  subline,
}: {
  headline: string;
  subline: string;
}) => {
  const headlineSize = headline.length > 70 ? 56 : headline.length > 45 ? 66 : 76;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background:
            'linear-gradient(110deg, #fff7ed 0%, #fbfaf7 45%, #ecfeff 100%)',
          color: '#151515',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 14,
              background: '#151515',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 34,
              fontWeight: 700,
            }}
          >
            P0
          </div>
          <div style={{ fontSize: 40, fontWeight: 700 }}>{POST0_SITE.name}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div
            style={{
              fontSize: headlineSize,
              fontWeight: 700,
              lineHeight: 1.05,
              maxWidth: 980,
            }}
          >
            {headline}
          </div>
          <div style={{ fontSize: 32, color: '#625f58', maxWidth: 900 }}>
            {subline}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 16 }}>
          {chips.map((chip) => (
            <div
              key={chip}
              style={{
                display: 'flex',
                padding: '12px 24px',
                borderRadius: 999,
                border: '2px solid #ded8ce',
                background: '#ffffff',
                fontSize: 26,
                color: '#3f3b35',
              }}
            >
              {chip}
            </div>
          ))}
        </div>
      </div>
    ),
    POST0_SHARE_IMAGE_SIZE
  );
};
