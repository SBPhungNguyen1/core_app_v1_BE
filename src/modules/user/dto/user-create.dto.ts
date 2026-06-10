import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  CompareField,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export class UserCreateDto {
  @ApiProperty({ example: 'User 1' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: 'user1' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  username!: string;

  @ApiProperty({ example: 'user1@user1.com' })
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(100)
  email!: string;

  @ApiProperty({ example: 1, description: '0: Inactive, 1: Active' })
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1])
  status!: number;

  @ApiProperty({ example: '' })
  @ValidateIfNotEmpty('role_id')
  @IsUUID('4')
  role_id!: string;

  @ApiProperty({ example: '' })
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  password!: string;

  @ApiProperty({ example: '' })
  @CompareField('password')
  confirm_password!: string;
}
