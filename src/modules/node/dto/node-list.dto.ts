import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import type { NodeType } from 'src/common/entities/node.entity';
import { IsIn, IsOptional, IsString, IsUUID } from 'src/common/validations';

export class NodeListDto extends BaseListDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIf(
    (o: { parent_id?: string }) =>
      o.parent_id !== undefined && o.parent_id !== '' && o.parent_id !== null,
  )
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIf(
    (o: { storage_provider_id?: string }) =>
      o.storage_provider_id !== undefined &&
      o.storage_provider_id !== '' &&
      o.storage_provider_id !== null,
  )
  @IsOptional()
  @IsUUID('4')
  storage_provider_id?: string;

  @ApiProperty({ example: '', enum: ['folder', 'file'] })
  @ApiPropertyOptional()
  @ValidateIf(
    (o: { type?: string }) =>
      o.type !== undefined && o.type !== '' && o.type !== null,
  )
  @IsOptional()
  @IsIn(['folder', 'file'])
  type?: NodeType;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;
}
