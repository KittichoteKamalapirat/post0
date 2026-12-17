import { PrismaClient } from '@prisma/client';
import { PostsRepository } from '../database/prisma/posts/posts.repository';
import { PostsService } from '../database/prisma/posts/posts.service';
import { IntegrationManager } from '../integrations/integration.manager';
import { Post0McpToolsService } from './post0-mcp-tools.service';

// Only opt in with a disposable, migrated local database.
const url = process.env.POST0_MCP_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('MCP create retries in PostgreSQL', () => {
  it('commits one post and starts one workflow when two clients submit the same key', async () => {
    const db = new PrismaClient({ datasourceUrl: url });
    const org = await db.organization.create({ data: { name: 'Test' } });
    try {
      const channel = await db.integration.create({
        data: {
          organizationId: org.id,
          internalId: 'test',
          name: 'Test channel',
          type: 'social',
          providerIdentifier: 'youtube',
          token: 'unused',
        },
      });
      const repository = Object.assign(
        Object.create(PostsRepository.prototype),
        {
          _post: { model: db },
          transactions: { model: db },
        }
      );
      const startWorkflow = jest.fn().mockResolvedValue(undefined);
      const service = Object.assign(Object.create(PostsService.prototype), {
        _postRepository: repository,
        _post0Batches: { getPostContext: async () => null },
        _post0Access: { enabled: () => false },
        _integrationManager: Object.create(IntegrationManager.prototype),
        startWorkflow,
        detachStaleAnchors: jest.fn(),
      });
      // Both clients pass the initial lookup before either writes.
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let uploads = 0;
      const tool = new Post0McpToolsService(
        { getIntegrationById: async () => channel } as any,
        null!,
        service,
        {
          ingestVideo: async () => {
            const id = String(++uploads);
            if (uploads === 2) release();
            await gate;
            return { id, name: 'test.mp4', path: '/' + id + '.mp4' };
          },
        } as any
      ).tools().createPost0VideoPost as any;
      const submit = () =>
        tool.execute(
          tool.inputSchema.parse({
            channelId: channel.id,
            idempotencyKey: 'race-test',
            type: 'now',
            title: 'Test post',
            settings: { type: 'public' },
            file: {
              download_url: 'https://example.org/video.mp4',
              file_id: '1',
            },
          }),
          {
            mcp: { extra: { authInfo: { id: org.id } } },
            requestContext: new Map(),
          }
        );
      const [first, second] = await Promise.all([submit(), submit()]);
      expect(second).toEqual(first);
      expect(await submit()).toEqual(first);
      expect(uploads).toBe(2);
      expect(startWorkflow).toHaveBeenCalledTimes(1);
      expect(await db.post.count({ where: { organizationId: org.id } })).toBe(
        1
      );
      expect(
        await repository.getMcpReceipt(
          'another-workspace',
          (
            await db.mcpPostReceipt.findUniqueOrThrow({
              where: { postId: first.posts[0].postId },
            })
          ).keyHash
        )
      ).toBeNull();
    } finally {
      await db.post.deleteMany({ where: { organizationId: org.id } });
      await db.integration.deleteMany({ where: { organizationId: org.id } });
      await db.organization.delete({ where: { id: org.id } });
      await db.$disconnect();
    }
  }, 15000);
});
