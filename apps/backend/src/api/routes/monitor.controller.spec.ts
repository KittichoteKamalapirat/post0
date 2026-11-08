import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { MonitorController } from './monitor.controller';

const originalPort = process.env.ORCHESTRATOR_PORT;

after(() => {
  if (originalPort === undefined) {
    delete process.env.ORCHESTRATOR_PORT;
  } else {
    process.env.ORCHESTRATOR_PORT = originalPort;
  }
});

async function withOrchestrator(statusCode: number, run: () => Promise<void>) {
  const server = createServer((_request, response) => {
    response.writeHead(statusCode).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  process.env.ORCHESTRATOR_PORT = String(address.port);

  try {
    await run();
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }
}

test('readiness succeeds when the publishing worker is healthy', async () => {
  await withOrchestrator(200, async () => {
    assert.deepEqual(await new MonitorController().getReady(), {
      status: 'ok',
    });
  });
});

test('readiness fails when the publishing worker is unhealthy', async () => {
  await withOrchestrator(500, async () => {
    await assert.rejects(
      new MonitorController().getReady(),
      (error: unknown) => {
        assert(error instanceof HttpException);
        assert.equal(error.getStatus(), 503);
        return true;
      }
    );
  });
});

test('readiness fails when the publishing worker never starts', async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  process.env.ORCHESTRATOR_PORT = String(address.port);
  await new Promise<void>((resolve) => server.close(() => resolve()));

  await assert.rejects(new MonitorController().getReady(), (error: unknown) => {
    assert(error instanceof HttpException);
    assert.equal(error.getStatus(), 503);
    return true;
  });
});
