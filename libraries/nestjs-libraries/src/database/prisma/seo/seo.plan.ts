// The rules of the plan on the SEO Overview, over what the workspace already
// has stored. Nothing here asks a provider or a model

// advice marked done stays out of the plan this long
export const PLAN_HIDDEN_WEEKS = 4;
// and how it went is shown this long
export const PLAN_SHOWN_WEEKS = 8;

// advice about one search Google shows the website for below page 1
export const pageTwoKey = (domain: string, market: string, keyword: string) =>
  `page_two:${domain}:${market}:${keyword}`;
