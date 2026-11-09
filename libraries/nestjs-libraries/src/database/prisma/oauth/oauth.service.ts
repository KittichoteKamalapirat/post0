import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { OAuthRepository } from '@gitroom/nestjs-libraries/database/prisma/oauth/oauth.repository';
import { CreateOAuthAppDto } from '@gitroom/nestjs-libraries/dtos/oauth/create-oauth-app.dto';
import { UpdateOAuthAppDto } from '@gitroom/nestjs-libraries/dtos/oauth/update-oauth-app.dto';
import { RegisterClientDto } from '@gitroom/nestjs-libraries/dtos/oauth/register-client.dto';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { extractBearerToken } from '@gitroom/nestjs-libraries/chat/oauth-types';
import { createHash, timingSafeEqual } from 'crypto';
import { OAuthApp } from '@prisma/client';
import type { SelfHostedInstance } from '@gitroom/nestjs-libraries/chat/mcp.relay.service';

const openAiOAuthClientId = () =>
  process.env.OPENAI_OAUTH_CLIENT_ID?.trim();

const enableOidcEmailClaims = () => Boolean(openAiOAuthClientId());

// The static app HubSpot agents connect with (created under Settings >
// Developers). HubSpot's MCP connector sends no client secret and requires a
// refresh token, see isPublicClient and refreshFields
const hubspotOAuthClientId = () =>
  process.env.HUBSPOT_OAUTH_CLIENT_ID?.trim();

// Postiz access tokens never expire, but HubSpot wants an expires_in: ten
// years (a hundred would not fit in a 32-bit integer)
const hubspotTokenExpiresIn = 10 * 365 * 24 * 60 * 60;

// The HubSpot app itself (HubSpot project > app > Auth tab), not the Postiz
// app above: its redirect URL finishes the install, see completeHubspotInstall
const hubspotAppClientId = () => process.env.HUBSPOT_APP_CLIENT_ID?.trim();
const hubspotAppClientSecret = () =>
  process.env.HUBSPOT_APP_CLIENT_SECRET?.trim();
const hubspotInstallRedirectUri = () =>
  `${process.env.NEXT_PUBLIC_BACKEND_URL}/oauth/hubspot/callback`;

// The link that installs the HubSpot app in a HubSpot account (listed in
// Settings > Integrations), undefined when the install can't be completed here
export const hubspotInstallUrl = () => {
  const clientId = hubspotAppClientId();
  if (!clientId || !hubspotAppClientSecret()) {
    return undefined;
  }

  const url = new URL('https://app.hubspot.com/oauth/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', hubspotInstallRedirectUri());
  url.searchParams.set('scope', 'oauth');
  return url.toString();
};

// Postiz Cloud only, a self-hosted install has nothing to relay to
export const selfHostedRelayEnabled = () =>
  process.env.MCP_SELF_HOSTED_RELAY === 'true';

// Verified-domain match: exact host or a subdomain of it (spoof-safe, the
// leading dot means evilclaude.ai and claude.ai.evil.com are both rejected)
const isVerifiedHost = (host: string, verifiedDomains: string[]) =>
  verifiedDomains.some(
    (domain) => host === domain || host.endsWith('.' + domain)
  );

// Post0: every authorization request is bound to PKCE (S256), its
// redirect_uri, an MCP resource (RFC 8707) and the granted scope, for static
// and dynamic clients alike. Upstream keeps a lenient flow for static apps
type AuthorizationRequest = {
  redirectUri?: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  resource?: string;
  scope?: string;
};

const mcpScopes = ['mcp:read', 'mcp:write'] as const;

// The OAuth-protected MCP paths served by start.mcp.ts
const mcpResourcePaths = [
  '/mcp-oauth-chatgpt',
  '/mcp-oauth',
  '/mcp-oauth-claude',
  '/mcp-oauth-dynamic',
];

const oauthError = (
  error: string,
  description: string,
  status = HttpStatus.BAD_REQUEST
) =>
  new HttpException({ error, error_description: description }, status);

type EmailClaimsApp = Pick<OAuthApp, 'clientId' | 'dynamic' | 'redirectUris'>;

