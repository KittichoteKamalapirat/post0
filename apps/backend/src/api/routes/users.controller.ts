import type { DeletionImpact } from '@post0/nestjs-libraries/database/prisma/organizations/workspace.repository';
import { WorkspaceService } from '@post0/nestjs-libraries/database/prisma/organizations/workspace.service';
import { hasUnlimitedChannels } from '@post0/nestjs-libraries/integrations/post0-platform.policy';
import {
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { GetUserFromRequest } from '@post0/nestjs-libraries/user/user.from.request';
import { sign } from 'jsonwebtoken';
import { Organization, User } from '@prisma/client';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { PaymentService } from '@post0/nestjs-libraries/services/payment/payment.service';
import { Response, Request } from 'express';
import { AppleProvider } from '@post0/backend/services/auth/providers/apple.provider';
import { AuthService } from '@post0/backend/services/auth/auth.service';
import { AuthService as AuthChecker } from '@post0/helpers/auth/auth.service';
import { OrganizationService } from '@post0/nestjs-libraries/database/prisma/organizations/organization.service';
import { CheckPolicies } from '@post0/backend/services/auth/permissions/permissions.ability';
import { pricing } from '@post0/nestjs-libraries/database/prisma/subscriptions/pricing';
import { ApiTags } from '@nestjs/swagger';
import { UsersService } from '@post0/nestjs-libraries/database/prisma/users/users.service';
import { UserDetailDto } from '@post0/nestjs-libraries/dtos/users/user.details.dto';
import { EmailNotificationsDto } from '@post0/nestjs-libraries/dtos/users/email-notifications.dto';
import { TimezoneDto } from '@post0/nestjs-libraries/dtos/users/timezone.dto';
import { HeardFromDto } from '@post0/nestjs-libraries/dtos/users/heard-from.dto';
import { PostHogService } from '@post0/nestjs-libraries/posthog/posthog.service';
import { HttpForbiddenException } from '@post0/nestjs-libraries/services/exception.filter';
import { clearSessionCookies } from '@post0/backend/services/auth/auth.middleware';
import { RealIP } from 'nestjs-real-ip';
import { UserAgent } from '@post0/nestjs-libraries/user/user.agent';
import { TrackEnum } from '@post0/nestjs-libraries/user/track.enum';
import { TrackService } from '@post0/nestjs-libraries/track/track.service';
import { MilestonesService } from '@post0/nestjs-libraries/database/prisma/milestones/milestones.service';
import { WeeklyResultService } from '@post0/nestjs-libraries/database/prisma/weekly-result/weekly-result.service';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { applyTrackCookies } from '@post0/nestjs-libraries/track/track.cookies';
import {
  AuthorizationActions,
  Sections,
} from '@post0/backend/services/auth/permissions/permission.exception.class';

@ApiTags('User')
@Controller('/user')
export class UsersController {
  constructor(
    private readonly post0Access: Post0AccessService,
    private _subscriptionService: SubscriptionService,
    private _paymentService: PaymentService,
    private _authService: AuthService,
    private _orgService: OrganizationService,
    private _userService: UsersService,
    private readonly workspaces: WorkspaceService,
    private _trackService: TrackService
  ) {}

  @Get('/chatbase-token')
  async getChatbaseToken(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization
  ) {
    if (!process.env.CHATBASE_TOKEN) {
      throw new HttpException('Chatbase SSO is not configured', 400);
    }

    const token = sign(
      {
        user_id: organization.id,
        email: user.email,
        ...(organization.paymentId
          ? {
              stripe_accounts: [
                {
                  label: organization.name,
                  stripe_id: organization.paymentId,
                },
              ],
            }
          : {}),
      },
      process.env.CHATBASE_TOKEN,
      { expiresIn: '1h' }
    );

    return { token };
  }

  @Get('/self')
  async getSelf(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization,
    @Req() req: Request
  ) {
    if (!organization) {
      throw new HttpForbiddenException();
    }

    const workspacePlan = this.post0Access.enabled() && !user.post0Guest && !organization.post0Guest
      ? await this.post0Access.displayPlan(organization.id)
      : undefined;
    const impersonate = req.cookies.impersonate || req.headers.impersonate;
    // @ts-ignore
    return {
      ...user,
      orgId: organization.id,
      workspacePlan,
      post0Guest: user.post0Guest || organization.post0Guest === true,
      unlimitedChannels: hasUnlimitedChannels(organization.post0Guest),
      // this workspace's answer only, never the list of who has it
      seoEnabled: SeoService.enabledFor(organization.id),
      totalChannels: !process.env.STRIPE_PUBLISHABLE_KEY
        ? 10000
        : // @ts-ignore
          organization?.subscription?.totalChannels || pricing.FREE.channel,
      tier:
        // @ts-ignore
        organization?.subscription?.subscriptionTier ||
        (workspacePlan === 'stripe' || workspacePlan === 'apple'
          ? 'PRO'
          : !process.env.STRIPE_PUBLISHABLE_KEY ? 'ULTIMATE' : 'FREE'),
      // @ts-ignore
      role: organization?.users[0]?.role,
      // @ts-ignore
      isLifetime: !!organization?.subscription?.isLifetime,
      admin: !!user.isSuperAdmin,
      impersonate: !!impersonate,
      isTrailing: !process.env.STRIPE_PUBLISHABLE_KEY
        ? false
        : organization?.isTrailing,
      allowTrial: organization?.allowTrial,
      streakSince: organization?.streakSince || null,
      publicApi:
        // @ts-ignore
        organization?.users[0]?.role === 'SUPERADMIN' ||
        // @ts-ignore
        organization?.users[0]?.role === 'ADMIN'
          ? organization?.apiKey
          : '',
    };
  }

  @Get('/personal')
  async getPersonalInformation(@GetUserFromRequest() user: User) {
    return this._userService.getPersonal(user.id);
  }

  // what the site asks before it serves /seo, without the plan lookup of /self
  @Get('/seo')
  getSeo(@GetOrgFromRequest() organization: Organization) {
    return { seoEnabled: SeoService.enabledFor(organization.id) };
  }

  @Get('/impersonate')
  async getImpersonate(
    @GetUserFromRequest() user: User,
    @Query('name') name: string
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    return this._userService.getImpersonateUser(name);
  }

  @Post('/impersonate')
  async setImpersonate(
    @GetUserFromRequest() user: User,
    @Body('id') id: string,
    @Res({ passthrough: true }) response: Response
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    response.cookie('impersonate', id, {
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
      response.header('impersonate', id);
    }
  }

  @Post('/switch')
  async switchUser(
    @GetUserFromRequest() user: User,
    @Body('id') id: string,
    @Req() req: Request
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    // `user` is the impersonated account, so the admin id comes from the token.
    // Require an active impersonation session and never allow the admin's own
    // account in the swap — either would trade away the admin's login.
    const adminId = this.getRequestUserId(req);
    if (
      !id ||
      !adminId ||
      id === user.id ||
      adminId === user.id ||
      adminId === id
    ) {
      throw new HttpException('Invalid user to switch to', 400);
    }

    const { kept, switched } = await this._userService.switchUser(
      user.id,
      id,
      adminId
    );

    await this._paymentService.syncCustomerEmailsAfterSwitch([kept, switched]);

    return { success: true };
  }

  private getRequestUserId(req: Request): string | null {
    try {
      const auth = (req.headers.auth as string) || req.cookies?.auth;
      const payload = AuthChecker.verifySessionJWT<{ id?: string }>(auth);
      return payload?.id || null;
    } catch {
      return null;
    }
  }

  @Post('/personal')
  async changePersonal(
    @GetUserFromRequest() user: User,
    @Body() body: UserDetailDto
  ) {
    return this._userService.changePersonal(user.id, body);
  }

  @Get('/email-notifications')
  async getEmailNotifications(@GetUserFromRequest() user: User) {
    const [settings, orgs] = await Promise.all([
      this._userService.getEmailNotifications(user.id),
      this._orgService.getOrgsByUserId(user.id),
    ]);
    return {
      ...settings,
      // the weekly SEO email comes from any workspace the person can still open,
      // so its switch cannot go by the current one
      seoInAnyWorkspace: orgs.some(
        (org) => !org.users[0].disabled && SeoService.enabledFor(org.id)
      ),
      milestonesEnabled: MilestonesService.enabled(),
      weeklyResultEnabled: WeeklyResultService.enabled(),
    };
  }

  @Post('/email-notifications')
  async updateEmailNotifications(
    @GetUserFromRequest() user: User,
    @Body() body: EmailNotificationsDto
  ) {
    return this._userService.updateEmailNotifications(user.id, body);
  }

  @Post('/timezone')
  async updateTimezone(
    @GetUserFromRequest() user: User,
    @Body() body: TimezoneDto
  ) {
    return this._userService.updateTimezone(user.id, body);
  }

  // The onboarding question "How did you hear about Post0?". Kept on the
  // PostHog person, so every later event can be split by the answer.
  @Post('/heard-from')
  async heardFrom(
    @GetUserFromRequest() user: User,
    @Body() body: HeardFromDto,
    @Req() req: Request
  ) {
    // an admin viewing someone else's account must not answer for them
    if (!req.cookies.impersonate && !req.headers.impersonate) {
      PostHogService.capture(user.id, 'heard_from_answered', {
        source: body.source,
        $set: { heard_from: body.source },
      });
    }

    return { success: true };
  }

  @Post('/api-key/rotate')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async rotateApiKey(@GetOrgFromRequest() organization: Organization) {
    return this._orgService.updateApiKey(organization.id);
  }

  @Get('/subscription')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async getSubscription(@GetOrgFromRequest() organization: Organization) {
    const subscription = await this._paymentService.getSubscription(
      organization.id
    );

    return subscription ? { subscription } : { subscription: undefined };
  }

  @Get('/subscription/tiers')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async tiers() {
    return this._paymentService.getDefaultProvider('web').getPackages();
  }

  @Post('/join-org')
  async joinOrg(
    @GetUserFromRequest() user: User,
    @Body('org') org: string,
    @Res({ passthrough: true }) response: Response
  ) {
    const getOrgFromCookie = this._authService.getOrgFromCookie(org);

    if (!getOrgFromCookie) {
      return response.status(200).json({ id: null });
    }

    const addedOrg = await this._orgService.addUserToOrg(
      user.id,
      getOrgFromCookie.id,
      getOrgFromCookie.orgId,
      getOrgFromCookie.role
    );

    response.status(200).json({
      id: typeof addedOrg !== 'boolean' ? addedOrg.organizationId : null,
    });
  }

  @Get('/organizations')
  async getOrgs(@GetUserFromRequest() user: User) {
    return (await this._orgService.getOrgsByUserId(user.id, true))
      .filter((f) => !f.users[0].disabled)
      .map((p) => ({
        id: p.id,
        name: p.name,
        users: p.users,
        subscription: p.subscription,
        channelCount: p._count.Integration,
      }));
  }

  @Post('/workspace-name')
  async renameWorkspace(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization,
    @Body('orgId') orgId: string,
    @Body('name') value: unknown
  ) {
    if (!organization?.id || orgId !== organization.id || !user?.id || user.post0Guest) {
      throw new HttpException('Workspace is no longer available.', 409);
    }
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) {
      throw new HttpException('Enter a workspace name of 1 to 80 characters.', 400);
    }
    const result = await this._orgService.renameWorkspace(organization.id, user.id, name);
    if (result.count !== 1) {
      throw new HttpException('Only the workspace owner can rename it.', 403);
    }
    return { id: organization.id, name };
  }

  @Get('/workspace-merges')
  async workspaceMerges(@GetUserFromRequest() user: User, @GetOrgFromRequest() org: Organization) {
    if (!user?.id || user.post0Guest || !org?.id || org.post0Guest) {
      throw new HttpException('Sign in to manage workspaces.', 409);
    }
    return this.workspaces.merges(user.id, org.id);
  }

  @Get('/workspace-actions')
  async workspaceActions(@GetUserFromRequest() user: User, @GetOrgFromRequest() org: Organization) {
    if (!user?.id || user.post0Guest || !org?.id || org.post0Guest) {
      throw new HttpException('Sign in to manage workspaces.', 409);
    }
    return this.workspaces.actions(user.id, org.id);
  }

  @Post('/delete-workspace')
  async deleteWorkspace(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: Organization,
    @Body('orgId') orgId: string,
    @Body('impact') impact: DeletionImpact | undefined,
    @Res({ passthrough: true }) response: Response
  ) {
    this.requireCurrentWorkspace(user, org, orgId);
    const next = await this.workspaces.remove(user.id, orgId, impact);
    this.selectWorkspace(response, next);
    return { orgId: next };
  }

  @Post('/merge-workspace')
  async mergeWorkspace(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: Organization,
    @Body('orgId') orgId: string,
    @Body('sourceId') sourceId: string
  ) {
    this.requireCurrentWorkspace(user, org, orgId);
    if (typeof sourceId !== 'string' || !sourceId || sourceId === orgId) {
      throw new HttpException('Choose a different guest workspace.', 400);
    }
    return this.workspaces.merge(user.id, orgId, sourceId);
  }

  private requireCurrentWorkspace(user: User, org: Organization, id: string) {
    if (!user?.id || user.post0Guest || !org?.id || org.post0Guest || org.id !== id) {
      throw new HttpException('Workspace is no longer available.', 409);
    }
  }

  @Post('/change-org')
  async changeOrg(
    @GetUserFromRequest() user: User,
    @Body('id') id: string,
    @Res({ passthrough: true }) response: Response
  ) {
    const memberships = await this._orgService.getOrgsByUserId(user.id);
    if (!memberships.some((org) => org.id === id && org.users[0]?.disabled === false)) {
      throw new HttpException('Workspace is no longer available.', 409);
    }
    this.selectWorkspace(response, id);
    response.status(200).send();
  }

  private selectWorkspace(response: Response, id: string) {
    response.cookie('showorg', id, {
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
      response.header('showorg', id);
    }
  }

  @Get('/delete-account-info')
  async getDeleteAccountInfo(@GetUserFromRequest() user: User) {
    const apple = await this._userService.getAppleIdentity(user.id);
    return {
      ...(await this._userService.getDeleteAccountInfo(user.id)),
      webSubscriptionBlock: await this.webSubscriptionBlock(user.id),
      requiresAppleReauthentication: !!apple && AppleProvider.canRevokeNative(),
      requiresAppleManualRevocation: !!apple && !AppleProvider.canRevokeNative(),
    };
  }

  @Post('/delete-account')
  async deleteAccount(
    @GetUserFromRequest() user: User,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    const impersonate = req.cookies.impersonate || req.headers.impersonate;
    if (impersonate) {
      throw new HttpException(
        'Account cannot be deleted while impersonating',
        400
      );
    }

    const code = req.body?.appleAuthorizationCode;
    if (typeof code === 'string' && code) {
      const apple = await this._userService.getAppleIdentity(user.id);
      if (!apple) throw new HttpException('No linked Apple account', 422);
      try {
        await AppleProvider.revokeNative(code, apple.subject);
      } catch {
        throw new HttpException('Could not revoke Apple access. Retry or revoke manually.', 422);
      }
    }
    // Apple TN3194: if no token/code is available, still honor deletion.
    // Clients show manual revocation instructions based on delete-account-info.

    // A card subscription billed by RevenueCat isn't cancelled below, so it
    // must end first, the same rule as deleting a workspace
    const webBlock = await this.webSubscriptionBlock(user.id);
    if (webBlock) {
      throw new HttpException(webBlock, 409);
    }

    // Cancel billing before scrubbing the account — once the account is
    // deleted there is no way to retry a failed cancellation
    const ownedOrgs = await this._userService.getOrgsToDeleteForAccount(
      user.id
    );

    for (const org of ownedOrgs) {
      try {
        await this._paymentService.cancelAllSubscriptions(org.id);
      } catch (err) {
        console.log(err);
        throw new HttpException(
          'Could not cancel your subscription, please try again or contact support',
          400
        );
      }
    }

    await this._userService.deleteAccount(user.id);

    return this.logout(response);
  }

  // Why the account can't be deleted yet: a workspace it deletes still has a
  // card (web) subscription, which RevenueCat keeps billing. App Store
  // subscriptions never block, Apple bills those and the dialog says so.
  private async webSubscriptionBlock(userId: string): Promise<string | null> {
    if (!this.post0Access.enabled()) return null;
    const ownedOrgs = await this._userService.getOrgsToDeleteForAccount(userId);
    for (const org of ownedOrgs) {
      if (org.subscription) continue; // cancelled by the payment provider
      let plan: 'stripe' | 'apple' | 'free';
      try {
        plan = await this.post0Access.revenueCatPlan(org.id);
      } catch {
        return 'We couldn’t check your subscription. Try again later.';
      }
      if (plan === 'stripe') {
        return 'Cancel your Post0 Pro subscription first (Settings, Plan, Manage), then delete your account once it has ended.';
      }
    }
    return null;
  }

  @Post('/logout')
  logout(@Res({ passthrough: true }) response: Response) {
    response.header('logout', 'true');
    clearSessionCookies(response);

    response.status(200).send();
  }

  @Post('/t')
  async trackEvent(
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
    @GetUserFromRequest() user: User,
    @RealIP() ip: string,
    @UserAgent() userAgent: string,
    @Body()
    body: { tt: TrackEnum; fbclid: string; additional: Record<string, any> }
  ) {
    const { uniqueId, fbc, fbp } = applyTrackCookies(req, res, body.fbclid);
    this._trackService
      .track(
        uniqueId,
        ip,
        userAgent,
        body.tt,
        body.additional,
        fbc,
        user,
        fbp
      )
      .catch((err) => {});

    res.status(200).json({
      track: uniqueId,
    });
  }
}
