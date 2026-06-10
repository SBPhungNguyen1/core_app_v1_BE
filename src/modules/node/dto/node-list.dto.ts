import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import type { NodeType } from 'src/common/entities/node.entity';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export class NodeListDto extends BaseListDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty()
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty()
  @IsOptional()
  @IsUUID('4')
  storage_provider_id?: string;

  @ApiProperty({ example: '', enum: ['folder', 'file'] })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty()
  @IsOptional()
  @IsIn(['folder', 'file'])
  type?: NodeType;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;
}
