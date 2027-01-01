import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { OAuthRepository } from '@post0/nestjs-libraries/database/prisma/oauth/oauth.repository';
import { CreateOAuthAppDto } from '@post0/nestjs-libraries/dtos/oauth/create-oauth-app.dto';
import { UpdateOAuthAppDto } from '@post0/nestjs-libraries/dtos/oauth/update-oauth-app.dto';
import { makeSecureId } from '@post0/nestjs-libraries/services/make.secure.id';
import { AuthService } from '@post0/helpers/auth/auth.service';
import { RegisterClientDto } from '@post0/nestjs-libraries/dtos/oauth/register-client.dto';
import {
  CHATGPT_MCP_PATH,
  DYNAMIC_MCP_PATH,
  MCP_SCOPES,
  mcpResourceUrl,
} from '@post0/nestjs-libraries/chat/mcp.resources';
import { launchpadMcpUrl } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { createHash, timingSafeEqual } from 'crypto';

type AuthorizationRequest = {
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  // RFC 8707. Optional for dynamic clients, which default to the public MCP
  // resource; required for pre-registered apps.
  resource?: string;
  scope?: string;
};

type ClientApp = {
  id: string;
  clientId: string;
  clientSecret: string | null;
  redirectUrl: string;
  redirectUris?: string | null;
  dynamic?: boolean;
  tokenEndpointAuthMethod?: string | null;
};

const mcpScopes = MCP_SCOPES;

// Web callback hosts that may register through DCR when
// DCR_VERIFIED_DOMAINS is not set. Loopback and private-use scheme callbacks
// (Claude Code, Cursor, VS Code, MCP Inspector) are always accepted because
// the code never leaves the user's machine.
const DEFAULT_DCR_VERIFIED_DOMAINS = [
  'claude.ai',
  'claude.com',
  'anthropic.com',
  'chatgpt.com',
  'openai.com',
  'cursor.com',
  'cursor.sh',
  'vscode.dev',
  'insiders.vscode.dev',
  'github.com',
  'smithery.ai',
  'glama.ai',
  'mcp.so',
  'mistral.ai',
  'perplexity.ai',
  'windsurf.com',
  'codeium.com',
  'raycast.com',
  'zed.dev',
  'goose-docs.ai',
  'postman.com',
];

// Schemes a browser would execute in our origin can never be a callback.
const BLOCKED_REDIRECT_SCHEMES = [
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'blob:',
  'about:',
];

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

// Registration happens before consent, so abandoned flows leave orphan
// clients behind. Unused registrations older than this are pruned.
const STALE_DYNAMIC_CLIENT_MS = 30 * 24 * 60 * 60 * 1000;
// Access tokens of self-registered clients are short-lived; they renew them
// with the refresh token
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;

const isVerifiedHost = (host: string, domains: string[]) =>
  domains.some((domain) => host === domain || host.endsWith(`.${domain}`));

const oauthError = (
  error: string,
  description: string,
  status = HttpStatus.BAD_REQUEST
) => new HttpException({ error, error_description: description }, status);

// Upstream helpers kept so shared code compiles. Post0 does not serve the
// HubSpot install or the self-hosted relay: both stay off unless their env
// variables are set, and the OAuth flow below never issues relay tokens.
const hubspotAppClientId = () => process.env.HUBSPOT_APP_CLIENT_ID?.trim();
const hubspotAppClientSecret = () =>
  process.env.HUBSPOT_APP_CLIENT_SECRET?.trim();

export const hubspotInstallUrl = () => {
  const clientId = hubspotAppClientId();
  if (!clientId || !hubspotAppClientSecret()) {
    return undefined;
  }

  const url = new URL('https://app.hubspot.com/oauth/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set(
    'redirect_uri',
    `${process.env.NEXT_PUBLIC_BACKEND_URL}/oauth/hubspot/callback`
  );
  url.searchParams.set('scope', 'oauth');
  return url.toString();
};

export const selfHostedRelayEnabled = () =>
  process.env.MCP_SELF_HOSTED_RELAY === 'true';

@Injectable()
export class OAuthService {
  constructor(private _oauthRepository: OAuthRepository) {}

  async getApp(orgId: string) {
    const app = await this._oauthRepository.getAppByOrgId(orgId);
    if (!app) return false;
    const { clientSecret, ...rest } = app;
    return rest;
  }

