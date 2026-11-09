import { INestApplication } from '@nestjs/common';
import { Request, Response } from 'express';
import { MastraService } from '@gitroom/nestjs-libraries/chat/mastra.service';
import { LoadToolsService } from '@gitroom/nestjs-libraries/chat/load.tools.service';
import { MCPServer } from '@mastra/mcp';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import {
  OAuthService,
  selfHostedRelayEnabled,
} from '@gitroom/nestjs-libraries/database/prisma/oauth/oauth.service';
import { runWithContext } from './async.storage';
import { createOAuthMiddleware } from './oauth-middleware';
import { Post0ChatGptToolsService } from './post0-chatgpt-tools.service';
import { UPLOAD_WIDGET_URI, uploadWidgetHtml } from '@gitroom/nestjs-libraries/chat/ui/upload.widget';
import { CLIPPING_WIDGET_URI, clippingWidgetHtml } from '@gitroom/nestjs-libraries/chat/ui/clipping.widget';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import { McpRelayService } from '@gitroom/nestjs-libraries/chat/mcp.relay.service';
const fixAcceptHeader = (req: Request) => {
  const value = 'application/json, text/event-stream';
  req.headers.accept = value;
  const idx = req.rawHeaders.findIndex((h) => h.toLowerCase() === 'accept');
  if (idx !== -1) {
    req.rawHeaders[idx + 1] = value;
  } else {
    req.rawHeaders.push('Accept', value);
  }
};

// 2026-07-28 clients hold a subscriptions/listen stream open for the whole
// session, and the tool list never changes - the stream ends once the
// subscription had time to be acknowledged
const endListenStream = (req: Request, res: Response) => {
  if (req.headers['mcp-method'] !== 'subscriptions/listen') {
    return;
  }

  const timer = setTimeout(() => res.end(), 10000);
  res.on('close', () => clearTimeout(timer));
};

const openAiOAuthClientId = process.env.OPENAI_OAUTH_CLIENT_ID?.trim();
const enableOidcEmailClaims = Boolean(openAiOAuthClientId);
// The static app HubSpot agents connect with, see OAuthService
const hubspotOAuthClientId = process.env.HUBSPOT_OAUTH_CLIENT_ID?.trim();
const oauthScopes = [
  ...(enableOidcEmailClaims ? ['openid', 'email'] : []),
  'mcp:read',
  'mcp:write',
];

