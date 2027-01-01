import { UploadFactory } from '@post0/nestjs-libraries/upload/upload.factory';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { TrackService } from '@post0/nestjs-libraries/track/track.service';
import { RealIP } from 'nestjs-real-ip';
import { UserAgent } from '@post0/nestjs-libraries/user/user.agent';
import { TrackEnum } from '@post0/nestjs-libraries/user/track.enum';
import { Request, Response } from 'express';
import { applyTrackCookies } from '@post0/nestjs-libraries/track/track.cookies';
import { AgentGraphInsertService } from '@post0/nestjs-libraries/agent/agent.graph.insert.service';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { AuthService } from '@post0/helpers/auth/auth.service';
import { pricing } from '@post0/nestjs-libraries/database/prisma/subscriptions/pricing';
import { Readable, pipeline } from 'stream';
import { promisify } from 'util';
import { OnlyURL } from '@post0/nestjs-libraries/dtos/webhooks/webhooks.dto';
import { isSafePublicHttpsUrl } from '@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { AgentRunService } from '@post0/nestjs-libraries/database/prisma/agent-run/agent-run.service';
import { CreatePublicCommentDto } from '@post0/nestjs-libraries/dtos/comments/add.comment.dto';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { SiteCheckDto } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';
import { AiRecommendService } from '@post0/nestjs-libraries/ai-recommend/ai-recommend.service';
import { AiRecommendThrottlerGuard } from '@post0/nestjs-libraries/ai-recommend/ai-recommend.guard';
import {
  AiRecommendDto,
  AiRecommendViewDto,
} from '@post0/nestjs-libraries/dtos/ai-recommend/ai.recommend.dto';
import { LaunchpadService } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.service';
import {
  LaunchpadReadDto,
  LaunchpadWeekDto,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.dto';
import { Throttle } from '@nestjs/throttler';
import { ThrottlerRealIpGuard } from '@post0/nestjs-libraries/throttler/throttler.provider';

const pump = promisify(pipeline);

@ApiTags('Public')
@Controller('/public')
export class PublicController {
  private storage = UploadFactory.createStorage();
  constructor(
    private _trackService: TrackService,
    private _agentGraphInsertService: AgentGraphInsertService,
    private _postsService: PostsService,
    private _subscriptionService: SubscriptionService,
    private _agentRunService: AgentRunService,
    private _siteCheckService: SiteCheckService,
    private _aiRecommendService: AiRecommendService,
    private _launchpadService: LaunchpadService
  ) {}
  @Post('/agent')
  async createAgent(@Body() body: { text: string; apiKey: string }) {
    if (
      !body.apiKey ||
      !process.env.AGENT_API_KEY ||
      body.apiKey !== process.env.AGENT_API_KEY
    ) {
      return;
    }
    return this._agentGraphInsertService.newPost(body.text);
  }

  // The run shown on the public /agent page, `run` empty while none is set up
  @Get('/agent-run')
  async getAgentRun() {
    return { run: await this._agentRunService.getRun() };
  }

  // The free AI readiness checker on the site. It visits an address a stranger
  // typed, so each visitor gets a limit
  @Get('/site-check')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 30, ttl: 3600000 } })
  async checkSite(@Query() query: SiteCheckDto) {
    return this._siteCheckService.check(query.url);
  }

  // The free "does ChatGPT recommend you" tool. Every new question is paid for,
  // so each visitor gets a few a day, and everyone together has a cap
  @Post('/ai-recommend')
  @UseGuards(AiRecommendThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 86400000 } })
  async startAiRecommend(@Body() body: AiRecommendDto) {
    return this._aiRecommendService.start(body);
  }

  @Get('/ai-recommend/:id')
  async getAiRecommend(
    @Param('id') id: string,
    @Query() query: AiRecommendViewDto
  ) {
    return this._aiRecommendService.get(id, query.brand);
  }

  // The launch site, for everybody. Launching and voting need an account and
  // are in launchpad.controller.ts
  @Get('/launchpad')
  async getLaunchpadWeek(@Query() query: LaunchpadWeekDto) {
    return this._launchpadService.getWeek(query.week);
  }

  // Fills in the launch form. It visits an address a stranger typed, so each
  // visitor gets a limit
  @Get('/launchpad/read')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 30, ttl: 3600000 } })
  async readLaunchpadSite(@Query() query: LaunchpadReadDto) {
    return this._launchpadService.read(query.url);
  }

  @Get('/launchpad/products/:slug')
  async getLaunchpadProduct(@Param('slug') slug: string) {
    return this._launchpadService.getProduct(slug);
  }

  @Get(`/posts/:id`)
  async getPreview(@Param('id') id: string) {
    // the batch only links the posts in the dashboard, it stays out of the
    // public preview
    return (await this._postsService.getPostsRecursively(id, true)).map(
      ({ childrenPost, batchId, ...p }) => ({
        ...p,
        ...(p.integration
          ? {
              integration: {
                id: p.integration.id,
                name: p.integration.name,
                picture: p.integration.picture,
                providerIdentifier: p.integration.providerIdentifier,
                profile: p.integration.profile,
              },
            }
          : {}),
      })
    );
  }

  @Get(`/posts/:id/comments`)
  async getComments(@Param('id') postId: string) {
    return { comments: await this._postsService.getComments(postId) };
  }

  @Post(`/posts/:id/comments`)
  async createComment(
    @Param('id') postId: string,
    @Body() body: CreatePublicCommentDto,
    @RealIP() ip: string
  ) {
    return this._postsService.createPublicComment(postId, body, null, ip);
  }

  @Post('/t')
  async trackEvent(
    @Res() res: Response,
    @Req() req: Request,
    @RealIP() ip: string,
    @UserAgent() userAgent: string,
    @Body()
    body: { fbclid?: string; tt: TrackEnum; additional: Record<string, any> }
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
        undefined,
        fbp
      )
      .catch((err) => {});

    res.status(200).json({
      track: uniqueId,
    });
  }

  @Post('/modify-subscription')
  async modifySubscription(@Body('params') params: string) {
    try {
      const load = AuthService.verifyJWT(params) as {
        orgId: string;
        billing: 'FREE' | 'STANDARD' | 'TEAM' | 'PRO' | 'ULTIMATE';
      };

      if (
        !load ||
        !load.orgId ||
        typeof load.orgId !== 'string' ||
        !load.billing ||
        !pricing[load.billing] ||
        'timeLimit' in load || // team invite token
        // login token (full User row). Post0 users have no providerName (sign-ins
        // live in AuthIdentity), so detect the row by a column every user has
        'providerName' in load ||
        'activated' in load ||
        'expires' in load || // older password reset token
        'purpose' in load // emailed link token
      ) {
        return { success: false };
      }

      const totalChannels = pricing[load.billing].channel || 0;

      await this._subscriptionService.modifySubscriptionByOrg(
        load.orgId,
        totalChannels,
        load.billing
      );

      return { success: true };
    } catch (err) {
      return { success: false };
    }
  }

  @Get('/stream')
  async streamFile(
    @Query() query: OnlyURL,
    @Res() res: Response,
    @Req() req: Request
  ) {
    const { url } = query;
    // Only videos of this server's storage: the media settings read their
    // frames through here
    if (!url.endsWith('mp4') || !this.storage.isStoredUrl(url)) {
      return res.status(400).send('Invalid video URL');
    }

    const ac = new AbortController();
    const onClose = () => ac.abort();
    req.on('aborted', onClose);
    res.on('close', onClose);

    // Manually follow redirects so every hop is re-validated against
    // the SSRF blocklist (see GHSA-34w8-5j2v-h6ww). `fetch` defaults to
    // `redirect: 'follow'`, which bypasses the DTO-level URL check.
    const MAX_REDIRECTS = 5;
    let currentUrl = url;
    let r: globalThis.Response | undefined;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!(await isSafePublicHttpsUrl(currentUrl))) {
        return res.status(400).send('Blocked URL');
      }

      r = await fetch(currentUrl, {
        signal: ac.signal,
        redirect: 'manual',
        // @ts-ignore — undici option, not in lib.dom fetch types
        dispatcher: ssrfSafeDispatcher,
      });

      if (r.status >= 300 && r.status < 400) {
        const location = r.headers.get('location');
        if (!location) {
          return res.status(502).send('Redirect without Location');
        }
        try {
          currentUrl = new URL(location, currentUrl).toString();
        } catch {
          return res.status(400).send('Invalid redirect target');
        }
        continue;
      }

      break;
    }

    if (!r) {
      return res.status(502).send('No upstream response');
    }

    if (r.status >= 300 && r.status < 400) {
      return res.status(508).send('Too many redirects');
    }

    if (!r.ok && r.status !== 206) {
      res.status(r.status);
      throw new Error(`Upstream error: ${r.statusText}`);
    }

    // The remote server's content type is not ours to repeat: this route only
    // ever serves an mp4, never sniffed and never a document
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

    const contentRange = r.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    const len = r.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);

    const acceptRanges = r.headers.get('accept-ranges') ?? 'bytes';
    res.setHeader('Accept-Ranges', acceptRanges);

    if (r.status === 206) res.status(206); // Partial Content for range responses

    try {
      await pump(Readable.fromWeb(r.body as any), res);
    } catch (err) {}
  }
}
