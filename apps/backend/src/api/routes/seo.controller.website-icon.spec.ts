import {
  INestApplication,
  MiddlewareConsumer,
  Module,
  NestModule,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { sign } from 'jsonwebtoken';
import { AddressInfo } from 'net';
import { AuthMiddleware } from '@post0/backend/services/auth/auth.middleware';
import { OrganizationService } from '@post0/nestjs-libraries/database/prisma/organizations/organization.service';
import { UsersService } from '@post0/nestjs-libraries/database/prisma/users/users.service';
import { SeoSiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.site.service';
import { SeoStrengthService } from '@post0/nestjs-libraries/database/prisma/seo/seo.strength.service';
import { SeoController } from './seo.controller';

jest.mock(
  '@post0/nestjs-libraries/database/prisma/organizations/organization.service',
  () => ({ OrganizationService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/users/users.service',
  () => ({ UsersService: class {} })
);
jest.mock('@post0/nestjs-libraries/chat/mastra.service', () => ({
  MastraService: class {},
}));
jest.mock('@post0/nestjs-libraries/sentry/initialize.sentry', () => ({
  setSentryUserContext: jest.fn(),
}));
jest.mock('@post0/nestjs-libraries/database/prisma/seo/seo.service', () => ({
  SeoService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service',
  () => ({ SeoLookupService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.tracker.service',
  () => ({ SeoTrackerService: class {} })
);
jest.mock('@post0/nestjs-libraries/database/prisma/seo/seo.site.service', () => ({
  SeoSiteService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service',
  () => ({ SeoRankTrackerService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.audit.service',
  () => ({ SeoAuditService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.credits.service',
  () => ({ SeoCreditsService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.website.service',
  () => ({ SeoWebsiteService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.overview.service',
  () => ({ SeoOverviewService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.plan.service',
  () => ({ SeoPlanService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.strength.service',
  () => ({ SeoStrengthService: class {} })
);

// the real routes with the real session check and the real validation, over HTTP
describe('looking up a typed website over HTTP', () => {
  const env = process.env;
  const icon = jest.fn(async () => ({ reachable: false }));
  const setup = jest.fn(async () => ({}));
  const add = jest.fn(async () => ({}));
  const remove = jest.fn(async () => ({}));
  let app: INestApplication;
  let address: string;

  beforeAll(async () => {
    process.env = {
      ...env,
      JWT_SECRET: 'test-secret',
      FRONTEND_URL: 'https://post0.test',
    };
    const providers = (
      Reflect.getMetadata('design:paramtypes', SeoController) as unknown[]
    ).map((provide: any) => ({
      provide,
      useValue:
        provide === SeoSiteService
          ? { icon, setup }
          : provide === SeoStrengthService
          ? { add, remove }
          : {},
    }));

    @Module({
      controllers: [SeoController],
      providers: [
        ...providers,
        {
          provide: UsersService,
          useValue: {
            getUserById: async () => ({ id: 'u', activated: true }),
          },
        },
        {
          provide: OrganizationService,
          useValue: {
            getOrgsByUserId: async () => [
              { id: 'org', apiKey: 'key', users: [{ disabled: false }] },
            ],
          },
        },
      ],
    })
    class Routes implements NestModule {
      configure(consumer: MiddlewareConsumer) {
        consumer.apply(AuthMiddleware).forRoutes(SeoController);
      }
    }

    const module = await Test.createTestingModule({
      imports: [Routes],
    }).compile();
    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.listen(0);
    address = `http://127.0.0.1:${
      (app.getHttpServer().address() as AddressInfo).port
    }`;
  });
  beforeEach(() => {
    icon.mockClear();
    setup.mockClear();
    add.mockClear();
    remove.mockClear();
  });
  afterAll(async () => {
    process.env = env;
    await app.close();
  });

  const OURS = { origin: 'https://post0.test' };
  const ANOTHER = {
    origin: 'https://evil.example',
    'sec-fetch-site': 'cross-site',
  };
  // what a browser sends along by itself, from any page
  const session = () => ({
    cookie: `auth=${sign({ id: 'u' }, 'test-secret')}`,
  });
  const post = (path: string, from: object, body?: object) =>
    fetch(`${address}/seo/${path}`, {
      method: 'POST',
      headers: {
        ...session(),
        ...from,
        'content-type': 'application/json',
      } as Record<string, string>,
      body: JSON.stringify(body ?? {}),
    });

  it('is not there for a GET, which any web page can send', async () => {
    const response = await fetch(`${address}/seo/website/icon?domain=acme.com`, {
      headers: { ...session(), ...ANOTHER },
    });

    expect(response.status).toBe(404);
    expect(icon).not.toHaveBeenCalled();
  });

  it.each(['website/icon', 'setup', 'strength'])(
    'refuses a POST to %s from another site',
    async (path) => {
      const response = await post(path, ANOTHER, { domain: 'acme.com' });

      expect(response.status).toBe(403);
      expect(icon).not.toHaveBeenCalled();
      expect(setup).not.toHaveBeenCalled();
      expect(add).not.toHaveBeenCalled();
    }
  );

  // a watched website is named in the body, so it stays out of logged addresses
  const unwatch = (body: object, from: Record<string, string> = OURS) =>
    fetch(`${address}/seo/strength`, {
      method: 'DELETE',
      headers: {
        ...session(),
        ...from,
        'content-type': 'application/json',
      } as Record<string, string>,
      body: JSON.stringify(body),
    });

  it('refuses to remove a watched website from another site', async () => {
    const response = await unwatch({ domain: 'acme.example' }, ANOTHER);

    expect(response.status).toBe(403);
    expect(remove).not.toHaveBeenCalled();
  });

  it('cleans a website before it is watched or removed', async () => {
    const typed = { domain: ' HTTPS://Acme.example/pricing?token=1 ' };

    expect((await post('strength', OURS, typed)).status).toBe(201);
    expect((await unwatch(typed)).status).toBe(200);

    expect(add).toHaveBeenCalledWith('org', { domain: 'acme.example' });
    expect(remove).toHaveBeenCalledWith('org', { domain: 'acme.example' });
  });

  it.each([{}, { domain: 'localhost' }, { domain: '127.0.0.1' }])(
    'neither watches nor removes %j',
    async (body) => {
      expect((await post('strength', OURS, body)).status).toBe(400);
      expect((await unwatch(body)).status).toBe(400);
      expect(add).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
    }
  );

  it('takes the host from the body of a POST from our own page', async () => {
    const response = await post('website/icon', OURS, {
      domain: ' HTTPS://Acme.com/pricing?token=1 ',
    });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ reachable: false });
    expect(icon).toHaveBeenCalledWith('org', { domain: 'acme.com' });
  });

  it.each([
    {},
    { domain: '' },
    { domain: 'localhost' },
    { domain: '127.0.0.1' },
    { domain: 'not a website' },
    { domain: ['acme.com'] },
    { domain: 42 },
    { domain: `${'a'.repeat(250)}.com` },
  ])('refuses the body %j', async (body) => {
    const response = await post('website/icon', OURS, body);

    expect(response.status).toBe(400);
    expect(icon).not.toHaveBeenCalled();
  });

  it('takes no host from the address', async () => {
    const response = await post('website/icon?domain=acme.com', OURS);

    expect(response.status).toBe(400);
    expect(icon).not.toHaveBeenCalled();
  });
});
