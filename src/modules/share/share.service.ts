import { Injectable } from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import { UserLogRepository } from 'src/common/repositories/user-log.repository';

@Injectable()
export class ShareService {
  constructor(private readonly userLogRepo: UserLogRepository) {}

  async createUserLog(
    name: string,
    action: string,
    description: Record<string, any>,
    opts?: { created_by?: string },
  ) {
    const log = this.userLogRepo.create({
      name,
      action,
      description,
      created_by: opts?.created_by || '00000000-0000-0000-0000-000000000000',
    });
    return this.userLogRepo.save(log);
  }

  getCurrentLang() {
    const currentLang = I18nContext.current()?.lang || 'vi';
    return currentLang;
  }
}
