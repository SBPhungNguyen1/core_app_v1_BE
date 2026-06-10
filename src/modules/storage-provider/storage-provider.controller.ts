import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { StorageProviderService } from './storage-provider.service';
import { StorageProviderListDto } from './dto/storage-provider-list.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';

@Controller('storage-providers')
@ApiTags('Storage Providers')
@ApiBearerAuth()
export class StorageProviderController {
  constructor(
    private readonly storageProviderService: StorageProviderService,
  ) {}

  @Get('my-list')
  async myList(
    @Query() data: StorageProviderListDto,
    @CurrentUser() user: UserEntity,
  ) {
    // Init storage providers for the user if not exist
    await this.storageProviderService.initStorageProviderMinio(user);

    return await this.storageProviderService.myList(data, user);
  }
}
