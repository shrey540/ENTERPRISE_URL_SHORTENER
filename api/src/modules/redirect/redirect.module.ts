import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { RedirectController, RedirectUnlockController } from './redirect.controller';
import { UrlsModule } from '../urls/urls.module';
import { QUEUE_ANALYTICS } from '../analytics/analytics.constants';

@Module({
  imports: [
    UrlsModule,
    BullModule.registerQueue({ name: QUEUE_ANALYTICS }),
  ],
  controllers: [RedirectController, RedirectUnlockController],
})
export class RedirectModule {}
