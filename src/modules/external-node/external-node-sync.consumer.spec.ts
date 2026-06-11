import {
  QUEUE_JOB_SYNC_EXTERNAL_NODES_ALL,
  QUEUE_JOB_SYNC_EXTERNAL_NODES_EVENT,
  QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
} from 'src/common/constants';
import { ExternalNodeSyncConsumer } from './external-node-sync.consumer';

describe('ExternalNodeSyncConsumer', () => {
  it('runs full and user sync jobs', async () => {
    const syncService = {
      syncAll: jest.fn(),
      syncUser: jest.fn(),
      syncEvent: jest.fn(),
    };
    const consumer = new ExternalNodeSyncConsumer(syncService as never);

    await consumer.process({ name: QUEUE_JOB_SYNC_EXTERNAL_NODES_ALL, data: {} } as never);
    await consumer.process({
      name: QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
      data: { userId: 'user-1' },
    } as never);

    expect(syncService.syncAll).toHaveBeenCalled();
    expect(syncService.syncUser).toHaveBeenCalledWith('user-1');
  });

  it('runs external event sync jobs', async () => {
    const syncService = {
      syncAll: jest.fn(),
      syncUser: jest.fn(),
      syncEvent: jest.fn(),
    };
    const consumer = new ExternalNodeSyncConsumer(syncService as never);
    const event = {
      eventName: 's3:ObjectCreated:Put',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    };

    await consumer.process({
      name: QUEUE_JOB_SYNC_EXTERNAL_NODES_EVENT,
      data: event,
    } as never);

    expect(syncService.syncEvent).toHaveBeenCalledWith(event);
  });
});
