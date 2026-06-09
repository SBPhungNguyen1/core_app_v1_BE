import { ApiProperty } from '@nestjs/swagger';
import {
  CompareField,
  IsNotEmpty,
  IsString,
  MinLength,
} from 'src/common/validations';

export class UserUpdatePasswordDto {
  @ApiProperty({ example: '' })
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  password!: string;

  @ApiProperty({ example: '' })
  @CompareField('password')
  confirm_password!: string;
}
