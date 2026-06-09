import { ApiProperty } from '@nestjs/swagger';
import {
  CompareField,
  IsNotEmpty,
  IsString,
  MinLength,
} from 'src/common/validations';

export class ProfileUpdatePasswordDto {
  @ApiProperty({ example: '' })
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  old_password!: string;

  @ApiProperty({ example: '' })
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  new_password!: string;

  @ApiProperty({ example: '' })
  @CompareField('new_password')
  confirm_new_password!: string;
}
