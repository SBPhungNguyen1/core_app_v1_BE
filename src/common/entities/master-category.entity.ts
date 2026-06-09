import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { CitizenEntity } from './citizen.entity';

export enum MasterCategoryCodeEnum {
  COMPONENT = 'component',
  ETHNICITY = 'ethnicity',
  RELIGION = 'religion',
  OCCUPATION = 'occupation',
  EDUCATION_LEVEL = 'education_level',
  MANAGEMENT_STATUS = 'management_status',
  HEALTH_CLASSIFICATION = 'health_classification',
  MILITARY_CLASSIFICATION = 'military_classification',
  MILITARY_CLASSIFICATION_LEVEL_2 = 'military_classification_level_2',
  GENDER = 'gender',
  HAMLET_VILLAGE_AREA = 'hamlet_village_area',
  PARTY_MEMBERSHIP = 'party_membership',
}

@Entity('master_categories', { schema: 'public' })
export class MasterCategoryEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 100, enum: MasterCategoryCodeEnum })
  @Index('idx_master_categories_code')
  code!: MasterCategoryCodeEnum;

  @OneToMany(
    () => MasterCategoryEntity,
    (masterCategory) => masterCategory.parent,
  )
  children!: MasterCategoryEntity[] | null;

  @ManyToOne(
    () => MasterCategoryEntity,
    (masterCategory) => masterCategory.children,
    { onDelete: 'SET NULL' },
  )
  @JoinColumn({ name: 'parent_id' })
  @Index('idx_master_categories_parent_id')
  parent!: MasterCategoryEntity | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.hamlet_village_area)
  hamlet_village_area_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.family_component)
  family_component_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.personal_component)
  personal_component_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.ethnicity)
  ethnicity_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.religion)
  religion_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.father_occupation)
  father_occupation_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.mother_occupation)
  mother_occupation_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.education_level)
  education_level_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.occupation)
  occupation_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.management_status)
  management_status_citizens!: CitizenEntity[] | null;

  @OneToMany(() => CitizenEntity, (citizen) => citizen.party_membership)
  party_membership_citizens!: CitizenEntity[] | null;
}
