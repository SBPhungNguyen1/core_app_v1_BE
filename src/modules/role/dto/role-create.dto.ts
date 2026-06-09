import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'src/common/validations';

export class RoleCreateDto {
  @ApiProperty({ example: 'Role 1' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name!: string;

  @ApiProperty({
    example: 'Description of Role 1',
  })
  @IsString()
  description!: string;

  @ApiProperty({
    example: [
      'role.list',
      'role.create',
      'role.detail',
      'role.update',
      'role.delete',
    ],
  })
  @IsString({ each: true })
  permissions!: string[];
}
