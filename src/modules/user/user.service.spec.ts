import { Test, TestingModule } from '@nestjs/testing';

jest.mock('src/common/helpers', () => ({
  getPagination: jest.fn(),
}));

import { UserService } from './user.service';
import { UserRepository } from 'src/common/repositories/user.repository';
import { RoleService } from '../role/role.service';
import { I18nService } from 'nestjs-i18n';
import { ShareService } from '../share/share.service';
import { getQueueToken } from '@nestjs/bullmq';
import {
  QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
  QUEUE_NAME_EXTERNAL_NODE_SYNC,
} from 'src/common/constants';

describe('UserService', () => {
  let service: UserService;
  let userRepo: {
    findOneById: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let roleService: { findOneById: jest.Mock };
  let externalNodeSyncQueue: { add: jest.Mock };

  const role = { id: 'role-id' };

  beforeEach(async () => {
    userRepo = {
      findOneById: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };
    roleService = {
      findOneById: jest.fn(),
    };
    externalNodeSyncQueue = {
      add: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: UserRepository, useValue: userRepo },
        { provide: RoleService, useValue: roleService },
        { provide: I18nService, useValue: {} },
        { provide: ShareService, useValue: {} },
        {
          provide: getQueueToken(QUEUE_NAME_EXTERNAL_NODE_SYNC),
          useValue: externalNodeSyncQueue,
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('does not enqueue external node sync for an existing Keycloak user', async () => {
    const existingUser = { id: 'user-id', role: null };
    userRepo.findOneById.mockResolvedValue(existingUser);
    roleService.findOneById.mockResolvedValue(role);
    userRepo.save.mockResolvedValue(existingUser);

    await service.syncFromKeycloak({
      sub: existingUser.id,
      preferred_username: 'existing',
      email: 'existing@example.com',
      name: 'Existing User',
      is_admin: 0,
      role: role as any,
    });

    expect(userRepo.create).not.toHaveBeenCalled();
    expect(userRepo.save).toHaveBeenCalledWith({ ...existingUser, role });
    expect(externalNodeSyncQueue.add).not.toHaveBeenCalled();
  });

  it('enqueues external node sync after creating a new Keycloak user', async () => {
    const createdUser = {
      id: 'new-user-id',
      username: 'new-user',
      email: 'new@example.com',
      name: 'New User',
      status: 1,
      is_admin: 0,
    };
    userRepo.findOneById.mockResolvedValue(null);
    userRepo.create.mockReturnValue(createdUser);
    roleService.findOneById.mockResolvedValue(role);
    userRepo.save.mockResolvedValue(createdUser);

    await service.syncFromKeycloak({
      sub: createdUser.id,
      preferred_username: createdUser.username,
      email: createdUser.email,
      name: createdUser.name,
      is_admin: 0,
      role: role as any,
    });

    expect(userRepo.create).toHaveBeenCalledWith({
      id: createdUser.id,
      username: createdUser.username,
      email: createdUser.email,
      name: createdUser.name,
      status: createdUser.status,
      is_admin: createdUser.is_admin,
    });
    expect(userRepo.save).toHaveBeenCalledWith({ ...createdUser, role });
    expect(externalNodeSyncQueue.add).toHaveBeenCalledWith(
      QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
      { userId: createdUser.id },
      {
        jobId: `${QUEUE_JOB_SYNC_EXTERNAL_NODES_USER}:${createdUser.id}`,
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  });
});
