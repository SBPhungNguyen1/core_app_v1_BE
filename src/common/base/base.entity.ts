import { Column, CreateDateColumn, Index, UpdateDateColumn } from 'typeorm';

export abstract class BaseEntity {
  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by?: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at!: Date;

  @Column({ type: 'uuid', nullable: true })
  updated_by?: string;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at!: Date;
}
