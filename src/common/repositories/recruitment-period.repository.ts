import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { RecruitmentPeriodEntity } from '../entities/recruitment-period.entity';

@Injectable()
export class RecruitmentPeriodRepository extends BaseRepository<RecruitmentPeriodEntity> {
  constructor(dataSource: DataSource) {
    super(RecruitmentPeriodEntity, dataSource);
  }
}
