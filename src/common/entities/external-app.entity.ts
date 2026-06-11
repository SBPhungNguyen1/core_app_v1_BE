import { Column, Entity, Index, OneToMany, PrimaryColumn } from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { ExternalNodeEntity } from './external-node.entity';

@Entity('external_apps', { schema: 'public' })
export class ExternalAppEntity extends BaseEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255 })
  @Index('idx_external_apps_bucket_name')
  bucket_name!: string;

  @Column({ type: 'varchar', length: 50 })
  @Index('idx_external_apps_status')
  status!: string;

  @Column({ type: 'timestamp', nullable: true })
  last_synced_at!: Date | null;

  @OneToMany(() => ExternalNodeEntity, (node) => node.app)
  nodes!: ExternalNodeEntity[];
}
