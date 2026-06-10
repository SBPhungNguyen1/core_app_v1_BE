import { Module } from '@nestjs/common';
import { StorageProviderController } from './storage-provider.controller';
import { StorageProviderService } from './storage-provider.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageProviderEntity } from 'src/common/entities/storage-provider.entity';
import { StorageProviderRepository } from 'src/common/repositories/storage-provider.repository';

@Module({
  imports: [TypeOrmModule.forFeature([StorageProviderEntity])],
  controllers: [StorageProviderController],
  providers: [StorageProviderService, StorageProviderRepository],
  exports: [StorageProviderService],
})
export class StorageProviderModule {}
