import { Test, TestingModule } from '@nestjs/testing';

jest.mock('src/common/helpers', () => ({
  throwError: (message: string) => {
    throw new Error(message);
  },
  getPagination: jest.fn(),
}));

import { NodeShareController } from './node-share.controller';
import { NodeShareService } from './node-share.service';

describe('NodeShareController', () => {
  let controller: NodeShareController;
  let service: {
    grant: jest.Mock;
    revoke: jest.Mock;
    sharedList: jest.Mock;
    sharedUsers: jest.Mock;
    checkPermissions: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      grant: jest.fn(),
      revoke: jest.fn(),
      sharedList: jest.fn(),
      sharedUsers: jest.fn(),
      checkPermissions: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NodeShareController],
      providers: [{ provide: NodeShareService, useValue: service }],
    }).compile();

    controller = module.get<NodeShareController>(NodeShareController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates grant to service', async () => {
    service.grant.mockResolvedValue({ id: 'share-1' });

    await expect(
      controller.grant(
        {
          node_id: 'node-1',
          share_with_user_id: 'user-2',
          role: 'viewer',
        },
        { id: 'user-1' } as never,
      ),
    ).resolves.toEqual({ id: 'share-1' });
  });

  it('returns normalized pagination for shared list', async () => {
    service.sharedList.mockResolvedValue({ items: [], total: 0, breadcrumb: [] });

    await expect(
      controller.shared(
        { page: 2, limit: 5, sort_by: 'created_at', sort_order: 'DESC' },
        { id: 'user-1' } as never,
      ),
    ).resolves.toEqual({
      items: [],
      total: 0,
      breadcrumb: [],
      page: 2,
      limit: 5,
    });
  });

  it('returns normalized pagination for shared users', async () => {
    service.sharedUsers.mockResolvedValue({ items: [], total: 0 });

    await expect(
      controller.sharedUsers(
        'node-1',
        { page: 2, limit: 5, sort_by: 'name', sort_order: 'ASC' },
        { id: 'user-1' } as never,
      ),
    ).resolves.toEqual({ items: [], total: 0, page: 2, limit: 5 });

    expect(service.sharedUsers).toHaveBeenCalledWith(
      'node-1',
      { page: 2, limit: 5, sort_by: 'name', sort_order: 'ASC' },
      { id: 'user-1' },
    );
  });
});
