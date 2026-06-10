import { Test, TestingModule } from '@nestjs/testing';

jest.mock('./node.service', () => ({
  NodeService: class NodeService {},
}));

import { NodeController } from './node.controller';
import { NodeService } from './node.service';

describe('NodeController', () => {
  let controller: NodeController;
  let nodeService: {
    list: jest.Mock;
  };

  beforeEach(async () => {
    nodeService = {
      list: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NodeController],
      providers: [
        {
          provide: NodeService,
          useValue: nodeService,
        },
      ],
    }).compile();

    controller = module.get<NodeController>(NodeController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('normalizes missing parent_id so list returns root nodes', async () => {
    const query = {
      page: 1,
      limit: 10,
      sort_by: 'created_at',
      sort_order: 'DESC',
      storage_provider_id: 'provider-1',
    };

    const result = await controller.list(
      query as never,
      { id: 'user-1' } as never,
    );

    expect(nodeService.list).toHaveBeenCalledWith(
      expect.objectContaining({ parent_id: undefined }),
      { id: 'user-1' },
    );
    expect(result).toEqual({ items: [], total: 0, page: 1, limit: 10 });
  });

  it('passes parent_id through so list returns direct children only', async () => {
    const query = {
      page: 1,
      limit: 10,
      sort_by: 'created_at',
      sort_order: 'DESC',
      parent_id: 'parent-1',
      storage_provider_id: 'provider-1',
    };

    await controller.list(query as never, { id: 'user-1' } as never);

    expect(nodeService.list).toHaveBeenCalledWith(
      expect.objectContaining({ parent_id: 'parent-1' }),
      { id: 'user-1' },
    );
  });
});
