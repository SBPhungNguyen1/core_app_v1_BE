import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, ValidateIfNotEmpty } from 'src/common/validations';

export class NodeUploadDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('parent_id')
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('storage_provider_id')
  @IsOptional()
  @IsUUID('4')
  storage_provider_id?: string;
}
