import { ApiPropertyOptional } from '@nestjs/swagger';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import { NodeShareRole } from 'src/common/entities/node-share.entity';
import {
  IsIn,
  IsOptional,
  IsString,
  ValidateIfNotEmpty,
} from 'src/common/validations';

export class NodeShareUserListDto extends BaseListDto {
  @ApiPropertyOptional({ enum: ['viewer', 'editor'] })
  @ValidateIfNotEmpty('role')
  @IsOptional()
  @IsIn(['viewer', 'editor'])
  role?: Exclude<NodeShareRole, 'owner'>;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  email?: string;
}
