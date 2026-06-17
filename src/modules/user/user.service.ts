import { Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { UserRepository } from 'src/common/repositories/user.repository';
import { UserListDto } from './dto/user-list.dto';
import { getPagination } from 'src/common/helpers';
import { UserEntity } from 'src/common/entities/user.entity';
import { ShareService } from '../share/share.service';
import { RoleService } from '../role/role.service';
import { RoleEntity } from 'src/common/entities/role.entity';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
  QUEUE_NAME_EXTERNAL_NODE_SYNC,
} from 'src/common/constants';

@Injectable()
export class UserService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly roleService: RoleService,
    private readonly i18n: I18nService,
    private readonly shareService: ShareService,
    @InjectQueue(QUEUE_NAME_EXTERNAL_NODE_SYNC)
    private readonly externalNodeSyncQueue: Queue,
  ) {}

  getUserRepository() {
    return this.userRepo;
  }

  async findOneById(
    id: string,
    options?: { selectPassword?: boolean; selectRole?: boolean },
  ): Promise<UserEntity | null> {
    const builder = this.userRepo.getBuilder('user');
    if (options?.selectPassword) {
      builder.addSelect('user.password');
    }
    if (options?.selectRole) {
      builder.leftJoinAndSelect('user.role', 'role');
    }
    return builder.where('user.id = :id', { id }).getOne();
  }

  async findOneByEmail(
    email: string,
    options?: { selectPassword?: boolean },
  ): Promise<UserEntity | null> {
    const builder = this.userRepo.getBuilder('user');
    if (options?.selectPassword) {
      builder.addSelect('user.password');
    }
    return builder.where('user.email = :email', { email }).getOne();
  }

  async findOneByUsername(
    username: string,
    options?: { selectPassword?: boolean },
  ): Promise<UserEntity | null> {
    return this.userRepo.findOneByUsername(username, options);
  }

  async list(data: UserListDto, user: UserEntity) {
    const builder = this.userRepo.getBuilder('u');
    if (data.include_admin !== 1) {
      builder.andWhere('u.is_admin = 0');
    }
    builder.andWhere('u.id != :current_user_id', {
      current_user_id: user.id,
    });
    builder
      .leftJoin('u.role', 'role')
      .select([
        'u.id',
        'u.name',
        'u.username',
        'u.email',
        'u.status',
        'u.created_at',
        'role.id',
        'role.name',
      ]);
    if (data.name) {
      builder.andWhere('u.name LIKE :name', { name: `%${data.name}%` });
    }
    if (data.username) {
      builder.andWhere('u.username LIKE :username', {
        username: `%${data.username}%`,
      });
    }
    if (data.email) {
      builder.andWhere('u.email LIKE :email', { email: `%${data.email}%` });
    }
    if (data.role_id) {
      builder.andWhere('role.id = :role_id', { role_id: data.role_id });
    }
    if (data.status !== -1) {
      builder.andWhere('u.status = :status', { status: data.status });
    }
    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      'u.' + data.sort_by,
      data.sort_order,
    );
    return { ...result };
  }

  async syncFromKeycloak(data: {
    sub: string;
    preferred_username: string;
    email: string;
    name: string;
    is_admin: 0 | 1;
    role: RoleEntity;
  }) {
    let user = await this.userRepo.findOneById(data.sub);
    const isNewUser = !user;
    if (!user) {
      user = this.userRepo.create({
        id: data.sub,
        username: data.preferred_username,
        email: data.email || '',
        name: data.name || '',
        status: 1,
        is_admin: data.is_admin,
      });
    }
    if (data.role) {
      const role = await this.roleService.findOneById(data.role.id);
      if (role) {
        user.role = role;
      }
    }
    await this.userRepo.save(user);
    if (isNewUser) {
      // New user created, trigger external node sync for this user
      await this.externalNodeSyncQueue.add(
        QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
        { userId: user.id },
        {
          jobId: `${QUEUE_JOB_SYNC_EXTERNAL_NODES_USER}:${user.id}`,
          removeOnComplete: true,
          removeOnFail: false,
        },
      );
    }
    return user;
  }
}
