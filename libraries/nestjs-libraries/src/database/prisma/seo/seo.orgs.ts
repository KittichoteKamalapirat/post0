// The only workspaces SEO is open to, undefined when it is open to all of them.
// On its own so the site's pages can read it too
export const seoOrgs = () => {
  const ids = (process.env.POST0_SEO_ORGS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return ids.length ? ids : undefined;
};

// whether a page that knows no workspace may speak of SEO as anyone's to use
export const seoOpenToAll = () =>
  process.env.POST0_SEO_ENABLED === 'true' && !seoOrgs();
