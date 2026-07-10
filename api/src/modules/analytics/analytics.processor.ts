import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QUEUE_ANALYTICS } from './analytics.constants';

type RedirectJob = {
  shortUrlId: string;
  alias: string;
  ipHash?: string;
  userAgent?: string;
  referrer?: string;
  occurredAt: string;
};

@Processor(QUEUE_ANALYTICS)
export class AnalyticsProcessor extends WorkerHost {
  private readonly logger = new Logger(AnalyticsProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<RedirectJob>) {
    if (job.name !== 'redirect.recorded') return;

    const occurredAt = new Date(job.data.occurredAt);
    const day = new Date(
      Date.UTC(
        occurredAt.getUTCFullYear(),
        occurredAt.getUTCMonth(),
        occurredAt.getUTCDate(),
      ),
    );

    await this.prisma.$transaction([
      this.prisma.redirectEvent.create({
        data: {
          shortUrlId: job.data.shortUrlId,
          alias: job.data.alias,
          occurredAt,
          ipHash: job.data.ipHash,
          userAgent: job.data.userAgent,
          referrer: job.data.referrer,
        },
      }),
      this.prisma.dailyAnalytics.upsert({
        where: {
          shortUrlId_date: {
            shortUrlId: job.data.shortUrlId,
            date: day,
          },
        },
        create: {
          shortUrlId: job.data.shortUrlId,
          date: day,
          clicks: 1,
        },
        update: { clicks: { increment: 1 } },
      }),
    ]);

    this.logger.debug(`Recorded analytics for ${job.data.alias}`);
  }
}
