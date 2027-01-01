import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { NotificationsRepository } from '@post0/nestjs-libraries/database/prisma/notifications/notifications.repository';
import { EmailService } from '@post0/nestjs-libraries/services/email.service';
import { OrganizationRepository } from '@post0/nestjs-libraries/database/prisma/organizations/organization.repository';
import { TemporalService } from 'nestjs-temporal-core';
import { TypedSearchAttributes } from '@temporalio/common';
import { organizationId } from '@post0/nestjs-libraries/temporal/temporal.search.attribute';

export type NotificationType = 'success' | 'fail' | 'info';

@Injectable()
export class NotificationService {
  constructor(
    private _notificationRepository: NotificationsRepository,
    private _emailService: EmailService,
    private _organizationRepository: OrganizationRepository,
    private _temporalService: TemporalService
  ) {}

  getMainPageCount(organizationId: string, userId: string) {
    return this._notificationRepository.getMainPageCount(
      organizationId,
      userId
    );
  }

  getNotificationsPaginated(organizationId: string, page: number) {
    return this._notificationRepository.getNotificationsPaginated(
      organizationId,
      page
    );
  }

  getNotifications(organizationId: string, userId: string) {
    return this._notificationRepository.getNotifications(
      organizationId,
      userId
    );
  }

  async inAppNotification(
    orgId: string,
    subject: string,
    message: string,
    sendEmail = false,
    digest = false,
    type: NotificationType = 'success',
    // the email can carry richer HTML (a post card) than the in-app text
    emailHtml?: string
  ) {
    await this._notificationRepository.createNotification(orgId, message);
    if (!sendEmail) {
      return;
    }

    if (digest) {
      try {
        await this._temporalService.client
          .getRawClient()
          ?.workflow.signalWithStart('digestEmailWorkflowV2', {
            workflowId: 'digest_email_workflow_v2_' + orgId,
            signal: 'email',
            signalArgs: [
              [
                {
                  title: subject,
                  message: emailHtml || message,
                  type,
                },
              ],
            ],
            taskQueue: 'main',
            workflowIdConflictPolicy: 'USE_EXISTING',
            args: [{ organizationId: orgId }],
            typedSearchAttributes: new TypedSearchAttributes([
              {
                key: organizationId,
                value: orgId,
              },
            ]),
          });
      } catch (err) {}

      return;
    }

    await this.sendEmailsToOrg(orgId, subject, emailHtml || message, type);
  }

  async sendEmailsToOrg(
    orgId: string,
    subject: string,
    message: string,
    type?: NotificationType
  ) {
    const userOrg = await this._organizationRepository.getAllUsersOrgs(orgId);
    for (const user of userOrg?.users || []) {
      // 'info' type is always sent regardless of preferences
      if (type !== 'info') {
        // Filter users based on their email preferences
        if (type === 'success' && !user.user.sendSuccessEmails) {
          continue;
        }
        if (type === 'fail' && !user.user.sendFailureEmails) {
          continue;
        }
      }
      await this.sendEmail(user.user.email, subject, message);
    }
  }

  // one member whose send cannot start does not stop the others
  async sendWeeklyScoreEmails(orgId: string, subject: string, html: string) {
    const members =
      await this._organizationRepository.getWeeklyScoreEmailRecipients(orgId);
    for (const { user } of members) {
      try {
        await this._emailService.sendEmail(user.email, subject, html, 'bottom');
      } catch (err) {
        console.error(`Weekly score email of ${orgId} could not start:`, err);
      }
    }
  }

  // Each member gets one a week at most, over all their workspaces
  async sendMilestoneEmails(orgId: string, subject: string, html: string) {
    const weekAgo = dayjs().subtract(7, 'day').toDate();
    const members =
      await this._organizationRepository.getResultEmailRecipients(
        orgId,
        'sendMilestoneEmails'
      );
    for (const { user } of members) {
      try {
        if (
          await this._organizationRepository.claimMilestoneEmail(
            user.id,
            weekAgo
          )
        ) {
          await this._emailService.sendEmail(
            user.email,
            subject,
            html,
            'bottom'
          );
        }
      } catch (err) {
        console.error(`Milestone email of ${orgId} could not start:`, err);
      }
    }
  }

  async sendWeeklyResultEmails(orgId: string, subject: string, html: string) {
    const members = await this._organizationRepository.getResultEmailRecipients(
      orgId,
      'sendWeeklyResultEmails'
    );
    for (const { user } of members) {
      try {
        await this._emailService.sendEmail(user.email, subject, html, 'bottom');
      } catch (err) {
        console.error(`Weekly result of ${orgId} could not start:`, err);
      }
    }
  }

  async sendEmail(to: string, subject: string, html: string, replyTo?: string) {
    await this._emailService.sendEmail(to, subject, html, 'top', replyTo);
  }

  hasEmailProvider() {
    return this._emailService.hasProvider();
  }
}
