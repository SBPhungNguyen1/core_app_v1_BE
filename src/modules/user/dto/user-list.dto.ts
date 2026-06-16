import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export class UserListDto extends BaseListDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  username?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('role_id')
  @IsOptional()
  @IsUUID('4')
  role_id?: string;

  @ApiProperty({ example: -1, description: '-1: All, 0: Inactive, 1: Active' })
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([-1, 0, 1])
  status?: number;

  @ApiProperty({ example: -1, description: 'Include admin users' })
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1])
  include_admin?: 0 | 1;
}
