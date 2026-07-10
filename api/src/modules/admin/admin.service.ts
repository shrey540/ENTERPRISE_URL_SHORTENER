import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { QUEUE_MAINTENANCE } from './admin.constants';
import { normalizeAlias } from '../../common/utils/alias.util';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    @InjectQueue(QUEUE_MAINTENANCE) private readonly maintenanceQueue: Queue,
  ) {}

  async overview() {
    const [users, links, clicks, workspaces, apiKeys] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.shortUrl.count({ where: { deletedAt: null } }),
      this.prisma.shortUrl.aggregate({ _sum: { clickCount: true } }),
      this.prisma.workspace.count(),
      this.prisma.apiKey.count({ where: { revokedAt: null } }),
    ]);

    return {
      users,
      activeLinks: links,
      totalClicks: clicks._sum.clickCount ?? 0,
      workspaces,
      activeApiKeys: apiKeys,
    };
  }

  async disableUser(actorId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    await this.prisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });

    await this.audit.log({
      actorId,
      action: 'admin.user.disable',
      resource: 'user',
      resourceId: userId,
    });

    return { success: true };
  }

  async enableUser(actorId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    await this.prisma.user.update({
      where: { id: userId },
      data: { isActive: true },
    });

    await this.audit.log({
      actorId,
      action: 'admin.user.enable',
      resource: 'user',
      resourceId: userId,
    });

    return { success: true };
  }

  async disableLink(actorId: string, linkId: string) {
    const link = await this.prisma.shortUrl.findUnique({ where: { id: linkId } });
    if (!link) throw new NotFoundException('Link not found');

    await this.prisma.shortUrl.update({
      where: { id: linkId },
      data: { isEnabled: false },
    });
    await this.redis.del(`redirect:${normalizeAlias(link.alias)}`);

    await this.audit.log({
      actorId,
      action: 'admin.link.disable',
      resource: 'short_url',
      resourceId: linkId,
    });

    return { success: true };
  }

  async searchLinks(q: string) {
    return this.prisma.shortUrl.findMany({
      where: {
        OR: [
          { alias: { contains: q, mode: 'insensitive' } },
          { destinationUrl: { contains: q, mode: 'insensitive' } },
          { title: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: 50,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        alias: true,
        destinationUrl: true,
        isEnabled: true,
        deletedAt: true,
        expiresAt: true,
        clickCount: true,
        creatorId: true,
        workspaceId: true,
        createdAt: true,
      },
    });
  }

  listAudit(take?: number, skip?: number) {
    return this.audit.list({ take, skip });
  }

  async enqueueCleanup() {
    await this.maintenanceQueue.add(
      'cleanup.soft-deleted',
      {},
      { removeOnComplete: 100, attempts: 2 },
    );
    return { queued: true };
  }
}
