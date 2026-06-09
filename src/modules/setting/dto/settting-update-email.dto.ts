import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Min } from 'class-validator';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'src/common/validations';

export class SettingUpdateEmailDto {
  @ApiProperty({ example: 'mail.systems.vn' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  host!: string;

  @ApiProperty({ example: 465 })
  @Type(() => Number)
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  port!: number;

  @ApiProperty({ example: 'support-dev@systems.vn' })
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(100)
  username!: string;

  @ApiProperty({ example: '' })
  @IsNotEmpty()
  @IsString()
  password!: string;

  @ApiProperty({ example: 'support-dev@systems.vn' })
  @IsNotEmpty()
  @IsEmail()
  from_address!: string;

  @ApiProperty({ example: 'Support' })
  @IsNotEmpty()
  @IsString()
  from_name!: string;

  @ApiProperty({ example: 0 })
  @Type(() => Number)
  @IsNotEmpty()
  @IsInt()
  @IsIn([0, 1])
  secure!: number;
}
