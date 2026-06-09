import { Column, Entity, Generated, OneToMany } from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { CitizenImportEntity } from './citizen-import.entity';
import { CitizenEntity } from './citizen.entity';

export type RecruitmentPeriodType = 'nvqs' | 'other';
export type RecruitmentPeriodStatusType =
  | 'preparation'
  | 'on-going'
  | 'completed';

@Entity('recruitment_periods', { schema: 'public' })
export class RecruitmentPeriodEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({
    type: 'varchar',
    length: 100,
    enum: ['nvqs', 'other'],
    default: 'nvqs',
  })
  type!: RecruitmentPeriodType;

  @Column({ type: 'int', default: 0 })
  year!: number;

  @Column({ type: 'timestamp' })
  start_date!: Date;

  @Column({ type: 'timestamp' })
  end_date!: Date;

  @Column({
    type: 'varchar',
    length: 100,
    enum: ['preparation', 'on-going', 'completed'],
    default: 'preparation',
  })
  status!: RecruitmentPeriodStatusType;

  @OneToMany(
    () => CitizenImportEntity,
    (citizenImport) => citizenImport.recruitment_period,
  )
  citizen_imports!: CitizenImportEntity[];

  @OneToMany(
    () => CitizenEntity,
    (citizen) => citizen.current_recruitment_period,
  )
  current_citizens!: CitizenEntity[];
}
