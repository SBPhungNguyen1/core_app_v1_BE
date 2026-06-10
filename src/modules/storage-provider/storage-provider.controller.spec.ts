import { Test, TestingModule } from '@nestjs/testing';
import { StorageProviderController } from './storage-provider.controller';

describe('StorageProviderController', () => {
  let controller: StorageProviderController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [StorageProviderController],
    }).compile();

    controller = module.get<StorageProviderController>(StorageProviderController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
