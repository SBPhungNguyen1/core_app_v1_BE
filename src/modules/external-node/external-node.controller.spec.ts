import { StreamableFile } from '@nestjs/common';
import { Readable } from 'stream';

jest.mock('src/common/helpers', () => ({
  throwError: (message: string) => {
    throw new Error(message);
  },
  getPagination: jest.fn(),
}));

import { ExternalNodeController } from './external-node.controller';

describe('ExternalNodeController', () => {
  let controller: ExternalNodeController;
  let service: {
    apps: jest.Mock;
    list: jest.Mock;
    detail: jest.Mock;
    download: jest.Mock;
  };
  let queueService: {
    enqueueSyncEvent: jest.Mock;
  };
  let configService: {
    get: jest.Mock;
  };

  beforeEach(() => {
    service = {
      apps: jest.fn().mockResolvedValue([]),
      list: jest.fn().mockResolvedValue({ items: [], total: 0 }),
      detail: jest.fn(),
      download: jest.fn().mockResolvedValue({
        node: { name: 'file.txt', mime_type: 'text/plain' },
        stream: Readable.from(['hello']),
      }),
    };
    queueService = {
      enqueueSyncEvent: jest.fn(),
    };
    configService = {
      get: jest.fn().mockReturnValue('secret'),
    };
    controller = new ExternalNodeController(
      service as never,
      queueService as never,
      configService as never,
    );
  });

  it('lists apps for current user', async () => {
    await controller.apps({ id: 'user-1' } as never);

    expect(service.apps).toHaveBeenCalledWith({ id: 'user-1' });
  });

  it('normalizes pagination fields for node list', async () => {
    const query = {
      page: 1,
      limit: 10,
      sort_by: 'created_at',
      sort_order: 'DESC',
    };

    const result = await controller.list(query as never, {
      id: 'user-1',
    } as never);

    expect(service.list).toHaveBeenCalledWith(query, { id: 'user-1' });
    expect(result).toEqual({ items: [], total: 0, page: 1, limit: 10 });
  });

  it('streams downloads with content headers', async () => {
    const response = { set: jest.fn() };

    const result = await controller.download(
      '11111111-1111-4111-8111-111111111111',
      { id: 'user-1' } as never,
      response as never,
    );

    expect(response.set).toHaveBeenCalledWith({
      'Content-Type': 'text/plain',
      'Content-Disposition':
        'attachment; filename="file.txt"; filename*=UTF-8\'\'file.txt',
    });
    expect(result).toBeInstanceOf(StreamableFile);
  });

  it('uses a safe download filename header for external object names', async () => {
    service.download.mockResolvedValueOnce({
      node: { name: 'báo "cáo".txt', mime_type: 'text/plain' },
      stream: Readable.from(['hello']),
    });
    const response = { set: jest.fn() };

    await controller.download(
      '11111111-1111-4111-8111-111111111111',
      { id: 'user-1' } as never,
      response as never,
    );

    expect(response.set).toHaveBeenCalledWith({
      'Content-Type': 'text/plain',
      'Content-Disposition':
        'attachment; filename="b_o _c_o_.txt"; filename*=UTF-8\'\'b%C3%A1o%20%22c%C3%A1o%22.txt',
    });
  });

  it('enqueues MinIO webhook records when secret is valid', async () => {
    const result = await controller.webhookSync('Bearer secret', {
      EventName: 's3:ObjectCreated:Put',
      Key: 'test/fallback.txt',
      Records: [
        {
          eventName: 's3:ObjectCreated:Put',
          s3: {
            bucket: { name: 'test' },
            object: { key: 'folder/file.txt' },
          },
        },
      ],
    });

    expect(queueService.enqueueSyncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 's3:ObjectCreated:Put',
        bucket: 'test',
        objectKey: 'folder/file.txt',
      }),
    );
    expect(result).toEqual({ enqueued: 1 });
  });

  it('parses the documented MinIO webhook sample shape', async () => {
    const result = await controller.webhookSync('Bearer secret', {
      EventName: 's3:ObjectCreated:Put',
      Key: 'uhslms/avatar-1.png',
      Records: [
        {
          eventName: 's3:ObjectCreated:Put',
          s3: {
            bucket: { name: 'uhslms' },
            object: { key: 'avatar-1.png' },
          },
        },
      ],
    });

    expect(queueService.enqueueSyncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 's3:ObjectCreated:Put',
        bucket: 'uhslms',
        objectKey: 'avatar-1.png',
      }),
    );
    expect(result).toEqual({ enqueued: 1 });
  });

  it('parses documented MinIO PutTagging webhook events', async () => {
    const result = await controller.webhookSync('Bearer secret', {
      EventName: 's3:ObjectCreated:PutTagging',
      Key: 'uhslms/avatar-1.png',
      Records: [
        {
          eventName: 's3:ObjectCreated:PutTagging',
          s3: {
            bucket: { name: 'uhslms' },
            object: { key: 'avatar-1.png' },
          },
        },
      ],
    });

    expect(queueService.enqueueSyncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 's3:ObjectCreated:PutTagging',
        bucket: 'uhslms',
        objectKey: 'avatar-1.png',
      }),
    );
    expect(result).toEqual({ enqueued: 1 });
  });

  it('parses documented MinIO delete webhook events', async () => {
    const result = await controller.webhookSync('Bearer secret', {
      EventName: 's3:ObjectRemoved:Delete',
      Key: 'uhslms/avatar-1.png',
      Records: [
        {
          eventName: 's3:ObjectRemoved:Delete',
          s3: {
            bucket: { name: 'uhslms' },
            object: { key: 'avatar-1.png' },
          },
        },
      ],
    });

    expect(queueService.enqueueSyncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 's3:ObjectRemoved:Delete',
        bucket: 'uhslms',
        objectKey: 'avatar-1.png',
      }),
    );
    expect(result).toEqual({ enqueued: 1 });
  });

  it('falls back to top-level MinIO key for incomplete records', async () => {
    await controller.webhookSync('Bearer secret', {
      EventName: 's3:ObjectCreated:Put',
      Key: 'uhslms/avatar-1.png',
      Records: [{ eventName: 's3:ObjectCreated:Put' }],
    });

    expect(queueService.enqueueSyncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 's3:ObjectCreated:Put',
        bucket: 'uhslms',
        objectKey: 'avatar-1.png',
      }),
    );
  });

  it('falls back to top-level MinIO event key', async () => {
    await controller.webhookSync('Bearer secret', {
      EventName: 's3:ObjectRemoved:Delete',
      Key: 'test/folder/file.txt',
    });

    expect(queueService.enqueueSyncEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 's3:ObjectRemoved:Delete',
        bucket: 'test',
        objectKey: 'folder/file.txt',
      }),
    );
  });

  it('rejects webhook requests with invalid secret', async () => {
    await expect(
      controller.webhookSync('wrong', {
        EventName: 's3:ObjectCreated:Put',
        Key: 'test/file.txt',
      }),
    ).rejects.toThrow();
    expect(queueService.enqueueSyncEvent).not.toHaveBeenCalled();
  });
});
