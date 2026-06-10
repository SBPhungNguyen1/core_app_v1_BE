import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import {
  IsOptional,
  IsString,
  IsUUID,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export class UserLogListDto extends BaseListDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  action?: string;

  @ApiProperty({
    example: '',
    description: 'Date range in format "DD/MM/YYYY - DD/MM/YYYY"',
  })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  date_range?: string;

  @ApiProperty({
    example: '',
  })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('user_id')
  @IsOptional()
  @IsUUID('4')
  user_id?: string;
}
