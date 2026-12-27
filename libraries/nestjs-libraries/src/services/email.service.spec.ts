import { EmailService } from './email.service';

describe('the unsubscribe link of an email', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it('opens the page that has the email switches', async () => {
    process.env.FRONTEND_URL = 'https://post0.ai';
    process.env.EMAIL_FROM_ADDRESS = 'hello@post0.test';
    process.env.EMAIL_FROM_NAME = 'Post0';
    const send = jest.fn(async () => ({}));
    const service = new EmailService({} as never);
    service.emailService = {
      name: 'test',
      validateEnvKeys: [],
      sendEmail: send,
    };

    await service.sendEmailSync('someone@post0.test', 'Hi', '<p>Hi</p>');

    expect(send.mock.calls[0]).toContainEqual({
      'List-Unsubscribe': '<https://post0.ai/profile>',
    });
  });
});
