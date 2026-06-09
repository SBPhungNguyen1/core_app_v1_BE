import { Injectable } from '@nestjs/common';
import { RoleRepository } from 'src/common/repositories/role.repository';
import { RoleListDto } from './dto/role-list.dto';
import { getPagination, throwError } from 'src/common/helpers';
import { RoleCreateDto } from './dto/role-create.dto';
import { I18nService } from 'nestjs-i18n';
import { PERMISSIONS } from './permissions';
import { UserEntity } from 'src/common/entities/user.entity';
import { RoleEntity } from 'src/common/entities/role.entity';
import { ShareService } from '../share/share.service';

@Injectable()
export class RoleService {
  constructor(
    private readonly roleRepo: RoleRepository,
    private readonly i18n: I18nService,
    private readonly shareService: ShareService,
  ) {}

  async findOneById(id: string): Promise<RoleEntity | null> {
    return this.roleRepo.findOneBy({ id });
  }

  async list(data: RoleListDto) {
    const builder = this.roleRepo.getBuilder();
    if (data.name) {
      builder.andWhere('name LIKE :name', { name: `%${data.name}%` });
    }
    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      data.sort_by,
      data.sort_order,
    );
    return { ...result };
  }

  async create(data: RoleCreateDto, user: UserEntity) {
    if (await this.roleRepo.existsData({ name: data.name })) {
      throwError(this.i18n.t('index._exists', { args: { o: 'name' } }));
    }
    const item = this.roleRepo.create(data);
    item.created_by = user.id;
    await this.roleRepo.save(item);
    await this.shareService.createUserLog('Role', 'Create', item, {
      created_by: user.id,
    });
    return item;
  }

  async detail(id: string) {
    const item = await this.roleRepo.findOneBy({ id });
    if (!item) {
      return throwError(this.i18n.t('index.data_not_found'));
    }
    return item;
  }

  async update(id: string, data: RoleCreateDto, user: UserEntity) {
    const item = await this.roleRepo.findOneBy({ id });
    if (!item) {
      return throwError(this.i18n.t('index.data_not_found'));
    }
    if (await this.roleRepo.existsData({ name: data.name }, id)) {
      throwError(this.i18n.t('index._exists', { args: { o: 'name' } }));
    }
    item.name = data.name;
    item.description = data.description;
    item.permissions = data.permissions;
    item.updated_by = user.id;
    await this.roleRepo.save(item);
    await this.shareService.createUserLog('Role', 'Update', item, {
      created_by: user.id,
    });
    return item;
  }

  async delete(ids: string[], user: UserEntity) {
    const items = await this.roleRepo.findByIds(ids);
    if (items.length === 0) {
      return throwError(this.i18n.t('index.data_not_found'));
    }
    await this.roleRepo.remove(items);
    for (const item of items) {
      await this.shareService.createUserLog('Role', 'Delete', item, {
        created_by: user.id,
      });
    }
  }

  getPermissions() {
    return PERMISSIONS;
  }

  async syncFromKeycloakRole(roleCode: string): Promise<RoleEntity | null> {
    let role = await this.roleRepo.findOneBy({ code: roleCode });
    if (!role) {
      role = this.roleRepo.create({
        name: roleCode,
        code: roleCode,
      });
      await this.roleRepo.save(role);
    }
    return role;
  }
}
