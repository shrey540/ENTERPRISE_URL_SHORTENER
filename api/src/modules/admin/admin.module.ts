import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { BullModule } from '@nestjs/bullmq';
import { QUEUE_MAINTENANCE } from './admin.constants';
import { MaintenanceProcessor } from './maintenance.processor';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUE_MAINTENANCE })],
  controllers: [AdminController],
  providers: [AdminService, MaintenanceProcessor],
})
export class AdminModule {}
