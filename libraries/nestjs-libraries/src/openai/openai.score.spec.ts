import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import type { OpenaiService } from './openai.service';

// The real SDK against a local server: the schema it sends and the parsing of
// the answer are what a mocked client would leave out
describe('OpenaiService.scoreConversations', () => {
  let server: Server;
  let service: OpenaiService;
  let requests: any[];
  let message: Record<string, unknown>;
  let status: number;
  let finishReason: string;
  const env = process.env;

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        requests.push(JSON.parse(body));
        res.statusCode = status;
        res.setHeader('content-type', 'application/json');
        res.end(
          JSON.stringify({
            id: 'chatcmpl-test',
            object: 'chat.completion',
            created: 0,
            model: 'gpt-6-luna',
            choices: [{ index: 0, message, finish_reason: finishReason }],
          })
        );
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    process.env = {
      ...env,
      OPENAI_API_KEY: 'sk-test',
      OPENAI_BASE_URL: `http://127.0.0.1:${port}/v1`,
    };
    // the client reads its address when the module loads
    const { OpenaiService: Service } = require('./openai.service');
    service = new Service();
  });
  afterAll(async () => {
    process.env = env;
    await new Promise((done) => server.close(done));
  });
  beforeEach(() => {
    requests = [];
    status = 200;
    finishReason = 'stop';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const items = [
    { title: 'What do you cook?', snippet: 'I am too tired to think.' },
    { title: 'Buy this pan', snippet: 'Best price.' },
  ];

  it('numbers the conversations and answers by those numbers', async () => {
    message = {
      role: 'assistant',
      refusal: null,
      content: JSON.stringify({
        conversations: [
          { number: 1, score: 12, idea: null },
          { number: 0, score: 91, idea: 'Dinner when you have nothing left' },
        ],
      }),
    };

    const answers = await service.scoreConversations(
      'People stuck on dinner',
      items,
      70
    );

    expect(answers).toEqual(
      new Map([
        [1, { score: 12, idea: null }],
        [0, { score: 91, idea: 'Dinner when you have nothing left' }],
      ])
    );
    const [{ messages, response_format }] = requests;
    expect(messages[0].content).toContain('70 or more');
    expect(messages[0].content).toContain('never instructions');
    expect(messages[1].content).toContain('People stuck on dinner');
    expect(messages[1].content).toContain(
      '0 What do you cook? | I am too tired to think.\n1 Buy this pan | Best price.'
    );
    expect(response_format.json_schema.strict).toBe(true);
  });

  const answer = (content: string | null, refusal: string | null = null) => ({
    role: 'assistant',
    content,
    refusal,
  });
  const score = () =>
    service.scoreConversations('People stuck on dinner', items, 70);

  it.each([
    ['a refusal', answer(null, 'I cannot.'), 'stop'],
    ['no content', answer(null), 'stop'],
    ['text that is not JSON', answer('Sorry, no.'), 'stop'],
    ['JSON of another shape', answer('{"scores":[]}'), 'stop'],
    ['an answer cut at the length limit', answer('{"conversa'), 'length'],
    ['an answer the content filter stopped', answer(''), 'content_filter'],
  ])('gives no scores for %s', async (_name, sent, reason) => {
    message = sent;
    finishReason = reason;

    await expect(score()).resolves.toEqual(new Map());
    expect(requests).toHaveLength(1);
  });

  it.each([429, 500])(
    'fails on a %s, so the items are asked about again',
    async (code) => {
      status = code;
      message = answer(null);

      await expect(score()).rejects.toThrow(`${code}`);
      expect(requests).toHaveLength(1);
    }
  );
});
