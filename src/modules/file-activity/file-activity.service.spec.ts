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
    },
    page: number,
    limit: number,
    orderBy: string,
    order: 'ASC' | 'DESC',
  ) => {
    const [items, total] = await builder
      .orderBy(orderBy, order)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total };
  },
  parseDateRange: jest.fn(() => ({
    start: { format: jest.fn(() => '2026-06-01') },
    end: { format: jest.fn(() => '2026-06-14') },
  })),
}));

import { FileActivityService } from './file-activity.service';

function createBuilder(items: unknown[] = [], total = items.length) {
  return {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([items, total]),
  };
}

describe('FileActivityService', () => {
  let service: FileActivityService;
  let fileActivityRepo: {
    create: jest.Mock;
    save: jest.Mock;
    getBuilder: jest.Mock;
  };
  let nodeRepo: {
    findOne: jest.Mock;
  };
  let spiceDbService: {
    checkNodePermission: jest.Mock;
  };

  beforeEach(() => {
    fileActivityRepo = {
      create: jest.fn((data) => ({ id: 'activity-1', ...data })),
      save: jest.fn(async (data) => data),
      getBuilder: jest.fn(),
    };
    nodeRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'node-1', is_deleted: 0 }),
    };
    spiceDbService = {
      checkNodePermission: jest.fn().mockResolvedValue(true),
    };

    service = new FileActivityService(
      fileActivityRepo as never,
      nodeRepo as never,
      spiceDbService as never,
    );
  });

  it('records a node activity snapshot', async () => {
    const node = {
      id: 'node-1',
      name: 'hello.txt',
      type: 'file',
      parent: { id: 'parent-1' },
      storage_provider: { id: 'provider-1' },
    };

    await service.recordNodeActivity({
      node: node as never,
      action: 'upload',
      actorUserId: 'user-1',
      metadata: { size: 5 },
    });

    expect(fileActivityRepo.create).toHaveBeenCalledWith({
      node,
      node_id: 'node-1',
      action: 'upload',
      actor_user_id: 'user-1',
      node_name: 'hello.txt',
      node_type: 'file',
      parent_id: 'parent-1',
      storage_provider_id: 'provider-1',
      metadata: { size: 5 },
      created_by: 'user-1',
    });
    expect(fileActivityRepo.save).toHaveBeenCalled();
  });

  it('does not throw when activity persistence fails', async () => {
    fileActivityRepo.save.mockRejectedValueOnce(new Error('db failed'));

    await expect(
      service.recordNodeActivity({
        node: {
          id: 'node-1',
          name: 'hello.txt',
          type: 'file',
          parent: null,
          storage_provider: null,
        } as never,
        action: 'upload',
        actorUserId: 'user-1',
      }),
    ).resolves.toBeNull();
  });

  it('checks SpiceDB view permission before listing activity by node', async () => {
    const builder = createBuilder([{ id: 'activity-1' }]);
    fileActivityRepo.getBuilder.mockReturnValue(builder);

    const result = await service.listByNode(
      'node-1',
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        action: 'copy',
        actor_user_id: 'user-2',
        date_range: '01/06/2026 - 14/06/2026',
      },
      { id: 'user-1' } as never,
    );

    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      'node-1',
      'user-1',
      'view',
    );
    expect(builder.where).toHaveBeenCalledWith('activity.node_id = :node_id', {
      node_id: 'node-1',
    });
    expect(builder.andWhere).toHaveBeenCalledWith(
      'activity.action = :action',
      { action: 'copy' },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'activity.actor_user_id = :actor_user_id',
      { actor_user_id: 'user-2' },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'activity.created_at BETWEEN :start AND :end',
      {
        start: new Date('2026-06-01 00:00:00'),
        end: new Date('2026-06-14 23:59:59'),
      },
    );
    expect(builder.orderBy).toHaveBeenCalledWith('activity.created_at', 'DESC');
    expect(result.items).toEqual([{ id: 'activity-1' }]);
  });

  it('rejects listing activity without node view permission', async () => {
    spiceDbService.checkNodePermission.mockResolvedValueOnce(false);

    await expect(
      service.listByNode(
        'node-1',
        { page: 1, limit: 10, sort_by: 'created_at', sort_order: 'DESC' },
        { id: 'user-1' } as never,
      ),
    ).rejects.toThrow('Permission denied');

    expect(fileActivityRepo.getBuilder).not.toHaveBeenCalled();
  });
});
