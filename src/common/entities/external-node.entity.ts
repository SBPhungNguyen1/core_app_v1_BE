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
import { ExternalAppEntity } from './external-app.entity';

export type ExternalNodeType = 'folder' | 'file';

@Entity('external_nodes', { schema: 'public' })
@Index(
  'uq_external_nodes_bucket_object_user',
  ['bucket_name', 'object_key', 'user_id'],
  { unique: true },
)
export class ExternalNodeEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, enum: ['folder', 'file'] })
  @Index('idx_external_nodes_type')
  type!: ExternalNodeType;

  @ManyToOne(() => ExternalAppEntity, (app) => app.nodes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'app_id' })
  @Index('idx_external_nodes_app_id')
  app!: ExternalAppEntity;

  @Column({ type: 'uuid' })
  @Index('idx_external_nodes_user_id')
  user_id!: string;

  @Column({ type: 'varchar', length: 255 })
  @Index('idx_external_nodes_bucket_name')
  bucket_name!: string;

  @Column({ type: 'text' })
  object_key!: string;

  @Column({ type: 'ltree', nullable: true })
  @Index('idx_external_nodes_path_gist', { synchronize: false })
  path!: string | null;

  @Column({ type: 'int', default: 0 })
  depth!: number;

  @ManyToOne(() => ExternalNodeEntity, (node) => node.children, {
    nullable: true,
  })
  @JoinColumn({ name: 'parent_id' })
  @Index('idx_external_nodes_parent_id')
  parent!: ExternalNodeEntity | null;

  @OneToMany(() => ExternalNodeEntity, (node) => node.parent)
  children!: ExternalNodeEntity[];

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 50 })
  extension!: string;

  @Column({ type: 'varchar', length: 255 })
  mime_type!: string;

  @Column({ type: 'bigint', default: 0 })
  size!: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  checksum!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  source_last_modified_at!: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  tags!: Record<string, string> | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, any> | null;

  @Column({ type: 'varchar', length: 50 })
  @Index('idx_external_nodes_status')
  status!: string;

  @Column({ type: 'uuid', nullable: true })
  sync_run_id!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  last_synced_at!: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  inactive_at!: Date | null;
}
