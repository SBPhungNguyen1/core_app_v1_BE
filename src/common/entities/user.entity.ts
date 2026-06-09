import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { RoleEntity } from './role.entity';
import { UserTokenEntity } from './user-token.entity';
import { UserLogEntity } from './user-log.entity';

@Entity('users', { schema: 'public' })
export class UserEntity extends BaseEntity {
  // Is sub from Keycloak, not used as primary key in our database
  @Column({ type: 'uuid', primary: true })
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 100 })
  @Index('idx_users_username', { unique: true })
  username!: string;

  @Column({ type: 'varchar', length: 255, default: '', select: false })
  password!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index('idx_users_email', { unique: true })
  email!: string;

  @Column({ type: 'smallint', default: 0 })
  status!: number;

  @Column({ type: 'smallint', default: 0 })
  is_admin!: number;

  @ManyToOne(() => RoleEntity, (role) => role.users, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'role_id' })
  @Index('idx_users_role_id')
  role!: RoleEntity | null;

  @OneToMany(() => UserTokenEntity, (userToken) => userToken.user)
  tokens!: UserTokenEntity[];

  @OneToMany(() => UserLogEntity, (log) => log.user)
  logs!: UserLogEntity[];
}
