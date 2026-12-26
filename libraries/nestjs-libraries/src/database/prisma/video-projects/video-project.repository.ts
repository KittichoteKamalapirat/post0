import {
  PrismaRepository,
  PrismaTransaction,
} from '@post0/nestjs-libraries/database/prisma/prisma.service';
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
  slides: true,
  createdAt: true,
};

@Injectable()
export class VideoProjectRepository {
  constructor(
    private _videoProject: PrismaRepository<'videoProject'>,
    private _transaction: PrismaTransaction
  ) {}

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

  // false when the project ended before its video was there
  async setVideo(
    id: string,
    data: {
      mediaId: string;
      path: string;
      thumbnail: string;
      slides: string[];
    }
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

  completeProject(id: string) {
    return this._videoProject.model.videoProject.updateMany({
      where: {
        id,
        status: 'making',
      },
      data: {
        status: 'completed',
      },
    });
  }

  // Only the caller that moves the project off "making" fails it, and the
  // credits go back in the same step, so a refund can't be lost or given twice
  failProject(id: string, error: string) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.videoProject.updateMany({
        where: {
          id,
          status: 'making',
        },
        data: {
          status: 'failed',
          error,
        },
      });
      if (!count) {
        return false;
      }

      // the charge has the id of its project
      await tx.credits.deleteMany({
        where: {
          id,
        },
      });
      return true;
    });
  }
}
