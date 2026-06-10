import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'src/common/validations';

export class NodeCreateFolderDto {
  @ApiProperty({ example: 'Documents' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name!: string;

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
}
