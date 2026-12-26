// What a picture may be, checked again on the server from the file itself
export const AD_PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const AD_PICTURE_SIZE = 10 * 1024 * 1024;

// An ad gets up to this many points for each part, 100 for all five
export const AD_PART_POINTS = 20;
export const AD_PARTS = ['stop', 'clear', 'offer', 'trust', 'next'] as const;
export type AdPart = (typeof AD_PARTS)[number];

// The shapes most app ads that are one still picture take
export const AD_FORMATS = [
  'socialPost',
  'appMoment',
  'phoneHeadline',
  'beforeAfter',
  'usVsThem',
  'handwritten',
  'callout',
  'chat',
  'realObject',
  'quiz',
  'quote',
  'list',
  'billboard',
  'meme',
  'article',
  'other',
] as const;
export type AdFormat = (typeof AD_FORMATS)[number];
