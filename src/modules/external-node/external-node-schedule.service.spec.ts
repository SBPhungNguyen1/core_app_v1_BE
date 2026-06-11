import { ExternalNodeScheduleService } from './external-node-schedule.service';
import { EXTERNAL_NODE_DEFAULT_SYNC_CRON } from './external-node.constants';

describe('ExternalNodeScheduleService', () => {
  it('uses the daily 1 AM cron expression', () => {
    expect(EXTERNAL_NODE_DEFAULT_SYNC_CRON).toBe('0 0 1 * * *');
  });

  it('enqueues a full external node sync', async () => {
    const queueService = {
      enqueueSyncAll: jest.fn().mockResolvedValue(undefined),
    };
    const service = new ExternalNodeScheduleService(queueService as never);

    await service.enqueueDailySync();

    expect(queueService.enqueueSyncAll).toHaveBeenCalledTimes(1);
  });
});
