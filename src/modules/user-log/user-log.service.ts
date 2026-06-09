import { Injectable } from '@nestjs/common';
import { UserLogRepository } from 'src/common/repositories/user-log.repository';
import { UserLogListDto } from './dto/user-log-list.dto';
import { UserEntity } from 'src/common/entities/user.entity';
import { getPagination, parseDateRange, throwError } from 'src/common/helpers';
import { DATE_F_ISO, DATE_F_VN } from 'src/common/constants';
import { I18nService } from 'nestjs-i18n';

@Injectable()
export class UserLogService {
  constructor(
    private readonly userLogRepo: UserLogRepository,
    private readonly i18n: I18nService,
  ) {}

  async list(data: UserLogListDto, user: UserEntity) {
    const builder = this.userLogRepo.getBuilder('ul');
    if (user.is_admin !== 1) {
      builder.andWhere('ul.created_by = :created_by', { created_by: user.id });
    }
    builder
      .leftJoin('ul.user', 'user')
      .select([
        'ul.id',
        'ul.name',
        'ul.action',
        'ul.description',
        'ul.created_at',
        'user.id',
        'user.name',
      ]);
    if (data.name) {
      builder.andWhere('ul.name LIKE :name', { name: `%${data.name}%` });
    }
    if (data.action) {
      builder.andWhere('ul.action LIKE :action', {
        action: `%${data.action}%`,
      });
    }
    if (data.date_range) {
      const dateRange = parseDateRange(data.date_range, {
        format: DATE_F_VN,
        separator: ' - ',
      });
      if (dateRange) {
        const { start, end } = dateRange;
        builder.andWhere('ul.created_at BETWEEN :start AND :end', {
          start: new Date(start.format(DATE_F_ISO) + ' 00:00:00'),
          end: new Date(end.format(DATE_F_ISO) + ' 23:59:59'),
        });
      } else {
        throwError(
          this.i18n.t('index.invalid_', { args: { o: 'date_range' } }),
        );
      }
    }
    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      'ul.' + data.sort_by,
      data.sort_order,
    );
    return { ...result };
  }

  async detail(id: string, user: UserEntity) {
    const builder = this.userLogRepo.getBuilder('ul');
    if (user.is_admin !== 1) {
      builder.andWhere('ul.created_by = :created_by', { created_by: user.id });
    }
    const result = await builder
      .leftJoin('ul.user', 'user')
      .select([
        'ul.id',
        'ul.name',
        'ul.action',
        'ul.description',
        'ul.created_at',
        'user.id',
        'user.name',
      ])
      .where('ul.id = :id', { id })
      .getOne();
    return result;
  }
}
