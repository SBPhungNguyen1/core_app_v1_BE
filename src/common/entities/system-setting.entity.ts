import { Column, Entity, Generated } from 'typeorm';
import { BaseEntity } from '../base/base.entity';

export type SettingType = 'string' | 'number';

@Entity('system_settings', { schema: 'public' })
export class SystemSettingEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  code!: string;

  @Column({
    type: 'varchar',
    length: 100,
    enum: ['string', 'number'],
    default: 'string',
  })
  type!: SettingType;

  @Column({ type: 'text', nullable: true })
  value!: string;

  @Column({ type: 'varchar', length: 100 })
  group!: string;

  @Column({ type: 'smallint', default: 0 })
  is_public!: number;
}
