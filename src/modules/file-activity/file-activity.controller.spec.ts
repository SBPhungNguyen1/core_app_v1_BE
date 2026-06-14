import { Test, TestingModule } from '@nestjs/testing';

jest.mock('./file-activity.service', () => ({
  FileActivityService: class FileActivityService {},
}));

import { FileActivityController } from './file-activity.controller';
import { FileActivityService } from './file-activity.service';

describe('FileActivityController', () => {
  let controller: FileActivityController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FileActivityController],
      providers: [
        {
          provide: FileActivityService,
          useValue: {
            listByNode: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<FileActivityController>(FileActivityController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
