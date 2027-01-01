import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OAuthService } from '@post0/nestjs-libraries/database/prisma/oauth/oauth.service';
import { GetUserFromRequest } from '@post0/nestjs-libraries/user/user.from.request';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { User, Organization } from '@prisma/client';
import {
  AuthorizeOAuthQueryDto,
  ApproveOAuthDto,
} from '@post0/nestjs-libraries/dtos/oauth/authorize-oauth.dto';
import { TokenExchangeDto } from '@post0/nestjs-libraries/dtos/oauth/token-exchange.dto';
import { RegisterClientDto } from '@post0/nestjs-libraries/dtos/oauth/register-client.dto';
import { launchpadMcpUrl } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { extractBasicCredentials } from '@post0/nestjs-libraries/chat/oauth-types';

const redirectHost = (redirectUri: string) => {
  try {
    const url = new URL(redirectUri);
    return url.host || url.protocol.replace(/:$/, '');
  } catch {
    return redirectUri;
  }
};

@ApiTags('OAuth')
@Controller('/oauth')
export class OAuthController {
  constructor(private _oauthService: OAuthService) {}

  // RFC 7591 Dynamic Client Registration for the MCP endpoints
  // (/mcp-oauth-dynamic, /mcp-oauth-chatgpt and /mcp-launchcoco). Rate limited per IP by
  // ThrottlerBehindProxyGuard.
  @Post('/register')
  @HttpCode(201)
  async register(@Body() body: RegisterClientDto) {
    return this._oauthService.registerDynamicClient(body);
  }

  @Get('/authorize')
  async authorize(@Query() query: AuthorizeOAuthQueryDto) {
    const app = await this._oauthService.validateAuthorizationRequest(
      query.client_id,
      {
        redirectUri: query.redirect_uri,
        codeChallenge: query.code_challenge,
        codeChallengeMethod: query.code_challenge_method,
        resource: query.resource,
        scope: query.scope,
      }
    );

    return {
      app: {
        name: app.name,
        description: app.description,
        picture: app.picture,
        clientId: app.clientId,
        redirectUrl: app.dynamic ? query.redirect_uri : app.redirectUrl,
        // Self-registered clients choose their own name, so the consent
        // screen labels them and shows where the user will be sent
        dynamic: !!app.dynamic,
        redirectHost: redirectHost(query.redirect_uri),
        // the tokens it gets only work on the launch site, so the consent
        // screen asks for that and not for the channels
        launchpad: !!query.resource && query.resource === launchpadMcpUrl(),
      },
      state: query.state,
    };
  }

  @Post('/token')
  @HttpCode(200)
  async token(
    @Body() body: TokenExchangeDto,
    @Headers('authorization') authorization?: string
  ) {
    if (
      body.grant_type !== 'authorization_code' &&
      body.grant_type !== 'refresh_token'
    ) {
      throw new HttpException(
        { error: 'unsupported_grant_type' },
        HttpStatus.BAD_REQUEST
      );
    }

    const basic = extractBasicCredentials(authorization);
    const clientId = basic?.clientId || body.client_id;
    if (!clientId) {
      throw new HttpException(
        { error: 'invalid_client' },
        HttpStatus.UNAUTHORIZED
      );
    }

    if (body.grant_type === 'refresh_token') {
      if (!body.refresh_token) {
        throw new HttpException(
          { error: 'invalid_request' },
          HttpStatus.BAD_REQUEST
        );
      }
      return this._oauthService.refreshAccessToken(
        body.refresh_token,
        clientId,
        basic?.clientSecret || body.client_secret,
        body.resource,
        body.scope
      );
    }

    if (!body.code || !body.code_verifier || !body.redirect_uri) {
      throw new HttpException(
        { error: 'invalid_request' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this._oauthService.exchangeCodeForToken(
      body.code,
      clientId,
      basic?.clientSecret || body.client_secret,
      body.code_verifier,
      body.redirect_uri,
      body.resource,
      body.scope
    );
  }
}

@ApiTags('OAuth')
@Controller('/oauth')
export class OAuthAuthorizedController {
  constructor(private _oauthService: OAuthService) {}

  @Get('/account')
  account(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: Organization
  ) {
    return {
      email: user.email,
      workspaceName: org.name,
    };
  }

  @Post('/authorize')
  async approveOrDeny(
    @Body() body: ApproveOAuthDto,
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: Organization
  ) {
    const app = await this._oauthService.validateAuthorizationRequest(
      body.client_id,
      {
        redirectUri: body.redirect_uri,
        codeChallenge: body.code_challenge,
        codeChallengeMethod: body.code_challenge_method,
        resource: body.resource,
        scope: body.scope,
      }
    );

    if (body.action === 'deny') {
      const redirectUrl = new URL(body.redirect_uri);
      redirectUrl.searchParams.set('error', 'access_denied');
      if (body.state) {
        redirectUrl.searchParams.set('state', body.state);
      }
      return { redirect: redirectUrl.toString() };
    }

    const code = await this._oauthService.createAuthorizationCode(
      app.id,
      user.id,
      org.id,
      {
        redirectUri: body.redirect_uri,
        codeChallenge: body.code_challenge,
        codeChallengeMethod: body.code_challenge_method,
        resource: body.resource,
        scope: body.scope,
      }
    );

    const redirectUrl = new URL(body.redirect_uri);
    redirectUrl.searchParams.set('code', code);
    if (body.state) {
      redirectUrl.searchParams.set('state', body.state);
    }
    return { redirect: redirectUrl.toString() };
  }
}
