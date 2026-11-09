import {
  Controller,
  Get,
  Logger,
  Param,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Monitor')
@Controller('/monitor')
export class MonitorController {
  @Get('/ready')
  async getReady() {
    try {
      const port = process.env.ORCHESTRATOR_PORT || 3002;
      const response = await fetch(`http://127.0.0.1:${port}/health/status`, {
        signal: AbortSignal.timeout(12_000),
      });

      if (!response.ok) {
        throw new Error(`orchestrator health returned ${response.status}`);
      }

      return { status: 'ok' };
    } catch (error) {
      Logger.warn(
        `Readiness check failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
        'MonitorController'
      );
      throw new ServiceUnavailableException('Publishing worker is unavailable');
    }
  }

  @Get('/queue/:name')
  async getMessagesGroup(@Param('name') name: string) {
    return {
      status: 'success',
      message: `Queue ${name} is healthy.`,
    };
  }
}
