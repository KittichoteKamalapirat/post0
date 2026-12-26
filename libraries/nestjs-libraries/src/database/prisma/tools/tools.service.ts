import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import {
  ContentFilterFinishReasonError,
  LengthFinishReasonError,
} from 'openai/error';
import utc from 'dayjs/plugin/utc';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { generationError } from '@post0/nestjs-libraries/openai/generation.error';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import {
  HOOK_LENGTH,
  HookTestDto,
} from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import { FormatBreakdownDto } from '@post0/nestjs-libraries/dtos/tools/format.breakdown.dto';

dayjs.extend(utc);

// Free for the customer and not for us, so a workspace gets this many uses of
// each tool a UTC day
const TOOLS = {
  hookTest: {
    counter: 'hookTests',
    perDay: 10,
    usedUp: 'You used all your hook tests for today. Come back tomorrow.',
  },
  format: {
    counter: 'formatBreakdowns',
    perDay: 5,
    usedUp: 'You used all your breakdowns for today. Come back tomorrow.',
  },
} as const;
type Tool = keyof typeof TOOLS;

const STRONGER_VERSIONS = 3;
const MAX_BEATS = 6;
const LINE_LENGTH = 200;

const score = (value: unknown) =>
  Math.min(100, Math.max(0, Math.round(Number(value) || 0)));

const text = (value: unknown, length: number) =>
  (typeof value === 'string' ? value : '').trim().slice(0, length);

@Injectable()
export class ToolsService {
  constructor(private _openAi: OpenaiService) {}

  private assertEnabled() {
    if (process.env.POST0_TOOLS_ENABLED !== 'true') {
      throw new HttpException('Not found', 404);
    }
  }

  private key(tool: Tool, org: string) {
    return `${TOOLS[tool].counter}:${org}:${dayjs.utc().format('YYYY-MM-DD')}`;
  }

  private tries(tool: Tool, used: number) {
    const { perDay } = TOOLS[tool];
    return { left: Math.max(0, perDay - used), limit: perDay };
  }

  // Takes one of today's uses and runs the model. Only a use that got no
  // answer is given back: an answer was paid for, also one that was cut off
  // or held back, and a text can be written to make the answer useless
  private async use<T>(tool: Tool, org: string, ask: () => Promise<T>) {
    const key = this.key(tool, org);
    const used = await ioRedis.incr(key);
    await ioRedis.expire(key, 24 * 3600);
    if (used > TOOLS[tool].perDay) {
      await ioRedis.decr(key);
      throw new HttpException(TOOLS[tool].usedUp, 429);
    }

    const answer = await ask().catch(async (err) => {
      if (
        !(err instanceof LengthFinishReasonError) &&
        !(err instanceof ContentFilterFinishReasonError)
      ) {
        await ioRedis.decr(key);
      }
      throw generationError(err);
    });
    return { answer, tries: this.tries(tool, used) };
  }

  async getTools(org: string) {
    this.assertEnabled();
    const [hookTest, format] = await Promise.all(
      (['hookTest', 'format'] as const).map(async (tool) =>
        this.tries(tool, Number(await ioRedis.get(this.key(tool, org))))
      )
    );
    return { hookTest, format };
  }

  async testHook(org: string, body: HookTestDto) {
    this.assertEnabled();
    const line = body.line.trim();
    const { answer, tries } = await this.use('hookTest', org, () =>
      this._openAi.scoreHook(line)
    );

    const stronger = (answer?.stronger || [])
      .map((version) => ({
        line: text(version.line, HOOK_LENGTH),
        score: score(version.score),
      }))
      .filter((version) => version.line)
      .sort((a, b) => b.score - a.score)
      .slice(0, STRONGER_VERSIONS);
    if (!answer?.reason || !stronger.length) {
      throw generationError(new Error('The hook test came back incomplete'));
    }

    return {
      line,
      score: score(answer.score),
      reason: answer.reason.slice(0, 500),
      stronger,
      ...tries,
    };
  }

  async breakDownFormat(org: string, body: FormatBreakdownDto) {
    this.assertEnabled();
    const { answer, tries } = await this.use('format', org, () =>
      this._openAi.breakDownFormat(body.words.trim(), body.idea.trim())
    );

    const beats = (answer?.beats || [])
      .map((beat) => ({
        part: text(beat.part, 40),
        does: text(beat.does, LINE_LENGTH),
        line: text(beat.line, LINE_LENGTH),
      }))
      .filter((beat) => beat.part && beat.does && beat.line)
      .slice(0, MAX_BEATS);
    const name = text(answer?.name, 60);
    if (!name || !answer?.why || beats.length < 2) {
      throw generationError(new Error('The breakdown came back incomplete'));
    }

    return { name, why: text(answer.why, 500), beats, ...tries };
  }
}
