jest.mock('uuid', () => ({
  v4: jest.fn(() => '00000000-0000-4000-8000-000000000000'),
}));

import { ExternalNodeScheduleService } from './external-node-schedule.service';
import { EXTERNAL_NODE_DEFAULT_SYNC_CRON } from './external-node.constants';

describe('ExternalNodeScheduleService', () => {
  let configService: {
    get: jest.Mock;
  };
  let queueService: {
    enqueueSyncAll: jest.Mock;
  };
  let service: ExternalNodeScheduleService;

  beforeEach(() => {
    configService = {
      get: jest.fn().mockReturnValue(true),
    };
    queueService = {
      enqueueSyncAll: jest.fn().mockResolvedValue(undefined),
    };
    service = new ExternalNodeScheduleService(
      configService as never,
      queueService as never,
    );
  });

  it('uses the daily 1 AM cron expression', () => {
    expect(EXTERNAL_NODE_DEFAULT_SYNC_CRON).toBe('0 0 1 * * *');
  });

  it('enqueues a full external node sync when cron is enabled', async () => {
    await service.enqueueDailySync();

    expect(queueService.enqueueSyncAll).toHaveBeenCalledTimes(1);
  });

  it('enqueues a full external node sync when cron is enabled by string env', async () => {
    configService.get.mockReturnValueOnce('true');

    await service.enqueueDailySync();

    expect(queueService.enqueueSyncAll).toHaveBeenCalledTimes(1);
  });

  it('does not enqueue a full external node sync when cron is disabled', async () => {
    configService.get.mockReturnValueOnce(false);

    await service.enqueueDailySync();

    expect(queueService.enqueueSyncAll).not.toHaveBeenCalled();
  });

  it('does not enqueue a full external node sync when cron env is missing', async () => {
    configService.get.mockReturnValueOnce(undefined);

    await service.enqueueDailySync();

    expect(queueService.enqueueSyncAll).not.toHaveBeenCalled();
  });
});
