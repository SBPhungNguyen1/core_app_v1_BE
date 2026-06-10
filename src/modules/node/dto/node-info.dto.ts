import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export class NodeInfoDto {
  @ApiProperty({ example: '' })
  @IsNotEmpty()
  @IsUUID('4')
  storage_provider_id?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('parent_id')
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;
}
