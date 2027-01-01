import {
  emailLayout,
  emailMilestone,
  emailPostCard,
  emailWeeklyResult,
} from './email.templates';

describe('email templates', () => {
  const card = (caption: string) =>
    emailPostCard({
      status: 'success',
      statusLabel: 'Published',
      platformName: 'TikTok',
      channelName: '<b>chef</b>',
      time: 'Dec 22, 9:54 PM GMT+7',
      caption,
      buttonLabel: 'View on TikTok',
      buttonUrl: 'https://www.tiktok.com/@chef/video/1?a=1&b=2',
    });

  it('escapes what users wrote, so a caption or channel name cannot inject HTML', () => {
    const html = card('<script>alert(1)</script> & more');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; more');
    expect(html).toContain('&lt;b&gt;chef&lt;/b&gt;');
    expect(html).toContain('href="https://www.tiktok.com/@chef/video/1?a=1&amp;b=2"');
  });

  it('shortens long captions to the start of the post', () => {
    const html = card('word '.repeat(100));
    expect(html).toContain('…');
    expect(html).not.toContain('word '.repeat(40));
  });

  it('adds the Open in Post0 link under the platform button when given', () => {
    const html = emailPostCard({
      status: 'success',
      statusLabel: 'Published',
      platformName: 'TikTok',
      channelName: 'chef',
      time: 'now',
      caption: '',
      buttonLabel: 'View on TikTok',
      buttonUrl: 'https://www.tiktok.com',
      secondaryLabel: 'Open in Post0',
      secondaryUrl: 'https://post0.ai/launches',
    });
    expect(html).toContain('href="https://post0.ai/launches"');
    expect(card('x')).not.toContain('Open in Post0');
  });

  it('puts the logo and the email preferences link around the body', () => {
    process.env.FRONTEND_URL = 'https://post0.ai';
    const html = emailLayout({ title: 'Hello', body: '<p>Body</p>' });
    expect(html).toContain('https://post0.ai/post0/email-logo.png');
    // the email switches are on My profile, /settings has none
    expect(html).toContain('https://post0.ai/profile');
    expect(html).toContain('<p>Body</p>');
  });

  describe('a post that passed a mark', () => {
    const milestone = (post: object = {}) =>
      emailMilestone({
        mark: 1000,
        views: 1240,
        usual: 410,
        video: true,
        platformName: 'TikTok',
        platformIcon: 'https://post0.ai/icons/platforms/tiktok.png',
        channelName: '<b>chef</b>',
        caption: '<script>alert(1)</script>',
        postUrl: 'https://www.tiktok.com/@chef/video/1?a=1&b=2',
        ...post,
      });

    it('shows the views next to the usual, and escapes what users wrote', () => {
      const { subject, html } = milestone();
      expect(subject).toBe('Your video just hit 1,000 views, your best yet!');
      expect(html).toContain('1,240 views');
      expect(html).toContain('410 views');
      expect(html).toContain('/launches?newPost=true');
      expect(html).toContain('video/1?a=1&amp;b=2');
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<b>');
    });

    it('claims no more than what was compared', () => {
      const { subject, html } = milestone({ bestOf: 100, video: false });
      expect(subject).toBe(
        'Your post just hit 1,000 views, your best in 100 posts!'
      );
      expect(html).toContain('More than any of your last 100 posts on TikTok.');
    });
  });

  describe('the weekly result', () => {
    const weekly = (post: object = {}) =>
      emailWeeklyResult({
        posts: 4,
        total: 1240,
        views: 900,
        usual: 300,
        video: true,
        platformName: 'TikTok',
        platformIcon: 'https://post0.ai/icons/platforms/tiktok.png',
        channelName: '<b>chef</b>',
        caption: '<script>alert(1)</script>',
        postUrl: 'https://www.tiktok.com/@chef/video/1?a=1&b=2',
        ...post,
      });

    it('says what the week got, and escapes what users wrote', () => {
      const { subject, html } = weekly();
      expect(subject).toBe('Your week: 1,240 views from 4 posts');
      expect(html).toContain('This video got 3 times your usual views');
      expect(html).toContain('900 views');
      expect(html).toContain('300 views');
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<b>');
      expect(weekly({ posts: 1, total: 1 }).subject).toBe(
        'Your week: 1 view from 1 post'
      );
    });

    it.each([
      [450, 300, 'A steady week. This video got 1.5 times your usual views'],
      [300, 300, 'about your usual views'],
      [100, 300, 'no post reached your usual views yet'],
      [0, undefined, 'After 5 older posts'],
    ])('%s views with a usual of %s', (views, usual, text) => {
      const { html } = weekly({ views, usual });
      expect(html).toContain(text);
      expect(html.includes('Your usual')).toBe(usual !== undefined);
      expect(html).not.toMatch(/NaN|Infinity|undefined/);
    });
  });
});
