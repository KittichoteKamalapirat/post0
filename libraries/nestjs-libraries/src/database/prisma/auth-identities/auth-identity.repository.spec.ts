import { Provider } from '@prisma/client';
import { AuthIdentityRepository } from './auth-identity.repository';
import { AUTH_IDENTITY_NAMESPACES } from './external-identity';

type State = {
  users: any[];
  identities: any[];
  organizations: any[];
};

const inMemoryPrisma = () => {
  const state: State = { users: [], identities: [], organizations: [] };
  const findIdentity = ({ where }: any) => {
    const key = where.provider_namespace_subject;
    const identity = state.identities.find(
      (candidate) =>
        candidate.provider === key.provider &&
        candidate.namespace === key.namespace &&
        candidate.subject === key.subject
    );
    if (!identity) return null;
    return {
      ...identity,
      user: state.users.find((user) => user.id === identity.userId),
    };
  };
  const transaction = {
    authIdentity: {
      findUnique: jest.fn(findIdentity),
      create: jest.fn(({ data }: any) => {
        const identity = {
          id: `identity-${state.identities.length + 1}`,
          ...data,
        };
        state.identities.push(identity);
        return identity;
      }),
    },
    user: {
      findUnique: jest.fn(({ where }: any) =>
        state.users.find((user) => user.email === where.email)
      ),
    },
    organization: {
      create: jest.fn(({ data }: any) => {
        const nestedUser = data.users.create.user.create;
        const user = {
          id: `user-${state.users.length + 1}`,
          ...nestedUser,
        };
        delete user.authIdentities;
        state.users.push(user);
        const nestedIdentity = nestedUser.authIdentities.create;
        state.identities.push({
          id: `identity-${state.identities.length + 1}`,
          userId: user.id,
          ...nestedIdentity,
        });
        const organization = {
          id: `organization-${state.organizations.length + 1}`,
          ...data,
        };
        state.organizations.push(organization);
        return { id: organization.id, users: [{ user }] };
      }),
    },
  };
  const prisma = {
    ...transaction,
    $transaction: jest.fn((work: any) => work(transaction)),
  };
  return { prisma, state };
};

const directEmail = (
  address: string,
  authority: 'authoritative' | 'non-authoritative' = 'authoritative'
) => ({ address, verified: true, authority, delivery: 'direct' as const });

describe('AuthIdentityRepository', () => {
  it('persists Google and Apple identities on one verified user and creates one workspace', async () => {
    const { prisma, state } = inMemoryPrisma();
    const repository = new AuthIdentityRepository(prisma as any);
    const google = {
      provider: Provider.GOOGLE,
      namespace: AUTH_IDENTITY_NAMESPACES.GOOGLE,
      subject: 'google-subject',
      email: directEmail('person@gmail.com'),
    };
    const apple = {
      provider: Provider.APPLE,
      namespace: AUTH_IDENTITY_NAMESPACES.APPLE,
      subject: 'apple-subject',
      email: directEmail('person@gmail.com'),
    };

    const created = await repository.resolve(google, {
      company: 'My workspace',
      ip: '127.0.0.1',
      userAgent: 'Post0 iOS',
    });
    const linked = await repository.resolve(apple);
    const repeated = await repository.resolve({
      provider: Provider.APPLE,
      namespace: AUTH_IDENTITY_NAMESPACES.APPLE,
      subject: 'apple-subject',
    });

    expect(created).toMatchObject({
      outcome: 'created',
      user: { id: 'user-1' },
    });
    expect(linked).toMatchObject({ outcome: 'linked', user: { id: 'user-1' } });
    expect(repeated).toMatchObject({
      outcome: 'authenticated',
      user: { id: 'user-1' },
    });
    expect(state.users).toHaveLength(1);
    expect(state.organizations).toHaveLength(1);
    expect(state.identities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          provider: Provider.GOOGLE,
          userId: 'user-1',
        }),
        expect.objectContaining({ provider: Provider.APPLE, userId: 'user-1' }),
      ])
    );
  });

  it('requires ownership proof for a non-authoritative email collision', async () => {
    const { prisma, state } = inMemoryPrisma();
    state.users.push({
      id: 'existing-user',
      email: 'person@example.com',
      emailVerifiedAt: new Date(),
    });
    const repository = new AuthIdentityRepository(prisma as any);

    const result = await repository.resolve({
      provider: Provider.GITHUB,
      namespace: AUTH_IDENTITY_NAMESPACES.GITHUB,
      subject: 'github-subject',
      email: directEmail('person@example.com', 'non-authoritative'),
    });

    expect(result).toEqual({ outcome: 'proofRequired' });
    expect(state.identities).toHaveLength(0);
    expect(state.organizations).toHaveLength(0);
  });

  it('does not auto-link to an unverified local email', async () => {
    const { prisma, state } = inMemoryPrisma();
    state.users.push({
      id: 'unverified-user',
      email: 'person@gmail.com',
      emailVerifiedAt: null,
    });
    const repository = new AuthIdentityRepository(prisma as any);

    const result = await repository.resolve({
      provider: Provider.GOOGLE,
      namespace: AUTH_IDENTITY_NAMESPACES.GOOGLE,
      subject: 'google-subject',
      email: directEmail('person@gmail.com'),
    });

    expect(result).toEqual({ outcome: 'proofRequired' });
    expect(state.identities).toHaveLength(0);
  });
});
