import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { generationError } from '@post0/nestjs-libraries/openai/generation.error';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import {
  HOOK_LENGTH,
  HookTestDto,
} from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';

dayjs.extend(utc);

// Free for the customer and not for us, so a workspace gets this many a UTC day
const HOOK_TESTS_PER_DAY = 10;
const STRONGER_VERSIONS = 3;

const score = (value: unknown) =>
  Math.min(100, Math.max(0, Math.round(Number(value) || 0)));

@Injectable()
export class ToolsService {
  constructor(private _openAi: OpenaiService) {}

  private assertEnabled() {
    if (process.env.POST0_TOOLS_ENABLED !== 'true') {
      throw new HttpException('Not found', 404);
    }
  }

  private hookTestsKey(org: string) {
    return `hookTests:${org}:${dayjs.utc().format('YYYY-MM-DD')}`;
  }

  private left(used: number) {
    return {
      left: Math.max(0, HOOK_TESTS_PER_DAY - used),
      limit: HOOK_TESTS_PER_DAY,
    };
  }

  async getTools(org: string) {
    this.assertEnabled();
    return {
      hookTest: this.left(Number(await ioRedis.get(this.hookTestsKey(org)))),
    };
  }

  async testHook(org: string, body: HookTestDto) {
    this.assertEnabled();
    const key = this.hookTestsKey(org);
    const used = await ioRedis.incr(key);
    await ioRedis.expire(key, 24 * 3600);
    if (used > HOOK_TESTS_PER_DAY) {
      await ioRedis.decr(key);
      throw new HttpException(
        'You used all your hook tests for today. Come back tomorrow.',
        429
      );
    }

    const line = body.line.trim();
    // only a test that got no answer is given back: an answer was paid for,
    // and a line can be written to make the answer useless
    const result = await this._openAi.scoreHook(line).catch(async (err) => {
      await ioRedis.decr(key);
      throw generationError(err);
    });
    try {
      const stronger = (result?.stronger || [])
        .map((version) => ({
          line: (version.line || '').trim().slice(0, HOOK_LENGTH),
          score: score(version.score),
        }))
        .filter((version) => version.line)
        .sort((a, b) => b.score - a.score)
        .slice(0, STRONGER_VERSIONS);
      if (!result?.reason || !stronger.length) {
        throw new Error('The hook test came back incomplete');
      }

      return {
        line,
        score: score(result.score),
        reason: result.reason.slice(0, 500),
        stronger,
        ...this.left(used),
      };
    } catch (err) {
      throw generationError(err);
    }
  }
}
