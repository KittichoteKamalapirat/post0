import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ThrottlerRealIpGuard } from '@post0/nestjs-libraries/throttler/throttler.provider';
import { Response, Request } from 'express';

import { CreateOrgUserDto } from '@post0/nestjs-libraries/dtos/auth/create.org.user.dto';
import { LoginUserDto } from '@post0/nestjs-libraries/dtos/auth/login.user.dto';
import { AuthService } from '@post0/backend/services/auth/auth.service';
import { ForgotReturnPasswordDto } from '@post0/nestjs-libraries/dtos/auth/forgot-return.password.dto';
import { ForgotPasswordDto } from '@post0/nestjs-libraries/dtos/auth/forgot.password.dto';
import { ResendActivationDto } from '@post0/nestjs-libraries/dtos/auth/resend-activation.dto';
import { ApiTags } from '@nestjs/swagger';
import { EmailService } from '@post0/nestjs-libraries/services/email.service';
import { RealIP } from 'nestjs-real-ip';
import { UserAgent } from '@post0/nestjs-libraries/user/user.agent';
import { Provider } from '@prisma/client';
import { makeSecureId } from '@post0/nestjs-libraries/services/make.secure.id';
import * as Sentry from '@sentry/nestjs';
import { NativeAuthDto } from '@post0/nestjs-libraries/dtos/auth/native-auth.dto';
import { FarcasterProvider } from '@post0/nestjs-libraries/integrations/social/farcaster.provider';
import { launchpadUrl } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { AttributionService } from '@post0/nestjs-libraries/services/attribution/attribution.service';

