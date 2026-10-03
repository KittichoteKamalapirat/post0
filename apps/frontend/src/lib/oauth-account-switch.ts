export const getLogoutLoginUrl = (requestUrl: URL) => {
  if (requestUrl.pathname !== '/auth/logout') {
    return null;
  }

  const loginUrl = new URL('/auth/login', requestUrl.origin);
  const returnUrl = requestUrl.searchParams.get('returnUrl');

  if (!returnUrl) {
    return loginUrl;
  }

  try {
    const parsedReturnUrl = new URL(returnUrl);
    if (
      parsedReturnUrl.origin !== requestUrl.origin ||
      parsedReturnUrl.pathname !== '/oauth/authorize'
    ) {
      return loginUrl;
    }

    loginUrl.searchParams.set('returnUrl', returnUrl);
    if (requestUrl.searchParams.get('switchAccount') === '1') {
      loginUrl.searchParams.set('switchAccount', '1');
    }
  } catch {
    return loginUrl;
  }

  return loginUrl;
};
