import { CUSTOMER_BRAND_DOMAIN } from '@post0/helpers/configuration/brand.config';
import type { JoinedLeague } from '@post0/frontend/components/league/league.types';

// A portrait picture, the size Instagram and TikTok show whole in a feed
const WIDTH = 1080;
const HEIGHT = 1350;
const INK = '#242b2e';
const MUTED = '#6b6f70';
const CANVAS = '#fbf9f5';
const LINE = '#e4e1d9';
const ACCENT = '#d1333d';
const FONT = 'Inter, system-ui, sans-serif';

// The member posts this picture themselves, wherever they like. Post0 puts
// nothing on the videos it posts for them.
export const drawLeagueCard = async (
  league: JoinedLeague,
  words: {
    title: string;
    tier: string;
    rank: string;
    streak: string;
    week: string;
  }
) => {
  // the page's font has to be there before it is drawn
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const pen = canvas.getContext('2d');
  if (!pen) {
    return null;
  }
  const text = (
    value: string,
    y: number,
    size: number,
    color: string,
    weight = 700
  ) => {
    pen.font = `${weight} ${size}px ${FONT}`;
    pen.fillStyle = color;
    // a long name is made smaller until it fits
    let fitted = size;
    while (pen.measureText(value).width > WIDTH - 160 && fitted > 24) {
      fitted -= 4;
      pen.font = `${weight} ${fitted}px ${FONT}`;
    }
    pen.fillText(value, 80, y);
  };

  pen.fillStyle = CANVAS;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.textBaseline = 'alphabetic';
  text(words.title, 150, 44, MUTED, 600);
  text(words.tier, 330, 120, INK);
  text(league.name, 430, 64, INK, 600);

  pen.fillStyle = LINE;
  pen.fillRect(80, 500, WIDTH - 160, 3);
  text(String(league.streak.current), 760, 300, ACCENT);
  text(words.streak, 840, 56, INK, 600);
  text(words.rank, 930, 44, MUTED, 600);

  // the seven days of the week, filled where a post went out
  const size = 92;
  const gap = (WIDTH - 160 - size * 7) / 6;
  const mine = league.rows.find((row) => row.you)?.days || [];
  mine.forEach((posted, day) => {
    pen.beginPath();
    pen.arc(
      80 + size / 2 + day * (size + gap),
      1080,
      size / 2 - 4,
      0,
      Math.PI * 2
    );
    pen.fillStyle = posted ? INK : CANVAS;
    pen.fill();
    pen.lineWidth = 6;
    pen.strokeStyle = posted ? INK : LINE;
    pen.stroke();
  });
  text(words.week, 1200, 36, MUTED, 500);
  text(CUSTOMER_BRAND_DOMAIN, 1270, 40, INK);
  return new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
};
