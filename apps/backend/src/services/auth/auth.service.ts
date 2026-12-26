import { Injectable } from '@nestjs/common';
import { Provider, User } from '@prisma/client';
import { CreateOrgUserDto } from '@post0/nestjs-libraries/dtos/auth/create.org.user.dto';
import { LoginUserDto } from '@post0/nestjs-libraries/dtos/auth/login.user.dto';
import { UsersService } from '@post0/nestjs-libraries/database/prisma/users/users.service';
import { OrganizationService } from '@post0/nestjs-libraries/database/prisma/organizations/organization.service';
import { AuthService as AuthChecker } from '@post0/helpers/auth/auth.service';
import { AuthProviderManager } from '@post0/backend/services/auth/providers/providers.manager';
import dayjs from 'dayjs';
import { ForgotReturnPasswordDto } from '@post0/nestjs-libraries/dtos/auth/forgot-return.password.dto';
import { EmailService } from '@post0/nestjs-libraries/services/email.service';
import { NewsletterService } from '@post0/nestjs-libraries/newsletter/newsletter.service';
import { PostHogService } from '@post0/nestjs-libraries/posthog/posthog.service';
import { NativeAuthVerifierService } from '@post0/backend/services/auth/native-auth-verifier.service';
import { NativeAuthDto } from '@post0/nestjs-libraries/dtos/auth/native-auth.dto';
import { AuthIdentityService } from '@post0/nestjs-libraries/database/prisma/auth-identities/auth-identity.service';
import {
  ExternalAccountCreation,
  ExternalIdentity,
  ExternalIdentityProvider,
  normalizeEmail,
} from '@post0/nestjs-libraries/database/prisma/auth-identities/external-identity';
import { AttributionService } from '@post0/nestjs-libraries/services/attribution/attribution.service';

@Injectable()
export class AuthService {
  constructor(
    private _userService: UsersService,
    private _organizationService: OrganizationService,
    private _emailService: EmailService,
    private _providerManager: AuthProviderManager,
    private _nativeAuthVerifier: NativeAuthVerifierService,
    private _authIdentityService: AuthIdentityService,
    private _attributionService: AttributionService
  ) {}
  async canRegister(provider: string) {
    if (
      process.env.DISABLE_REGISTRATION !== 'true' ||
      provider === Provider.GENERIC
    ) {
      return true;
    }

    return (await this._organizationService.getCount()) === 0;
  }

  async routeAuth(
    provider: Provider,
    body: CreateOrgUserDto | LoginUserDto,
    ip: string,
    userAgent: string,
    addToOrg?: boolean | { orgId: string; role: 'USER' | 'ADMIN'; id: string },
    guestUserId?: string
  ) {
    if (provider === Provider.LOCAL) {
      const email = normalizeEmail(body.email);
      if (process.env.DISALLOW_PLUS && email.includes('+')) {
        throw new Error('Email with plus sign is not allowed');
      }
      body.email = email;
      const user = await this._userService.getUserByEmail(email);
      if (body instanceof CreateOrgUserDto) {
        if (user) {
          throw new Error('Email already exists');
        }

        if (!(await this.canRegister(provider))) {
          throw new Error('Registration is disabled');
        }

        const create = guestUserId
          ? null
          : await this._organizationService.createLocalOrganizationAndUser(
              body, ip, userAgent
            );
        const guestRegistration = guestUserId
          ? await this._authIdentityService.registerGuestLocal(
              guestUserId, email, AuthChecker.hashPassword(body.password),
              !this._emailService.hasProvider()
            )
          : null;
        const registeredUser = guestRegistration?.user ?? create!.users[0].user;

        this._attributionService
          .lead(registeredUser, body.attribution)
          .catch((err) => {});
        // a guest only exists in the iOS app; it registers in the web sheet
        PostHogService.capture(registeredUser.id, 'signed_up', {
          method: 'email',
          client: guestUserId ? 'ios' : 'web',
        });

        const addedOrg =
          addToOrg && typeof addToOrg !== 'boolean'
            ? await this._organizationService.addUserToOrg(
              registeredUser.id,
                addToOrg.id,
                addToOrg.orgId,
                addToOrg.role
              )
            : false;

        const obj = {
          addedOrg,
          jwt: await this.jwt(registeredUser),
          created: true,
          organizationId: guestRegistration?.organizationId,
        };
        await this._emailService.sendEmailSync(
          body.email,
          'Activate your account',
          `Click <a href="${process.env.FRONTEND_URL}/auth/activate/${this.activationToken(registeredUser)}">here</a> to activate your account`
        );
        return obj;
      }

      if (
        !user?.password ||
        !AuthChecker.comparePassword(body.password, user.password)
      ) {
        throw new Error('Invalid user name or password');
      }

      // Existing user logging in with a valid team invite: join the inviting
      // org. Done BEFORE the activation gate on purpose, so a not-yet-activated
      // user still gets the membership recorded -- the same model as a brand-new
      // signup via invite, which is also added to the org while still
      // unactivated. Activation remains required to actually use it: the throw
      // below (and the auth middleware) keep an unactivated user out until they
      // verify their email.
      const addedOrg =
        addToOrg && typeof addToOrg !== 'boolean'
          ? await this._organizationService.addUserToOrg(
              user.id,
              addToOrg.id,
              addToOrg.orgId,
              addToOrg.role
            )
          : false;

      if (!user.activated) {
        throw new Error('User is not activated');
      }

      const claimedOrganizationId = guestUserId
        ? await this._authIdentityService.claimGuestForUser(guestUserId, user.id)
        : undefined;
      return {
        addedOrg,
        jwt: await this.jwt(user),
        created: false,
        organizationId: guestUserId
          ? await this.afterGuestClaim(user.id, claimedOrganizationId)
          : undefined,
      };
    }

    const resolved = await this.loginOrRegisterProvider(
      provider,
      body as CreateOrgUserDto,
      ip,
      userAgent,
      guestUserId
    );

    const addedOrg =
      addToOrg && typeof addToOrg !== 'boolean'
        ? await this._organizationService.addUserToOrg(
            resolved.user.id,
            addToOrg.id,
            addToOrg.orgId,
            addToOrg.role
          )
        : false;
    return {
      addedOrg,
      jwt: await this.jwt(resolved.user),
      created: resolved.created,
      organizationId: guestUserId && !resolved.created
        ? await this.afterGuestClaim(resolved.user.id, resolved.organizationId)
        : guestUserId ? resolved.organizationId : undefined,
    };
  }

