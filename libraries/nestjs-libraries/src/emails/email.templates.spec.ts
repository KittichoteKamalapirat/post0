import { emailLayout, emailPostCard } from './email.templates';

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
});
