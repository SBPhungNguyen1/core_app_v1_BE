import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { ExternalAppEntity } from './external-app.entity';

@Entity('external_user_apps', { schema: 'public' })
@Index('uq_external_user_apps_user_app', ['user_id', 'app_id'], {
  unique: true,
})
@Index('idx_external_user_apps_user_status_app', [
  'user_id',
  'status',
  'app_id',
])
export class ExternalUserAppEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  user_id!: string;

  @Column({ type: 'uuid' })
  app_id!: string;

  @ManyToOne(() => ExternalAppEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'app_id' })
  app!: ExternalAppEntity;

  @Column({ type: 'int', default: 0 })
  active_file_count!: number;

  @Column({ type: 'varchar', length: 50 })
  status!: string;

  @Column({ type: 'timestamp', nullable: true })
  last_synced_at!: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  inactive_at!: Date | null;
}
