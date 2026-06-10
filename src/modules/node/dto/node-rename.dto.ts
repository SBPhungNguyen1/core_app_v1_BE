import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'src/common/validations';

export class NodeRenameDto {
  @ApiProperty({ example: 'New name' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name!: string;
}