  async createApp(orgId: string, dto: CreateOAuthAppDto) {
    const existing = await this._oauthRepository.getAppByOrgId(orgId);
    if (existing) {
      throw new HttpException(
        'You can only have one OAuth application per organization',
        HttpStatus.BAD_REQUEST
      );
    }

    const clientId = 'pca_' + makeSecureId(32);
    const clientSecret = 'pcs_' + makeSecureId(48);
    const encryptedSecret = AuthService.fixedEncryption(clientSecret);

    const app = await this._oauthRepository.createApp(orgId, {
      name: dto.name,
      description: dto.description,
      pictureId: dto.pictureId,
      redirectUrl: dto.redirectUrl,
      clientId,
      clientSecret: encryptedSecret,
    });

    return { ...app, clientSecret };
  }

  async updateApp(orgId: string, dto: UpdateOAuthAppDto) {
    return this._oauthRepository.updateApp(orgId, {
      ...(dto.name && { name: dto.name }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.pictureId !== undefined && { pictureId: dto.pictureId }),
      ...(dto.redirectUrl && { redirectUrl: dto.redirectUrl }),
    });
  }

  async deleteApp(orgId: string) {
    const app = await this._oauthRepository.getAppByOrgId(orgId);
    if (!app) {
      throw new HttpException('No OAuth app found', HttpStatus.NOT_FOUND);
    }
    await this._oauthRepository.revokeAllForApp(app.id);
    await this._oauthRepository.deleteApp(orgId);
    return { success: true };
  }

  async rotateSecret(orgId: string) {
    const app = await this._oauthRepository.getAppByOrgId(orgId);
    if (!app) {
      throw new HttpException('No OAuth app found', HttpStatus.NOT_FOUND);
    }

    const newSecret = 'pcs_' + makeSecureId(48);
    const encrypted = AuthService.fixedEncryption(newSecret);
    await this._oauthRepository.updateClientSecret(orgId, encrypted);
    return { clientSecret: newSecret };
  }

