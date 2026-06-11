import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { ExternalUserAppEntity } from '../entities/external-user-app.entity';

@Injectable()
export class ExternalUserAppRepository extends BaseRepository<ExternalUserAppEntity> {
  constructor(dataSource: DataSource) {
    super(ExternalUserAppEntity, dataSource);
  }
}
