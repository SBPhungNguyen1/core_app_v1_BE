import * as Minio from 'minio';
import { MinioStorageClient } from './minio-storage.client';

jest.mock('minio', () => ({
  Client: jest.fn(),
}));

const mockClient = Minio.Client as jest.Mock;

describe('MinioStorageClient', () => {
  beforeEach(() => {
    mockClient.mockClear();
  });

  it('normalizes URL endpoints before creating the MinIO SDK client', () => {
    new MinioStorageClient({
      endpoint: 'https://minio.systems.vn',
      access_key: 'access-key',
      secret_key: 'secret-key',
      bucket_name: 'bucket',
    });

    expect(mockClient).toHaveBeenCalledWith(
      expect.objectContaining({
        endPoint: 'minio.systems.vn',
        port: undefined,
        useSSL: true,
      }),
    );
  });

  it('keeps plain host endpoints compatible with explicit options', () => {
    new MinioStorageClient({
      endpoint: 'minio',
      port: 9000,
      use_ssl: false,
      access_key: 'access-key',
      secret_key: 'secret-key',
      bucket_name: 'bucket',
    });

    expect(mockClient).toHaveBeenCalledWith(
      expect.objectContaining({
        endPoint: 'minio',
        port: 9000,
        useSSL: false,
      }),
    );
  });
});
