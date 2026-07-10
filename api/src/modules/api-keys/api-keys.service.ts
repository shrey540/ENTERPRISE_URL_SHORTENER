import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GlobalRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { generateApiKeyRaw, sha256 } from '../../common/utils/crypto.util';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async create(userId: string, userRole: string, dto: CreateApiKeyDto) {
    const limit =
      userRole === GlobalRole.PREMIUM || userRole === GlobalRole.SYSTEM_ADMIN
        ? 20
        : this.config.get<number>('quotas.apiKeys', 5);

    const active = await this.prisma.apiKey.count({
      where: { userId, revokedAt: null },
    });
    if (active >= limit) {
      throw new BadRequestException('API key quota exceeded');
    }

    const { raw, prefix } = generateApiKeyRaw();
    const record = await this.prisma.apiKey.create({
      data: {
        name: dto.name,
        keyPrefix: prefix,
        keyHash: sha256(raw),
        userId,
        workspaceId: dto.workspaceId,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });

    await this.audit.log({
      actorId: userId,
      action: 'api_key.create',
      resource: 'api_key',
      resourceId: record.id,
      metadata: { name: dto.name, prefix },
    });

    return {
      id: record.id,
      name: record.name,
      keyPrefix: record.keyPrefix,
      key: raw,
      workspaceId: record.workspaceId,
      expiresAt: record.expiresAt,
      createdAt: record.createdAt,
      warning: 'Store this key securely. It will not be shown again.',
    };
  }

  async list(userId: string) {
    const keys = await this.prisma.apiKey.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        workspaceId: true,
        lastUsedAt: true,
        revokedAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    return keys;
  }

  async revoke(userId: string, id: string) {
    const key = await this.prisma.apiKey.findFirst({
      where: { id, userId },
    });
    if (!key) throw new NotFoundException('API key not found');
    if (key.revokedAt) return { success: true };

    await this.prisma.apiKey.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      actorId: userId,
      action: 'api_key.revoke',
      resource: 'api_key',
      resourceId: id,
    });

    return { success: true };
  }
}
