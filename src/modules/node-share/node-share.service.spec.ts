import { BadRequestException } from '@nestjs/common';

jest.mock('src/common/helpers', () => ({
  throwError: (message: string) => {
    throw new BadRequestException(message);
  },
  getPagination: async (
    builder: {
      orderBy: jest.Mock;
      skip: jest.Mock;
      take: jest.Mock;
      getManyAndCount: jest.Mock;
      getMany?: jest.Mock;
    },
    page: number,
    limit: number,
    orderBy: string,
    order: 'ASC' | 'DESC',
  ) => {
    if (limit === -1 && builder.getMany) {
      const items = await builder.orderBy(orderBy, order).getMany();
      return { items, total: items.length };
    }
    const [items, total] = await builder
      .orderBy(orderBy, order)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total };
  },
}));

import { NodeShareService } from './node-share.service';

describe('NodeShareService', () => {
  let service: NodeShareService;
  let nodeShareRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    getBuilder: jest.Mock;
  };
  let nodeRepo: {
    findOne: jest.Mock;
    getBuilder: jest.Mock;
  };
  let userRepo: {
    findOne: jest.Mock;
  };
  let spiceDbService: {
    checkNodePermission: jest.Mock;
    lookupNodeResources: jest.Mock;
    touchNodeRelation: jest.Mock;
    deleteNodeRelation: jest.Mock;
    deleteNodeRelationshipQuietly: jest.Mock;
  };

  const owner = { id: 'owner-1' };
  const sharedUser = { id: 'user-2' };
  const node = {
    id: 'node-1',
    name: 'Document',
    type: 'folder',
    created_by: owner.id,
    is_deleted: 0,
    parent: null,
    storage_provider: { id: 'provider-1', name: 'MinIO', type: 'minio' },
  };

  function createBuilder(items: unknown[] = [], total = items.length) {
    return {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(items),
      getManyAndCount: jest.fn().mockResolvedValue([items, total]),
    };
  }

  beforeEach(async () => {
    nodeShareRepo = {
      findOne: jest.fn(),
      create: jest.fn((data) => ({ id: 'share-1', ...data })),
      save: jest.fn(async (data) => ({ id: 'share-1', ...data })),
      getBuilder: jest.fn(),
    };
    nodeRepo = {
      findOne: jest.fn().mockResolvedValue(node),
      getBuilder: jest.fn(),
    };
    userRepo = {
      findOne: jest.fn().mockResolvedValue({ id: sharedUser.id, status: 1 }),
    };
    spiceDbService = {
      checkNodePermission: jest.fn().mockResolvedValue(true),
      lookupNodeResources: jest.fn().mockResolvedValue([node.id]),
      touchNodeRelation: jest.fn().mockResolvedValue(undefined),
      deleteNodeRelation: jest.fn().mockResolvedValue(undefined),
      deleteNodeRelationshipQuietly: jest.fn().mockResolvedValue(undefined),
    };

    service = new NodeShareService(
      nodeShareRepo as never,
      nodeRepo as never,
      userRepo as never,
      spiceDbService as never,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('grants share permission through SpiceDB before saving projection', async () => {
    nodeShareRepo.findOne.mockResolvedValue(null);

    const result = await service.grant(
      {
        node_id: node.id,
        share_with_user_id: sharedUser.id,
        role: 'viewer',
      },
      owner as never,
    );

    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      node.id,
      owner.id,
      'share',
    );
    expect(spiceDbService.touchNodeRelation).toHaveBeenCalledWith(
      node.id,
      'viewer',
      sharedUser.id,
    );
    expect(nodeShareRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        node,
        owner_user_id: owner.id,
        share_with_user_id: sharedUser.id,
        role: 'viewer',
        status: 'active',
      }),
    );
    expect(result.share_with_user_id).toBe(sharedUser.id);
  });

  it('rejects grant when target user is not active', async () => {
    userRepo.findOne.mockResolvedValueOnce(null);

    await expect(
      service.grant(
        {
          node_id: node.id,
          share_with_user_id: sharedUser.id,
          role: 'viewer',
        },
        owner as never,
      ),
    ).rejects.toThrow('User not found');

    expect(spiceDbService.touchNodeRelation).not.toHaveBeenCalled();
  });

  it('replaces old active SpiceDB role when grant changes role', async () => {
    nodeShareRepo.findOne.mockResolvedValue({
      id: 'share-1',
      node,
      share_with_user_id: sharedUser.id,
      role: 'viewer',
      status: 'active',
    });

    await service.grant(
      {
        node_id: node.id,
        share_with_user_id: sharedUser.id,
        role: 'editor',
      },
      owner as never,
    );

    expect(spiceDbService.deleteNodeRelation).toHaveBeenCalledWith(
      node.id,
      'viewer',
      sharedUser.id,
    );
    expect(spiceDbService.touchNodeRelation).toHaveBeenCalledWith(
      node.id,
      'editor',
      sharedUser.id,
    );
  });

  it('updates an existing active projection instead of creating a duplicate', async () => {
    const existing = {
      id: 'share-1',
      node,
      share_with_user_id: sharedUser.id,
      role: 'viewer',
      status: 'active',
    };
    nodeShareRepo.findOne.mockResolvedValue(existing);

    await service.grant(
      {
        node_id: node.id,
        share_with_user_id: sharedUser.id,
        role: 'viewer',
      },
      owner as never,
    );

    expect(nodeShareRepo.create).not.toHaveBeenCalled();
    expect(nodeShareRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'share-1',
        status: 'active',
        role: 'viewer',
      }),
    );
  });

  it('rolls back SpiceDB grant when projection save fails', async () => {
    nodeShareRepo.findOne.mockResolvedValue(null);
    nodeShareRepo.save.mockRejectedValueOnce(new Error('db failed'));

    await expect(
      service.grant(
        {
          node_id: node.id,
          share_with_user_id: sharedUser.id,
          role: 'viewer',
        },
        owner as never,
      ),
    ).rejects.toThrow('db failed');

    expect(spiceDbService.deleteNodeRelationshipQuietly).toHaveBeenCalledWith({
      resourceType: 'node',
      resourceId: node.id,
      relation: 'viewer',
      subjectType: 'user',
      subjectId: sharedUser.id,
    });
  });

  it('revokes share permission through SpiceDB before marking projection revoked', async () => {
    nodeShareRepo.findOne.mockResolvedValue({
      id: 'share-1',
      node,
      share_with_user_id: sharedUser.id,
      role: 'editor',
      status: 'active',
    });

    await service.revoke(
      { node_id: node.id, share_with_user_id: sharedUser.id },
      owner as never,
    );

    expect(spiceDbService.deleteNodeRelation).toHaveBeenCalledWith(
      node.id,
      'editor',
      sharedUser.id,
    );
    expect(nodeShareRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'revoked',
        revoked_by: owner.id,
      }),
    );
  });

  it('checks permissions from SpiceDB only', async () => {
    spiceDbService.checkNodePermission
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const result = await service.checkPermissions(node.id, sharedUser as never);

    expect(result).toEqual({
      view: true,
      edit: false,
      delete: false,
      share: true,
    });
  });

  it('lists direct shared nodes from the projection', async () => {
    const share = {
      id: 'share-1',
      node,
      role: 'viewer',
      status: 'active',
      owner_user_id: owner.id,
      share_with_user_id: sharedUser.id,
    };
    nodeShareRepo.getBuilder.mockReturnValue(createBuilder([share]));

    const result = await service.sharedList(
      { page: 1, limit: 10, sort_by: 'created_at', sort_order: 'DESC' },
      sharedUser as never,
    );

    expect(nodeShareRepo.getBuilder).toHaveBeenCalledWith('share');
    expect(spiceDbService.lookupNodeResources).toHaveBeenCalledWith(
      sharedUser.id,
      'view',
    );
    expect(result.items[0].share.role).toBe('viewer');
  });

  it('filters stale direct projection rows without SpiceDB view permission', async () => {
    const share = {
      id: 'share-1',
      node,
      role: 'viewer',
      status: 'active',
      owner_user_id: owner.id,
      share_with_user_id: sharedUser.id,
    };
    nodeShareRepo.getBuilder.mockReturnValue(createBuilder([share]));
    spiceDbService.lookupNodeResources.mockResolvedValueOnce([]);

    const result = await service.sharedList(
      { page: 1, limit: 10, sort_by: 'created_at', sort_order: 'DESC' },
      sharedUser as never,
    );

    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(nodeShareRepo.getBuilder).not.toHaveBeenCalled();
  });

  it('paginates direct shared nodes after filtering by SpiceDB lookup', async () => {
    const visibleShare = {
      id: 'share-2',
      node: { ...node, id: 'node-visible' },
      role: 'editor',
      status: 'active',
      owner_user_id: owner.id,
      share_with_user_id: sharedUser.id,
    };
    nodeShareRepo.getBuilder.mockReturnValue(createBuilder([visibleShare], 1));
    spiceDbService.lookupNodeResources.mockResolvedValueOnce(['node-visible']);

    const result = await service.sharedList(
      { page: 1, limit: 1, sort_by: 'created_at', sort_order: 'DESC' },
      sharedUser as never,
    );

    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('node-visible');
  });

  it('checks SpiceDB view before listing children of a shared folder', async () => {
    const child = { ...node, id: 'node-2', parent: node };
    nodeRepo.getBuilder.mockReturnValue(createBuilder([child]));

    const result = await service.sharedList(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        parent_id: node.id,
      },
      sharedUser as never,
    );

    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      node.id,
      sharedUser.id,
      'view',
    );
    expect(nodeRepo.getBuilder).toHaveBeenCalledWith('node');
    expect(result.items[0].id).toBe('node-2');
  });
});
