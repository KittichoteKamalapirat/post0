import { post0McpMetadataRoute } from '@post0/frontend/lib/post0-chatgpt-oauth-metadata';

export const dynamic = 'force-dynamic';

const route = post0McpMetadataRoute('launchpad', 'authorizationServer');

export const GET = route.GET;
export const OPTIONS = route.OPTIONS;
