import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import type { ExternalNodeType } from 'src/common/entities/external-node.entity';

export class ExternalNodeListDto extends BaseListDto {
  @ApiPropertyOptional({ example: '' })
  @ValidateIfNotEmpty('parent_id')
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;

  @ApiPropertyOptional({ example: '' })
  @ValidateIfNotEmpty('app_id')
  @IsOptional()
  @IsUUID('4')
  app_id?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['folder', 'file'] })
  @ValidateIfNotEmpty('type')
  @IsOptional()
  @IsIn(['folder', 'file'])
  type?: ExternalNodeType;
}
