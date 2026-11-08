export type LinkedInDestination = 'profile' | 'page';

export const linkedinOAuthCredentials = (destination: LinkedInDestination) => {
  const prefix =
    destination === 'profile' ? 'LINKEDIN_PROFILE' : 'LINKEDIN_PAGE';
  const clientId = process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];

  if (!clientId || !clientSecret) {
    throw new Error(`${prefix}_CLIENT_ID and ${prefix}_CLIENT_SECRET are required`);
  }

  return { clientId, clientSecret };
};
