import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Integration } from '@prisma/client';
import dayjs from 'dayjs';
import { last, orderBy, sortBy } from 'lodash';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { RefreshIntegrationService } from '@post0/nestjs-libraries/integrations/refresh.integration.service';
import {
  BadBody,
  RefreshToken,
} from '@post0/nestjs-libraries/integrations/social.abstract';
import {
  ChannelComment,
  SocialProvider,
} from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { CommentReplyDto } from '@post0/nestjs-libraries/dtos/comments/comment.reply.dto';
import { timer } from '@post0/helpers/utils/timer';

// The comments are other people's words. They are read from the platform when
// somebody opens the page and never stored.
@Injectable()
export class CommentsService {
  constructor(
    private _integrationManager: IntegrationManager,
    private _integrationService: IntegrationService,
    private _refreshIntegrationService: RefreshIntegrationService
  ) {}

  private assertEnabled() {
    if (process.env.POST0_COMMENTS_ENABLED !== 'true') {
      throw new NotFoundException();
    }
  }

  private providerOf(channel: {
    type: string;
    disabled: boolean;
    deletedAt: Date | null;
    inBetweenSteps: boolean;
    providerIdentifier: string;
  }) {
    const provider = this._integrationManager.getSocialIntegration(
      channel.providerIdentifier
    );
    return channel.type === 'social' &&
      !channel.disabled &&
      !channel.deletedAt &&
      !channel.inBetweenSteps &&
      provider?.getComments &&
      provider.commentsOpen() &&
      provider.replyToComment
      ? provider
      : undefined;
  }

  // Runs a request with a token that works, renewing it at most once
  private async withToken<T>(
    channel: Integration,
    provider: SocialProvider,
    request: (token: string) => Promise<T>,
    renew = dayjs(channel.tokenExpiration).isBefore(dayjs())
  ): Promise<T> {
    let token = channel.token;
    if (renew) {
      const renewed = await this._refreshIntegrationService.refresh(channel);
      if (!renewed || !renewed.accessToken) {
        throw new BadRequestException(
          'This channel lost its connection. Connect it again on the Channels page.'
        );
      }
      token = renewed.accessToken;
      if (provider.refreshWait) {
        await timer(10000);
      }
    }
    try {
      return await request(token);
    } catch (err) {
      if (err instanceof RefreshToken && !renew) {
        return this.withToken(channel, provider, request, true);
      }
      throw err;
    }
  }

  async getComments(org: string) {
    this.assertEnabled();
    const channels = (
      await this._integrationService.getIntegrationsList(org)
    ).filter((channel) => this.providerOf(channel));

    const read = await Promise.all(
      channels.map(async (channel) => {
        const provider = this.providerOf(channel)!;
        // one channel failing never hides the comments of the others
        const comments = channel.refreshNeeded
          ? null
          : await this.withToken(channel, provider, (token) =>
              provider.getComments!(token, channel.internalId)
            ).catch((err): null => {
              console.error(`Comments of channel ${channel.id}:`, err);
              return null;
            });
        return {
          channel: {
            id: channel.id,
            name: channel.name,
            picture: channel.picture,
            identifier: channel.providerIdentifier,
            replyMaxLength: provider.replyMaxLength,
            failed: !comments,
          },
          comments: (comments || []).flatMap((comment) =>
            this.conversation(channel.id, comment)
          ),
        };
      })
    );

    return {
      channels: read.map(({ channel }) => channel),
      platforms: this._integrationManager.getCommentPlatforms(),
      comments: orderBy(
        read.flatMap(({ comments }) => comments),
        ({ lastAt }) => new Date(lastAt).getTime(),
        'desc'
      ),
    };
  }

  // Whoever wrote last decides if it still waits for an answer. What the channel
  // wrote itself, and nobody answered, is no conversation.
  private conversation(channel: string, comment: ChannelComment) {
    const replies = sortBy(comment.replies, ({ createdAt }) =>
      new Date(createdAt).getTime()
    );
    if (comment.own && !replies.some(({ own }) => !own)) {
      return [];
    }
    const { own, createdAt } = last(replies) || comment;
    return [{ ...comment, replies, channel, waiting: !own, lastAt: createdAt }];
  }

  async reply(org: string, body: CommentReplyDto) {
    this.assertEnabled();
    const channel = await this._integrationService.getIntegrationById(
      org,
      body.integration
    );
    const provider = channel && this.providerOf(channel);
    if (!provider) {
      throw new NotFoundException('This channel cannot answer comments');
    }
    const message = body.message.trim();
    if (provider.replyMaxLength && message.length > provider.replyMaxLength) {
      throw new BadRequestException(
        `A reply can have ${provider.replyMaxLength} characters at most.`
      );
    }

    try {
      return await this.withToken(channel, provider, (token) =>
        provider.replyToComment!(token, body.comment, message)
      );
    } catch (err) {
      if (err instanceof BadRequestException) {
        throw err;
      }
      console.error(`Reply on channel ${channel.id}:`, err);
      if (err instanceof BadBody) {
        throw new BadRequestException(
          err.message === 'Unknown Error'
            ? 'Your reply was not accepted. Try again.'
            : err.message
        );
      }
      // no clear answer: the reply can be on the platform already
      throw new BadGatewayException();
    }
  }
}
