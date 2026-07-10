import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { CreateUrlDto } from './create-url.dto';

export class BulkCreateUrlsDto {
  @ApiProperty({ type: [CreateUrlDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateUrlDto)
  items!: CreateUrlDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workspaceId?: string;
}
