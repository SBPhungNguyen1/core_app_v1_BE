import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { MasterCategoryEntity } from './master-category.entity';
import { RecruitmentPeriodEntity } from './recruitment-period.entity';

@Entity('citizens', { schema: 'public' })
export class CitizenEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 150 })
  @Index('idx_citizens_birth_full_name')
  birth_full_name!: string;

  @Column({ type: 'varchar', length: 150, default: '' })
  @Index('idx_citizens_preferred_full_name')
  preferred_full_name!: string;

  @Column({ type: 'date', nullable: true })
  @Index('idx_citizens_date_of_birth')
  date_of_birth!: Date | null;

  @Column({ type: 'varchar', length: 20, default: '' })
  @Index('idx_citizens_identity_number')
  identity_number!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  permanent_address!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  current_address!: string;

  @Column({ type: 'uuid', nullable: true })
  hamlet_village_area_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  family_component_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  personal_component_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  ethnicity_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  religion_id!: string | null;

  @Column({ type: 'varchar', length: 255, default: '' })
  father_full_name!: string;

  @Column({ type: 'int', default: 0 })
  father_birth_year!: number;

  @Column({ type: 'uuid', nullable: true })
  father_occupation_id!: string | null;

  @Column({ type: 'varchar', length: 255, default: '' })
  mother_full_name!: string;

  @Column({ type: 'int', default: 0 })
  mother_birth_year!: number;

  @Column({ type: 'uuid', nullable: true })
  mother_occupation_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  education_level_id!: string | null;

  @Column({ type: 'varchar', length: 255, default: '' })
  school_or_workplace!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  technical_qualification!: string;

  @Column({ type: 'int', default: 0 })
  number_of_siblings!: number;

  @Column({ type: 'int', default: 0 })
  birth_order!: number;

  @Column({ type: 'varchar', length: 255, default: '' })
  policy!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index('idx_citizens_management_status')
  management_status_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  occupation_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  party_membership_id!: string | null;

  @Column({ type: 'varchar', length: 255, default: '' })
  spouse_full_name!: string;

  @Column({ type: 'int', default: 0 })
  spouse_birth_year!: number;

  @Column({ type: 'uuid', nullable: true })
  spouse_occupation_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  health_classification_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  military_classification_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  military_classification_level_2_id!: string | null;

  @Column({ type: 'text', default: '' })
  reason!: string;

  @Column({ type: 'text', default: '' })
  note!: string;

  @Column({ type: 'uuid', nullable: true })
  gender_id!: string | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'hamlet_village_area_id' })
  hamlet_village_area!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'family_component_id' })
  family_component!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'personal_component_id' })
  personal_component!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'ethnicity_id' })
  ethnicity!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'religion_id' })
  religion!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'father_occupation_id' })
  father_occupation!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'mother_occupation_id' })
  mother_occupation!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'education_level_id' })
  education_level!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'occupation_id' })
  occupation!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'management_status_id' })
  management_status!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'spouse_occupation_id' })
  spouse_occupation!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'party_membership_id' })
  party_membership!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'health_classification_id' })
  health_classification!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'military_classification_id' })
  military_classification!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'military_classification_level_2_id' })
  military_classification_level_2!: MasterCategoryEntity | null;

  @ManyToOne(() => MasterCategoryEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'gender_id' })
  gender!: MasterCategoryEntity | null;

  @ManyToOne(
    () => RecruitmentPeriodEntity,
    (recruitmentPeriod) => recruitmentPeriod.current_citizens,
    {
      onDelete: 'SET NULL',
    },
  )
  @JoinColumn({ name: 'current_recruitment_period_id' })
  @Index('idx_citizens_current_recruitment_period_id')
  current_recruitment_period!: RecruitmentPeriodEntity | null;
}
