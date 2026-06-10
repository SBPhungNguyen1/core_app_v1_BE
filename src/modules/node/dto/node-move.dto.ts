import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, ValidateIfNotEmpty } from 'src/common/validations';

export class NodeMoveDto {
  @ApiProperty({ example: '' })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('parent_id')
  @IsOptional()
  @IsUUID('4')
  parent_id?: string;
}
