import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export class NodeCopyDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('parent_id')
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;
}
