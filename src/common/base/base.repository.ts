import {
  DataSource,
  EntityTarget,
  FindManyOptions,
  FindOptionsWhere,
  In,
  Not,
  QueryRunner,
  Repository,
} from 'typeorm';
import { BaseEntity } from './base.entity';

export abstract class BaseRepository<
  TEntity extends BaseEntity,
> extends Repository<TEntity> {
  protected constructor(
    target: EntityTarget<TEntity>,
    dataSource: DataSource,
    queryRunner?: QueryRunner,
  ) {
    super(target, dataSource.createEntityManager(queryRunner), queryRunner);
  }

  getBuilder(alias?: string) {
    return this.createQueryBuilder(alias);
  }

  async findOneById(id: string): Promise<TEntity | null> {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    return this.findOneBy({ id } as any);
  }

  async findByIds(ids: string[]): Promise<TEntity[]> {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    return this.findBy({ id: In(ids) } as any);
  }

  async existsData(
    wheresOrOptions?: FindManyOptions<TEntity> | FindOptionsWhere<TEntity>,
    id?: string,
  ): Promise<boolean> {
    if (!wheresOrOptions || 'where' in wheresOrOptions) {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      return super.exists(wheresOrOptions as FindManyOptions<TEntity>);
    }

    const conditions = {
      ...wheresOrOptions,
      ...(id ? { id: Not(id) } : {}),
    } as FindOptionsWhere<TEntity>;
    const count = await this.countBy(conditions);
    return count > 0;
  }
}
