import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import { IsOptional, IsString, IsUUID } from 'src/common/validations';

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
  @ValidateIf(
    (o: { user_id?: string }) => o.user_id !== '' && o.user_id !== undefined,
  )
  @IsOptional()
  @IsUUID()
  user_id?: string;
}
