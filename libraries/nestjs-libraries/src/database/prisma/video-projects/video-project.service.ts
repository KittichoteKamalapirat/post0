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
  RenderJob,
  UnreadableRecording,
} from '@post0/nestjs-libraries/videos/app-recording/app.recording.renderer';
import {
  CaptionStyle,
  COVER_SECONDS,
  FORMAT_LOOKS,
  IDEA_LENGTH,
  LIST_COLUMNS,
  LIST_THINGS,
  LIST_TOPICS,
  ListTopicDto,
  MakePictureDto,
  MakeSheetDto,
  MakeVideoDto,
  ROW_LENGTH,
  SHOWS_LENGTH,
  THING_LENGTH,
  VIDEO_LINE_LENGTH,
  VideoFormat,
  WriteScriptDto,
  withoutEmojis,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import { organizationId } from '@post0/nestjs-libraries/temporal/temporal.search.attribute';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { makeId } from '@post0/nestjs-libraries/services/make.is';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';

dayjs.extend(utc);

const CREDITS_TYPE = 'create_credits';
const VIDEO_COST = 10;
const PICTURE_COST = 5;
// nginx gives up after 60 seconds, and the credits have to go back before that
const PICTURE_TIMEOUT = 50 * 1000;
// Pro gets its credits every UTC calendar month, a free workspace only once
const PRO_CREDITS = 300;
const FREE_CREDITS = 30;
// Writing a script is free for the customer and not for us
const MAX_SCRIPTS_PER_DAY = 50;
// A workflow that died leaves its project "making" forever; after this long it
// is closed and refunded
const STALE_MINUTES = 40;
const VIDEO_EXTENSIONS = ['.mp4', '.mov'];
const VOICE_EXTENSIONS = ['.wav'];
const PICTURE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const PICTURE_RULES =
  'A vertical photo that opens a short video. The subject is in the middle of the lower half. The upper third is calm, words are placed over it later. No text, letters, logos, watermarks, phones or famous people.';
const SHEET_RULES =
  'A contact sheet with exactly 12 separate objects in a strict grid of 3 columns and 4 rows, every cell the same size. One object in each cell, seen whole, in the middle of its cell, with a wide empty margin around it. Nothing touches or crosses into another cell. Realistic studio photos cut out on one pure white background: no shadows, lines, frames, text, letters, logos, watermarks or people.';
const SOMETHING_WENT_WRONG =
  'Something went wrong while making this video. Your credits were given back.';

type Script = Pick<
  MakeVideoDto,
  | 'lines'
  | 'openings'
  | 'caption'
  | 'pictures'
  | 'pictureIdea'
  | 'voiceId'
  | 'list'
  | 'topics'
  | 'topic'
>;

const shortened = (text: string, length = VIDEO_LINE_LENGTH) =>
  withoutEmojis(text)
    .replace(/[\s,;:]+$/, '')
    .trim()
    .slice(0, length);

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
    const { pictures, voiceId, topics, ...words } = JSON.parse(
      script
    ) as Script;
    const own = async (id?: string | null) => {
      const media = id && (await this._mediaService.getOwnMedia(org, id));
      return media
        ? {
            id: media.id,
            path: media.path,
            name: media.originalName || media.name,
          }
        : null;
    };
    const ownPicturesOf = (ids?: string[]) => Promise.all((ids || []).map(own));
    const [recording, voice, video, ownPictures, slides, ownTopics] =
      await Promise.all([
        own(recordingId),
        own(voiceId),
        own(project.mediaId),
        ownPicturesOf(pictures),
        ownPicturesOf(project.slides),
        topics &&
          Promise.all(
            topics.map(async (topic) => ({
              ...topic,
              pictures: await ownPicturesOf(topic.pictures),
            }))
          ),
      ]);
    const whole = video && slides.every((slide) => slide);
    return {
      ...project,
      ...words,
      // what was deleted from the media library can't be posted any more
      ...(whole ? {} : { mediaId: null, path: null, thumbnail: null }),
      slides: whole ? slides : [],
      recording,
      voice,
      pictures: ownPictures,
      topics: ownTopics,
    };
  }

  private async getReadyMedia(
    org: string,
    id: string | undefined,
    extensions: string[],
    missing: string
  ) {
    const media = id && (await this._mediaService.getOwnMedia(org, id));
    if (!media || !extensions.includes(extname(media.path).toLowerCase())) {
      throw new HttpException(missing, 400);
    }
    if (media.status === 'processing') {
      throw new HttpException('Your file is still being prepared', 409);
    }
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
      pictureCost: PICTURE_COST,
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
      if (FORMAT_LOOKS[body.format].list) {
        return await this.writeTopics(body.idea);
      }

      const script = await this._openAi.writeAppVideoScript(
        body.format,
        body.idea
      );
      const openings = (script?.openings || [])
        .map((p) => shortened(p))
        .filter((f) => f)
        .slice(0, 3);
      const rest = [script?.first, script?.second, script?.ending].map((p) =>
        shortened(p || '')
      );
      if (!openings.length || rest.some((p) => !p)) {
        throw new Error('The script came back incomplete');
      }

      return {
        openings,
        lines: [openings[0], ...rest],
        caption: (script?.caption || '').slice(0, 2000),
        ...(FORMAT_LOOKS[body.format].picture
          ? { pictureIdea: (script?.picture || '').slice(0, IDEA_LENGTH) }
          : {}),
      };
    } catch (err) {
      throw generationError(err);
    }
  }

  private async writeTopics(idea: string) {
    const written = await this._openAi.writeTierLists(idea);
    const topics = (written?.topics || [])
      .map(({ hook, title, best, middle, worst, caption }) => {
        const rows = [best, middle, worst];
        return {
          lines: [shortened(hook), shortened(title)],
          caption: caption.slice(0, 2000),
          list: {
            rows: rows.map(({ name }) => shortened(name, ROW_LENGTH)),
            things: rows
              .flatMap(({ things }) => things.slice(0, LIST_COLUMNS))
              .map(({ name, shows }, cell) => ({
                name: shortened(name, THING_LENGTH),
                shows: shortened(shows, SHOWS_LENGTH),
                cell,
              })),
            ending: shortened(written?.ending || ''),
          },
        } satisfies ListTopicDto;
      })
      .filter(
        ({ lines, list: { rows, things } }) =>
          things.length === LIST_THINGS &&
          [...lines, ...rows, ...things.map(({ name }) => name)].every((p) => p)
      )
      .slice(0, LIST_TOPICS);
    if (!topics.length) {
      throw new Error('The lists came back incomplete');
    }

    return { openings: [] as string[], ...topics[0], topics, topic: 0 };
  }

  // The browser sends every sound as a wav, whatever it was recorded in
  async saveVoice(org: string, sound?: Buffer) {
    this.assertEnabled();
    if (
      sound?.toString('latin1', 0, 4) !== 'RIFF' ||
      sound.toString('latin1', 8, 12) !== 'WAVE'
    ) {
      throw new HttpException('We could not read this sound', 400);
    }
    const file = await this.storage.uploadStream(
      Readable.from(sound),
      'audio/wav',
      'wav',
      org
    );
    const { id, path } = await this._mediaService.saveFile(
      org,
      file.filename,
      file.path,
      'Voice.wav',
      'audio'
    );
    return { id, path, name: 'Voice.wav' };
  }

  makePicture(org: string, { idea }: MakePictureDto) {
    return this.drawPicture(org, `${idea}\n\n${PICTURE_RULES}`);
  }

  // One picture of everything in a list costs as much as a single one
  makeSheet(org: string, { things }: MakeSheetDto) {
    return this.drawPicture(
      org,
      `${SHEET_RULES}\n\nWhat to draw, from left to right and from top to bottom. Each line is a thing and the object that stands for it: draw only the object. If the object does not fit the thing, draw one that does:\n${things
        .map((thing, index) => `${index + 1}. ${thing}`)
        .join('\n')}`,
      (picture) => this._renderer.tidySheet(picture)
    );
  }

  private async drawPicture(
    org: string,
    prompt: string,
    finish = async (picture: Buffer) => picture
  ) {
    this.assertEnabled();
    const charge = `picture_${makeId(20)}`;
    await this.oneStart(org, async () => {
      if ((await this.credits(org)).left < PICTURE_COST) {
        throw new HttpException('Not enough credits for this picture', 409);
      }
      await this._subscriptionService.chargeCredits(
        charge,
        org,
        CREDITS_TYPE,
        PICTURE_COST
      );
    });

    try {
      const picture = await this._openAi.generateImage(
        prompt,
        true,
        PICTURE_TIMEOUT
      );
      const finished = await finish(Buffer.from(picture!, 'base64'));
      const path = await this.storage.uploadSimple(
        `data:image/png;base64,${finished.toString('base64')}`,
        org
      );
      const { id } = await this._mediaService.saveFile(
        org,
        path.split('/').pop()!,
        path,
        'AI picture.png'
      );
      return { id, path, name: 'AI picture.png' };
    } catch (err) {
      await this._subscriptionService.refundCredits(org, charge);
      throw generationError(err);
    }
  }

  // two starts at the same moment would both see the same credits
  private async oneStart<T>(org: string, start: () => Promise<T>) {
    if (!(await ioRedis.set(`videoStart:${org}`, '1', 'EX', 30, 'NX'))) {
      throw new HttpException(
        'Something else is being started. Try again.',
        429
      );
    }

    try {
      return await start();
    } finally {
      await ioRedis.del(`videoStart:${org}`);
    }
  }

  async makeVideo(org: string, body: MakeVideoDto) {
    this.assertEnabled();
    if (FORMAT_LOOKS[body.format].slides) {
      await Promise.all(
        (body.pictures || [])
          .filter((id) => id)
          .map((id) =>
            this.getReadyMedia(
              org,
              id,
              PICTURE_EXTENSIONS,
              'Use a JPG, PNG or WebP picture'
            )
          )
      );
    } else {
      await this.getReadyMedia(
        org,
        body.recordingId,
        VIDEO_EXTENSIONS,
        'Add a recording of your app first'
      );
      if (FORMAT_LOOKS[body.format].picture) {
        await this.getReadyMedia(
          org,
          body.pictures?.[0],
          PICTURE_EXTENSIONS,
          'Add a picture for the opening first'
        );
      }
      if (body.voiceId) {
        await this.getReadyMedia(
          org,
          body.voiceId,
          VOICE_EXTENSIONS,
          'Record your voice again'
        );
      }
    }

    const client = this._temporalService.client.getRawClient();
    if (!client) {
      throw new HttpException('Videos cannot be made right now', 503);
    }

    return this.oneStart(org, () => this.startVideo(org, body, client));
  }

  private async startVideo(
    org: string,
    {
      openings,
      lines,
      caption,
      pictures,
      pictureIdea,
      voiceId,
      list,
      topics,
      topic,
      ...body
    }: MakeVideoDto,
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
      ...(FORMAT_LOOKS[body.format].slides
        ? {
            recordingId: '',
            script: JSON.stringify({
              openings,
              lines,
              caption,
              pictures,
              ...(FORMAT_LOOKS[body.format].list
                ? { list, topics, topic }
                : {}),
            } satisfies Script),
          }
        : {
            recordingId: body.recordingId!,
            script: JSON.stringify({
              openings,
              lines,
              caption,
              voiceId,
              ...(FORMAT_LOOKS[body.format].picture
                ? { pictures: pictures!.slice(0, 1), pictureIdea }
                : {}),
            } satisfies Script),
          }),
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
    lines: string[],
    made: { mediaId: string; thumbnail: string; slides: string[] }
  ) {
    if (made.slides.length) {
      await Promise.all(
        made.slides.map((slide, index) =>
          this._mediaService.saveMediaInformation(org, {
            id: slide,
            alt: lines[index],
            thumbnail: null!,
            thumbnailTimestamp: null!,
          })
        )
      );
    } else {
      await this._mediaService.saveMediaInformation(org, {
        id: made.mediaId,
        alt: lines[0],
        thumbnail: made.thumbnail,
        thumbnailTimestamp: COVER_SECONDS * 1000,
      });
    }
    await this._videoProjectRepository.completeProject(id);
  }

  // Copies a file of the customer to where it is worked on
  private async fetchOwn(org: string, id: string, what: string, file: string) {
    const media = await this._mediaService.getOwnMedia(org, id);
    if (!media) {
      throw ApplicationFailure.nonRetryable(
        `The ${what} was deleted. Your credits were given back.`,
        'recording'
      );
    }
    await this.download(media.path, file);
    return file;
  }

  private upload(org: string, file: string, type: string, extension: string) {
    return this.storage.uploadStream(
      createReadStream(file),
      type,
      extension,
      org
    );
  }

  private async makeAndUploadVideo(
    org: string,
    directory: string,
    recordingId: string,
    voiceId: string | undefined,
    pictureId: string | undefined,
    job: Omit<RenderJob, 'directory'>
  ) {
    const { video, thumbnail } = await this._renderer.render({
      ...job,
      directory,
      recording: await this.fetchOwn(
        org,
        recordingId,
        'app recording',
        join(directory, 'recording')
      ),
      voice:
        voiceId &&
        (await this.fetchOwn(
          org,
          voiceId,
          'voice recording',
          join(directory, 'voice')
        )),
      picture:
        pictureId &&
        (await this.fetchOwn(
          org,
          pictureId,
          'picture',
          join(directory, 'picture')
        )),
    });
    const cover = await this.upload(org, thumbnail, 'image/jpeg', 'jpg');
    const uploaded = await this.upload(org, video, 'video/mp4', 'mp4');
    return { thumbnail: cover.path, files: [uploaded] };
  }

  private async makeAndUploadSlides(
    org: string,
    directory: string,
    pictures: string[],
    job: Omit<RenderJob, 'directory'>
  ) {
    const slides = await this._renderer.renderSlides({
      ...job,
      directory,
      pictures: await Promise.all(
        job.lines.map(
          (_line, index) =>
            pictures[index] &&
            this.fetchOwn(
              org,
              pictures[index],
              'picture',
              join(directory, `picture${index}`)
            )
        )
      ),
    });
    const files = await Promise.all(
      slides.map((slide) => this.upload(org, slide, 'image/jpeg', 'jpg'))
    );
    return { thumbnail: files[0].path, files };
  }

  async renderVideo(id: string) {
    const project = await this._videoProjectRepository.getProjectById(id);
    if (project?.status !== 'making') {
      return;
    }

    const org = project.organizationId;
    const { lines, pictures, voiceId, list } = JSON.parse(
      project.script
    ) as Script;
    if (project.mediaId) {
      // an earlier attempt already made and saved the video
      return this.finishVideo(org, id, lines, {
        mediaId: project.mediaId,
        thumbnail: project.thumbnail!,
        slides: project.slides,
      });
    }

    const directory = await mkdtemp(join(tmpdir(), 'post0-video-'));
    // in the library, and not yet in the project
    let loose: string[] = [];
    try {
      const job = {
        lines,
        list,
        format: project.format as VideoFormat,
        captionStyle: project.captionStyle as CaptionStyle,
      };
      const { slides } = FORMAT_LOOKS[job.format];
      const { thumbnail, files } = slides
        ? await this.makeAndUploadSlides(org, directory, pictures || [], job)
        : await this.makeAndUploadVideo(
            org,
            directory,
            project.recordingId,
            voiceId,
            pictures?.[0],
            job
          );

      for (const [index, file] of files.entries()) {
        const { id: mediaId } = await this._mediaService.saveFile(
          org,
          file.filename,
          file.path,
          `${lines[index].slice(0, 80)}${extname(file.path)}`
        );
        loose.push(mediaId);
      }
      const made = {
        mediaId: loose[0],
        path: files[0].path,
        thumbnail,
        slides: slides ? loose : [],
      };
      if (!(await this._videoProjectRepository.setVideo(id, made))) {
        // it was closed and refunded while this attempt was still running
        await this.deleteMade(org, loose);
        return;
      }
      loose = [];
      await this.finishVideo(org, id, lines, made);
    } catch (err) {
      // the next attempt saves its own
      await this.deleteMade(org, loose);
      // the same file fails the same way every time
      if (err instanceof UnreadableRecording) {
        throw ApplicationFailure.nonRetryable(err.message, 'recording');
      }
      throw err;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  private async deleteMade(org: string, ids: string[]) {
    for (const id of ids) {
      await this._mediaService
        .deleteMedia(org, id)
        .catch((err) =>
          console.error('Could not delete an unfinished video:', err)
        );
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
      await this.deleteMade(
        project.organizationId,
        project.slides.length ? project.slides : [project.mediaId]
      );
    }
  }
}
