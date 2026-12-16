import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { IntegrationRepository } from '../integrations/integration.repository';
import { Post0AccessService } from '../post0/post0-access.service';
import { PostsService } from '../posts/posts.service';
import { DeletionImpact, WorkspaceRepository } from './workspace.repository';

@Injectable()
export class WorkspaceService {
  private readonly logger = new Logger(WorkspaceService.name);

  constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly billing: Post0AccessService,
    private readonly integrations: IntegrationRepository,
    private readonly posts: PostsService
  ) {}

  private timer?: ReturnType<typeof setInterval>;

  onModuleInit() {
    this.timer = setInterval(() => {
      this.retryErasures().catch(() =>
        this.logger.error('Could not check pending workspace erasures')
      );
    }, 5 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async retryErasures() {
    for (const { id } of await this.workspaces.dueErasures()) {
      await this.eraseRetiredWorkspace(id);
    }
  }

  merges(userId: string, orgId: string) {
    return this.workspaces.merges(userId, orgId);
  }

  private async billingBlock(id: string) {
    if (!this.billing.enabled())
      return 'Subscription verification is unavailable.';
    const plan = await this.billing.displayPlan(id);
    if (plan === 'free') return null;
    return plan === 'unavailable'
      ? 'We couldn’t verify your subscription. Try again later.'
      : 'Wait for your subscription to expire first.';
  }

  async actions(userId: string, orgId: string) {
    const actions = await this.workspaces.actions(userId, orgId);
    const [deleteBlocked, eligible] = await Promise.all([
      actions.deleteBlocked ?? this.billingBlock(orgId),
      Promise.all(
        actions.mergeSources.map(async (source) =>
          (await this.billingBlock(source.id)) ? null : source
        )
      ),
    ]);
    return { orgId, deleteBlocked, impact: actions.impact, mergeSources: eligible.filter(Boolean) };
  }

  async remove(userId: string, orgId: string, confirmed?: DeletionImpact) {
    const { deleteBlocked } = await this.workspaces.actions(userId, orgId);
    const reason = deleteBlocked ?? (await this.billingBlock(orgId));
    if (reason) throw new ConflictException(reason);
    const { nextId, cancelled } = await this.workspaces.remove(userId, orgId, confirmed);
    for (let offset = 0; offset < cancelled.length; offset += 10) {
      await Promise.all(cancelled.slice(offset, offset + 10).map(({ id }) => this.posts.stopScheduledWorkflow(id)));
    }
    await this.eraseRetiredWorkspace(orgId);
    return nextId;
  }

  async merge(userId: string, orgId: string, sourceId: string) {
    const { mergeSources } = await this.workspaces.actions(userId, orgId);
    if (!mergeSources.some((source) => source.id === sourceId)) {
      throw new ConflictException(
        'This guest workspace can no longer be merged.'
      );
    }
    const reason = await this.billingBlock(sourceId);
    if (reason) throw new ConflictException(reason);
    await this.workspaces.merge(userId, orgId, sourceId);
    await this.eraseRetiredWorkspace(sourceId);
    return { orgId };
  }

  // Only erase the old prefix once the new ownership and file paths commit.
  private async eraseRetiredWorkspace(id: string) {
    try {
      if (!(await this.workspaces.claimErasure(id))) return;
      await this.integrations.deleteIntegrationsForAccount(id);
      await this.workspaces.finishErasure(id);
    } catch {
      this.logger.error(`Retry erasure for retired workspace ${id}`);
    }
  }
}
