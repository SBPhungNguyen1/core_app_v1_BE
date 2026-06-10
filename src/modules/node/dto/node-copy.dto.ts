import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'src/common/validations';

export class NodeCopyDto {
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
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;
}
