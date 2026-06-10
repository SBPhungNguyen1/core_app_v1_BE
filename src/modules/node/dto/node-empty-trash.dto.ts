import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, ValidateIfNotEmpty } from 'src/common/validations';

export class NodeEmptyTrashDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('storage_provider_id')
  @IsOptional()
  @IsUUID('4')
  storage_provider_id?: string;
}
