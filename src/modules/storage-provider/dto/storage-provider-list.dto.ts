import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import { StorageProviderType } from 'src/common/entities/storage-provider.entity';
import { IsIn, IsOptional } from 'src/common/validations';

export class StorageProviderListDto extends BaseListDto {
  @ApiProperty({
    example: '',
    enum: Object.values(StorageProviderType),
  })
  @ApiPropertyOptional()
  @ValidateIf(
    (o: { type?: string }) =>
      o.type !== undefined && o.type !== '' && o.type !== null,
  )
  @IsOptional()
  @IsIn(Object.values(StorageProviderType))
  type?: StorageProviderType;
}
