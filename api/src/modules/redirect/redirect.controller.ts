import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type { Request, Response } from 'express';
import * as bcrypt from 'bcrypt';
import { Public } from '../../common/decorators/public.decorator';
import { UrlsService } from '../urls/urls.service';
import { QUEUE_ANALYTICS } from '../analytics/analytics.constants';
import { VerifyPasswordDto } from './dto/verify-password.dto';
import { hashIp } from '../../common/utils/crypto.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { isReservedAlias } from '../../common/utils/alias.util';

@ApiTags('redirect')
@Controller()
export class RedirectController {
  constructor(
    private readonly urls: UrlsService,
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUE_ANALYTICS) private readonly analyticsQueue: Queue,
  ) {}

  @Public()
  @Get(':alias')
  @ApiOperation({ summary: 'Public redirect by alias' })
  async redirect(
    @Param('alias') alias: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (isReservedAlias(alias)) {
      throw new NotFoundException();
    }

    const url = await this.urls.findActiveByAlias(alias);
    if (!url || url.deletedAt) {
      throw new NotFoundException('Short URL not found');
    }
    if (!url.isEnabled) {
      return res.status(410).json({
        success: false,
        code: 'LINK_DISABLED',
        message: 'This link has been disabled',
      });
    }
    if (url.expiresAt && new Date(url.expiresAt) <= new Date()) {
      return res.status(410).json({
        success: false,
        code: 'LINK_EXPIRED',
        message: 'This link has expired',
      });
    }
    if (url.passwordHash) {
      return res.status(401).json({
        success: false,
        code: 'PASSWORD_REQUIRED',
        message: 'Password required. POST /api/v1/redirect/:alias/unlock',
      });
    }

    await this.enqueueAnalytics(url.id, url.alias, req);
    return res.redirect(302, url.destinationUrl);
  }

  private async enqueueAnalytics(
    shortUrlId: string,
    alias: string,
    req: Request,
  ) {
    await this.prisma.shortUrl
      .update({
        where: { id: shortUrlId },
        data: { clickCount: { increment: 1 } },
      })
      .catch(() => undefined);

    await this.analyticsQueue
      .add(
        'redirect.recorded',
        {
          shortUrlId,
          alias,
          ipHash: hashIp(req.ip),
          userAgent: req.headers['user-agent']?.slice(0, 512),
          referrer: (req.headers.referer || req.headers.referrer)
            ?.toString()
            .slice(0, 512),
          occurredAt: new Date().toISOString(),
        },
        {
          removeOnComplete: 1000,
          removeOnFail: 5000,
          attempts: 3,
          backoff: { type: 'exponential', delay: 1000 },
        },
      )
      .catch(() => undefined);
  }
}

@ApiTags('redirect')
@Controller('redirect')
export class RedirectUnlockController {
  constructor(
    private readonly urls: UrlsService,
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUE_ANALYTICS) private readonly analyticsQueue: Queue,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':alias/unlock')
  @ApiOperation({ summary: 'Unlock password-protected short URL' })
  async unlock(
    @Param('alias') alias: string,
    @Body() dto: VerifyPasswordDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const url = await this.urls.findActiveByAlias(alias);
    if (!url || url.deletedAt || !url.isEnabled) {
      throw new NotFoundException('Short URL not found');
    }
    if (url.expiresAt && new Date(url.expiresAt) <= new Date()) {
      return res.status(410).json({
        success: false,
        code: 'LINK_EXPIRED',
        message: 'This link has expired',
      });
    }
    if (!url.passwordHash) {
      return res.redirect(302, url.destinationUrl);
    }

    const ok = await bcrypt.compare(dto.password, url.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Invalid password');
    }

    await this.prisma.shortUrl
      .update({
        where: { id: url.id },
        data: { clickCount: { increment: 1 } },
      })
      .catch(() => undefined);

    await this.analyticsQueue
      .add('redirect.recorded', {
        shortUrlId: url.id,
        alias: url.alias,
        ipHash: hashIp(req.ip),
        userAgent: req.headers['user-agent']?.slice(0, 512),
        referrer: (req.headers.referer || req.headers.referrer)
          ?.toString()
          .slice(0, 512),
        occurredAt: new Date().toISOString(),
      })
      .catch(() => undefined);

    return res.redirect(302, url.destinationUrl);
  }
}
