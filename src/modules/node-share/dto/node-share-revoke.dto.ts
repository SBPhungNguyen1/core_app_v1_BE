import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'src/common/validations';

export class NodeShareRevokeDto {
  @ApiProperty({ example: '' })
  @IsUUID('4')
  node_id!: string;

  @ApiProperty({ example: '' })
  @IsUUID('4')
  share_with_user_id!: string;
}
