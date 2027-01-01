import { INestApplication } from '@nestjs/common';
import { Request, Response } from 'express';
import { MastraService } from '@post0/nestjs-libraries/chat/mastra.service';
import { LoadToolsService } from '@post0/nestjs-libraries/chat/load.tools.service';
import { MCPServer } from '@mastra/mcp';
import { OrganizationService } from '@post0/nestjs-libraries/database/prisma/organizations/organization.service';
import { OAuthService } from '@post0/nestjs-libraries/database/prisma/oauth/oauth.service';
import { runWithContext } from './async.storage';
import { createOAuthMiddleware } from './oauth-middleware';
import { UPLOAD_WIDGET_URI, uploadWidgetHtml } from '@post0/nestjs-libraries/chat/ui/upload.widget';
import { CLIPPING_WIDGET_URI, clippingWidgetHtml } from '@post0/nestjs-libraries/chat/ui/clipping.widget';
import { HOME_WIDGET_URI, homeWidgetHtml } from '@post0/nestjs-libraries/chat/ui/home.widget';
import { UploadFactory } from '@post0/nestjs-libraries/upload/upload.factory';
import { Post0McpToolsService } from './post0-mcp-tools.service';
import { McpFileUploadService, enableFileUploads } from './mcp.file.uploads';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { LaunchpadService } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.service';
import {
  LAUNCHPAD_MCP_PATH,
  LAUNCHPAD_NAME,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import {
  CHATGPT_MCP_PATH,
  DYNAMIC_MCP_PATH,
  MCP_SCOPES,
  mcpResourceUrl,
} from './mcp.resources';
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

// added to the public server's instructions only when it serves the SEO tools
const SEO_INSTRUCTIONS =
  ' Post0 can also check how the user’s brand shows up in AI answers and on Google, and check their website, with results from their own Post0 workspace. AI search checks, keyword searches and Google rank checks spend the workspace’s SEO credits, so tell the user the cost first; website checks (which have daily limits) and reading earlier results are free.';

// Which assistant is calling, read from its user agent for analytics; the
// header itself is never stored or sent
const MCP_CLIENTS: [string, string][] = [
  ['claude', 'claude'],
  ['codex', 'codex'],
  ['openai', 'chatgpt'],
  ['chatgpt', 'chatgpt'],
  ['cursor', 'cursor'],
  ['vscode', 'vscode'],
  ['windsurf', 'windsurf'],
  ['gemini', 'gemini'],
];
const mcpClient = (req: Request) => {
  const agent = (req.headers['user-agent'] || '').toLowerCase();
  return MCP_CLIENTS.find(([needle]) => agent.includes(needle))?.[1] || 'other';
};

export const startMcp = async (app: INestApplication) => {
  const mastraService = app.get(MastraService, { strict: false });
  const organizationService = app.get(OrganizationService, { strict: false });
  const oauthService = app.get(OAuthService, { strict: false });
  const loadToolsService = app.get(LoadToolsService, { strict: false });
  const mcpTools = app.get(Post0McpToolsService, { strict: false });
  const fileUploads = app.get(McpFileUploadService, { strict: false });

  const resolveAuth = async (token: string) => {
    if (token.startsWith('pos_')) {
      const authorization = await oauthService.getOrgByOAuthToken(token);
      if (!authorization) return null;
      // Audience binding: tokens issued for a specific MCP resource
      // (ChatGPT app, public MCP URL) only work there. Legacy tokens
      // without a resource keep working on /mcp and /mcp-oauth.
      if (authorization.resource) return null;
      return authorization.organization;
    }
    return organizationService.getOrgByApiKey(token);
  };

  const mastra = await mastraService.mastra();
  const agent = mastra.getAgent('post0');
  const agentTools = await agent.listTools();
  const tools = {
    ...agentTools,
    // tools that only make sense inside an MCP host (ui:// widgets)
    ...(await loadToolsService.loadTools(true)),
  };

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

  // The Post0 home of openPost0Home: ChatGPT also opens it from its sidebar.
  // It only talks to the host, so its csp allows no domain
  const homeResource = {
    [HOME_WIDGET_URI]: {
      name: 'Post0',
      description: 'Connected channels and the posts coming up and of the last 7 days',
      html: homeWidgetHtml(),
      meta: { prefersBorder: false },
    },
  };

  const serverConfig = {
    name: 'Post0 MCP',
    version: '1.0.0',
    tools,
    agents: { post0: agent },
    appResources,
  };

  const server = new MCPServer({ ...serverConfig, protocolVersion: '2026-07-28' });

  const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL!;
  const tokenBackendBase = (
    process.env.NEXT_PUBLIC_OVERRIDE_BACKEND_URL || backendBase
  ).replace(/\/$/, '');

  // Post0's own MCP tools (platform policy enforced server-side). The ChatGPT
  // app keeps its reviewed schema; every other client gets the same tools
  // with a plain video-link parameter instead of a ChatGPT file attachment.
  const chatGptServer = new MCPServer({
    name: 'Post0',
    version: '1.0.0',
    protocolVersion: '2026-07-28',
    tools: mcpTools.tools('chatgpt'),
    appResources: homeResource,
  });
  // The public URL also gets the upload widget, so a client that shows MCP
  // Apps can take images and videos from the user's device; the paths it
  // returns go into the post tools as download_url. It also takes the files a
  // user attaches in Claude (uploadPost0Files), for clients that declare the
  // files extension
  const publicMcpServer = (seo: boolean) => enableFileUploads(new MCPServer({
    name: 'Post0',
    version: '1.0.0',
    protocolVersion: '2026-07-28',
    instructions:
      'Post0 schedules social media posts. For images or videos the user attaches in the chat, call uploadPost0Files with the files if this app can send attached files to tools. Otherwise call uploadWidgetTool, ask the user to drop the same files into the upload box and to say where and when to post, then on their next message use the uploaded paths (from context or uploadWidgetStatusTool) as download_url. Create posts as drafts unless the user asks to schedule or publish.' +
      (seo && SeoService.mcpEnabled() ? SEO_INSTRUCTIONS : ''),
    tools: {
      ...mcpTools.tools('public', { seo }),
      uploadWidgetTool: tools.uploadWidgetTool,
      uploadWidgetTicketTool: tools.uploadWidgetTicketTool,
      uploadWidgetStatusTool: tools.uploadWidgetStatusTool,
    },
    appResources: {
      [UPLOAD_WIDGET_URI]: appResources[UPLOAD_WIDGET_URI],
      ...homeResource,
    },
  }), fileUploads);
  const publicServer = publicMcpServer(true);
  // SEO held to a list of workspaces: the others are served the same tools
  // without SEO's, which they can then neither see nor call
  const publicServerWithoutSeo =
    SeoService.mcpEnabled() && seoOrgs() ? publicMcpServer(false) : publicServer;

  /**
   * Mounts one OAuth 2.1 protected MCP resource:
   * - RFC 9728 protected-resource metadata
   * - RFC 8414 path-based authorization-server metadata
   * - Streamable HTTP MCP endpoint that only accepts tokens issued for this
   *   exact resource with both MCP scopes (audience binding), and, when
   *   `apiKeys` is set, the organization API key as a Bearer token.
   *   `alsoAccepts` lists other Post0 MCP paths whose tokens are honored too,
   *   `site` is for a resource that is not Post0's own.
   */
  const mountOAuthResource = (
    path: string,
    registration: boolean,
    apiKeys: boolean,
    serverFor: (org: string) => MCPServer,
    alsoAccepts: string[] = [],
    site = {
      name: 'Post0',
      authorizationEndpoint: `${process.env.FRONTEND_URL}/oauth/authorize`,
      oauthBase: `${tokenBackendBase}/oauth`,
    }
  ) => {
    const resource = mcpResourceUrl(path);
    const acceptedResources = new Set([
      resource,
      ...alsoAccepts.map(mcpResourceUrl),
    ]);
    const resourcePath = new URL(resource).pathname;
    const protectedResourceMetadataUrl = new URL(
      `/.well-known/oauth-protected-resource${resourcePath}`,
      resource
    ).toString();
    const scopes = [...MCP_SCOPES];

    const resolveResourceAuth = async (token: string) => {
      if (!token.startsWith('pos_')) {
        return apiKeys ? organizationService.getOrgByApiKey(token) : null;
      }
      const authorization = await oauthService.getOrgByOAuthToken(token);
      if (
        !authorization?.resource ||
        !acceptedResources.has(authorization.resource)
      ) {
        return null;
      }
      const granted = new Set(
        (authorization.scope || '').split(/\s+/).filter(Boolean)
      );
      if (scopes.some((scope) => !granted.has(scope))) return null;
      return authorization.organization;
    };

    const middleware = createOAuthMiddleware({
      oauth: {
        resource,
        authorizationServers: [resource],
        scopesSupported: scopes,
        resourceName: site.name,
        validateToken: async (token: string) => {
          const org = await resolveResourceAuth(token);
          return org
            ? { valid: true, subject: token }
            : {
                valid: false,
                error: 'invalid_token',
                errorDescription: apiKeys
                  ? 'Invalid Post0 OAuth token or API key'
                  : 'Invalid Post0 OAuth token',
              };
        },
      },
      mcpPath: resourcePath,
      resourceMetadataUrl: protectedResourceMetadataUrl,
    });

    const sendMetadata = (body: object) => (req: Request, res: Response) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(body);
    };

    app.use(
      `/.well-known/oauth-protected-resource${path}`,
      sendMetadata({
        resource,
        authorization_servers: [resource],
        scopes_supported: scopes,
        bearer_methods_supported: ['header'],
        resource_name: site.name,
      })
    );

    app.use(
      `/.well-known/oauth-authorization-server${path}`,
      sendMetadata({
        issuer: resource,
        authorization_endpoint: site.authorizationEndpoint,
        token_endpoint: `${site.oauthBase}/token`,
        ...(registration && {
          registration_endpoint: `${site.oauthBase}/register`,
        }),
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        token_endpoint_auth_methods_supported: registration
          ? ['client_secret_basic', 'client_secret_post', 'none']
          : ['client_secret_basic', 'client_secret_post'],
        code_challenge_methods_supported: ['S256'],
        scopes_supported: scopes,
      })
    );

    app.use(path, async (req: Request, res: Response, next: () => void) => {
      if (req.path !== '/' && req.path !== '') return next();
      // Remote MCP clients running in a browser need the auth challenge and
      // session header; credentials are bearer tokens, never cookies.
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, DELETE, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID'
      );
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Mcp-Session-Id, WWW-Authenticate'
      );
      if (req.method === 'OPTIONS') return res.sendStatus(204);

      const result = await middleware(req, res, new URL(resource));
      if (!result.proceed) return;
      const token = result.tokenValidation?.subject;
      const auth = token ? await resolveResourceAuth(token) : null;
      if (!auth || !token)
        return res.status(401).json({ error: 'invalid_token' });
      endListenStream(req, res);
      fixAcceptHeader(req);
      await runWithContext(
        { requestId: token, auth, client: mcpClient(req) },
        async () => {
          await serverFor(auth.id).startHTTP({
            url: new URL(resource),
            httpPath: resourcePath,
            options: {
              serverless: true,
            },
            req,
            res,
          });
        }
      );
    });
  };

  // ChatGPT app: registers itself (RFC 7591) like every other client, so no
  // OAuth app has to be created by hand. Pre-registered clients keep working.
  // The OpenAI plugin portal signs in without the RFC 8707 resource parameter,
  // so its tokens are bound to the dynamic resource; accept those here too.
  mountOAuthResource(CHATGPT_MCP_PATH, true, false, () => chatGptServer, [
    DYNAMIC_MCP_PATH,
  ]);
  // Public MCP URL for Claude, Cursor, VS Code, directories and any other
  // client that registers itself (RFC 7591), or that sends the organization
  // API key as a Bearer token instead of signing in.
  mountOAuthResource(DYNAMIC_MCP_PATH, true, true, (org) =>
    SeoService.enabledFor(org) ? publicServer : publicServerWithoutSeo
  );

  // The launch site's own tools, for the directories that list it by itself
  if (LaunchpadService.enabled()) {
    const launchpadServer = new MCPServer({
      name: LAUNCHPAD_NAME,
      version: '1.0.0',
      protocolVersion: '2026-07-28',
      instructions: `${LAUNCHPAD_NAME} is a launch site where new products go on show every Monday and people vote for them for a week. To launch a product, read its page with readProductPage, show the user every field, and call launchProduct after they say yes.`,
      tools: mcpTools.launchpadSiteTools(),
    });
    // Sign-in is Post0's. A client that leaves out the RFC 8707 resource (the
    // OpenAI plugin portal) would be asked for the whole Post0 workspace there,
    // so this address names it
    app.use(
      `${LAUNCHPAD_MCP_PATH}/authorize`,
      (req: Request, res: Response) => {
        const url = new URL(
          `${process.env.FRONTEND_URL}/oauth/authorize${
            new URL(req.originalUrl, launchpadUrl()).search
          }`
        );
        url.searchParams.set('resource', mcpResourceUrl(LAUNCHPAD_MCP_PATH));
        res.redirect(302, url.toString());
      }
    );
    mountOAuthResource(
      LAUNCHPAD_MCP_PATH,
      true,
      true,
      () => launchpadServer,
      [],
      {
        name: LAUNCHPAD_NAME,
        authorizationEndpoint: `${mcpResourceUrl(
          LAUNCHPAD_MCP_PATH
        )}/authorize`,
        oauthBase: `${launchpadUrl()}/api/oauth`,
      }
    );
  }

  const oauthMiddleware = createOAuthMiddleware({
    oauth: {
      resource: new URL(
        '/mcp-oauth',
        process.env.NEXT_PUBLIC_BACKEND_URL!
      ).toString(),
      authorizationServers: [process.env.NEXT_PUBLIC_BACKEND_URL!],
      validateToken: async (token: string) => {
        const org = await resolveAuth(token);
        if (!org) {
          return {
            valid: false,
            error: 'invalid_token',
            errorDescription: 'Invalid API Key or OAuth token',
          };
        }
        return { valid: true, subject: token };
      },
    },
    mcpPath: '/mcp-oauth',
  });

  if (process.env.OPENAI_APP_CHALLANGE) {
    app.use('/.well-known/openai-apps-challenge', (req: Request, res: Response) => {
      res.setHeader('Content-Type', 'text/plain');
      res.send(process.env.OPENAI_APP_CHALLANGE);
    });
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

  app.use(
    '/.well-known/oauth-protected-resource',
    async (req: Request, res: Response) => {
      const url = new URL(
        '/.well-known/oauth-protected-resource',
        process.env.NEXT_PUBLIC_BACKEND_URL
      );
      await oauthMiddleware(req, res, url);
    }
  );

  app.use(
    '/.well-known/oauth-authorization-server',
    async (req: Request, res: Response) => {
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
        issuer: process.env.NEXT_PUBLIC_BACKEND_URL,
        authorization_endpoint: `${process.env.FRONTEND_URL}/oauth/authorize`,
        token_endpoint: `${
          process.env.NEXT_PUBLIC_OVERRIDE_BACKEND_URL ||
          process.env.NEXT_PUBLIC_BACKEND_URL
        }/oauth/token`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        scopes_supported: ['mcp:read', 'mcp:write'],
      });
    }
  );

  app.use(
    '/mcp-oauth',
    async (req: Request, res: Response, next: () => void) => {
      // Skip if this is the /mcp/:id route
      if (req.path !== '/' && req.path !== '') {
        next();
        return;
      }

      const url = new URL('/mcp-oauth', process.env.NEXT_PUBLIC_BACKEND_URL);

      const result = await oauthMiddleware(req, res, url);
      if (!result.proceed) return;

      const token = result.tokenValidation?.subject;
      const auth = await resolveAuth(token!);
      if (!auth) {
        res.status(401).json({
          error: 'invalid_token',
          error_description: 'Could not resolve organization',
        });
        return;
      }

      endListenStream(req, res);
      fixAcceptHeader(req);
      await runWithContext({ requestId: token!, auth }, async () => {
        await server.startHTTP({
          url: url,
          httpPath: url.pathname,
          options: {
            serverless: true,
          },
          req,
          res,
        });
      });
    }
  );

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
