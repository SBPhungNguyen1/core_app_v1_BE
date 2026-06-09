import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { CitizenImportEntity } from '../entities/citizen-import.entity';

@Injectable()
export class CitizenImportRepository extends BaseRepository<CitizenImportEntity> {
  constructor(dataSource: DataSource) {
    super(CitizenImportEntity, dataSource);
  }
}
