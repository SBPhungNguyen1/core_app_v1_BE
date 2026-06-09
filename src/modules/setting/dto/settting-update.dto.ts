import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { type SettingType } from 'src/common/entities/system-setting.entity';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'src/common/validations';

class SettingUpdateItemDto {
  @ApiProperty({ example: 'app.title' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  code!: string;

  @ApiProperty({
    example: 'string',
    description: 'string | number',
  })
  @IsNotEmpty()
  @IsString()
  @IsIn(['string', 'number'])
  type!: SettingType;

  @ApiProperty({
    example: 'NVQS Application Title',
  })
  @IsString()
  value!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1])
  is_public!: number;
}

export class SettingUpdateDto {
  @ApiProperty({
    example: [
      {
        code: 'app.title',
        type: 'string',
        value: 'NVQS Application Title',
        is_public: 1,
      },
    ],
  })
  items!: SettingUpdateItemDto[];
}