// Schemes a browser would execute instead of navigating away from the
// consent screen, so they can never be a redirect_uri
const browserSchemes = [
  'javascript:',
  'data:',
  'blob:',
  'file:',
  'vbscript:',
  'about:',
];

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

  // Domains allowed to receive DCR redirect_uris, from the
  // DCR_VERIFIED_DOMAINS env (comma separated). An empty list
  // means open registration (self-hosted default)
  private verifiedDomainList() {
    return (process.env.DCR_VERIFIED_DOMAINS || '')
      .split(',')
      .map((domain) => domain.trim().toLowerCase())
      .filter(Boolean);
  }

  async registerDynamicClient(dto: RegisterClientDto) {
    const redirectUris = dto.redirect_uris.map((uri) => uri.trim());
    const verifiedDomains = this.verifiedDomainList();
    for (const uri of redirectUris) {
      let parsed: URL;
      try {
        parsed = new URL(uri);
      } catch {
        throw new HttpException(
          { error: 'invalid_redirect_uri', error_description: `Invalid redirect_uri: ${uri}` },
          HttpStatus.BAD_REQUEST
        );
      }

      // The consent screen navigates to the redirect_uri, so schemes the
      // browser would execute in our origin can never be a callback
      if (browserSchemes.includes(parsed.protocol)) {
        throw new HttpException(
          { error: 'invalid_redirect_uri', error_description: `redirect_uri scheme "${parsed.protocol}" is not allowed` },
          HttpStatus.BAD_REQUEST
        );
      }

      const isLoopback =
        parsed.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
      // Private-use schemes (RFC 8252 §7.1), e.g.
      // cursor://anysphere.cursor-mcp/oauth/callback
      const isPrivateScheme = !['http:', 'https:'].includes(parsed.protocol);
      if (parsed.protocol === 'http:' && !isLoopback) {
        throw new HttpException(
          { error: 'invalid_redirect_uri', error_description: 'redirect_uris must use https or a private-use scheme (http is allowed for loopback only)' },
          HttpStatus.BAD_REQUEST
        );
      }

      // Loopback and private-use callbacks never leave the user's machine
      // (native clients like Cursor, Grok and Claude Code), so only web
      // callbacks are held to the verified domain list
      if (isLoopback || isPrivateScheme || !verifiedDomains.length) {
        continue;
      }

      const host = parsed.hostname.toLowerCase();
      if (!isVerifiedHost(host, verifiedDomains)) {
        throw new HttpException(
          {
            error: 'invalid_redirect_uri',
            error_description: `redirect_uri host "${host}" is not a verified domain`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    if (dto.grant_types?.length && !dto.grant_types.includes('authorization_code')) {
      throw new HttpException(
        { error: 'invalid_client_metadata', error_description: 'Only the authorization_code grant type is supported' },
        HttpStatus.BAD_REQUEST
      );
    }

    // Registration happens before consent, so abandoned flows leave orphan
    // clients behind; opportunistically prune the ones nobody ever authorized
    this._oauthRepository
      .deleteStaleDynamicApps(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
      .catch(() => {});

    const isPublicClient = dto.token_endpoint_auth_method === 'none';
    // The token endpoint accepts the secret from either place; the stored
    // method only mirrors back what the client asked for
    const tokenEndpointAuthMethod = isPublicClient
      ? 'none'
      : dto.token_endpoint_auth_method === 'client_secret_basic'
      ? 'client_secret_basic'
      : 'client_secret_post';
    const clientId = 'pcd_' + makeSecureId(32);
    const clientSecret = isPublicClient ? undefined : 'pcs_' + makeSecureId(48);

    const app = await this._oauthRepository.createDynamicApp({
      name: dto.client_name?.trim().slice(0, 100) || 'MCP Client',
      redirectUrl: redirectUris[0],
      redirectUris: JSON.stringify(redirectUris),
      clientId,
      clientSecret: clientSecret && AuthService.fixedEncryption(clientSecret),
      tokenEndpointAuthMethod,
    });

    return {
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret, client_secret_expires_at: 0 } : {}),
      client_id_issued_at: Math.floor(app.createdAt.getTime() / 1000),
      client_name: app.name,
      redirect_uris: redirectUris,
      token_endpoint_auth_method: tokenEndpointAuthMethod,
      grant_types: ['authorization_code'],
      response_types: ['code'],
      scope: 'mcp:read mcp:write',
    };
  }

  // Email claims (openid/email scope + userinfo) go to the static ChatGPT app
  // and to dynamically registered clients whose web callbacks all live on a
  // verified domain (DCR_VERIFIED_DOMAINS). Everything else, including every
  // dynamic client on a self-hosted install with no verified domains, only
  // gets the mcp scopes
  private allowsEmailClaims(app: EmailClaimsApp) {
    if (!enableOidcEmailClaims()) {
      return false;
    }
    if (app.clientId === openAiOAuthClientId()) {
      return true;
    }
    if (!app.dynamic) {
      return false;
    }

    const verifiedDomains = this.verifiedDomainList();
    if (!verifiedDomains.length) {
      return false;
    }

    const webHosts: string[] = [];
    for (const uri of JSON.parse(app.redirectUris || '[]') as string[]) {
      try {
        const parsed = new URL(uri);
        if (parsed.protocol === 'https:') {
          webHosts.push(parsed.hostname.toLowerCase());
        }
      } catch {
        return false;
      }
    }

    return (
      webHosts.length > 0 &&
      webHosts.every((host) => isVerifiedHost(host, verifiedDomains))
    );
  }

  private grantedScope(app: EmailClaimsApp) {
    return [
      ...(this.allowsEmailClaims(app) ? ['openid', 'email'] : []),
      'mcp:read',
      'mcp:write',
    ].join(' ');
  }

  // Only MCP connections can be relayed to an instance: dynamically registered
  // clients (registration is only advertised to MCP clients), the ChatGPT app,
  // or a client asking for one of the /mcp-oauth resources (RFC 8707). Apps
  // that use Postiz OAuth for the public API never get the option, a relayed
  // token doesn't work there
  allowsSelfHosted(
    app: Pick<OAuthApp, 'clientId' | 'dynamic'>,
    resource?: string
  ) {
    if (!selfHostedRelayEnabled()) {
      return false;
    }
    if (app.dynamic || app.clientId === openAiOAuthClientId()) {
      return true;
    }
    try {
      return !!resource && new URL(resource).pathname.startsWith('/mcp-oauth');
    } catch {
      return false;
    }
  }

  // The ChatGPT app reads the email from userinfo; a self-hosted connection
  // has no cloud user to take it from, so the consent screen asks for one
  selfHostedRequiresEmail(app: Pick<OAuthApp, 'clientId'>) {
    return enableOidcEmailClaims() && app.clientId === openAiOAuthClientId();
  }

  // On top of validateAuthorizationRequest, for a self-hosted connection
  validateSelfHostedRequest(
    app: Pick<OAuthApp, 'clientId' | 'dynamic'>,
    options: { resource?: string; email?: string }
  ) {
    if (!this.allowsSelfHosted(app, options.resource)) {
      throw new HttpException(
        'This application can not connect to a self-hosted instance',
        HttpStatus.BAD_REQUEST
      );
    }

    if (!options.email && this.selfHostedRequiresEmail(app)) {
      throw new HttpException(
        'Enter your email address',
        HttpStatus.BAD_REQUEST
      );
    }
  }

  async validateAuthorizationRequest(
    clientId: string,
    options: AuthorizationRequest = {}
  ) {
    const app = await this._oauthRepository.getAppByClientId(clientId);
    if (!app) {
      throw oauthError('invalid_request', 'Invalid client_id');
    }

    // Dynamically registered clients must use one of their registered
    // redirect_uris, static apps their stored redirectUrl
    const registered: string[] = app.dynamic
      ? JSON.parse(app.redirectUris || '[]')
      : [app.redirectUrl];
    if (!options.redirectUri || !registered.includes(options.redirectUri)) {
      throw oauthError('invalid_request', 'Invalid redirect_uri');
    }

    if (!options.codeChallenge) {
      throw oauthError('invalid_request', 'code_challenge is required');
    }
    if (options.codeChallengeMethod !== 'S256') {
      throw oauthError(
        'invalid_request',
        'Only S256 code_challenge_method is supported'
      );
    }

    if (!options.resource || !this.isMcpResource(options.resource)) {
      throw oauthError('invalid_target', 'Invalid MCP resource');
    }

    this.normalizeScope(app, options.scope);
    return app;
  }

  // The resource a token is issued for: one of the OAuth-protected MCP paths,
  // under the public backend URL (which keeps its path, e.g. /api)
  private isMcpResource(resource: string) {
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (!backendUrl) {
      throw new HttpException(
        'OAuth backend URL is not configured',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
    const base = backendUrl.replace(/\/$/, '');
    return mcpResourcePaths.some(
      (path) => new URL(`${base}${path}`).toString() === resource
    );
  }

  // Every token gets both mcp scopes (the ChatGPT endpoint requires them);
  // openid and email are granted only to clients allowed email claims
  private normalizeScope(app: EmailClaimsApp, scope?: string) {
    const allowed = this.grantedScope(app).split(' ');
    const requested = [...new Set((scope || '').split(/\s+/).filter(Boolean))];
    const unknown = requested.filter((item) => !allowed.includes(item));
    if (unknown.length) {
      throw oauthError(
        'invalid_scope',
        `Only ${allowed.join(' ')} is supported`
      );
    }
    return [
      ...allowed.filter(
        (item) =>
          (mcpScopes as readonly string[]).includes(item) ||
          requested.includes(item)
      ),
    ].join(' ');
  }

  // Clients that authenticate with PKCE instead of a client secret: dynamic
  // registrations with token_endpoint_auth_method=none, and HubSpot, whose
  // MCP connector only takes a client id
  private isPublicClient(
    app: Pick<OAuthApp, 'clientId' | 'dynamic' | 'tokenEndpointAuthMethod'>
  ) {
    return (
      (app.dynamic && app.tokenEndpointAuthMethod === 'none') ||
      app.clientId === hubspotOAuthClientId()
    );
  }

  // What an authorization code is bound to. Post0 binds PKCE, redirect_uri,
  // resource and scope for every client (see validateAuthorizationRequest)
  pkceBinding(
    app: Pick<OAuthApp, 'clientId' | 'dynamic' | 'tokenEndpointAuthMethod'>,
    request: AuthorizationRequest
  ): AuthorizationRequest {
    return {
      codeChallenge: request.codeChallenge,
      codeChallengeMethod: request.codeChallengeMethod,
      redirectUri: request.redirectUri,
      resource: request.resource,
      scope: request.scope,
    };
  }

  async createAuthorizationCode(
    app: EmailClaimsApp & Pick<OAuthApp, 'id'>,
    userId: string,
    organizationId: string,
    request: AuthorizationRequest
  ) {
    if (!request.codeChallenge || !request.redirectUri || !request.resource) {
      throw oauthError('invalid_request', 'Invalid authorization request');
    }

    const code = makeSecureId(32);
    const encryptedCode = AuthService.fixedEncryption(code);
    const codeExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this._oauthRepository.createAuthorization({
      oauthAppId: app.id,
      userId,
      organizationId,
      authorizationCode: encryptedCode,
      codeExpiresAt,
      codeChallenge: request.codeChallenge,
      codeChallengeMethod: 'S256',
      redirectUri: request.redirectUri,
      resource: request.resource,
      scope: this.normalizeScope(app, request.scope),
    });

    return code;
  }

  async createSelfHostedAuthorizationCode(
    oauthAppId: string,
    instance: SelfHostedInstance & { email?: string },
    pkce?: {
      codeChallenge?: string;
      codeChallengeMethod?: string;
      redirectUri?: string;
    }
  ) {
    this._oauthRepository
      .deleteAbandonedSelfHostedAuthorizations(
        new Date(Date.now() - 24 * 60 * 60 * 1000)
      )
      .catch(() => {});

    // The prefix sends the code to the self-hosted table at the token
    // endpoint (regular codes use the same alphabet, without an underscore)
    const code = 'psc_' + makeSecureId(32);

    await this._oauthRepository.createSelfHostedAuthorization({
      oauthAppId,
      mcpUrl: instance.mcpUrl,
      apiKey: AuthService.fixedEncryption(instance.apiKey),
      email: instance.email,
      authorizationCode: AuthService.fixedEncryption(code),
      codeExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      codeChallenge: pkce?.codeChallenge,
      codeChallengeMethod: pkce?.codeChallengeMethod,
      redirectUri: pkce?.redirectUri,
    });

    return code;
  }

  async exchangeCodeForToken(
    code: string,
    clientId: string,
    clientSecret?: string,
    codeVerifier?: string,
    redirectUri?: string,
    resource?: string,
    scope?: string
  ) {
    const app = await this._oauthRepository.getAppByClientId(clientId);
    if (!app) {
      throw new HttpException(
        { error: 'invalid_client' },
        HttpStatus.UNAUTHORIZED
      );
    }

    if (!this.isPublicClient(app)) {
      if (
        !clientSecret ||
        !app.clientSecret ||
        app.clientSecret !== AuthService.fixedEncryption(clientSecret)
      ) {
        throw new HttpException(
          { error: 'invalid_client' },
          HttpStatus.UNAUTHORIZED
        );
      }
    }

    if (code.startsWith('psc_')) {
      return this.exchangeSelfHostedCodeForToken(
        app,
        code,
        codeVerifier,
        redirectUri
      );
    }

    const encryptedCode = AuthService.fixedEncryption(code);
    const auth = await this._oauthRepository.findByCode(encryptedCode);
    if (!auth || auth.oauthAppId !== app.id) {
      throw new HttpException(
        { error: 'invalid_grant' },
        HttpStatus.BAD_REQUEST
      );
    }

    this.verifyCodeGrant(auth, codeVerifier, redirectUri, true);
    this.verifyResourceAndScope(app, auth, resource, scope);

    const token = 'pos_' + makeSecureId(40);
    const encryptedToken = AuthService.fixedEncryption(token);
    // Single use: only one request can swap the code for a token
    const consumed = await this._oauthRepository.consumeAuthorizationCode(
      auth.id,
      encryptedCode,
      encryptedToken
    );
    if (consumed.count !== 1) {
      throw oauthError(
        'invalid_grant',
        'Authorization code has already been used'
      );
    }

    return {
      id: auth.organizationId,
      cus: auth.organization.paymentId,
      access_token: token,
      token_type: 'bearer',
      scope: auth.scope,
      resource: auth.resource,
      ...this.refreshFields(app, token),
    };
  }

  // Post0: the token request must name the resource of the authorization
  // request (when it sends one, the MCP spec says it must) and may not widen
  // the scope
  private verifyResourceAndScope(
    app: EmailClaimsApp,
    auth: { resource: string | null; scope: string | null },
    resource?: string,
    scope?: string
  ) {
    if (!auth.resource || (resource !== undefined && auth.resource !== resource)) {
      throw oauthError(
        'invalid_target',
        'resource does not match the authorization request'
      );
    }
    if (
      !auth.scope ||
      (scope !== undefined && auth.scope !== this.normalizeScope(app, scope))
    ) {
      throw oauthError(
        'invalid_scope',
        'scope does not match the authorization request'
      );
    }
  }

  // Expiry, PKCE and redirect_uri checks of an authorization code, shared by
  // cloud and self-hosted authorizations
  private verifyCodeGrant(
    auth: {
      codeExpiresAt: Date | null;
      codeChallenge: string | null;
      codeChallengeMethod?: string | null;
      redirectUri: string | null;
    },
    codeVerifier?: string,
    redirectUri?: string,
    // Post0: cloud codes must be bound to PKCE and a redirect_uri
    strict = false
  ) {
    if (!auth.codeExpiresAt || new Date() > auth.codeExpiresAt) {
      throw oauthError('invalid_grant', 'Code has expired');
    }

    if (
      strict &&
      (!auth.codeChallenge ||
        auth.codeChallengeMethod !== 'S256' ||
        !auth.redirectUri)
    ) {
      throw oauthError(
        'invalid_grant',
        'Authorization code is not bound to PKCE'
      );
    }

    if (auth.codeChallenge) {
      if (!codeVerifier) {
        throw oauthError('invalid_grant', 'code_verifier is required');
      }
      const expected = Buffer.from(auth.codeChallenge);
      const actual = Buffer.from(
        createHash('sha256').update(codeVerifier).digest('base64url')
      );
      if (
        expected.length !== actual.length ||
        !timingSafeEqual(expected, actual)
      ) {
        throw oauthError('invalid_grant', 'Invalid code_verifier');
      }
    }

    if (auth.redirectUri && redirectUri !== auth.redirectUri) {
      throw oauthError(
        'invalid_grant',
        'redirect_uri does not match the authorization request'
      );
    }
  }

  // A self-hosted connection has no organization (or payment) to return,
  // only the token
  private async exchangeSelfHostedCodeForToken(
    app: OAuthApp,
    code: string,
    codeVerifier?: string,
    redirectUri?: string
  ) {
    const auth = await this._oauthRepository.findSelfHostedByCode(
      AuthService.fixedEncryption(code)
    );
    if (!auth || auth.oauthAppId !== app.id) {
      throw new HttpException(
        { error: 'invalid_grant' },
        HttpStatus.BAD_REQUEST
      );
    }

    this.verifyCodeGrant(auth, codeVerifier, redirectUri);

    const token = 'psh_' + makeSecureId(40);
    await this._oauthRepository.exchangeSelfHostedCodeForToken(
      auth.id,
      AuthService.fixedEncryption(token)
    );

    return {
      access_token: token,
      token_type: 'bearer',
      scope: this.grantedScope(app),
      ...this.refreshFields(app, token),
    };
  }

  // HubSpot refuses a token response without a refresh token. Postiz access
  // tokens never expire, so the refresh token is the access token itself:
  // refreshing hands it back unchanged, and it stops working exactly when the
  // access token does. No other client gets these fields
  private refreshFields(app: Pick<OAuthApp, 'clientId'>, token: string) {
    if (app.clientId !== hubspotOAuthClientId()) {
      return {};
    }

    return {
      refresh_token: token,
      expires_in: hubspotTokenExpiresIn,
    };
  }

  // The refresh_token grant, HubSpot only (see refreshFields): the refresh
  // token is looked up like an access token and handed back while it is valid
  async refreshAccessToken(clientId?: string, refreshToken?: string) {
    if (!clientId || clientId !== hubspotOAuthClientId()) {
      throw new HttpException(
        { error: 'unsupported_grant_type' },
        HttpStatus.BAD_REQUEST
      );
    }

    const app = await this._oauthRepository.getAppByClientId(clientId);
    if (!app) {
      throw new HttpException(
        { error: 'invalid_client' },
        HttpStatus.UNAUTHORIZED
      );
    }

    if (!refreshToken) {
      throw new HttpException(
        { error: 'invalid_request', error_description: 'refresh_token is required' },
        HttpStatus.BAD_REQUEST
      );
    }

    // a self-hosted connection only works while the relay is on
    const encryptedToken = AuthService.fixedEncryption(refreshToken);
    const authorization = refreshToken.startsWith('psh_')
      ? selfHostedRelayEnabled()
        ? await this._oauthRepository.findSelfHostedByAccessToken(encryptedToken)
        : null
      : await this._oauthRepository.findByAccessToken(encryptedToken);
    if (!authorization || authorization.oauthAppId !== app.id) {
      throw new HttpException(
        { error: 'invalid_grant' },
        HttpStatus.BAD_REQUEST
      );
    }

    return {
      access_token: refreshToken,
      token_type: 'bearer',
      scope: this.grantedScope(app),
      ...this.refreshFields(app, refreshToken),
    };
  }

  // HubSpot only counts an install of the HubSpot app once its code is
  // exchanged. Postiz makes no HubSpot API calls, so the tokens are not kept
  async completeHubspotInstall(code: string) {
    const clientId = hubspotAppClientId();
    const clientSecret = hubspotAppClientSecret();
    if (!clientId || !clientSecret) {
      throw new HttpException('Not found', HttpStatus.NOT_FOUND);
    }

    let response: Response;
    try {
      response = await fetch('https://api.hubapi.com/oauth/v3/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: hubspotInstallRedirectUri(),
          code,
        }),
        signal: AbortSignal.timeout(30000),
      });
    } catch (err) {
      // timeout or network failure, fetch rejects instead of answering
      throw new HttpException(
        'Could not reach HubSpot to finish installing Postiz, please try again',
        HttpStatus.BAD_GATEWAY,
        { cause: err }
      );
    }

    if (!response.ok) {
      const value = await response.json().catch(() => null);
      throw new HttpException(
        `Could not finish installing Postiz in HubSpot${
          value?.message ? `: ${value.message}` : ''
        }`,
        HttpStatus.BAD_REQUEST
      );
    }

    await response.body?.cancel();
  }

  // null when the relay is off or the token is unknown or revoked
  async getSelfHostedByAccessToken(token: string) {
    if (!selfHostedRelayEnabled()) {
      return null;
    }

    const authorization =
      await this._oauthRepository.findSelfHostedByAccessToken(
        AuthService.fixedEncryption(token)
      );
    if (!authorization) {
      return null;
    }

    return {
      id: authorization.id,
      mcpUrl: authorization.mcpUrl,
      apiKey: AuthService.fixedDecryption(authorization.apiKey),
    };
  }

  deleteSelfHostedAuthorization(id: string) {
    return this._oauthRepository.deleteSelfHostedAuthorization(id);
  }

  async getOrgByOAuthToken(token: string) {
    const encrypted = AuthService.fixedEncryption(token);
    return this._oauthRepository.findByAccessToken(encrypted);
  }

  async getUserInfo(authorization?: string) {
    if (!enableOidcEmailClaims()) {
      throw new HttpException(
        {
          error: 'not_found',
          error_description: 'OIDC email claims are not enabled',
        },
        HttpStatus.NOT_FOUND
      );
    }

    const token = extractBearerToken(authorization);
    if (!token) {
      throw new HttpException(
        { error: 'invalid_token', error_description: 'Bearer token required' },
        HttpStatus.UNAUTHORIZED
      );
    }

    if (token.startsWith('psh_')) {
      return this.getSelfHostedUserInfo(token);
    }

    const authorizationRecord = await this.getOrgByOAuthToken(token);
    if (!authorizationRecord) {
      throw new HttpException(
        { error: 'invalid_token', error_description: 'Token is invalid or revoked' },
        HttpStatus.UNAUTHORIZED
      );
    }

    if (!this.allowsEmailClaims(authorizationRecord.oauthApp)) {
      throw new HttpException(
        {
          error: 'insufficient_scope',
          error_description:
            'This OAuth client is not authorized to access email claims',
        },
        HttpStatus.FORBIDDEN
      );
    }

    const { user } = authorizationRecord;
    return {
      sub: user.id,
      email: user.email,
      email_verified: user.activated,
    };
  }

  // A self-hosted connection has no cloud user: the subject is the connection
  // and the email is the one typed on the consent screen, which nobody verified
  private async getSelfHostedUserInfo(token: string) {
    const selfHosted = selfHostedRelayEnabled()
      ? await this._oauthRepository.findSelfHostedUserInfo(
          AuthService.fixedEncryption(token)
        )
      : null;
    if (!selfHosted) {
      throw new HttpException(
        { error: 'invalid_token', error_description: 'Token is invalid or revoked' },
        HttpStatus.UNAUTHORIZED
      );
    }

    if (!this.allowsEmailClaims(selfHosted.oauthApp)) {
      throw new HttpException(
        {
          error: 'insufficient_scope',
          error_description:
            'This OAuth client is not authorized to access email claims',
        },
        HttpStatus.FORBIDDEN
      );
    }

    return {
      sub: selfHosted.id,
      ...(selfHosted.email
        ? { email: selfHosted.email, email_verified: false }
        : {}),
    };
  }

  async getApprovedApps(userId: string) {
    return this._oauthRepository.getApprovedApps(userId);
  }

  async revokeApp(userId: string, authId: string) {
    await this._oauthRepository.revokeAuthorization(userId, authId);
    return { success: true };
  }
}
