import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { UrlsService } from '../urls/urls.service';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly urls: UrlsService,
  ) {}

  async getForUrl(userId: string, shortUrlId: string, days = 30) {
    await this.urls.getById(userId, shortUrlId);

    const since = new Date();
    since.setDate(since.getDate() - days);
    since.setHours(0, 0, 0, 0);

    const [url, series, recent] = await Promise.all([
      this.prisma.shortUrl.findUnique({
        where: { id: shortUrlId },
        select: { clickCount: true, alias: true },
      }),
      this.prisma.dailyAnalytics.findMany({
        where: { shortUrlId, date: { gte: since } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.redirectEvent.findMany({
        where: { shortUrlId, occurredAt: { gte: since } },
        orderBy: { occurredAt: 'desc' },
        take: 50,
        select: {
          id: true,
          occurredAt: true,
          referrer: true,
          userAgent: true,
          country: true,
        },
      }),
    ]);

    return {
      alias: url?.alias,
      totalClicks: url?.clickCount ?? 0,
      series: series.map((s) => ({
        date: s.date,
        clicks: s.clicks,
      })),
      recentEvents: recent,
    };
  }
}
