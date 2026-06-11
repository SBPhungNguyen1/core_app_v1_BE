jest.mock('uuid', () => ({
  v4: jest.fn(() => '00000000-0000-4000-8000-000000000000'),
}));

import { NodeTaskService } from './node-task.service';

describe('NodeTaskService', () => {
  let nodeService: {
    cleanDeletedNodes: jest.Mock;
  };
  let configService: {
    get: jest.Mock;
  };
  let service: NodeTaskService;

  beforeEach(() => {
    nodeService = {
      cleanDeletedNodes: jest.fn().mockResolvedValue(undefined),
    };
    configService = {
      get: jest.fn().mockReturnValue(true),
    };
    service = new NodeTaskService(
      nodeService as never,
      configService as never,
    );
  });

  it('cleans deleted nodes when cron is enabled', async () => {
    await service.cleanDeletedNodes();

    expect(nodeService.cleanDeletedNodes).toHaveBeenCalledTimes(1);
  });

  it('cleans deleted nodes when cron is enabled by string env', async () => {
    configService.get.mockReturnValueOnce('true');

    await service.cleanDeletedNodes();

    expect(nodeService.cleanDeletedNodes).toHaveBeenCalledTimes(1);
  });

  it('does not clean deleted nodes when cron is disabled', async () => {
    configService.get.mockReturnValueOnce(false);

    await service.cleanDeletedNodes();

    expect(nodeService.cleanDeletedNodes).not.toHaveBeenCalled();
  });

  it('does not clean deleted nodes when cron env is missing', async () => {
    configService.get.mockReturnValueOnce(undefined);

    await service.cleanDeletedNodes();

    expect(nodeService.cleanDeletedNodes).not.toHaveBeenCalled();
  });
});
