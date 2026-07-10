import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { UrlsService } from './urls.service';
import { CreateUrlDto } from './dto/create-url.dto';
import { UpdateUrlDto } from './dto/update-url.dto';
import { ListUrlsDto } from './dto/list-urls.dto';
import { BulkCreateUrlsDto } from './dto/bulk-create-urls.dto';

@ApiTags('urls')
@ApiBearerAuth()
@ApiSecurity('api-key')
@Controller('urls')
export class UrlsController {
  constructor(private readonly urls: UrlsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a short URL' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateUrlDto) {
    return this.urls.create(user.id, user.role, dto);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Bulk create short URLs' })
  bulk(@CurrentUser() user: AuthUser, @Body() dto: BulkCreateUrlsDto) {
    return this.urls.bulkCreate(user.id, user.role, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List short URLs' })
  list(@CurrentUser() user: AuthUser, @Query() query: ListUrlsDto) {
    return this.urls.list(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get short URL by id' })
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.urls.getById(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update short URL' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateUrlDto,
  ) {
    return this.urls.update(user.id, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete short URL' })
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.urls.softDelete(user.id, id);
  }

  @Get(':id/qr')
  @ApiOperation({ summary: 'Generate QR code for short URL' })
  qr(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.urls.generateQr(user.id, id);
  }
}