@ApiTags('Auth')
@Controller('/auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private _authService: AuthService,
    private _emailService: EmailService,
    private _attributionService: AttributionService
  ) {}

  @Get('/can-register')
  async canRegister() {
    return {
      register: await this._authService.canRegister(Provider.LOCAL as string),
    };
  }

  // URL parameters the app keeps until sign-up for the attribution tools
  @Get('/attribution')
  attribution() {
    return {
      params: this._attributionService.queryParams(),
    };
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 10, ttl: 3600000 } })
  @Post('/register')
  async register(
    @Req() req: Request,
    @Body() body: CreateOrgUserDto,
    @Res({ passthrough: false }) response: Response,
    @RealIP() ip: string,
    @UserAgent() userAgent: string
  ) {
    try {
      const getOrgFromCookie = this._authService.getOrgFromCookie(
        req?.cookies?.org
      );

      const { jwt, addedOrg, created, organizationId } = await this._authService.routeAuth(
        body.provider,
        body,
        ip,
        userAgent,
        getOrgFromCookie,
        await this._authService.getPost0GuestFromCookie(req?.cookies?.auth)
      );

      const activationRequired =
        body.provider === 'LOCAL' && this._emailService.hasProvider();

      if (activationRequired) {
        response.header('activate', 'true');
        response.status(200).json({ activate: true });
        return;
      }

      response.cookie('auth', jwt, {
        ...(!process.env.NOT_SECURED
          ? {
              secure: true,
              httpOnly: true,
              sameSite: 'none',
            }
          : {}),
        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      });

      if (process.env.NOT_SECURED) {
        response.header('auth', jwt);
      }

      if (typeof addedOrg !== 'boolean' && addedOrg?.organizationId) {
        response.cookie('showorg', addedOrg.organizationId, {
          ...(!process.env.NOT_SECURED
            ? {
                secure: true,
                httpOnly: true,
                sameSite: 'none',
              }
            : {}),
          expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
        });

        if (process.env.NOT_SECURED) {
          response.header('showorg', addedOrg.organizationId);
        }
      }

      if (organizationId) {
        response.cookie('showorg', organizationId, {
          ...(!process.env.NOT_SECURED
            ? { secure: true, httpOnly: true, sameSite: 'none' as const }
            : {}),
          expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
        });
      }

      if (created) {
        Sentry.metrics.count('new_user', 1);
      }
      response.header('onboarding', 'true');
      response.status(200).json({
        register: true,
      });
    } catch (e: any) {
      response.status(400).type('text/plain').send(e.message);
    }
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 20, ttl: 900000 } })
  @Post('/login')
  async login(
    @Req() req: Request,
    @Body() body: LoginUserDto,
    @Res({ passthrough: false }) response: Response,
    @RealIP() ip: string,
    @UserAgent() userAgent: string
  ) {
    try {
      const getOrgFromCookie = this._authService.getOrgFromCookie(
        req?.cookies?.org
      );

      const { jwt, addedOrg, organizationId } = await this._authService.routeAuth(
        body.provider,
        body,
        ip,
        userAgent,
        getOrgFromCookie,
        await this._authService.getPost0GuestFromCookie(req?.cookies?.auth)
      );

      response.cookie('auth', jwt, {
        ...(!process.env.NOT_SECURED
          ? {
              secure: true,
              httpOnly: true,
              sameSite: 'none',
            }
          : {}),
        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      });

      if (process.env.NOT_SECURED) {
        response.header('auth', jwt);
      }

      if (typeof addedOrg !== 'boolean' && addedOrg?.organizationId) {
        response.cookie('showorg', addedOrg.organizationId, {
          ...(!process.env.NOT_SECURED
            ? {
                secure: true,
                httpOnly: true,
                sameSite: 'none',
              }
            : {}),
          expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
        });

        if (process.env.NOT_SECURED) {
          response.header('showorg', addedOrg.organizationId);
        }
      }

      if (organizationId) {
        response.cookie('showorg', organizationId, {
          ...(!process.env.NOT_SECURED
            ? { secure: true, httpOnly: true, sameSite: 'none' as const }
            : {}),
          expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
        });
      }

      response.header('reload', 'true');
      response.status(200).json({
        login: true,
      });
    } catch (e: any) {
      response.status(400).type('text/plain').send(e.message);
    }
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 30, ttl: 900000 } })
  @Post('/native')
  async native(
    @Req() request: Request,
    @Body() body: NativeAuthDto,
    @Res({ passthrough: false }) response: Response,
    @RealIP() ip: string,
    @UserAgent() userAgent: string
  ) {
    try {
      const { jwt, organizationId } = await this._authService.routeNativeAuth(
        body,
        ip,
        userAgent,
        await this._authService.getPost0GuestFromCookie(request.cookies?.auth)
      );

      response.cookie('auth', jwt, {
        ...(!process.env.NOT_SECURED
          ? {
              secure: true,
              httpOnly: true,
              sameSite: 'none' as const,
            }
          : {}),
        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      });

      if (process.env.NOT_SECURED) {
        response.header('auth', jwt);
      }

      if (organizationId) {
        response.cookie('showorg', organizationId, {
          ...(!process.env.NOT_SECURED
            ? { secure: true, httpOnly: true, sameSite: 'none' as const }
            : {}),
          expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
        });
      }

      response.header('reload', 'true');
      response.status(200).json({ login: true });
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : 'Unknown authentication error';
      this.logger.warn(
        `Native authentication rejected (${body.provider}): ${reason}`
      );
      Sentry.captureException(error);
      response.status(400).send('Invalid native authentication');
    }
  }

  @Post('/guest')
  @Throttle({ default: { limit: 100, ttl: 86_400_000 } })
  async guest(
    @Req() request: Request,
    @Res({ passthrough: false }) response: Response,
    @RealIP() ip: string,
    @UserAgent() userAgent: string
  ) {
    const existingGuest = await this._authService.getPost0GuestFromCookie(request.cookies?.auth);
    if (existingGuest) {
      response.status(200).json({ guest: true });
      return;
    }
    // A signed-in account is never replaced by a new guest (the app can
    // reach this while it couldn't check the saved session)
    if (await this._authService.hasAccountSession(request.cookies?.auth)) {
      response.status(409).json({ message: 'Already signed in' });
      return;
    }
    const { jwt } = await this._authService.createPost0Guest(ip, userAgent);
    response.cookie('auth', jwt, {
      ...(!process.env.NOT_SECURED
        ? { secure: true, httpOnly: true, sameSite: 'none' as const }
        : {}),
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
    });
    if (process.env.NOT_SECURED) response.header('auth', jwt);
    response.status(201).json({ guest: true });
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  @Post('/forgot')
  async forgot(@Body() body: ForgotPasswordDto) {
    try {
      await this._authService.forgot(body.email);
      return {
        forgot: true,
      };
    } catch (e) {
      return {
        forgot: false,
      };
    }
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @Post('/forgot-return')
  async forgotReturn(@Body() body: ForgotReturnPasswordDto) {
    const reset = await this._authService.forgotReturn(body);
    return {
      reset: !!reset,
    };
  }

  @Get('/oauth-mobile-callback')
  mobileCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res({ passthrough: false }) response: Response
  ) {
    const scheme = process.env.MOBILE_APP_SCHEME || 'post0://auth/callback';
    const params = new URLSearchParams();
    if (code) params.set('code', code);
    if (state) params.set('state', state);
    return response.redirect(302, `${scheme}?${params.toString()}`);
  }

  @Get('/oauth/:provider')
  async oauthLink(
    @Param('provider') provider: string,
    @Query() query: any,
    @Res({ passthrough: true }) response: Response
  ) {
    const state = `login-${makeSecureId(16)}`;
    response.cookie('oauth_state', state, {
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      expires: new Date(Date.now() + 1000 * 60 * 10),
    });

    return this._authService.oauthLink(provider, { ...query, state });
  }

  // Signing in on the launch site, which has its own address. The browser asks
  // here, gets a pass from the app where the account is, and finishes below
  @Get('/launchpad')
  launchpadSignIn(
    @Query('path') path: string,
    @Res({ passthrough: false }) response: Response
  ) {
    if (!launchpadUrl()) {
      return response.status(404).send();
    }
    const state = makeSecureId(32);
    // only ever a page of the launch site
    const back = /^\/[\w-]*$/.test(path) ? path : '/';
    response.cookie('launchpad', `${state}:${back}`, {
      ...(!process.env.NOT_SECURED ? { secure: true } : {}),
      httpOnly: true,
      sameSite: 'lax',
      // long enough to sign up and confirm the email
      expires: new Date(Date.now() + 1000 * 60 * 60),
    });
    return response.redirect(
      302,
      `${process.env.FRONTEND_URL}/launchpad/signin?state=${state}`
    );
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 60, ttl: 900000 } })
  @Get('/launchpad/finish')
  async launchpadFinish(
    @Req() req: Request,
    @Query('pass') pass: string,
    @Res({ passthrough: false }) response: Response
  ) {
    if (!launchpadUrl()) {
      return response.status(404).send();
    }
    const [state, back] = String(req.cookies?.launchpad ?? '').split(':');
    const session = await this._authService.launchpadSession(
      String(pass),
      state
    );
    response.clearCookie('launchpad');
    if (!session) {
      return response.redirect(302, launchpadUrl());
    }
    for (const [name, value] of [
      ['auth', session.jwt],
      ['showorg', session.organizationId],
    ]) {
      response.cookie(name, value, {
        ...(!process.env.NOT_SECURED
          ? {
              secure: true,
              httpOnly: true,
              sameSite: 'none',
            }
          : {}),
        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      });
    }
    return response.redirect(302, `${launchpadUrl()}${back}`);
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 20, ttl: 900000 } })
  @Post('/activate')
  async activate(
    @Body('code') code: string,
    @Body('datafast_visitor_id') datafast_visitor_id: string,
    @Res({ passthrough: false }) response: Response
  ) {
    const activate = await this._authService.activate(
      code,
      datafast_visitor_id
    );
    if (!activate) {
      return response.status(200).json({ can: false });
    }

    response.cookie('auth', activate, {
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
    });

    if (process.env.NOT_SECURED) {
      response.header('auth', activate);
    }

    response.header('onboarding', 'true');

    return response.status(200).json({ can: true });
  }

  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  @Post('/resend-activation')
  async resendActivation(@Body() body: ResendActivationDto) {
    try {
      await this._authService.resendActivationEmail(body.email);
      return {
        success: true,
      };
    } catch (e: any) {
      return {
        success: false,
        message: e.message,
      };
    }
  }

  // public and creates a signer at Neynar per call, so cap it per client
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 30, ttl: 3600000 } })
  @Post('/farcaster/signer')
  async farcasterSigner() {
    try {
      return await new FarcasterProvider().createSigner();
    } catch (err: any) {
      return { error: err.message || 'Failed to create signer' };
    }
  }

  // the modal polls every 2s for up to 10 minutes, so leave room for that
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 1000, ttl: 3600000 } })
  @Get('/farcaster/signer')
  async farcasterSignerStatus(@Query('signerUuid') signerUuid: string) {
    try {
      return await new FarcasterProvider().signerStatus(signerUuid);
    } catch (err: any) {
      return { error: err.message || 'Failed to check signer' };
    }
  }

  @Post('/oauth/:provider/redirect')
  oauthRedirect(
    @Param('provider') provider: string,
    @Body('code') code: string,
    @Body('state') state: string,
    @Res({ passthrough: false }) response: Response
  ) {
    if (!code) {
      return response.redirect(303, `${process.env.FRONTEND_URL}/auth/login`);
    }

    const params = new URLSearchParams();
    params.set('code', code);
    if (state) params.set('state', state);
    params.set('provider', provider.toUpperCase());
    return response.redirect(
      303,
      `${process.env.FRONTEND_URL}/auth?${params.toString()}`
    );
  }

  @Post('/oauth/:provider/exists')
  async oauthExists(
    @Req() req: Request,
    @Body('code') code: string,
    @Body('redirect_uri') redirect_uri: string,
    @Body('state') state: string,
    @Param('provider') provider: string,
    @Res({ passthrough: false }) response: Response
  ) {
    // a cross-site form post can spoof any body field, a json body cannot
    if (!req.headers['content-type']?.includes('application/json')) {
      return response.status(400).send('Invalid request');
    }

    // Existing-user OAuth login: this path doesn't run routeAuth, so read the
    // org invite cookie and join the org here too (when the invite is valid).
    // See register/login for the same logic.
    const getOrgFromCookie = this._authService.getOrgFromCookie(
      req?.cookies?.org
    );

    const { jwt, token, addedOrg, organizationId } = await this._authService.checkExists(
      provider,
      code,
      redirect_uri,
      state,
      req?.cookies?.oauth_state,
      getOrgFromCookie,
      await this._authService.getPost0GuestFromCookie(req?.cookies?.auth)
    );

    if (token) {
      return response.json({ token });
    }

    response.cookie('auth', jwt, {
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
    });

    if (process.env.NOT_SECURED) {
      response.header('auth', jwt);
    }

    const activeOrg = typeof addedOrg !== 'boolean' && addedOrg?.organizationId
      ? addedOrg.organizationId
      : organizationId;
    if (activeOrg) {
      response.cookie('showorg', activeOrg, {
        ...(!process.env.NOT_SECURED
          ? {
              secure: true,
              httpOnly: true,
              sameSite: 'none',
            }
          : {}),
        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      });

      if (process.env.NOT_SECURED) {
        response.header('showorg', activeOrg);
      }
    }

    response.header('reload', 'true');

    response.status(200).json({
      login: true,
    });
  }
}
