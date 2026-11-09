import { post0McpMetadataRoute } from '@gitroom/frontend/lib/post0-chatgpt-oauth-metadata';

export const dynamic = 'force-dynamic';

const route = post0McpMetadataRoute('dynamic', 'authorizationServer');

export const GET = route.GET;
export const OPTIONS = route.OPTIONS;
