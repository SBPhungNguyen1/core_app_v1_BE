import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, ValidateIfNotEmpty } from 'src/common/validations';
import type { SpiceDbNodePermission } from 'src/spicedb/spicedb.types';

export class NodeSharePermissionDto {
  @ApiPropertyOptional({ enum: ['view', 'edit', 'delete', 'share'] })
  @ValidateIfNotEmpty('permission')
  @IsOptional()
  @IsIn(['view', 'edit', 'delete', 'share'])
  permission?: SpiceDbNodePermission;
}
