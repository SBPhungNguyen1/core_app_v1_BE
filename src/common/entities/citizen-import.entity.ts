import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { RecruitmentPeriodEntity } from './recruitment-period.entity';

export type RecruitmentPeriodImportType = 'age_17' | 'age_18_27';

@Entity('citizen_imports', { schema: 'public' })
export class CitizenImportEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255, enum: ['age_17', 'age_18_27'] })
  type!: RecruitmentPeriodImportType;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255 })
  mime_type!: string;

  @Column({ type: 'bigint', default: 0 })
  size!: number;

  @Column({ type: 'varchar', length: 255 })
  url!: string;

  @ManyToOne(
    () => RecruitmentPeriodEntity,
    (recruitmentPeriod) => recruitmentPeriod.citizen_imports,
    {
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({ name: 'recruitment_period_id' })
  @Index('idx_citizen_import_recruitment_period_id')
  recruitment_period!: RecruitmentPeriodEntity;
}