export const startMcp = async (app: INestApplication) => {
  const mastraService = app.get(MastraService, { strict: false });
  const organizationService = app.get(OrganizationService, { strict: false });
  const oauthService = app.get(OAuthService, { strict: false });
  // Post0 serves the backend under a path (https://post0.ai/api), so public
  // URLs keep that path instead of resolving against the origin
  const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL!;
  const backendPathUrl = (path: string) =>
    new URL(
      path.replace(/^\//, ''),
      `${backendBase.replace(/\/$/, '')}/`
    ).toString();
  const chatGptTools = app.get(Post0ChatGptToolsService, { strict: false });
  const loadToolsService = app.get(LoadToolsService, { strict: false });
  const mcpRelayService = app.get(McpRelayService, { strict: false });

  const resolveAuth = async (token: string) => {
    if (token.startsWith('pos_')) {
      const authorization = await oauthService.getOrgByOAuthToken(token);
      if (!authorization) return null;
      return authorization.organization;
    }
    return organizationService.getOrgByApiKey(token);
  };

  // psh_ tokens: a self-hosted Postiz this server relays to (McpRelayService)
  const resolveSelfHosted = (token: string) =>
    oauthService.getSelfHostedByAccessToken(token);

  const mastra = await mastraService.mastra();
  const agent = mastra.getAgent('postiz');
  const agentTools = await agent.listTools();
  const tools = {
    ...agentTools,
    // tools that only make sense inside an MCP host (ui:// widgets)
    ...(await loadToolsService.loadTools(true)),
  };

  // The Claude connector directory does not accept AI media generation tools,
  // so the directory-facing endpoint hides them. Direct connections
  // (/mcp, /mcp/:id, /sse/:id) and the ChatGPT app keep the full toolset.
  const claudeHiddenTools = [
    'generateImageTool',
    'generateVideoTool',
    'videoStatusTool',
    'generateVideoOptions',
    'videoFunctionTool',
    // clipping renders new videos (AI picked cuts, burned-in captions)
    'clippingTool',
    'clippingStatusTool',
    'clippingWidgetTicketTool',
  ];
  const withoutClaudeHidden = <T extends Record<string, unknown>>(source: T) =>
    Object.fromEntries(
      Object.entries(source).filter(([name]) => !claudeHiddenTools.includes(name))
    ) as T;
  const claudeTools = withoutClaudeHidden(tools);

  const backendUrl = process.env.NEXT_PUBLIC_OVERRIDE_BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL;
  // this runs before the backend listens: a bucket url that doesn't parse only
  // costs the widget its thumbnails, never the boot
  let storageOrigin: string | undefined;
  try {
    storageOrigin = new URL(UploadFactory.createStorage().publicUrl!('')).origin;
  } catch (err) {}

  // MCP Apps widgets (ui:// resources). They run in the host's sandboxed iframe,
  // which can only reach the domains listed in the csp
  const appResources = {
    [UPLOAD_WIDGET_URI]: {
      name: 'Upload Media',
      description: 'Upload an image or video from the device to the media library',
      html: uploadWidgetHtml(backendUrl!),
      meta: {
        csp: { connectDomains: [new URL(backendUrl!).origin] },
        // the "Copy link" button of the uploaded media
        permissions: { clipboardWrite: {} },
        prefersBorder: true,
      },
    },
    ...(UploadFactory.clippingEnabled()
      ? {
          [CLIPPING_WIDGET_URI]: {
            name: 'Video Clipping',
            description: 'Progress of a video clipping and the clips it made',
            html: clippingWidgetHtml(backendUrl!),
            meta: {
              csp: {
                connectDomains: [new URL(backendUrl!).origin],
                // the thumbnails of the clips live wherever the storage serves files
                ...(storageOrigin ? { resourceDomains: [storageOrigin] } : {}),
              },
              // the "Copy link" button of a clip
              permissions: { clipboardWrite: {} },
              prefersBorder: true,
            },
          },
        }
      : {}),
  };

  const serverConfig = {
    name: 'Post0 MCP',
    version: '1.0.0',
    tools,
    agents: { postiz: agent },
    appResources,
  };

  const server = new MCPServer({ ...serverConfig, protocolVersion: '2026-07-28' });

  // Post0: /mcp-oauth-chatgpt serves the curated ChatGPT app toolset
  // (Post0ChatGptToolsService) and only accepts tokens issued for that
  // resource with both mcp scopes. It is registered before upstream's OAuth
  // resources, which leave that path out
  const chatGptPath = '/mcp-oauth-chatgpt';
  const chatGptResource = backendPathUrl(chatGptPath);
  const chatGptResourcePath = new URL(chatGptResource).pathname;
  const chatGptProtectedResourceMetadata = new URL(
    `/.well-known/oauth-protected-resource${chatGptResourcePath}`,
    chatGptResource
  ).toString();
  const resolveChatGptAuth = async (token: string) => {
    if (!token.startsWith('pos_')) return null;
    const authorization = await oauthService.getOrgByOAuthToken(token);
    if (!authorization || authorization.resource !== chatGptResource)
      return null;
    const scopes = new Set(
      (authorization.scope || '').split(/\s+/).filter(Boolean)
    );
    if (!scopes.has('mcp:read') || !scopes.has('mcp:write')) return null;
    return authorization.organization;
  };
  const chatGptServer = new MCPServer({
    name: 'Post0',
    version: '1.0.0',
    protocolVersion: '2026-07-28',
    tools: chatGptTools.tools(),
  });
  const chatGptOAuthMiddleware = createOAuthMiddleware({
    oauth: {
      resource: chatGptResource,
      authorizationServers: [chatGptResource],
      scopesSupported: ['mcp:read', 'mcp:write'],
      validateToken: async (token: string) => {
        const org = await resolveChatGptAuth(token);
        return org
          ? { valid: true, subject: token }
          : {
              valid: false,
              error: 'invalid_token',
              errorDescription: 'Invalid Post0 OAuth token',
            };
      },
    },
    mcpPath: chatGptResourcePath,
    resourceMetadataUrl: chatGptProtectedResourceMetadata,
  });

  app.use(
    '/.well-known/oauth-protected-resource/mcp-oauth-chatgpt',
    async (req: Request, res: Response) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      res.json({
        resource: chatGptResource,
        authorization_servers: [chatGptResource],
        scopes_supported: ['mcp:read', 'mcp:write'],
      });
    }
  );

  app.use(
    '/.well-known/oauth-authorization-server/mcp-oauth-chatgpt',
    async (req: Request, res: Response) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      res.json({
        issuer: chatGptResource,
        authorization_endpoint: `${process.env.FRONTEND_URL}/oauth/authorize`,
        token_endpoint: new URL(
          'oauth/token',
          `${(
            process.env.NEXT_PUBLIC_OVERRIDE_BACKEND_URL || backendBase
          ).replace(/\/$/, '')}/`
        ).toString(),
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'],
        token_endpoint_auth_methods_supported: [
          'client_secret_basic',
          'client_secret_post',
        ],
        code_challenge_methods_supported: ['S256'],
        scopes_supported: ['mcp:read', 'mcp:write'],
      });
    }
  );

  app.use(
    chatGptPath,
    async (req: Request, res: Response, next: () => void) => {
      if (req.path !== '/' && req.path !== '') return next();
      const result = await chatGptOAuthMiddleware(
        req,
        res,
        new URL(chatGptResource)
      );
      if (!result.proceed) return;
      const token = result.tokenValidation?.subject;
      const auth = token ? await resolveChatGptAuth(token) : null;
      if (!auth || !token)
        return res.status(401).json({ error: 'invalid_token' });
      endListenStream(req, res);
      fixAcceptHeader(req);
      await runWithContext({ requestId: token, auth }, async () => {
        await chatGptServer.startHTTP({
          url: new URL(chatGptResource),
          httpPath: chatGptResourcePath,
          options: {
            serverless: true,
          },
          req,
          res,
        });
      });
    }
  );

  // The directory-facing servers don't register the agent - it would be
  // exposed as an annotation-less catch-all ask_postiz tool, which the
  // ChatGPT and Claude directory reviews reject
  const oauthServer = new MCPServer({
    name: 'Post0 MCP',
    version: '1.0.0',
    protocolVersion: '2026-07-28',
    tools,
    appResources,
  });

  // a widget of a hidden tool is hidden with it
  const { [CLIPPING_WIDGET_URI]: hiddenWidget, ...claudeAppResources } = appResources as Record<string, (typeof appResources)[typeof UPLOAD_WIDGET_URI]>;

  const claudeOauthServer = new MCPServer({
    name: 'Post0 MCP',
    version: '1.0.0',
    protocolVersion: '2026-07-28',
    tools: claudeTools,
    appResources: claudeAppResources,
  });

  // Self-hosted connections, built from the agent tools so the ui:// widgets
  // (which upload to this server) are left out
  let selfHostedServer: MCPServer | undefined;
  let claudeSelfHostedServer: MCPServer | undefined;
  if (selfHostedRelayEnabled()) {
    const selfHostedTools = mcpRelayService.tools(agentTools);
    selfHostedServer = new MCPServer({
      name: 'Post0 MCP',
      version: '1.0.0',
      protocolVersion: '2026-07-28',
      tools: selfHostedTools,
    });
    claudeSelfHostedServer = new MCPServer({
      name: 'Post0 MCP',
      version: '1.0.0',
      protocolVersion: '2026-07-28',
      tools: withoutClaudeHidden(selfHostedTools),
    });
  }

  // Two RFC 8414 path-based issuers backed by the same endpoints and code.
  // /mcp-oauth-chatgpt is what the ChatGPT app submission points at: it does
  // not advertise a registration_endpoint, so the OpenAI builder defaults to
  // the pre-defined client credentials instead of DCR (a fresh path, because
  // OpenAI kept serving its cached copy of the old /mcp-oauth metadata).
  // /mcp-oauth-dynamic keeps DCR for Claude, Cursor and every other
  // self-registering client.
  // HubSpot agents follow the 2025-03-26 MCP authorization spec: they read the
  // metadata from the domain root of the MCP url (no path issuer), connect with
  // a pre-registered client instead of DCR and require the refresh_token
  // grant, so the root is answered only when that client is configured
  const authorizationServers: Record<string, { issuer: string; registration: boolean; refresh: boolean }> = {
    '/mcp-oauth-dynamic': {
      issuer: backendPathUrl('/mcp-oauth-dynamic'),
      registration: true,
      refresh: false,
    },
    ...(hubspotOAuthClientId
      ? {
          '/': {
            issuer: new URL(process.env.NEXT_PUBLIC_BACKEND_URL!).origin,
            registration: false,
            refresh: true,
          },
        }
      : {}),
  };

  const authorizationServerMetadata = (server: { issuer: string; registration: boolean; refresh: boolean }) => ({
    // RFC 8414: metadata served at /.well-known/oauth-authorization-server/<path>
    // belongs to the path-based issuer <backend>/<path>
    issuer: server.issuer,
    authorization_endpoint: `${process.env.FRONTEND_URL}/oauth/authorize`,
    token_endpoint: `${backendUrl}/oauth/token`,
    ...(server.registration && {
      registration_endpoint: `${backendUrl}/oauth/register`,
    }),
    ...(enableOidcEmailClaims && {
      userinfo_endpoint: `${backendUrl}/oauth/userinfo`,
    }),
    response_types_supported: ['code'],
    grant_types_supported: server.refresh
      ? ['authorization_code', 'refresh_token']
      : ['authorization_code'],
    token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post', 'none'],
    code_challenge_methods_supported: ['S256'],
    scopes_supported: oauthScopes,
  });

  // Every OAuth-protected MCP path is its own RFC 9728 protected resource
  // (the token endpoint ignores the RFC 8707 resource param, so the issuers
  // above cover all of them)
  const createResourceMiddleware = (mcpPath: string, authorizationServer: string) =>
    createOAuthMiddleware({
      oauth: {
        resource: backendPathUrl(mcpPath),
        authorizationServers: [authorizationServers[authorizationServer].issuer],
        scopesSupported: oauthScopes,
        validateToken: async (token: string) => {
          const org = token.startsWith('psh_')
            ? await resolveSelfHosted(token)
            : await resolveAuth(token);
          if (!org) {
            return { valid: false, error: 'invalid_token', errorDescription: 'Invalid API Key or OAuth token' };
          }
          return { valid: true, subject: token };
        },
      },
      mcpPath,
    });

  const oauthResources: Record<
    string,
    {
      middleware: ReturnType<typeof createOAuthMiddleware>;
      mcpServer: MCPServer;
      selfHostedServer?: MCPServer;
    }
  > = {
    // /mcp-oauth-chatgpt is Post0's own route, registered above
    // Former ChatGPT path, kept for connectors that were created against it
    '/mcp-oauth': { middleware: createResourceMiddleware('/mcp-oauth', '/mcp-oauth-dynamic'), mcpServer: oauthServer, selfHostedServer },
    // Claude connector directory submission
    '/mcp-oauth-claude': { middleware: createResourceMiddleware('/mcp-oauth-claude', '/mcp-oauth-dynamic'), mcpServer: claudeOauthServer, selfHostedServer: claudeSelfHostedServer },
    // Clients that register themselves through DCR (/oauth/register) - not
    // directory-reviewed, so they get the full toolset (media generation included)
    '/mcp-oauth-dynamic': { middleware: createResourceMiddleware('/mcp-oauth-dynamic', '/mcp-oauth-dynamic'), mcpServer: oauthServer, selfHostedServer },
  };

  if (process.env.OPENAI_APP_CHALLANGE) {
    app.use(
      '/.well-known/openai-apps-challenge',
      (req: Request, res: Response) => {
        res.setHeader('Content-Type', 'text/plain');
        res.send(process.env.OPENAI_APP_CHALLANGE);
      }
    );
  }

  // Muse connector verification: the challenge token is both the last path
  // segment and the value of the plain-text file
  const museChallenge = process.env.MUSE_CHALLENGE?.trim();
  if (museChallenge) {
    app.use('/.well-known/muse-challenge', (req: Request, res: Response, next: () => void) => {
      if (req.path !== `/${museChallenge}`) {
        next();
        return;
      }

      res.setHeader('Content-Type', 'text/plain');
      res.send(`muse-challenge=${museChallenge}`);
    });
  }

  app.use('/.well-known/oauth-protected-resource', async (req: Request, res: Response, next: () => void) => {
    // Only the paths in oauthResources are OAuth-protected.
    // Answering discovery on any other path (including the root, which clients
    // fall back to) makes them demand OAuth for /mcp/:id too
    const resource = oauthResources[req.path];
    if (!resource) {
      next();
      return;
    }

    const url = new URL('/.well-known/oauth-protected-resource', process.env.NEXT_PUBLIC_BACKEND_URL);
    await resource.middleware(req, res, url);
  });

  app.use('/.well-known/oauth-authorization-server', async (req: Request, res: Response, next: () => void) => {
    const server = authorizationServers[req.path];
    if (!server) {
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.writeHead(204);
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'max-age=3600');
    res.json(authorizationServerMetadata(server));
  });

  app.use('/.well-known/openid-configuration', async (req: Request, res: Response, next: () => void) => {
    const server = authorizationServers[req.path];
    // the root issuer is HubSpot's, which never gets email claims
    if (!server || !enableOidcEmailClaims || req.path === '/') {
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.writeHead(204);
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'max-age=3600');
    res.json({
      ...authorizationServerMetadata(server),
      subject_types_supported: ['public'],
      claims_supported: ['sub', 'email', 'email_verified'],
    });
  });

  app.use(Object.keys(oauthResources), async (req: Request, res: Response, next: () => void) => {
    // Skip if this is the /mcp/:id route
    if (req.path !== '/' && req.path !== '') {
      next();
      return;
    }

    // baseUrl is the mount path that matched, e.g. /mcp-oauth-claude
    const { middleware, mcpServer, selfHostedServer } = oauthResources[req.baseUrl];
    const url = new URL(req.baseUrl, process.env.NEXT_PUBLIC_BACKEND_URL);

    const result = await middleware(req, res, url);
    if (!result.proceed) return;

    const token = result.tokenValidation?.subject;
    // a self-hosted connection has no organization here
    const selfHosted = token!.startsWith('psh_');
    const relay = selfHosted ? await resolveSelfHosted(token!) : undefined;
    const auth = selfHosted ? undefined : await resolveAuth(token!);
    if (!auth && !(relay && selfHostedServer)) {
      res.status(401).json({ error: 'invalid_token', error_description: 'Could not resolve organization' });
      return;
    }

    endListenStream(req, res);
    fixAcceptHeader(req);
    await runWithContext({ requestId: token!, auth, relay: relay || undefined }, async () => {
      await (relay ? selfHostedServer! : mcpServer).startHTTP({
        url: url,
        httpPath: url.pathname,
        options: {
          serverless: true,
        },
        req,
        res,
      });
    });
  });

  app.use('/mcp', async (req: Request, res: Response, next: () => void) => {
    // Skip if this is the /mcp/:id route
    if (req.path !== '/' && req.path !== '') {
      next();
      return;
    }

    // @ts-ignore
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Expose-Headers', '*');

    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }

    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      res.status(401).send('Missing Authorization header');
      return;
    }

    // @ts-ignore
    req.auth = await resolveAuth(token);
    // @ts-ignore
    if (!req.auth) {
      res.status(401).send('Invalid API Key or OAuth token');
      return;
    }

    const url = new URL('/mcp', process.env.NEXT_PUBLIC_BACKEND_URL);

    endListenStream(req, res);
    fixAcceptHeader(req);
    // @ts-ignore
    await runWithContext({ requestId: token, auth: req.auth }, async () => {
      await server.startHTTP({
        url,
        httpPath: url.pathname,
        options: {
          serverless: true,
        },
        req,
        res,
      });
    });
  });

  app.use('/mcp/:id', async (req: Request, res: Response) => {
    // @ts-ignore
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Expose-Headers', '*');

    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }

    // @ts-ignore
    req.auth = await organizationService.getOrgByApiKey(req.params.id);
    // @ts-ignore
    if (!req.auth) {
      res.status(400).send('Invalid API Key');
      return;
    }

    const url = new URL(
      `/mcp/${req.params.id}`,
      process.env.NEXT_PUBLIC_BACKEND_URL
    );

    endListenStream(req, res);
    fixAcceptHeader(req);
    await runWithContext(
      // @ts-ignore
      { requestId: req.params.id, auth: req.auth },
      async () => {
        await server.startHTTP({
          url,
          httpPath: url.pathname,
          options: {
            serverless: true,
          },
          req,
          res,
        });
      }
    );
  });

  app.use(['/sse/:id', '/message/:id'], async (req: Request, res: Response) => {
    // @ts-ignore
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Expose-Headers', '*');

    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }

    // @ts-ignore
    req.auth = await organizationService.getOrgByApiKey(req.params.id);
    // @ts-ignore
    if (!req.auth) {
      res.status(400).send('Invalid API Key');
      return;
    }

    const url = new URL(req.originalUrl, process.env.NEXT_PUBLIC_BACKEND_URL);

    await runWithContext(
      // @ts-ignore
      { requestId: req.params.id, auth: req.auth },
      async () => {
        await new MCPServer(serverConfig).startSSE({
          url,
          ssePath: `/sse/${req.params.id}`,
          messagePath: `/message/${req.params.id}`,
          req,
          res,
        });
      }
    );
  });
};