  async routeNativeAuth(body: NativeAuthDto, ip: string, userAgent: string, guestUserId?: string) {
    const identity = await this._nativeAuthVerifier.verify(body);
    const resolved = guestUserId
      ? await this._authIdentityService.claimGuest(identity, guestUserId)
      : await this.resolveExternalIdentity(identity, {
          company: 'My workspace',
          ip,
          userAgent,
        });

    if (resolved.created) {
      PostHogService.capture(resolved.user.id, 'signed_up', {
        method: String(identity.provider).toLowerCase(),
        client: 'ios',
      });
    }
    if (resolved.created && identity.email) {
      await NewsletterService.register(identity.email.address);
    }

    return { jwt: await this.jwt(resolved.user, true), created: resolved.created,
      organizationId: guestUserId && !resolved.created
        ? await this.afterGuestClaim(resolved.user.id, resolved.organizationId)
        : resolved.organizationId };
  }

  private async afterGuestClaim(member: string, claimed?: string) {
    const memberships = await this._organizationService.getOrgsByUserId(member, true);
    const existing = memberships.filter((org) =>
      !org.post0Guest && org.id !== claimed && org.users[0]?.disabled === false
    );
    // Keep the claimed workspace intact, including any drafts created before sign-in.
    return existing.find((org) => org._count.Integration > 0)?.id
      ?? existing.find((org) => org.subscription)?.id
      ?? existing[0]?.id
      ?? claimed;
  }

  async createPost0Guest(ip: string, userAgent: string) {
    const guest = await this._organizationService.createPost0Guest(ip, userAgent);
    return { jwt: await this.jwt(guest.users[0].user, true) };
  }

  async getPost0GuestFromCookie(cookie?: string): Promise<string | undefined> {
    if (!cookie) return undefined;
    try {
      const payload = AuthChecker.verifySessionJWT<{ id?: string; post0Native?: boolean }>(cookie);
      if (!payload?.id || !payload.post0Native) return undefined;
      const user = await this._userService.getUserById(payload.id);
      return user?.post0Guest ? user.id : undefined;
    } catch {
      return undefined;
    }
  }

  // True when the cookie is a working session of a real (not guest) account.
  async hasAccountSession(cookie?: string): Promise<boolean> {
    if (!cookie) return false;
    try {
      const payload = AuthChecker.verifySessionJWT<{ id?: string }>(cookie);
      if (typeof payload?.id !== 'string') return false;
      const user = await this._userService.getUserById(payload.id);
      return !!user && !user.post0Guest && !!user.activated;
    } catch {
      return false;
    }
  }

