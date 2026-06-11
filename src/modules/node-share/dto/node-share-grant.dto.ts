import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject } from 'class-validator';
import {
  IsIn,
  IsOptional,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';
import { NodeShareRole } from 'src/common/entities/node-share.entity';

export class NodeShareGrantDto {
  @ApiProperty({ example: '' })
  @IsUUID('4')
  node_id!: string;

  @ApiProperty({ example: '' })
  @IsUUID('4')
  share_with_user_id!: string;

  @ApiProperty({ enum: ['viewer', 'editor'], example: 'viewer' })
  @IsIn(['viewer', 'editor'])
  role!: Exclude<NodeShareRole, 'owner'>;

  @ApiPropertyOptional({ example: {} })
  @ValidateIfNotEmpty('metadata')
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
