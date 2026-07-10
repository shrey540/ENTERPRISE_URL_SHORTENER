import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsProcessor } from './analytics.processor';
import { QUEUE_ANALYTICS } from './analytics.constants';
import { UrlsModule } from '../urls/urls.module';

@Module({
  imports: [
    UrlsModule,
    BullModule.registerQueue({ name: QUEUE_ANALYTICS }),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, AnalyticsProcessor],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