  public getOrgFromCookie(cookie?: string) {
    if (!cookie) {
      return false;
    }

    try {
      const getOrg: any = AuthChecker.verifyJWT(cookie);
      if (
        typeof getOrg.orgId !== 'string' ||
        typeof getOrg.id !== 'string' ||
        !['USER', 'ADMIN'].includes(getOrg.role) ||
        !getOrg.timeLimit ||
        dayjs(getOrg.timeLimit).isBefore(dayjs())
      ) {
        return false;
      }

      return getOrg as {
        email: string;
        role: 'USER' | 'ADMIN';
        orgId: string;
        id: string;
      };
    } catch (err) {
      return false;
    }
  }

  private async loginOrRegisterProvider(
    provider: Provider,
    body: CreateOrgUserDto,
    ip: string,
    userAgent: string,
    guestUserId?: string
  ) {
    const providerInstance = this._providerManager.getProvider(provider);
    const providerUser = await providerInstance.getUser(body.providerToken);

    if (!providerUser) {
      throw new Error('Invalid provider token');
    }

    const identity: ExternalIdentity = {
      ...providerUser,
      provider: provider as ExternalIdentityProvider,
    };
    const resolved = await this.resolveExternalIdentity(
      identity,
      body.company
        ? {
            company: body.company,
            ip,
            userAgent,
          }
        : undefined,
      guestUserId
    );

    if (resolved.created) {
      const email = identity.email?.address || '';
      PostHogService.capture(resolved.user.id, 'signed_up', {
        method: String(identity.provider).toLowerCase(),
        client: guestUserId ? 'ios' : 'web',
      });
      this._track('register', email, body.datafast_visitor_id).catch(
        (err) => {}
      );
      this._attributionService
        .lead(resolved.user, body.attribution)
        .catch((err) => {});
      if (email) {
        await NewsletterService.register(email);
      }

      try {
        if (providerInstance?.postRegistration) {
          await providerInstance.postRegistration(
            body.providerToken,
            resolved.organizationId!
          );
        }
      } catch (err) {}
    }

    return resolved;
  }

  private async resolveExternalIdentity(
    identity: ExternalIdentity,
    creation?: ExternalAccountCreation,
    guestUserId?: string
  ) {
    let resolution = await this._authIdentityService.resolve(identity);

    if (resolution.outcome === 'proofRequired') {
      throw new Error('Account ownership proof is required');
    }

    if (resolution.outcome === 'registrationRequired') {
      if (!creation) {
        throw new Error('Registration is required');
      }
      if (!(await this.canRegister(identity.provider))) {
        throw new Error('Registration is disabled');
      }
      if (guestUserId) {
        return this._authIdentityService.claimGuest(identity, guestUserId, creation);
      }
      resolution = await this._authIdentityService.resolve(identity, creation);
    }

    if (
      resolution.outcome === 'registrationRequired' ||
      resolution.outcome === 'proofRequired'
    ) {
      throw new Error('Unable to resolve external identity');
    }

    if (guestUserId) {
      const organizationId = await this._authIdentityService.claimGuestForUser(guestUserId, resolution.user.id);
      return { user: resolution.user, created: false, organizationId };
    }
    return {
      user: resolution.user,
      created: resolution.outcome === 'created',
      organizationId:
        resolution.outcome === 'created'
          ? resolution.organizationId
          : undefined,
    };
  }

