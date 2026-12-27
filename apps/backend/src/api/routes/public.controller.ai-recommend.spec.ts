import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { AddressInfo } from 'net';
import { AiRecommendService } from '@post0/nestjs-libraries/ai-recommend/ai-recommend.service';
import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { PublicController } from './public.controller';

jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));

// the real route with its real guard, over HTTP
describe('POST /public/ai-recommend', () => {
  let app: INestApplication;
  let address: string;

  beforeEach(async () => {
    const service = new AiRecommendService(
      new SiteCheckService(),
      new DataforseoService(),
      {} as never
    );
    const [track, agent, posts, subscriptions, runs, site] =
      Reflect.getMetadata('design:paramtypes', PublicController);
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 3600000, limit: 90 }])],
      controllers: [PublicController],
      providers: [
        ...[track, agent, posts, subscriptions, runs, site].map((provide) => ({
          provide,
          useValue: {},
        })),
        { provide: AiRecommendService, useValue: service },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.listen(0);
    address = `http://127.0.0.1:${
      (app.getHttpServer().address() as AddressInfo).port
    }`;
  });
  afterEach(async () => {
    delete process.env.POST0_AI_RECOMMEND_ENABLED;
    await app.close();
  });

  const post = (ip: string, body: object) =>
    fetch(`${address}/public/ai-recommend`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-real-ip': ip },
      body: JSON.stringify(body),
    });
  const body = {
    site: 'acme.com',
    question: 'What is the best app to schedule TikTok videos?',
  };

  it('answers 404 for both routes while the switch is off', async () => {
    delete process.env.POST0_AI_RECOMMEND_ENABLED;

    expect((await post('1.1.1.1', body)).status).toBe(404);
    expect(
      (await fetch(`${address}/public/ai-recommend/${'a'.repeat(32)}`)).status
    ).toBe(404);
  });

  it('gives one address three checks a day', async () => {
    process.env.POST0_AI_RECOMMEND_ENABLED = 'true';

    const statuses = [];
    for (let turn = 0; turn < 4; turn++) {
      // no provider is set up here, which is past the guard
      statuses.push((await post('2.2.2.2', body)).status);
    }

    expect(statuses).toEqual([503, 503, 503, 429]);
    expect((await post('3.3.3.3', body)).status).toBe(503);
  });

  const statuses = async (addresses: string[]) => {
    const found = [];
    for (const address of addresses) {
      found.push((await post(address, body)).status);
    }
    return found;
  };

  it('counts a whole IPv6 network as one visitor', async () => {
    process.env.POST0_AI_RECOMMEND_ENABLED = 'true';

    expect(
      await statuses([
        '2001:db8:1:2::1',
        '2001:db8:1:2:aaaa::2',
        '2001:0db8:0001:0002:0000:0000:0000:0003',
        '2001:DB8:1:2:ffff:ffff:ffff:ffff',
      ])
    ).toEqual([503, 503, 503, 429]);
    expect(await statuses(['2001:db8:1:3::1'])).toEqual([503]);
  });

  it('keeps IPv4 addresses apart, however they are written', async () => {
    process.env.POST0_AI_RECOMMEND_ENABLED = 'true';

    expect(
      await statuses([
        '::ffff:5.5.5.1',
        '::ffff:5.5.5.1',
        '5.5.5.1',
        '5.5.5.1',
      ])
    ).toEqual([503, 503, 503, 429]);
    expect(await statuses(['::ffff:5.5.5.2', '5.5.5.3'])).toEqual([503, 503]);
  });

  it('refuses fields that are too long', async () => {
    process.env.POST0_AI_RECOMMEND_ENABLED = 'true';

    expect(
      (await post('4.4.4.4', { ...body, brand: 'a'.repeat(81) })).status
    ).toBe(400);
  });
});
