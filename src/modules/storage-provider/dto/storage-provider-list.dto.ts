import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseListDto } from 'src/common/base/dto/base-list.dto';
import { StorageProviderType } from 'src/common/entities/storage-provider.entity';
import { IsIn, IsOptional, ValidateIfNotEmpty } from 'src/common/validations';

export class StorageProviderListDto extends BaseListDto {
  @ApiProperty({
    example: '',
    enum: Object.values(StorageProviderType),
  })
  @ApiPropertyOptional()
  @ValidateIfNotEmpty('type')
  @IsOptional()
  @IsIn(Object.values(StorageProviderType))
  type?: StorageProviderType;
}
