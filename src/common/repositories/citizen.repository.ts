import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { CitizenEntity } from '../entities/citizen.entity';

@Injectable()
export class CitizenRepository extends BaseRepository<CitizenEntity> {
  constructor(dataSource: DataSource) {
    super(CitizenEntity, dataSource);
  }
}
