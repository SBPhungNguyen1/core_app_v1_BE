jest.mock('uuid', () => ({
  v4: jest.fn(() => '00000000-0000-4000-8000-000000000000'),
}));

jest.mock('fs', () => ({
  existsSync: jest.fn(),
  readdirSync: jest.fn(),
  statSync: jest.fn(),
  unlinkSync: jest.fn(),
}));

import * as fs from 'fs';
import { TaskService } from './task.service';

describe('TaskService', () => {
  let configService: {
    get: jest.Mock;
  };
  let service: TaskService;

  beforeEach(() => {
    configService = {
      get: jest.fn().mockReturnValue(true),
    };
    service = new TaskService(configService as never);
    jest.mocked(fs.existsSync).mockReturnValue(false);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('checks temp files when cron is enabled', () => {
    service.cleanTempFiles();

    expect(fs.existsSync).toHaveBeenCalledTimes(1);
  });

  it('checks temp files when cron is enabled by string env', () => {
    configService.get.mockReturnValueOnce('true');

    service.cleanTempFiles();

    expect(fs.existsSync).toHaveBeenCalledTimes(1);
  });

  it('does not check temp files when cron is disabled', () => {
    configService.get.mockReturnValueOnce(false);

    service.cleanTempFiles();

    expect(fs.existsSync).not.toHaveBeenCalled();
  });

  it('does not check temp files when cron env is missing', () => {
    configService.get.mockReturnValueOnce(undefined);

    service.cleanTempFiles();

    expect(fs.existsSync).not.toHaveBeenCalled();
  });
});