  private async _track(
    name: string,
    email: string,
    datafast_visitor_id: string
  ) {
    if (email && datafast_visitor_id && process.env.DATAFAST_API_KEY) {
      try {
        await fetch('https://datafa.st/api/v1/goals', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.DATAFAST_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            datafast_visitor_id: datafast_visitor_id,
            name: name,
            metadata: {
              email,
            },
          }),
        });
      } catch (err) {}
    }
  }

  async forgot(email: string) {
    const user = await this._userService.getUserByEmail(normalizeEmail(email));
    if (!user?.password) {
      return false;
    }

    const resetValues = AuthChecker.signPurposeJWT(
      'password-reset',
      { id: user.id },
      '20m'
    );

    await this._emailService.sendEmailSync(
      user.email,
      'Reset your password',
      `You have requested to reset your password. <br />Click <a href="${process.env.FRONTEND_URL}/auth/forgot/${resetValues}">here</a> to reset your password<br />The link will expire in 20 minutes`
    );
  }

  forgotReturn(body: ForgotReturnPasswordDto) {
    const user = AuthChecker.verifyPurposeJWT<{ id: string }>(
      body.token,
      'password-reset'
    );
    if (typeof user?.id !== 'string') {
      return false;
    }

    return this._userService.updatePassword(user.id, body.password);
  }

  async activate(code: string, tracking: string) {
    // New links carry an activation token. Links sent before it carried the
    // whole signed user, so those still activate until they are used.
    const user =
      AuthChecker.verifyPurposeJWT<{
        id: string;
        activated: boolean;
        email: string;
      }>(code, 'activate') ||
      AuthChecker.verifyLegacyActivationJWT<{
        id: string;
        activated: boolean;
        email: string;
      }>(code);
    if (user && typeof user.id === 'string' && typeof user.email === 'string' && !user.activated) {
      user.email = normalizeEmail(user.email);
      const getUserAgain = await this._userService.getUserByEmail(user.email);
      if (!getUserAgain || getUserAgain.id !== user.id || getUserAgain.activated) {
        return false;
      }
      await this._userService.activateUser(user.id);
      getUserAgain.activated = true;
      this._track('register', user.email, tracking).catch((err) => {});
      await NewsletterService.register(user.email);
      return this.jwt(getUserAgain);
    }

    return false;
  }

  async resendActivationEmail(email: string) {
    const user = await this._userService.getUserByEmail(normalizeEmail(email));

    if (!user) {
      throw new Error('User not found');
    }

    if (user.activated) {
      throw new Error('Account is already activated');
    }

    await this._emailService.sendEmailSync(
      user.email,
      'Activate your account',
      `Click <a href="${process.env.FRONTEND_URL}/auth/activate/${this.activationToken(user)}">here</a> to activate your account`
    );

    return true;
  }

  oauthLink(provider: string, query?: any) {
    const providerInstance = this._providerManager.getProvider(provider);
    return providerInstance.generateLink(query);
  }

  async checkExists(
    provider: string,
    code: string,
    redirectUri?: string,
    state?: string,
    stateCookie?: string,
    addToOrg?: boolean | { orgId: string; role: 'USER' | 'ADMIN'; id: string },
    guestUserId?: string
  ) {
    // the mobile app passes redirect_uri and keeps no cookies, the web flow
    // never passes it, so the state nonce is only enforced for the web flow
    if (
      !process.env.NOT_SECURED &&
      !redirectUri &&
      (!state || state !== stateCookie)
    ) {
      throw new Error('Invalid state');
    }

    const providerInstance = this._providerManager.getProvider(provider);
    const token = await providerInstance.getToken(code, redirectUri);
    const user = await providerInstance.getUser(token);
    if (!user) {
      throw new Error('Invalid user');
    }
    const resolution = await this._authIdentityService.resolve({
      ...user,
      provider: provider as ExternalIdentityProvider,
    });
    if (
      resolution.outcome === 'authenticated' ||
      resolution.outcome === 'linked'
    ) {
      // Existing user signing in via OAuth while holding a valid team invite.
      // This path bypasses routeAuth, so join the inviting org here too (OAuth
      // accounts are always activated, so there is no activation gate to clear).
      const addedOrg =
        addToOrg && typeof addToOrg !== 'boolean'
          ? await this._organizationService.addUserToOrg(
              resolution.user.id,
              addToOrg.id,
              addToOrg.orgId,
              addToOrg.role
            )
          : false;
      const claimed = guestUserId
        ? await this._authIdentityService.claimGuestForUser(guestUserId, resolution.user.id)
        : undefined;
      return {
        jwt: await this.jwt(resolution.user),
        addedOrg,
        organizationId: guestUserId
          ? await this.afterGuestClaim(resolution.user.id, claimed)
          : undefined,
      };
    }
    if (resolution.outcome === 'proofRequired') {
      throw new Error('Account ownership proof is required');
    }

    return { token };
  }

  // The emailed activation link carries only what activate() reads, never a
  // session, so a forwarded or leaked email can't be used to sign in.
  private activationToken(user: Pick<User, 'id' | 'email'>) {
    return AuthChecker.signPurposeJWT(
      'activate',
      { id: user.id, email: user.email, activated: false },
      '7d'
    );
  }

  private async jwt(user: User, post0Native = false) {
    if (user.password) {
      delete user.password;
    }
    return AuthChecker.signJWT({ ...user, ...(post0Native ? { post0Native: true } : {}) });
  }
}
