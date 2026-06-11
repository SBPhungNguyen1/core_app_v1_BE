import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';
import type { NodeType } from 'src/common/entities/node.entity';

export class NodeShareListDto extends BaseListDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('parent_id')
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;

  @ApiPropertyOptional({ enum: ['folder', 'file'] })
  @ValidateIfNotEmpty('type')
  @IsOptional()
  @IsIn(['folder', 'file'])
  type?: NodeType;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  name?: string;
}
