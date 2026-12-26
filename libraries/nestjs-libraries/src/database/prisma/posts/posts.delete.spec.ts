import 'reflect-metadata';
import { PostsRepository } from './posts.repository';

function repository() {
  const where: any[] = [];
  const repo = Object.assign(Object.create(PostsRepository.prototype), {
    _post: {
      model: {
        post: {
          updateMany: jest.fn(async (args: any) => {
            where.push(args.where);
            return { count: 1 };
          }),
          findFirst: jest.fn(async () => ({ id: 'post-1' })),
        },
      },
    },
  }) as PostsRepository;
  return { repo, where };
}

describe('deleting posts', () => {
  it('never touches iPhone posts when no single post is named', async () => {
    const { repo, where } = repository();
    await repo.deletePost('org', 'group');
    expect(where[0]).toEqual({
      organizationId: 'org',
      group: 'group',
      OR: [{ creationMethod: { not: 'POST0' } }],
    });
  });

  it('deletes only the named finished iPhone post, not the rest of its batch', async () => {
    const { repo, where } = repository();
    await repo.deletePost('org', 'batch', 'post-1');
    expect(where[0].OR).toContainEqual({
      creationMethod: 'POST0',
      id: 'post-1',
      state: { in: ['ERROR', 'PUBLISHED'] },
      intervalInDays: null,
    });
  });
});
