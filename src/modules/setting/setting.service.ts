import { Injectable } from '@nestjs/common';
import { SystemSettingRepository } from 'src/common/repositories/system-setting.repository';
import { SettingUpdateDto } from './dto/settting-update.dto';
import { UserEntity } from 'src/common/entities/user.entity';
import { ShareService } from '../share/share.service';
import {
  createDirectoryIfNotExists,
  fileExists,
  getBaseDirectory,
  moveFile,
} from 'src/common/helpers';
import * as path from 'path';
import { In } from 'typeorm';
import { UUID_SYSTEM } from 'src/common/constants';

const defaultPublicSettings = ['app.title', 'app.logo', 'app.footer'];

@Injectable()
export class SettingService {
  constructor(
    private readonly systemSettingRepo: SystemSettingRepository,
    private readonly shareService: ShareService,
  ) {}

  async getPublicSettings() {
    await this.createDefaultSettingsByCodesIfNotExist(defaultPublicSettings);
    const items = await this.systemSettingRepo.find({
      where: { is_public: 1 },
    });
    return items;
  }

  async getAllSettings() {
    const items = await this.systemSettingRepo.find();
    return items;
  }

  async getEmailSetting() {
    const defaultEmailSettings = [
      'email.host',
      'email.port',
      'email.username',
      'email.password',
      'email.from_address',
      'email.from_name',
      'email.secure',
    ];
    await this.createDefaultSettingsByCodesIfNotExist(defaultEmailSettings);
    const emailSettings = await this.systemSettingRepo.find({
      where: { group: 'email' },
    });
    return emailSettings;
  }

  async saveSettings(data: SettingUpdateDto, user: UserEntity) {
    const updatePromises = data.items.map(async (item) => {
      const existingSetting = await this.systemSettingRepo.findOne({
        where: { code: item.code },
      });
      let value = item.value;
      if (typeof value === 'string' && value.startsWith('/uploads/temp/')) {
        value = this.moveFileFromTemp(value);
      }
      if (existingSetting) {
        existingSetting.value = value;
        existingSetting.is_public = item.is_public;
        existingSetting.updated_by = user.id;
        await this.systemSettingRepo.save(existingSetting);
        await this.shareService.createUserLog(
          'System Setting',
          'Update',
          existingSetting,
          {
            created_by: user.id,
          },
        );
        return true;
      } else {
        const group = item.code.split('.')[0];
        const newSetting = this.systemSettingRepo.create({
          code: item.code,
          value: value,
          is_public: item.is_public,
          group,
          created_by: user.id,
        });
        await this.systemSettingRepo.save(newSetting);
        await this.shareService.createUserLog(
          'System Setting',
          'Create',
          newSetting,
          {
            created_by: user.id,
          },
        );
        return true;
      }
    });
    await Promise.all(updatePromises);
  }

  async getSettingByCode(code: string) {
    const setting = await this.systemSettingRepo.findOne({
      where: { code },
    });
    return setting;
  }

  async getSettingsByGroup(group: string) {
    const settings = await this.systemSettingRepo.find({
      where: { group },
    });
    return settings;
  }

  async deleteSettingByCode(code: string, user: UserEntity) {
    const setting = await this.systemSettingRepo.findOne({
      where: { code },
    });
    if (setting) {
      await this.systemSettingRepo.remove(setting);
      await this.shareService.createUserLog(
        'System Setting',
        'Delete',
        setting,
        {
          created_by: user.id,
        },
      );
    }
  }

  async deleteSettingsByGroup(group: string, user: UserEntity) {
    const settings = await this.systemSettingRepo.find({
      where: { group },
    });
    if (settings.length > 0) {
      await this.systemSettingRepo.remove(settings);
      for (const setting of settings) {
        await this.shareService.createUserLog(
          'System Setting',
          'Delete',
          setting,
          {
            created_by: user.id,
          },
        );
      }
    }
  }

  getSettingDirectory() {
    const settingDir = path.join(getBaseDirectory(), 'uploads', 'settings');
    createDirectoryIfNotExists(settingDir);
    return settingDir;
  }

  moveFileFromTemp(url: string) {
    if (url.startsWith('/uploads/temp/')) {
      const filePath = path.join(getBaseDirectory(), url);
      const settingDir = this.getSettingDirectory();
      if (fileExists(filePath)) {
        moveFile(filePath, path.join(settingDir, path.basename(url)));
        return `/uploads/settings/${path.basename(url)}`;
      }
    }
    return url;
  }

  getValueByType(value: string, type: string): string | number {
    if (type === 'number') {
      return Number(value);
    }
    return value;
  }

  async createDefaultSettingsByCodesIfNotExist(codes: string[]) {
    const existingSettings = await this.systemSettingRepo.find({
      where: { code: In(codes) },
    });
    const existingCodes = existingSettings.map((s) => s.code);
    const missingCodes = codes.filter((code) => !existingCodes.includes(code));
    const newSettings = missingCodes.map((code) => {
      return this.systemSettingRepo.create({
        code,
        value: '',
        is_public: defaultPublicSettings.includes(code) ? 1 : 0,
        group: code.split('.')[0],
        created_by: UUID_SYSTEM,
      });
    });
    await this.systemSettingRepo.save(newSettings);
  }
}
