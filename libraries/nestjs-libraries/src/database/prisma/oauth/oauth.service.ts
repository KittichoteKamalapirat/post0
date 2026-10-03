import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { OAuthRepository } from '@gitroom/nestjs-libraries/database/prisma/oauth/oauth.repository';
import { CreateOAuthAppDto } from '@gitroom/nestjs-libraries/dtos/oauth/create-oauth-app.dto';
import { UpdateOAuthAppDto } from '@gitroom/nestjs-libraries/dtos/oauth/update-oauth-app.dto';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { createHash, timingSafeEqual } from 'crypto';

type AuthorizationRequest = {
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  resource: string;
  scope?: string;
};

const mcpScopes = ['mcp:read', 'mcp:write'] as const;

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
    if (request.redirectUri !== app.redirectUrl) {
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
    if (request.resource !== this.chatGptResource()) {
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
      resource: request.resource,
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
    resource: string,
    scope?: string
  ) {
    const app = await this._oauthRepository.getAppByClientId(clientId);
    if (!app) {
      throw new HttpException(
        { error: 'invalid_client' },
        HttpStatus.UNAUTHORIZED
      );
    }

    if (
      !clientSecret ||
      app.clientSecret !== AuthService.fixedEncryption(clientSecret)
    ) {
      throw new HttpException(
        { error: 'invalid_client' },
        HttpStatus.UNAUTHORIZED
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

    this.verifyCodeGrant(auth, codeVerifier, redirectUri, resource, scope);

    const token = 'pos_' + makeSecureId(40);
    const encryptedToken = AuthService.fixedEncryption(token);
    const consumed = await this._oauthRepository.consumeAuthorizationCode(
      auth.id,
      encryptedCode,
      encryptedToken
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

    return {
      id: auth.organizationId,
      cus: auth.organization.paymentId,
      access_token: token,
      token_type: 'bearer',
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
    resource: string,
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
    if (!resource || authorization.resource !== resource) {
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

  private chatGptResource() {
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (!backendUrl) {
      throw new HttpException(
        'OAuth backend URL is not configured',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
    return new URL(
      `${backendUrl.replace(/\/$/, '')}/mcp-oauth-chatgpt`
    ).toString();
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
