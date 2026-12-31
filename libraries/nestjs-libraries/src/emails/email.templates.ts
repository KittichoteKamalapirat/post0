// Shared building blocks for every email Post0 sends. Email clients ignore
// <style>, flexbox and SVG, so everything is a table with inline styles and
// every image is a PNG on the public site (under a path the proxy lets
// signed-out visitors load, like /post0/ and /icons/).

const colors = {
  ink: '#242b2e',
  muted: '#6b6f70',
  canvas: '#fbf9f5',
  line: '#e4e1d9',
  fill: '#f2efe9',
  green: '#006045',
  greenFill: '#e3f5ec',
  red: '#b4232c',
  redFill: '#fbe9ea',
  amber: '#8a5a12',
  amberFill: '#fbf1df',
};

const font =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export type EmailStatus = 'success' | 'fail' | 'info';

export const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const siteUrl = () => (process.env.FRONTEND_URL || 'https://post0.ai').replace(/\/$/, '');

export const emailButton = (label: string, href: string) => `
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:24px auto 8px">
  <tr>
    <td align="center" style="border-radius:999px;background:${colors.ink}">
      <a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;min-width:200px;padding:13px 28px;font-family:${font};font-size:15px;font-weight:600;color:#ffffff;text-align:center;text-decoration:none;border-radius:999px">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`;

export const emailParagraph = (html: string) =>
  `<p style="margin:0 0 14px;font-family:${font};font-size:15px;line-height:1.55;color:${colors.ink}">${html}</p>`;

export const emailLink = (label: string, href: string) =>
  `<a href="${escapeHtml(href)}" target="_blank" style="color:${colors.ink};text-decoration:underline">${escapeHtml(label)}</a>`;

// Words for the reader to copy, with the line breaks they are written with
export const emailQuote = (text: string) =>
  `<div style="margin:0 0 14px;padding:14px 16px;border-radius:12px;background:${colors.fill};font-family:${font};font-size:15px;line-height:1.55;color:${colors.ink};text-align:left;word-break:break-word">${escapeHtml(text).replace(/\n/g, '<br />')}</div>`;

const statusPill = (status: EmailStatus, label: string) => {
  const [color, background] =
    status === 'success'
      ? [colors.green, colors.greenFill]
      : status === 'fail'
      ? [colors.red, colors.redFill]
      : [colors.amber, colors.amberFill];
  return `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${background};color:${color};font-family:${font};font-size:12px;font-weight:600">${escapeHtml(label)}</span>`;
};

// One post, shown the way it looks on the platform: status, time, a large
// thumbnail, the channel and the start of the caption, so the email says which
// post this is without opening the app
export const emailPostCard = (post: {
  status: EmailStatus;
  statusLabel: string;
  platformName: string;
  platformIcon?: string;
  channelName: string;
  time: string;
  caption: string;
  thumbnail?: string;
  note?: string;
  buttonLabel: string;
  buttonUrl: string;
  secondaryLabel?: string;
  secondaryUrl?: string;
}) => {
  const caption = post.caption.length > 160 ? `${post.caption.slice(0, 157).trim()}…` : post.caption;
  const thumbnail = post.thumbnail
    ? `<img src="${escapeHtml(post.thumbnail)}" width="280" height="350" alt="" style="display:block;margin:0 auto;width:280px;height:350px;object-fit:cover;border-radius:16px;background:${colors.fill};border:0" />`
    : '';
  const icon = post.platformIcon
    ? `<img src="${escapeHtml(post.platformIcon)}" width="20" height="20" alt="${escapeHtml(post.platformName)}" style="vertical-align:-5px;border-radius:5px;margin-right:6px;border:0" />`
    : '';
  const noteColors =
    post.status === 'fail'
      ? [colors.red, colors.redFill]
      : post.status === 'info'
      ? [colors.amber, colors.amberFill]
      : [colors.ink, colors.fill];

  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:${font}">
  <tr>
    <td align="center" style="padding:0 0 22px;font-size:14px;color:${colors.muted}">${statusPill(post.status, post.statusLabel)}&nbsp; ${escapeHtml(post.time)}</td>
  </tr>
  ${thumbnail ? `<tr><td align="center" style="padding:0 0 14px">${thumbnail}</td></tr>` : ''}
  <tr>
    <td align="center" style="padding:0 0 12px;font-size:14px;font-weight:600;color:${colors.ink}">${icon}${escapeHtml(post.channelName)} <span style="font-weight:400;color:${colors.muted}">on ${escapeHtml(post.platformName)}</span></td>
  </tr>
  ${caption ? `<tr><td align="center" style="padding:0 8px 4px;font-size:15px;line-height:1.55;color:${colors.ink}">${escapeHtml(caption)}</td></tr>` : ''}
  ${post.note ? `<tr><td style="padding:16px 0 0"><div style="padding:12px 14px;border-radius:12px;background:${noteColors[1]};font-size:14px;line-height:1.5;color:${noteColors[0]}">${escapeHtml(post.note)}</div></td></tr>` : ''}
  <tr>
    <td align="center">${emailButton(post.buttonLabel, post.buttonUrl)}</td>
  </tr>
  ${post.secondaryLabel && post.secondaryUrl ? `<tr><td align="center" style="padding:4px 0 0;font-size:13px"><a href="${escapeHtml(post.secondaryUrl)}" target="_blank" style="color:${colors.muted};text-decoration:underline">${escapeHtml(post.secondaryLabel)}</a></td></tr>` : ''}
</table>`;
};

// The page around every email: logo, a white card with the title and body,
// and a footer that says why the email was sent
export const emailLayout = ({
  title,
  body,
  preheader,
}: {
  title: string;
  body: string;
  preheader?: string;
}) => {
  const site = siteUrl();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light" />
<meta name="supported-color-schemes" content="light" />
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${colors.canvas}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader || title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${colors.canvas}">
  <tr>
    <td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
        <tr>
          <td align="center" style="padding:0 4px 20px">
            <a href="${site}" target="_blank" style="text-decoration:none">
              <img src="${site}/post0/email-logo.png" width="32" height="32" alt="Post0" style="display:inline-block;vertical-align:middle;border:0" />
              <span style="vertical-align:middle;margin-left:8px;font-family:${font};font-size:18px;font-weight:700;color:${colors.ink}">Post0</span>
            </a>
          </td>
        </tr>
        <tr>
          <td align="center" style="background:#ffffff;border:1px solid ${colors.line};border-radius:22px;padding:36px 28px;text-align:center">
            <h1 style="margin:0 0 14px;font-family:${font};font-size:24px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:${colors.ink}">${escapeHtml(title)}</h1>
            <div style="font-family:${font};font-size:15px;line-height:1.6;color:${colors.ink}">${body}</div>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:20px 4px 0;font-family:${font};font-size:12px;line-height:1.6;color:${colors.muted}">
            Sent by <a href="${site}" target="_blank" style="color:${colors.muted}">Post0</a>, the social media scheduler.<br />
            <a href="${site}/profile" target="_blank" style="color:${colors.muted}">Email preferences</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
};