  async validateAuthorizationRequest(
    clientId: string,
    request: AuthorizationRequest
  ) {
    const app = await this._oauthRepository.getAppByClientId(clientId);
    if (!app) {
      throw new HttpException(
        { error: 'invalid_request', error_description: 'Invalid client_id' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!this.registeredRedirectUris(app).includes(request.redirectUri)) {
      throw new HttpException(
        { error: 'invalid_request', error_description: 'Invalid redirect_uri' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!request.codeChallenge) {
      throw new HttpException(
        {
          error: 'invalid_request',
          error_description: 'code_challenge is required',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (request.codeChallengeMethod !== 'S256') {
      throw new HttpException(
        {
          error: 'invalid_request',
          error_description: 'Only S256 code_challenge_method is supported',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const requestedResource =
      request.resource || (app.dynamic ? this.dynamicResource() : undefined);
    if (
      !requestedResource ||
      !this.resourcesForApp(app).includes(requestedResource)
    ) {
      throw new HttpException(
        {
          error: 'invalid_target',
          error_description: 'Invalid MCP resource',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    this.normalizeScope(request.scope);
    return app;
  }

  async createAuthorizationCode(
    oauthAppId: string,
    userId: string,
    organizationId: string,
    request: AuthorizationRequest
  ) {
    const code = makeSecureId(32);
    const encryptedCode = AuthService.fixedEncryption(code);
    const codeExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this._oauthRepository.createAuthorization({
      oauthAppId,
      userId,
      organizationId,
      authorizationCode: encryptedCode,
      codeExpiresAt,
      codeChallenge: request.codeChallenge,
      codeChallengeMethod: request.codeChallengeMethod,
      redirectUri: request.redirectUri,
      // validateAuthorizationRequest already required the resource for
      // pre-registered apps, so a missing one can only be a dynamic client
      resource: request.resource || this.dynamicResource(),
      scope: this.normalizeScope(request.scope),
    });

    return code;
  }

  async exchangeCodeForToken(
    code: string,
    clientId: string,
    clientSecret: string | undefined,
    codeVerifier: string,
    redirectUri: string,
    resource: string | undefined,
    scope?: string
  ) {
    const app = await this.authenticateClient(clientId, clientSecret);

    const encryptedCode = AuthService.fixedEncryption(code);
    const auth = await this._oauthRepository.findByCode(encryptedCode);
    if (!auth || auth.oauthAppId !== app.id) {
      throw new HttpException(
        { error: 'invalid_grant' },
        HttpStatus.BAD_REQUEST
      );
    }

    this.verifyCodeGrant(auth, codeVerifier, redirectUri, resource, scope);

    const tokens = this.newTokens(app);
    const consumed = await this._oauthRepository.consumeAuthorizationCode(
      auth.id,
      encryptedCode,
      tokens.stored
    );
    if (consumed.count !== 1) {
      throw new HttpException(
        {
          error: 'invalid_grant',
          error_description: 'Authorization code has already been used',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tokenResponse(auth, tokens);
  }

  // RFC 6749 section 6 with OAuth 2.1 rotation: every refresh returns a new
  // refresh token and the old one stops working
  async refreshAccessToken(
    refreshToken: string,
    clientId: string,
    clientSecret: string | undefined,
    resource: string | undefined,
    scope?: string
  ) {
    const app = await this.authenticateClient(clientId, clientSecret);
    const encryptedRefreshToken = AuthService.fixedEncryption(refreshToken);
    const auth = await this._oauthRepository.findByRefreshToken(
      encryptedRefreshToken
    );
    if (!auth || auth.oauthAppId !== app.id) {
      throw new HttpException(
        { error: 'invalid_grant' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (resource && resource !== auth.resource) {
      throw new HttpException(
        { error: 'invalid_target' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (scope && this.normalizeScope(scope) !== auth.scope) {
      throw new HttpException(
        { error: 'invalid_scope' },
        HttpStatus.BAD_REQUEST
      );
    }

    const tokens = this.newTokens(app);
    const rotated = await this._oauthRepository.rotateTokens(
      auth.id,
      encryptedRefreshToken,
      tokens.stored
    );
    if (rotated.count !== 1) {
      throw new HttpException(
        { error: 'invalid_grant' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tokenResponse(auth, tokens);
  }

  private async authenticateClient(
    clientId: string,
    clientSecret: string | undefined
  ) {
    const app = await this._oauthRepository.getAppByClientId(clientId);
    if (!app) {
      throw new HttpException(
        { error: 'invalid_client' },
        HttpStatus.UNAUTHORIZED
      );
    }

    // Public clients (DCR with token_endpoint_auth_method "none") prove
    // possession through PKCE (code grant) or the single-use rotating
    // refresh token. Every other client must present its secret.
    if (!this.isPublicClient(app)) {
      const expected = app.clientSecret ? Buffer.from(app.clientSecret) : null;
      const actual = clientSecret
        ? Buffer.from(AuthService.fixedEncryption(clientSecret))
        : null;
      if (
        !expected ||
        !actual ||
        expected.length !== actual.length ||
        !timingSafeEqual(expected, actual)
      ) {
        throw new HttpException(
          { error: 'invalid_client' },
          HttpStatus.UNAUTHORIZED
        );
      }
    }

    return app;
  }

  // Self-registered (MCP) clients get short-lived access tokens with a
  // rotating refresh token. Pre-registered apps keep the long-lived token the
  // developer docs promise ("works everywhere an API key does")
  private newTokens(app: Pick<ClientApp, 'dynamic'>) {
    const accessToken = 'pos_' + makeSecureId(40);
    if (!app.dynamic) {
      return {
        accessToken,
        stored: {
          accessToken: AuthService.fixedEncryption(accessToken),
          accessTokenExpiresAt: null,
          refreshToken: null,
        },
      };
    }
    const refreshToken = 'por_' + makeSecureId(40);
    return {
      accessToken,
      refreshToken,
      stored: {
        accessToken: AuthService.fixedEncryption(accessToken),
        accessTokenExpiresAt: new Date(
          Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000
        ),
        refreshToken: AuthService.fixedEncryption(refreshToken),
      },
    };
  }

  private tokenResponse(
    auth: {
      organizationId: string;
      organization: { paymentId: string | null };
      scope: string | null;
      resource: string | null;
    },
    tokens: { accessToken: string; refreshToken?: string }
  ) {
    return {
      id: auth.organizationId,
      cus: auth.organization.paymentId,
      access_token: tokens.accessToken,
      token_type: 'bearer',
      ...(tokens.refreshToken
        ? {
            expires_in: ACCESS_TOKEN_TTL_SECONDS,
            refresh_token: tokens.refreshToken,
          }
        : {}),
      scope: auth.scope,
      resource: auth.resource,
    };
  }

  private verifyCodeGrant(
    authorization: {
      codeExpiresAt: Date | null;
      codeChallenge: string | null;
      codeChallengeMethod: string | null;
      redirectUri: string | null;
      resource: string | null;
      scope: string | null;
    },
    codeVerifier: string,
    redirectUri: string,
    resource: string | undefined,
    scope?: string
  ) {
    if (
      !authorization.codeExpiresAt ||
      new Date() > authorization.codeExpiresAt
    ) {
      throw new HttpException(
        { error: 'invalid_grant', error_description: 'Code has expired' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (
      authorization.codeChallengeMethod !== 'S256' ||
      !authorization.codeChallenge
    ) {
      throw new HttpException(
        {
          error: 'invalid_grant',
          error_description: 'Authorization code is not bound to PKCE',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!codeVerifier) {
      throw new HttpException(
        {
          error: 'invalid_grant',
          error_description: 'code_verifier is required',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const expected = Buffer.from(authorization.codeChallenge);
    const actual = Buffer.from(
      createHash('sha256').update(codeVerifier).digest('base64url')
    );
    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      throw new HttpException(
        {
          error: 'invalid_grant',
          error_description: 'Invalid code_verifier',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!redirectUri || authorization.redirectUri !== redirectUri) {
      throw new HttpException(
        {
          error: 'invalid_grant',
          error_description:
            'redirect_uri does not match the authorization request',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    // RFC 8707 makes the resource optional at the token endpoint; when it is
    // sent it must match the one the user consented to
    if (
      !authorization.resource ||
      (resource !== undefined && authorization.resource !== resource)
    ) {
      throw new HttpException(
        {
          error: 'invalid_target',
          error_description:
            'resource does not match the authorization request',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (
      !authorization.scope ||
      (scope !== undefined &&
        authorization.scope !== this.normalizeScope(scope))
    ) {
      throw new HttpException(
        {
          error: 'invalid_scope',
          error_description: 'scope does not match the authorization request',
        },
        HttpStatus.BAD_REQUEST
      );
    }
  }

  private backendResource(path: string) {
    try {
      return mcpResourceUrl(path);
    } catch {
      throw new HttpException(
        'OAuth backend URL is not configured',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  private chatGptResource() {
    return this.backendResource(CHATGPT_MCP_PATH);
  }

  private dynamicResource() {
    return this.backendResource(DYNAMIC_MCP_PATH);
  }

  // Dynamic clients register through any MCP resource (the public URL, the
  // ChatGPT app or the launch site while it is on) and pick one with the RFC 8707 resource parameter;
  // pre-registered apps keep the ChatGPT resource they were issued for
  private resourcesForApp(app: Pick<ClientApp, 'dynamic'>) {
    return app.dynamic
      ? [
          this.dynamicResource(),
          this.chatGptResource(),
          ...(launchpadMcpUrl() ? [launchpadMcpUrl()] : []),
        ]
      : [this.chatGptResource()];
  }

  private registeredRedirectUris(
    app: Pick<ClientApp, 'dynamic' | 'redirectUris' | 'redirectUrl'>
  ): string[] {
    if (!app.dynamic) return [app.redirectUrl];
    try {
      const parsed = JSON.parse(app.redirectUris || '[]');
      return Array.isArray(parsed)
        ? parsed.filter((uri): uri is string => typeof uri === 'string')
        : [];
    } catch {
      return [];
    }
  }

  private isPublicClient(
    app: Pick<ClientApp, 'dynamic' | 'tokenEndpointAuthMethod'>
  ) {
    return !!app.dynamic && app.tokenEndpointAuthMethod === 'none';
  }

  // DCR_VERIFIED_DOMAINS: comma separated web callback hosts allowed to
  // register ("*" allows any https host). Unset uses the built-in list.
  private verifiedDomains(): string[] | '*' {
    const configured = (process.env.DCR_VERIFIED_DOMAINS || '')
      .split(',')
      .map((domain) => domain.trim().toLowerCase())
      .filter(Boolean);
    if (configured.includes('*')) return '*';
    return configured.length ? configured : DEFAULT_DCR_VERIFIED_DOMAINS;
  }

  private validateRedirectUri(uri: string, verified: string[] | '*') {
    let parsed: URL;
    try {
      parsed = new URL(uri);
    } catch {
      throw oauthError('invalid_redirect_uri', `Invalid redirect_uri: ${uri}`);
    }
    if (parsed.hash) {
      throw oauthError(
        'invalid_redirect_uri',
        'redirect_uris must not contain a fragment'
      );
    }
    if (BLOCKED_REDIRECT_SCHEMES.includes(parsed.protocol)) {
      throw oauthError(
        'invalid_redirect_uri',
        `redirect_uri scheme "${parsed.protocol}" is not allowed`
      );
    }

    const isLoopback =
      parsed.protocol === 'http:' && LOOPBACK_HOSTS.includes(parsed.hostname);
    if (parsed.protocol === 'http:' && !isLoopback) {
      throw oauthError(
        'invalid_redirect_uri',
        'redirect_uris must use https, a loopback http address, or a private-use scheme'
      );
    }
    // Loopback (RFC 8252 7.3) and private-use schemes (RFC 8252 7.1, e.g.
    // cursor://anysphere.cursor-mcp/oauth/callback) stay on the user's device
    const isPrivateScheme = !['http:', 'https:'].includes(parsed.protocol);
    if (isLoopback || isPrivateScheme || verified === '*') return;

    const host = parsed.hostname.toLowerCase();
    if (!isVerifiedHost(host, verified)) {
      throw oauthError(
        'invalid_redirect_uri',
        `redirect_uri host "${host}" is not an allowed MCP client domain`
      );
    }
  }

  /**
   * RFC 7591 Dynamic Client Registration for the public MCP endpoint and the
   * ChatGPT app.
   * Registered clients have no organization: they only gain access once a
   * signed-in user approves them on the consent screen.
   */
  async registerDynamicClient(dto: RegisterClientDto) {
    const redirectUris = [
      ...new Set(dto.redirect_uris.map((uri) => uri.trim())),
    ];
    const verified = this.verifiedDomains();
    for (const uri of redirectUris) {
      this.validateRedirectUri(uri, verified);
    }

    if (
      dto.grant_types?.length &&
      (!dto.grant_types.includes('authorization_code') ||
        dto.grant_types.some(
          (grant) => !['authorization_code', 'refresh_token'].includes(grant)
        ))
    ) {
      throw oauthError(
        'invalid_client_metadata',
        'Only the authorization_code and refresh_token grant types are supported'
      );
    }
    if (dto.response_types?.length && !dto.response_types.includes('code')) {
      throw oauthError(
        'invalid_client_metadata',
        'Only the code response type is supported'
      );
    }
    const requestedAuthMethod = dto.token_endpoint_auth_method;
    if (
      requestedAuthMethod &&
      !['none', 'client_secret_post', 'client_secret_basic'].includes(
        requestedAuthMethod
      )
    ) {
      throw oauthError(
        'invalid_client_metadata',
        `token_endpoint_auth_method "${requestedAuthMethod}" is not supported`
      );
    }
    if (dto.scope) {
      this.normalizeScope(dto.scope);
    }

    this._oauthRepository
      .deleteStaleDynamicApps(new Date(Date.now() - STALE_DYNAMIC_CLIENT_MS))
      .catch(() => undefined);

    const isPublicClient = requestedAuthMethod === 'none';
    // RFC 7591 defaults to client_secret_basic when the client is silent
    const tokenEndpointAuthMethod =
      requestedAuthMethod || 'client_secret_basic';
    const clientId = 'pcd_' + makeSecureId(32);
    const clientSecret = isPublicClient ? undefined : 'pcs_' + makeSecureId(48);
    const name =
      dto.client_name
        ?.replace(/\p{Cc}/gu, '')
        .trim()
        .slice(0, 100) || 'MCP client';

    const app = await this._oauthRepository.createDynamicApp({
      name,
      redirectUrl: redirectUris[0],
      redirectUris: JSON.stringify(redirectUris),
      clientId,
      clientSecret: clientSecret && AuthService.fixedEncryption(clientSecret),
      tokenEndpointAuthMethod,
    });

    return {
      client_id: clientId,
      ...(clientSecret
        ? { client_secret: clientSecret, client_secret_expires_at: 0 }
        : {}),
      client_id_issued_at: Math.floor(app.createdAt.getTime() / 1000),
      client_name: app.name,
      redirect_uris: redirectUris,
      token_endpoint_auth_method: tokenEndpointAuthMethod,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: mcpScopes.join(' '),
    };
  }

  private normalizeScope(scope?: string) {
    if (!scope) {
      return mcpScopes.join(' ');
    }
    const requested = [...new Set(scope.split(/\s+/).filter(Boolean))];
    if (
      requested.length !== mcpScopes.length ||
      mcpScopes.some((item) => !requested.includes(item))
    ) {
      throw new HttpException(
        {
          error: 'invalid_scope',
          error_description: `Only ${mcpScopes.join(' ')} is supported`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return mcpScopes.join(' ');
  }

  deleteSelfHostedAuthorization(id: string) {
    return this._oauthRepository.deleteSelfHostedAuthorization(id);
  }

  async getOrgByOAuthToken(token: string) {
    const encrypted = AuthService.fixedEncryption(token);
    return this._oauthRepository.findByAccessToken(encrypted);
  }

  async getApprovedApps(userId: string) {
    return this._oauthRepository.getApprovedApps(userId);
  }

  async revokeApp(userId: string, authId: string) {
    await this._oauthRepository.revokeAuthorization(userId, authId);
    return { success: true };
  }
}
