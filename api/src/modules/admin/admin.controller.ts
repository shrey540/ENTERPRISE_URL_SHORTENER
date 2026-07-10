import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GlobalRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(GlobalRole.SYSTEM_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Platform overview metrics' })
  overview() {
    return this.admin.overview();
  }

  @Get('links')
  @ApiOperation({ summary: 'Search links across tenants' })
  search(@Query('q') q: string) {
    return this.admin.searchLinks(q || '');
  }

  @Post('users/:id/disable')
  @ApiOperation({ summary: 'Disable a user account' })
  disableUser(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.disableUser(user.id, id);
  }

  @Post('users/:id/enable')
  @ApiOperation({ summary: 'Enable a user account' })
  enableUser(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.enableUser(user.id, id);
  }

  @Post('links/:id/disable')
  @ApiOperation({ summary: 'Disable a link (abuse response)' })
  disableLink(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.disableLink(user.id, id);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'List platform audit logs' })
  audit(@Query('take') take?: string, @Query('skip') skip?: string) {
    return this.admin.listAudit(
      take ? parseInt(take, 10) : 50,
      skip ? parseInt(skip, 10) : 0,
    );
  }

  @Post('jobs/cleanup')
  @ApiOperation({ summary: 'Enqueue soft-delete alias cleanup job' })
  cleanup() {
    return this.admin.enqueueCleanup();
  }
}
