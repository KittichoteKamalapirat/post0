export const PINTEREST_OAUTH_CHANNEL = 'post0:pinterest-oauth';
export const PINTEREST_OAUTH_TAB_KEY = 'post0:pinterest-oauth-tab';

export type PinterestOAuthMessage = {
  type: 'connected';
  state: string;
};
