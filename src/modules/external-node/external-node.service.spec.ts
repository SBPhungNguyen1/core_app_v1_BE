import { BadRequestException } from '@nestjs/common';
import { Readable } from 'stream';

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
}));

import { ExternalNodeService } from './external-node.service';

describe('ExternalNodeService', () => {
  let service: ExternalNodeService;
  let externalNodeRepo: {
    getBuilder: jest.Mock;
    findOne: jest.Mock;
  };
  let externalUserAppRepo: {
    getBuilder: jest.Mock;
  };
  let externalMinioService: {
    getObjectStream: jest.Mock;
  };

  const user = { id: 'user-1' };
  const app = {
    id: 'app-1',
    name: 'App A',
    bucket_name: 'bucket-a',
    status: 'active',
    last_synced_at: null,
  };
  const node = {
    id: 'node-1',
    app,
    type: 'file',
    user_id: user.id,
    bucket_name: 'bucket-a',
    object_key: 'file.txt',
    path: 'node_1',
    depth: 0,
    parent: null,
    name: 'file.txt',
    extension: 'txt',
    mime_type: 'text/plain',
    size: 5,
    checksum: 'etag',
    source_last_modified_at: null,
    tags: null,
    metadata: null,
    status: 'active',
    last_synced_at: null,
    inactive_at: null,
    created_at: new Date('2026-06-01T00:00:00.000Z'),
    updated_at: new Date('2026-06-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    externalNodeRepo = {
      getBuilder: jest.fn(),
      findOne: jest.fn(),
    };
    externalUserAppRepo = {
      getBuilder: jest.fn(),
    };
    externalMinioService = {
      getObjectStream: jest.fn().mockResolvedValue(Readable.from(['hello'])),
    };
    service = new ExternalNodeService(
      externalNodeRepo as never,
      externalUserAppRepo as never,
      externalMinioService as never,
    );
  });

  it('lists apps that have active files for current user', async () => {
    const membership = {
      id: 'membership-1',
      user_id: user.id,
      app,
      active_file_count: 1,
      status: 'active',
    };
    const builder = createBuilder([membership]);
    externalUserAppRepo.getBuilder.mockReturnValueOnce(builder);

    const result = await service.apps(user as never);

    expect(builder.innerJoinAndSelect).toHaveBeenCalledWith(
      'membership.app',
      'app',
    );
    expect(builder.where).toHaveBeenCalledWith(
      'membership.user_id = :user_id',
      { user_id: user.id },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'membership.active_file_count > 0',
    );
    expect(result[0]).toEqual(expect.objectContaining({ id: app.id }));
  });

  it('lists active external nodes for current user', async () => {
    const builder = createBuilder([node]);
    externalNodeRepo.getBuilder.mockReturnValueOnce(builder);

    const result = await service.list(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
      },
      user as never,
    );

    expect(builder.where).toHaveBeenCalledWith('node.user_id = :user_id', {
      user_id: user.id,
    });
    expect(builder.andWhere).toHaveBeenCalledWith('node.status = :status', {
      status: 'active',
    });
    expect(builder.andWhere).toHaveBeenCalledWith('node.parent_id IS NULL');
    expect(result.items[0]).toEqual(expect.objectContaining({ id: node.id }));
  });

  it('lists direct children for an active folder parent', async () => {
    const parent = {
      ...node,
      id: 'parent-1',
      type: 'folder',
      object_key: 'folder/',
      name: 'folder',
    };
    const child = {
      ...node,
      id: 'child-1',
      object_key: 'folder/file.txt',
      parent,
    };
    const builder = createBuilder([child]);
    externalNodeRepo.findOne.mockResolvedValueOnce(parent);
    externalNodeRepo.getBuilder.mockReturnValueOnce(builder);

    const result = await service.list(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        parent_id: parent.id,
      },
      user as never,
    );

    expect(externalNodeRepo.findOne).toHaveBeenCalledWith({
      where: {
        id: parent.id,
        user_id: user.id,
        type: 'folder',
        status: 'active',
      },
    });
    expect(builder.andWhere).toHaveBeenCalledWith('parent.id = :parent_id', {
      parent_id: parent.id,
    });
    expect(result.items[0]).toEqual(
      expect.objectContaining({ id: child.id, parent_id: parent.id }),
    );
  });

  it('rejects a missing or foreign folder parent', async () => {
    const builder = createBuilder([]);
    externalNodeRepo.findOne.mockResolvedValueOnce(null);
    externalNodeRepo.getBuilder.mockReturnValueOnce(builder);

    await expect(
      service.list(
        {
          page: 1,
          limit: 10,
          sort_by: 'created_at',
          sort_order: 'DESC',
          parent_id: 'parent-1',
        },
        user as never,
      ),
    ).rejects.toThrow('Data not found');
  });

  it('rejects inactive or foreign node detail', async () => {
    externalNodeRepo.findOne.mockResolvedValueOnce(null);

    await expect(service.detail('node-1', user as never)).rejects.toThrow(
      'Data not found',
    );
  });

  it('downloads active node through external MinIO', async () => {
    externalNodeRepo.findOne.mockResolvedValueOnce(node);

    const result = await service.download('node-1', user as never);

    expect(externalMinioService.getObjectStream).toHaveBeenCalledWith(
      'bucket-a',
      'file.txt',
    );
    expect(result.node.name).toBe('file.txt');
  });

  it('rejects folder downloads', async () => {
    externalNodeRepo.findOne.mockResolvedValueOnce({ ...node, type: 'folder' });

    await expect(service.download('node-1', user as never)).rejects.toThrow(
      'Invalid file',
    );
  });
});

function createBuilder(items: unknown[]) {
  return {
    innerJoin: jest.fn().mockReturnThis(),
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    distinct: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(items),
    getManyAndCount: jest.fn().mockResolvedValue([items, items.length]),
  };
}
