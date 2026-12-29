// The only workspaces SEO is open to, undefined when it is open to all of them.
// Only a variable that is not defined at all means all of them: one that is set
// and names no id, such as "" or ",", holds SEO to nobody. Quotes come through
// from the files and dashboards that keep them. On its own so the site's pages
// can read it too
export const seoOrgs = () =>
  process.env.POST0_SEO_ORGS?.split(',')
    .map((id) =>
      id
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim()
    )
    .filter(Boolean);

// whether a page that knows no workspace may speak of SEO as anyone's to use
export const seoOpenToAll = () =>
  process.env.POST0_SEO_ENABLED === 'true' && !seoOrgs();
