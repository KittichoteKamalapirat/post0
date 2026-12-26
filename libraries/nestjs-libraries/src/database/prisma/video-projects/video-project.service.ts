import { HttpException, Injectable } from '@nestjs/common';
import { ApplicationFailure, TypedSearchAttributes } from '@temporalio/common';
import { TemporalService } from 'nestjs-temporal-core';
import { createReadStream, createWriteStream } from 'fs';
import { copyFile, mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { extname, join, resolve, sep } from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { VideoProjectRepository } from '@post0/nestjs-libraries/database/prisma/video-projects/video-project.repository';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import { MediaService } from '@post0/nestjs-libraries/database/prisma/media/media.service';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { generationError } from '@post0/nestjs-libraries/openai/generation.error';
import { UploadFactory } from '@post0/nestjs-libraries/upload/upload.factory';
import {
  AppRecordingRenderer,
  UnreadableRecording,
} from '@post0/nestjs-libraries/videos/app-recording/app.recording.renderer';
import {
  CaptionStyle,
  COVER_SECONDS,
  MakeVideoDto,
  VIDEO_LINE_LENGTH,
  VideoFormat,
  WriteScriptDto,
  withoutEmojis,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import { organizationId } from '@post0/nestjs-libraries/temporal/temporal.search.attribute';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';

dayjs.extend(utc);

const CREDITS_TYPE = 'create_credits';
const VIDEO_COST = 10;
// Pro gets its credits every UTC calendar month, a free workspace only once
const PRO_CREDITS = 300;
const FREE_CREDITS = 30;
// Writing a script is free for the customer and not for us
const MAX_SCRIPTS_PER_DAY = 50;
// A workflow that died leaves its project "making" forever; after this long it
// is closed and refunded
const STALE_MINUTES = 40;
const VIDEO_EXTENSIONS = ['.mp4', '.mov'];
const SOMETHING_WENT_WRONG =
  'Something went wrong while making this video. Your credits were given back.';

type Script = Pick<MakeVideoDto, 'lines' | 'openings' | 'caption'>;

@Injectable()
export class VideoProjectService {
  private storage = UploadFactory.createStorage();

  constructor(
    private _videoProjectRepository: VideoProjectRepository,
    private _subscriptionService: SubscriptionService,
    private _post0AccessService: Post0AccessService,
    private _mediaService: MediaService,
    private _openAi: OpenaiService,
    private _renderer: AppRecordingRenderer,
    private _temporalService: TemporalService
  ) {}

  private assertEnabled() {
    if (process.env.POST0_CREATE_ENABLED !== 'true') {
      throw new HttpException('Not found', 404);
    }
  }

  private async credits(org: string) {
    // an install without Post0 plans has nothing to tell the two apart
    const pro =
      !this._post0AccessService.enabled() ||
      (await this._post0AccessService.hasActivePro(org));
    const limit = pro ? PRO_CREDITS : FREE_CREDITS;
    const used = await this._subscriptionService.usedCredits(
      org,
      pro ? dayjs.utc().startOf('month') : dayjs(0),
      CREDITS_TYPE
    );

    return { left: Math.max(0, limit - used), limit, monthly: pro };
  }

  private async present(
    org: string,
    {
      script,
      recordingId,
      ...project
    }: NonNullable<Awaited<ReturnType<VideoProjectRepository['getProject']>>>
  ) {
    const [recording, video] = await Promise.all([
      this._mediaService.getOwnMedia(org, recordingId),
      project.mediaId && this._mediaService.getOwnMedia(org, project.mediaId),
    ]);
    return {
      ...project,
      // a video deleted from the media library can't be posted any more
      ...(video ? {} : { mediaId: null, path: null, thumbnail: null }),
      ...(JSON.parse(script) as Script),
      recording: recording
        ? {
            id: recording.id,
            path: recording.path,
            name: recording.originalName || recording.name,
          }
        : null,
    };
  }

  private isStale(project: { createdAt: Date }) {
    return dayjs(project.createdAt).isBefore(
      dayjs().subtract(STALE_MINUTES, 'minute')
    );
  }

  private async closeStale(org: string) {
    const making = await this._videoProjectRepository.getMakingProjects(org);
    for (const project of making.filter((p) => this.isStale(p))) {
      await this.failVideo(project.id, 'The video never finished');
    }

    return making.filter((p) => !this.isStale(p)).length;
  }

  async getProjects(org: string) {
    this.assertEnabled();
    await this.closeStale(org);
    const [credits, projects] = await Promise.all([
      this.credits(org),
      this._videoProjectRepository.getProjects(org),
    ]);

    return {
      credits,
      cost: VIDEO_COST,
      projects: await Promise.all(projects.map((p) => this.present(org, p))),
    };
  }

  async getProject(org: string, id: string) {
    this.assertEnabled();
    await this.closeStale(org);
    const project = await this._videoProjectRepository.getProject(org, id);
    if (!project) {
      throw new HttpException('Video not found', 404);
    }

    return this.present(org, project);
  }

  async writeScript(org: string, body: WriteScriptDto) {
    this.assertEnabled();
    const key = `videoScripts:${org}:${dayjs.utc().format('YYYY-MM-DD')}`;
    const written = await ioRedis.incr(key);
    await ioRedis.expire(key, 24 * 3600);
    if (written > MAX_SCRIPTS_PER_DAY) {
      throw new HttpException(
        'You wrote a lot of scripts today. Try again tomorrow.',
        429
      );
    }

    try {
      const script = await this._openAi.writeAppVideoScript(
        body.format,
        body.idea
      );
      const line = (text: string) =>
        withoutEmojis(text).trim().slice(0, VIDEO_LINE_LENGTH);
      const openings = (script?.openings || [])
        .map(line)
        .filter((f) => f)
        .slice(0, 3);
      const rest = [script?.first, script?.second, script?.ending].map((p) =>
        line(p || '')
      );
      if (!openings.length || rest.some((p) => !p)) {
        throw new Error('The script came back incomplete');
      }

      return {
        openings,
        lines: [openings[0], ...rest],
        caption: (script?.caption || '').slice(0, 2000),
      };
    } catch (err) {
      throw generationError(err);
    }
  }

  async makeVideo(org: string, body: MakeVideoDto) {
    this.assertEnabled();
    const recording = await this._mediaService.getOwnMedia(
      org,
      body.recordingId
    );
    if (
      !recording ||
      !VIDEO_EXTENSIONS.includes(extname(recording.path).toLowerCase())
    ) {
      throw new HttpException('Add a recording of your app first', 400);
    }
    if (recording.status === 'processing') {
      throw new HttpException('Your recording is still being prepared', 409);
    }

    const client = this._temporalService.client.getRawClient();
    if (!client) {
      throw new HttpException('Videos cannot be made right now', 503);
    }

    // two starts at the same moment would both see the same credits
    if (!(await ioRedis.set(`videoStart:${org}`, '1', 'EX', 30, 'NX'))) {
      throw new HttpException('Another video is being started', 429);
    }

    try {
      return await this.startVideo(org, body, client);
    } finally {
      await ioRedis.del(`videoStart:${org}`);
    }
  }

  private async startVideo(
    org: string,
    { openings, lines, caption, ...body }: MakeVideoDto,
    client: NonNullable<ReturnType<TemporalService['client']['getRawClient']>>
  ) {
    if (await this.closeStale(org)) {
      throw new HttpException(
        'A video is already being made. Wait for it to finish.',
        429
      );
    }

    if ((await this.credits(org)).left < VIDEO_COST) {
      throw new HttpException('Not enough credits for this video', 409);
    }

    const { id } = await this._videoProjectRepository.createProject(org, {
      format: body.format,
      idea: body.idea,
      captionStyle: body.captionStyle,
      recordingId: body.recordingId,
      script: JSON.stringify({ openings, lines, caption } satisfies Script),
    });

    try {
      // the project id is the id of the charge, which is how it is refunded
      await this._subscriptionService.chargeCredits(
        id,
        org,
        CREDITS_TYPE,
        VIDEO_COST
      );
      await client.workflow.start('makeVideoWorkflow', {
        workflowId: `video_project_${id}`,
        taskQueue: 'main',
        args: [{ projectId: id }],
        typedSearchAttributes: new TypedSearchAttributes([
          {
            key: organizationId,
            value: org,
          },
        ]),
      });
    } catch (err: any) {
      // no workflow means nothing will ever end the project
      await this.failVideo(id, err?.message || 'Could not start the workflow');
      throw new HttpException('Videos cannot be made right now', 503);
    }

    return { id };
  }

  private async download(path: string, file: string) {
    const uploads = `${process.env.FRONTEND_URL}/uploads/`;
    if (process.env.UPLOAD_DIRECTORY && path.startsWith(uploads)) {
      const base = resolve(process.env.UPLOAD_DIRECTORY);
      const local = resolve(base, path.slice(uploads.length));
      if (!local.startsWith(base + sep)) {
        throw new Error('Unsafe file path');
      }
      return copyFile(local, file);
    }

    const response = await fetch(path, {
      // @ts-ignore — undici option, not in lib.dom fetch types
      dispatcher: ssrfSafeDispatcher,
      signal: AbortSignal.timeout(5 * 60 * 1000),
    });
    if (!response.ok || !response.body) {
      throw new Error(`Could not read the recording: ${response.status}`);
    }
    await pipeline(
      Readable.fromWeb(response.body as any),
      createWriteStream(file)
    );
  }

  private async finishVideo(
    org: string,
    id: string,
    title: string,
    { mediaId, thumbnail }: { mediaId: string; thumbnail: string }
  ) {
    await this._mediaService.saveMediaInformation(org, {
      id: mediaId,
      alt: title,
      thumbnail,
      thumbnailTimestamp: COVER_SECONDS * 1000,
    });
    await this._videoProjectRepository.completeProject(id);
  }

  async renderVideo(id: string) {
    const project = await this._videoProjectRepository.getProjectById(id);
    if (project?.status !== 'making') {
      return;
    }

    const org = project.organizationId;
    const { lines } = JSON.parse(project.script) as Script;
    if (project.mediaId) {
      // an earlier attempt already made and saved the video
      return this.finishVideo(org, id, lines[0], {
        mediaId: project.mediaId,
        thumbnail: project.thumbnail!,
      });
    }

    const recording = await this._mediaService.getOwnMedia(
      org,
      project.recordingId
    );
    if (!recording) {
      throw ApplicationFailure.nonRetryable(
        'The app recording was deleted. Your credits were given back.',
        'recording'
      );
    }

    const directory = await mkdtemp(join(tmpdir(), 'post0-video-'));
    try {
      const source = join(directory, 'recording');
      await this.download(recording.path, source);
      const { video, thumbnail } = await this._renderer.render({
        directory,
        recording: source,
        lines,
        format: project.format as VideoFormat,
        captionStyle: project.captionStyle as CaptionStyle,
      });

      const cover = await this.storage.uploadStream(
        createReadStream(thumbnail),
        'image/jpeg',
        'jpg',
        org
      );
      const uploaded = await this.storage.uploadStream(
        createReadStream(video),
        'video/mp4',
        'mp4',
        org
      );
      const media = await this._mediaService.saveFile(
        org,
        uploaded.filename,
        uploaded.path,
        `${lines[0].slice(0, 80)}.mp4`
      );
      const made = {
        mediaId: media.id,
        path: uploaded.path,
        thumbnail: cover.path,
      };
      if (!(await this._videoProjectRepository.setVideo(id, made))) {
        // it was closed and refunded while this attempt was still running
        await this._mediaService.deleteMedia(org, media.id);
        return;
      }
      await this.finishVideo(org, id, lines[0], made);
    } catch (err) {
      // the same file fails the same way every time
      if (err instanceof UnreadableRecording) {
        throw ApplicationFailure.nonRetryable(err.message, 'recording');
      }
      throw err;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  // "customer" says the error was written for the customer to read; anything
  // else is only logged
  async failVideo(id: string, error: string, customer = false) {
    const project = await this._videoProjectRepository.getProjectById(id);
    if (!project) {
      return;
    }

    console.error(`Video ${id} failed:`, error);
    const failed = await this._videoProjectRepository.failProject(
      id,
      customer ? error.slice(0, 1000) : SOMETHING_WENT_WRONG
    );
    if (failed && project.mediaId) {
      // saved but never finished, and the credits just went back
      await this._mediaService
        .deleteMedia(project.organizationId, project.mediaId)
        .catch((err) =>
          console.error('Could not delete an unfinished video:', err)
        );
    }
  }
}
