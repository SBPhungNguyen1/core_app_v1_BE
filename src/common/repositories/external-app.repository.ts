import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { ExternalAppEntity } from '../entities/external-app.entity';

@Injectable()
export class ExternalAppRepository extends BaseRepository<ExternalAppEntity> {
  constructor(dataSource: DataSource) {
    super(ExternalAppEntity, dataSource);
  }
}
