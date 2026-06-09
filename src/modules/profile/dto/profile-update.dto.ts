import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'src/common/validations';

export class ProfileUpdateDto {
  @ApiProperty({ example: 'User 1' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: 'user1@user1.com' })
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(100)
  email!: string;
}
