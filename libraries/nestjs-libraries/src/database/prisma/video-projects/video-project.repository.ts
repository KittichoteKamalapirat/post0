import { PrismaRepository } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

const project = {
  id: true,
  format: true,
  idea: true,
  script: true,
  captionStyle: true,
  recordingId: true,
  status: true,
  error: true,
  mediaId: true,
  path: true,
  thumbnail: true,
  createdAt: true,
};

@Injectable()
export class VideoProjectRepository {
  constructor(private _videoProject: PrismaRepository<'videoProject'>) {}

  createProject(
    org: string,
    data: {
      format: string;
      idea: string;
      script: string;
      captionStyle: string;
      recordingId: string;
    }
  ) {
    return this._videoProject.model.videoProject.create({
      data: {
        organizationId: org,
        ...data,
      },
      select: {
        id: true,
      },
    });
  }

  getProjects(org: string) {
    return this._videoProject.model.videoProject.findMany({
      where: {
        organizationId: org,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: project,
      take: 12,
    });
  }

  getProject(org: string, id: string) {
    return this._videoProject.model.videoProject.findFirst({
      where: {
        id,
        organizationId: org,
      },
      select: project,
    });
  }

  getProjectById(id: string) {
    return this._videoProject.model.videoProject.findUnique({
      where: {
        id,
      },
    });
  }

  getMakingProjects(org: string) {
    return this._videoProject.model.videoProject.findMany({
      where: {
        organizationId: org,
        status: 'making',
      },
      select: {
        id: true,
        createdAt: true,
      },
    });
  }

  // Only the caller that moves the project off "making" ends it, so an attempt
  // that timed out and its retry can't both finish or refund it
  async endProject(
    id: string,
    data:
      | { status: 'completed'; mediaId: string; path: string; thumbnail: string }
      | { status: 'failed'; error: string }
  ) {
    const { count } = await this._videoProject.model.videoProject.updateMany({
      where: {
        id,
        status: 'making',
      },
      data,
    });

    return count === 1;
  }
}
