import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Readable } from 'stream';
import { StorageProviderType } from 'src/common/entities/storage-provider.entity';
import { createStorageClient } from 'src/common/storage';

jest.mock('src/common/helpers', () => ({
  throwError: (message: string) => {
    throw new BadRequestException(message);
  },
  getPagination: async (
    builder: { orderBy: jest.Mock; skip: jest.Mock; take: jest.Mock; getManyAndCount: jest.Mock; getMany: jest.Mock },
    page: number,
    limit: number,
    orderBy: string,
    order: 'ASC' | 'DESC',
  ) => {
    if (limit === -1) {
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

jest.mock('../storage-provider/storage-provider.service', () => ({
  StorageProviderService: class StorageProviderService {},
}));

jest.mock('src/common/storage', () => ({
  createStorageClient: jest.fn(),
}));

import { NodeService } from './node.service';

const user = { id: 'user-1' };
const provider = {
  id: 'provider-1',
  type: StorageProviderType.MINIO,
  config: {},
  created_by: user.id,
};

function createBuilder(options: {
  exists?: boolean;
  many?: unknown[];
  manyAndCount?: [unknown[], number];
} = {}) {
  return {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    getExists: jest.fn().mockResolvedValue(options.exists ?? false),
    getMany: jest.fn().mockResolvedValue(options.many ?? []),
    getManyAndCount: jest
      .fn()
      .mockResolvedValue(options.manyAndCount ?? [[], 0]),
  };
}

describe('NodeService', () => {
  let service: NodeService;
  let nodeRepo: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    getBuilder: jest.Mock;
  };
  let storageProviderService: {
    getDefaultStorageProvider: jest.Mock;
    findMyOneById: jest.Mock;
    getStorageProviderConfig: jest.Mock;
  };
  let storageClient: {
    ensureReady: jest.Mock;
    createFolder: jest.Mock;
    uploadFile: jest.Mock;
    getFileStream: jest.Mock;
    moveNode: jest.Mock;
    copyNode: jest.Mock;
    deleteNode: jest.Mock;
  };
  let idCounter: number;

  beforeEach(async () => {
    idCounter = 1;
    nodeRepo = {
      create: jest.fn((data) => ({ ...data })),
      save: jest.fn(async (item) => {
        if (Array.isArray(item)) {
          return item;
        }
        item.id ??= `node-${idCounter++}`;
        return item;
      }),
      find: jest.fn(),
      findOne: jest.fn(),
      getBuilder: jest.fn(() => createBuilder()),
    };
    storageProviderService = {
      getDefaultStorageProvider: jest.fn().mockResolvedValue(provider),
      findMyOneById: jest.fn().mockResolvedValue(provider),
      getStorageProviderConfig: jest.fn().mockReturnValue({}),
    };
    storageClient = {
      ensureReady: jest.fn().mockResolvedValue(undefined),
      createFolder: jest.fn().mockResolvedValue({
        key: 'Documents/',
        name: 'Documents',
        type: 'folder',
        size: 0,
      }),
      uploadFile: jest.fn().mockResolvedValue({
        key: 'hello.txt',
        name: 'hello.txt',
        type: 'file',
        size: 5,
        checksum: 'etag',
      }),
      getFileStream: jest.fn().mockResolvedValue(Readable.from(['hello'])),
      moveNode: jest.fn().mockResolvedValue({
        key: 'Archive/Documents/',
        name: 'Documents',
        type: 'folder',
      }),
      copyNode: jest.fn().mockResolvedValue({
        key: 'Documents-copy/',
        name: 'Documents',
        type: 'folder',
      }),
      deleteNode: jest.fn(),
    };
    jest.mocked(createStorageClient).mockReturnValue(storageClient as never);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NodeService,
        { provide: 'NodeRepository', useValue: nodeRepo },
        {
          provide: 'StorageProviderService',
          useValue: storageProviderService,
        },
        {
          provide: 'I18nService',
          useValue: {
            t: jest.fn((key: string) => key),
          },
        },
      ],
    })
      .overrideProvider(NodeService)
      .useFactory({
        factory: () =>
          new NodeService(
            nodeRepo as never,
            storageProviderService as never,
            { t: jest.fn((key: string) => key) } as never,
          ),
      })
      .compile();

    service = module.get<NodeService>(NodeService);
  });

  it('creates a root folder with storage metadata and ltree path', async () => {
    const item = await service.createFolder(
      { name: 'Documents' },
      user as never,
    );

    expect(storageProviderService.getDefaultStorageProvider).toHaveBeenCalled();
    expect(storageClient.createFolder).toHaveBeenCalledWith({
      name: 'Documents',
      parentKey: undefined,
    });
    expect(item.type).toBe('folder');
    expect(item.is_root).toBe(1);
    expect(item.path).toBe('node_1');
  });

  it('limits parent and storage provider fields in list results', async () => {
    const parent = {
      id: 'parent-1',
      name: 'Parent',
      type: 'folder',
      storage_key: 'Parent/',
      storage_provider: provider,
    };
    const item = {
      id: 'node-1',
      name: 'Documents',
      type: 'folder',
      parent,
      storage_provider: {
        ...provider,
        name: 'MinIO Storage',
        config: { secret_key: 'secret' },
        status: 1,
      },
    };
    nodeRepo.getBuilder.mockReturnValueOnce(
      createBuilder({ manyAndCount: [[item], 1] }),
    );

    const result = await service.list(
      { page: 1, limit: 10, sort_by: 'created_at', sort_order: 'DESC' },
      user as never,
    );

    expect(result.items[0].parent).toEqual({
      id: 'parent-1',
      name: 'Parent',
      type: 'folder',
    });
    expect(result.items[0].storage_provider).toEqual({
      id: 'provider-1',
      name: 'MinIO Storage',
      type: StorageProviderType.MINIO,
    });
  });

  it('lists root nodes when parent_id is not provided', async () => {
    const builder = createBuilder({ manyAndCount: [[], 0] });
    nodeRepo.getBuilder.mockReturnValueOnce(builder);

    await service.list(
      { page: 1, limit: 10, sort_by: 'created_at', sort_order: 'DESC' },
      user as never,
    );

    expect(builder.andWhere).toHaveBeenCalledWith('node.parent_id IS NULL');
    expect(builder.andWhere).not.toHaveBeenCalledWith(
      'parent.id = :parent_id',
      expect.anything(),
    );
  });

  it('lists only direct children when parent_id is provided', async () => {
    const builder = createBuilder({ manyAndCount: [[], 0] });
    nodeRepo.getBuilder.mockReturnValueOnce(builder);

    await service.list(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        parent_id: 'parent-1',
      },
      user as never,
    );

    expect(builder.andWhere).toHaveBeenCalledWith('parent.id = :parent_id', {
      parent_id: 'parent-1',
    });
    expect(builder.andWhere).not.toHaveBeenCalledWith(
      'node.path <@ :parent_path',
      expect.anything(),
    );
  });

  it('limits parent and storage provider fields in detail results', async () => {
    nodeRepo.findOne.mockResolvedValue({
      id: 'node-1',
      name: 'hello.txt',
      type: 'file',
      parent: {
        id: 'parent-1',
        name: 'Parent',
        type: 'folder',
        storage_key: 'Parent/',
      },
      storage_provider: {
        ...provider,
        name: 'MinIO Storage',
        config: { secret_key: 'secret' },
        status: 1,
      },
    });

    const result = await service.detail('node-1', user as never);

    expect(result.parent).toEqual({
      id: 'parent-1',
      name: 'Parent',
      type: 'folder',
    });
    expect(result.storage_provider).toEqual({
      id: 'provider-1',
      name: 'MinIO Storage',
      type: StorageProviderType.MINIO,
    });
  });

  it('uploads a file into the default provider', async () => {
    const item = await service.uploadFile(
      {},
      {
        originalname: 'hello.txt',
        mimetype: 'text/plain',
        size: 5,
        buffer: Buffer.from('hello'),
      } as Express.Multer.File,
      user as never,
    );

    expect(storageClient.uploadFile).toHaveBeenCalledWith({
      name: 'hello.txt',
      parentKey: undefined,
      body: Buffer.from('hello'),
      size: 5,
      mimeType: 'text/plain',
    });
    expect(item.extension).toBe('txt');
    expect(item.checksum).toBe('etag');
  });

  it('rejects duplicate names in the same folder and provider', async () => {
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: true }));

    await expect(
      service.createFolder({ name: 'Documents' }, user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.createFolder).not.toHaveBeenCalled();
  });

  it('downloads files only', async () => {
    nodeRepo.findOne.mockResolvedValue({
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      mime_type: 'text/plain',
      storage_key: 'hello.txt',
      storage_provider: provider,
    });

    const result = await service.download('node-1', user as never);

    expect(storageClient.getFileStream).toHaveBeenCalledWith('hello.txt');
    expect(result.node.name).toBe('hello.txt');
  });

  it('soft-deletes nodes and descendants without deleting provider objects', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      path: 'node_1',
      is_deleted: 0,
      storage_provider: provider,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      path: 'node_1.node_2',
      is_deleted: 0,
      storage_provider: provider,
    };
    nodeRepo.find.mockResolvedValue([folder]);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ many: [child] }));

    await service.delete(['node-1'], user as never);

    expect(folder.is_deleted).toBe(1);
    expect(child.is_deleted).toBe(1);
    expect(storageClient.deleteNode).not.toHaveBeenCalled();
    expect(nodeRepo.save).toHaveBeenCalledWith([folder, child]);
  });

  it('moves a folder and updates descendant path/storage key', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Archive',
      path: 'node_3',
      depth: 0,
      storage_key: 'Archive/',
      storage_provider: provider,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      path: 'node_1.node_2',
      depth: 1,
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(targetParent);
    nodeRepo.getBuilder
      .mockReturnValueOnce(createBuilder({ exists: false }))
      .mockReturnValueOnce(createBuilder({ many: [child] }));

    const moved = await service.move(
      'node-1',
      { parent_id: 'node-3' },
      user as never,
    );

    expect(storageClient.moveNode).toHaveBeenCalledWith({
      key: 'Documents/',
      name: 'Documents',
      type: 'folder',
      destinationParentKey: 'Archive/',
    });
    expect(moved.path).toBe('node_3.node_1');
    expect(child.path).toBe('node_3.node_1.node_2');
    expect(child.storage_key).toBe('Archive/Documents/hello.txt');
  });
});
