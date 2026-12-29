// Site audits read many pages of many websites, so they have their own Worker
// with a low limit instead of sharing the one that publishes posts. The others
// wait on the Temporal server
export const seoAuditQueue = 'seo-audit';
