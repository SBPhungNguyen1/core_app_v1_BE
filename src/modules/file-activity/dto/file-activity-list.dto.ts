import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import type { FileActivityAction } from 'src/common/entities/file-activity.entity';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export const FILE_ACTIVITY_ACTIONS: FileActivityAction[] = [
  'create_folder',
  'upload',
  'copy',
  'move',
  'delete',
  'share_grant',
  'share_revoke',
];

export class FileActivityListDto extends BaseListDto {
  @ApiProperty({ enum: FILE_ACTIVITY_ACTIONS, required: false })
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(FILE_ACTIVITY_ACTIONS)
  action?: FileActivityAction;

  @ApiProperty({
    example: '',
  })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('actor_user_id')
  @IsOptional()
  @IsUUID('4')
  actor_user_id?: string;

  @ApiProperty({
    example: '',
    description: 'Date range in format "DD/MM/YYYY - DD/MM/YYYY"',
  })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  date_range?: string;
}
