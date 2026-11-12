export const post0CallbackUrl = (
  identifier:
    | 'facebook'
    | 'threads'
    | 'linkedin'
    | 'linkedin-page'
    | 'pinterest',
  requireHttps = false
): string => {
  const frontendUrl = process.env.FRONTEND_URL;
  if (!frontendUrl) {
    throw new Error('FRONTEND_URL is required for social OAuth');
  }

  const baseUrl = frontendUrl.replace(/\/+$/, '');
  const callback = `${baseUrl}/integrations/social/${identifier}`;
  return requireHttps && !baseUrl.startsWith('https://')
    ? `https://redirectmeto.com/${callback}`
    : callback;
};
