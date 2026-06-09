import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { UserEntity } from './user.entity';

@Entity('user_logs', { schema: 'public' })
export class UserLogEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'varchar', length: 100 })
  action!: string;

  @Column({ type: 'jsonb' })
  description!: Record<string, any>;

  @ManyToOne(() => UserEntity, (user) => user.logs, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  @Index('idx_user_logs_created_by')
  user?: UserEntity;
}
