import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { StorageProviderEntity } from '../entities/storage-provider.entity';

@Injectable()
export class StorageProviderRepository extends BaseRepository<StorageProviderEntity> {
  constructor(dataSource: DataSource) {
    super(StorageProviderEntity, dataSource);
  }
}
