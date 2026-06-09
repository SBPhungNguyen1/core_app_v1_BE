import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'src/common/validations';

export class BaseDeleteDto {
  @ApiProperty({ description: 'IDs to delete', example: [] })
  @IsUUID('4', { each: true })
  ids: string[] = [];
}
