import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';
import { IsOptional, IsUUID } from 'src/common/validations';

export class NodeMoveDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIf(
    (o: { parent_id?: string }) =>
      o.parent_id !== undefined && o.parent_id !== '' && o.parent_id !== null,
  )
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;
}
