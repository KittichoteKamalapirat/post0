import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { AuthService } from '@post0/helpers/auth/auth.service';
import { User } from '@prisma/client';
import { OrganizationService } from '@post0/nestjs-libraries/database/prisma/organizations/organization.service';
import { UsersService } from '@post0/nestjs-libraries/database/prisma/users/users.service';
import { getCookieUrlFromDomain } from '@post0/helpers/subdomain/subdomain.management';
import { HttpForbiddenException } from '@post0/nestjs-libraries/services/exception.filter';
import { MastraService } from '@post0/nestjs-libraries/chat/mastra.service';
import { makeSecureId } from '@post0/nestjs-libraries/services/make.secure.id';
import {
  isLaunchpadHost,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { setSentryUserContext } from '@post0/nestjs-libraries/sentry/initialize.sentry';

const SESSION_COOKIES = ['auth', 'showorg', 'impersonate'];

// Session cookies are host-only, so post0.ai and dev.post0.ai keep separate
// sessions. Older builds scoped them to the parent domain (".post0.ai"), where
// one environment's cookie overwrote the other's; browsers still hold those,
// so expire both scopes.
export const clearSessionCookies = (res: Response, names = SESSION_COOKIES) => {
  const legacyDomain = getCookieUrlFromDomain(process.env.FRONTEND_URL!);
  for (const name of names) {
    for (const domain of [undefined, legacyDomain]) {
      res.cookie(name, '', {
        domain,
        ...(!process.env.NOT_SECURED
          ? {
              secure: true,
              httpOnly: true,
              sameSite: 'none',
            }
          : {}),
        expires: new Date(0),
        maxAge: -1,
      });
    }
  }
};

export const removeAuth = (res: Response) => {
  clearSessionCookies(res, ['auth']);
  res.header('logout', 'true');
};

// The browser that asks for a channel connection keeps a cookie, stored with
// the connection state: when the platform sends another browser back, that
// one is asked before the channel is connected
export const connectBrowser = (req: Request, res: Response) => {
  const browser = req.cookies?.connect || makeSecureId(32);
  res.cookie('connect', browser, {
    ...(!process.env.NOT_SECURED
      ? {
          secure: true,
          httpOnly: true,
          sameSite: 'none',
        }
      : {}),
    expires: new Date(Date.now() + 1000 * 60 * 60),
  });
  return browser;
};

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

const trustedOrigins = () =>
  [process.env.FRONTEND_URL, process.env.MAIN_URL, 'http://localhost:6274']
    .filter((f): f is string => !!f)
    .map((f) => f.trim().replace(/\/+$/, '').toLowerCase());

// The session cookie travels with every request the browser makes, so a write
// that relies on it must come from our own pages. The `auth` header (native
// app, server-side rendering) is set on purpose by the caller and is exempt,
// as is a client that is not a browser (no Origin, no Sec-Fetch-Site).
export const isTrustedSessionRequest = (req: Request) => {
  if (SAFE_METHODS.includes(req.method) || req.headers.auth) {
    return true;
  }
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite === 'same-origin' || fetchSite === 'none') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) {
    return !fetchSite;
  }
  return (
    trustedOrigins().includes(origin.toLowerCase()) ||
    // the launch site has its own address, trusted for requests to itself only
    (isLaunchpadHost(req.headers.host) && origin === launchpadUrl())
  );
};

@Injectable()
export class AuthMiddleware implements NestMiddleware {
  constructor(
    private _organizationService: OrganizationService,
    private _userService: UsersService
  ) {}
  async use(req: Request, res: Response, next: NextFunction) {
    const auth = req.headers.auth || req.cookies.auth;
    if (!auth) {
      throw new HttpForbiddenException();
    }
    if (!isTrustedSessionRequest(req)) {
      // Not HttpForbiddenException: that one signs the visitor out.
      throw new ForbiddenException();
    }
    try {
      // Verify the JWT signature only. Never trust authorization-relevant
      // claims (id, isSuperAdmin, activated) from the token body — always
      // re-resolve the user from the database using the id.
      const payload = AuthService.verifySessionJWT<User & { post0Native?: boolean }>(auth);
      const orgHeader = req.cookies.showorg || req.headers.showorg;

      if (!payload?.id || typeof payload.id !== 'string') {
        throw new HttpForbiddenException();
      }

      let user = (await this._userService.getUserById(payload.id)) as User | null;

      if (!user) {
        throw new HttpForbiddenException();
      }

      if (!user.activated) {
        throw new HttpForbiddenException();
      }

      // Signed before the password was last reset
      if (AuthService.issuedBefore(payload, user.sessionsValidAfter)) {
        throw new HttpForbiddenException();
      }

      const impersonate = req.cookies.impersonate || req.headers.impersonate;
      if (user?.isSuperAdmin && impersonate) {
        const loadImpersonate = await this._organizationService.getUserOrg(
          impersonate
        );

        if (loadImpersonate) {
          user = loadImpersonate.user;
          user.isSuperAdmin = true;
          delete user.password;

          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-expect-error
          req.user = user;

          // @ts-ignore
          loadImpersonate.organization.users =
            loadImpersonate.organization.users.filter(
              (f) => f.userId === user.id
            );
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-expect-error
          req.org = loadImpersonate.organization;

          setSentryUserContext({
            userId: user.id,
            email: user.email,
            orgId: loadImpersonate.organization.id,
            paymentId: loadImpersonate.organization.paymentId,
          });
          next();
          return;
        }
      }

      delete user.password;
      const organization = (
        await this._organizationService.getOrgsByUserId(user.id)
      ).filter((f) => !f.users[0].disabled);
      const setOrg =
        organization.find((org) => org.id === orgHeader) ||
        organization.find((org) => org.subscription) ||
        organization[0];

      if (!setOrg) {
        throw new HttpForbiddenException();
      }

      if (!setOrg.apiKey) {
        await this._organizationService.updateApiKey(setOrg.id);
      }

      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error
      req.user = user;

      (req as Request & { post0Native?: boolean }).post0Native = payload.post0Native === true;

      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error
      req.org = setOrg;

      setSentryUserContext({
        userId: user.id,
        email: user.email,
        orgId: setOrg.id,
        paymentId: setOrg.paymentId,
      });
    } catch (err) {
      throw new HttpForbiddenException();
    }
    next();
  }
}
