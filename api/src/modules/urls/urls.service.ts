import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GlobalRole, Prisma, WorkspaceRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { customAlphabet } from 'nanoid';
import * as QRCode from 'qrcode';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  isReservedAlias,
  isValidAliasFormat,
  normalizeAlias,
} from '../../common/utils/alias.util';
import { CreateUrlDto } from './dto/create-url.dto';
import { UpdateUrlDto } from './dto/update-url.dto';
import { ListUrlsDto } from './dto/list-urls.dto';
import { BulkCreateUrlsDto } from './dto/bulk-create-urls.dto';

@Injectable()
export class UrlsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly workspaces: WorkspacesService,
  ) {}

  async create(userId: string, userRole: string, dto: CreateUrlDto) {
    this.assertValidDestination(dto.destinationUrl);
    await this.enforceCreateQuota(userId, userRole);

    if (dto.workspaceId) {
      await this.workspaces.requireMembership(dto.workspaceId, userId);
    }

    const alias = dto.alias
      ? await this.claimCustomAlias(dto.alias)
      : await this.generateUniqueAlias();

    let passwordHash: string | undefined;
    if (dto.password) {
      const rounds = this.config.get<number>('security.bcryptRounds', 12);
      passwordHash = await bcrypt.hash(dto.password, rounds);
    }

    const url = await this.prisma.shortUrl.create({
      data: {
        alias,
        destinationUrl: dto.destinationUrl.trim(),
        title: dto.title,
        description: dto.description,
        creatorId: userId,
        workspaceId: dto.workspaceId,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
        passwordHash,
      },
    });

    if (dto.tags?.length) {
      await this.applyTags(url.id, userId, dto.workspaceId, dto.tags);
    }

    await this.audit.log({
      actorId: userId,
      action: 'url.create',
      resource: 'short_url',
      resourceId: url.id,
      metadata: { alias },
    });

    return this.toResponse(url);
  }

  async bulkCreate(userId: string, userRole: string, dto: BulkCreateUrlsDto) {
    const results = [];
    for (const item of dto.items) {
      try {
        const created = await this.create(userId, userRole, {
          ...item,
          workspaceId: dto.workspaceId ?? item.workspaceId,
        });
        results.push({ success: true, data: created });
      } catch (error) {
        results.push({
          success: false,
          destinationUrl: item.destinationUrl,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
    return {
      total: dto.items.length,
      succeeded: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      results,
    };
  }

  async list(userId: string, query: ListUrlsDto) {
    const take = Math.min(query.limit ?? 20, 100);
    const skip = query.page ? (query.page - 1) * take : 0;

    const where: Prisma.ShortUrlWhereInput = {
      deletedAt: query.includeDeleted ? undefined : null,
      AND: [
        {
          OR: [
            { creatorId: userId, workspaceId: null },
            {
              workspace: {
                memberships: {
                  some: { userId, status: 'ACTIVE' },
                },
              },
            },
          ],
        },
      ],
    };

    if (query.workspaceId) {
      await this.workspaces.requireMembership(query.workspaceId, userId);
      where.workspaceId = query.workspaceId;
    }
    if (query.search) {
      where.OR = [
        { alias: { contains: query.search, mode: 'insensitive' } },
        { title: { contains: query.search, mode: 'insensitive' } },
        { destinationUrl: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.enabled !== undefined) {
      where.isEnabled = query.enabled;
    }

    const [items, total] = await Promise.all([
      this.prisma.shortUrl.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
        include: { tags: { include: { tag: true } } },
      }),
      this.prisma.shortUrl.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toResponse(item)),
      total,
      page: query.page ?? 1,
      limit: take,
    };
  }

  async getById(userId: string, id: string) {
    const url = await this.prisma.shortUrl.findFirst({
      where: { id, deletedAt: null },
      include: { tags: { include: { tag: true } } },
    });
    if (!url) throw new NotFoundException('URL not found');
    await this.assertCanAccess(userId, url);
    return this.toResponse(url);
  }

  async update(userId: string, id: string, dto: UpdateUrlDto) {
    const url = await this.prisma.shortUrl.findFirst({
      where: { id, deletedAt: null },
    });
    if (!url) throw new NotFoundException('URL not found');
    await this.assertCanManage(userId, url);

    if (dto.destinationUrl) {
      this.assertValidDestination(dto.destinationUrl);
    }

    let passwordHash: string | null | undefined = undefined;
    if (dto.password === null || dto.password === '') {
      passwordHash = null;
    } else if (dto.password) {
      const rounds = this.config.get<number>('security.bcryptRounds', 12);
      passwordHash = await bcrypt.hash(dto.password, rounds);
    }

    const updated = await this.prisma.shortUrl.update({
      where: { id },
      data: {
        destinationUrl: dto.destinationUrl?.trim(),
        title: dto.title,
        description: dto.description,
        isEnabled: dto.isEnabled,
        expiresAt:
          dto.expiresAt === null
            ? null
            : dto.expiresAt
              ? new Date(dto.expiresAt)
              : undefined,
        passwordHash,
      },
    });

    await this.invalidateCache(updated.alias);
    await this.audit.log({
      actorId: userId,
      action: 'url.update',
      resource: 'short_url',
      resourceId: id,
    });

    return this.toResponse(updated);
  }

  async softDelete(userId: string, id: string) {
    const url = await this.prisma.shortUrl.findFirst({
      where: { id, deletedAt: null },
    });
    if (!url) throw new NotFoundException('URL not found');
    await this.assertCanManage(userId, url);

    await this.prisma.shortUrl.update({
      where: { id },
      data: { deletedAt: new Date(), isEnabled: false },
    });
    await this.invalidateCache(url.alias);
    await this.audit.log({
      actorId: userId,
      action: 'url.delete',
      resource: 'short_url',
      resourceId: id,
    });
    return { success: true };
  }

  async generateQr(userId: string, id: string) {
    const url = await this.getById(userId, id);
    const shortUrl = `${this.config.get<string>('appUrl')}/${url.alias}`;
    const png = await QRCode.toBuffer(shortUrl, { type: 'png', width: 512 });
    return {
      alias: url.alias,
      shortUrl,
      contentType: 'image/png',
      base64: png.toString('base64'),
    };
  }

  async findActiveByAlias(alias: string) {
    const normalized = normalizeAlias(alias);
    const cacheKey = `redirect:${normalized}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as {
        id: string;
        alias: string;
        destinationUrl: string;
        passwordHash: string | null;
        expiresAt: string | null;
        isEnabled: boolean;
        deletedAt: string | null;
      };
    }

    const url = await this.prisma.shortUrl.findUnique({
      where: { alias: normalized },
      select: {
        id: true,
        alias: true,
        destinationUrl: true,
        passwordHash: true,
        expiresAt: true,
        isEnabled: true,
        deletedAt: true,
      },
    });

    if (url) {
      const ttl = this.config.get<number>('shortener.cacheTtlSeconds', 300);
      await this.redis.set(cacheKey, JSON.stringify(url), ttl);
    }
    return url;
  }

  async invalidateCache(alias: string) {
    await this.redis.del(`redirect:${normalizeAlias(alias)}`);
  }

  private async claimCustomAlias(alias: string) {
    const normalized = normalizeAlias(alias);
    if (!isValidAliasFormat(normalized)) {
      throw new BadRequestException('Invalid alias format');
    }
    if (isReservedAlias(normalized)) {
      throw new BadRequestException('Alias is reserved');
    }
    const existing = await this.prisma.shortUrl.findUnique({
      where: { alias: normalized },
    });
    if (existing) {
      const retentionDays = this.config.get<number>(
        'shortener.softDeleteRetentionDays',
        30,
      );
      if (
        !existing.deletedAt ||
        existing.deletedAt >
          new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)
      ) {
        throw new ConflictException('Alias already taken');
      }
    }
    return normalized;
  }

  private async generateUniqueAlias() {
    const length = this.config.get<number>('shortener.aliasLength', 8);
    const make = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', length);
    for (let i = 0; i < 10; i++) {
      const alias = make();
      if (isReservedAlias(alias)) continue;
      const existing = await this.prisma.shortUrl.findUnique({
        where: { alias },
      });
      if (!existing) return alias;
    }
    throw new ConflictException('Unable to allocate unique alias');
  }

  private assertValidDestination(url: string) {
    const max = this.config.get<number>('shortener.maxUrlLength', 2048);
    if (url.length > max) {
      throw new BadRequestException(`URL exceeds max length of ${max}`);
    }
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new BadRequestException('Invalid destination URL');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new BadRequestException('Only http and https URLs are allowed');
    }
  }

  private async enforceCreateQuota(userId: string, userRole: string) {
    const limit =
      userRole === GlobalRole.PREMIUM || userRole === GlobalRole.SYSTEM_ADMIN
        ? 10_000
        : this.config.get<number>('quotas.activeLinks', 1000);

    const activeCount = await this.prisma.shortUrl.count({
      where: { creatorId: userId, deletedAt: null },
    });
    if (activeCount >= limit) {
      throw new BadRequestException('Active link quota exceeded');
    }

    const dayLimit =
      userRole === GlobalRole.PREMIUM || userRole === GlobalRole.SYSTEM_ADMIN
        ? 2000
        : this.config.get<number>('quotas.createsPerDay', 200);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const createdToday = await this.prisma.shortUrl.count({
      where: { creatorId: userId, createdAt: { gte: startOfDay } },
    });
    if (createdToday >= dayLimit) {
      throw new BadRequestException('Daily create quota exceeded');
    }
  }

  private async applyTags(
    shortUrlId: string,
    ownerId: string,
    workspaceId: string | undefined,
    tags: string[],
  ) {
    for (const raw of tags) {
      const name = raw.trim().toLowerCase().slice(0, 50);
      if (!name) continue;

      let tag = await this.prisma.tag.findFirst({
        where: {
          ownerId,
          name,
          workspaceId: workspaceId ?? null,
        },
      });
      if (!tag) {
        tag = await this.prisma.tag.create({
          data: { name, ownerId, workspaceId },
        });
      }

      await this.prisma.urlTag.upsert({
        where: {
          shortUrlId_tagId: { shortUrlId, tagId: tag.id },
        },
        create: { shortUrlId, tagId: tag.id },
        update: {},
      });
    }
  }

  private async assertCanAccess(
    userId: string,
    url: { creatorId: string; workspaceId: string | null },
  ) {
    if (url.creatorId === userId) return;
    if (url.workspaceId) {
      await this.workspaces.requireMembership(url.workspaceId, userId);
      return;
    }
    throw new ForbiddenException('Access denied');
  }

  private async assertCanManage(
    userId: string,
    url: { creatorId: string; workspaceId: string | null },
  ) {
    if (url.creatorId === userId) return;
    if (url.workspaceId) {
      await this.workspaces.requireRole(url.workspaceId, userId, [
        WorkspaceRole.ADMIN,
        WorkspaceRole.OWNER,
        WorkspaceRole.MEMBER,
      ]);
      return;
    }
    throw new ForbiddenException('Access denied');
  }

  private toResponse(url: {
    id: string;
    alias: string;
    destinationUrl: string;
    title?: string | null;
    description?: string | null;
    creatorId: string;
    workspaceId?: string | null;
    isEnabled: boolean;
    expiresAt?: Date | null;
    clickCount: number;
    deletedAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
    passwordHash?: string | null;
    tags?: { tag: { name: string } }[];
  }) {
    const appUrl = this.config.get<string>('appUrl');
    return {
      id: url.id,
      alias: url.alias,
      shortUrl: `${appUrl}/${url.alias}`,
      destinationUrl: url.destinationUrl,
      title: url.title,
      description: url.description,
      creatorId: url.creatorId,
      workspaceId: url.workspaceId,
      isEnabled: url.isEnabled,
      isPasswordProtected: Boolean(url.passwordHash),
      expiresAt: url.expiresAt,
      clickCount: url.clickCount,
      deletedAt: url.deletedAt,
      createdAt: url.createdAt,
      updatedAt: url.updatedAt,
      tags: url.tags?.map((t) => t.tag.name) ?? [],
    };
  }
}
