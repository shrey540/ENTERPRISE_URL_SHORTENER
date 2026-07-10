import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QUEUE_MAINTENANCE } from './admin.constants';

@Processor(QUEUE_MAINTENANCE)
export class MaintenanceProcessor extends WorkerHost {
  private readonly logger = new Logger(MaintenanceProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async process(job: Job) {
    if (job.name !== 'cleanup.soft-deleted') return;

    const days = this.config.get<number>(
      'shortener.softDeleteRetentionDays',
      30,
    );
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Hard-delete records past retention so aliases can be reclaimed
    const result = await this.prisma.shortUrl.deleteMany({
      where: {
        deletedAt: { not: null, lt: cutoff },
      },
    });

    this.logger.log(`Purged ${result.count} soft-deleted links past retention`);
    return { purged: result.count };
  }
}
