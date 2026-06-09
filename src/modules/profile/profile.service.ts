import { Injectable } from '@nestjs/common';
import { UserService } from '../user/user.service';
import { UserEntity } from 'src/common/entities/user.entity';
import { ProfileUpdateDto } from './dto/profile-update.dto';
import { comparePassword, hashPassword, throwError } from 'src/common/helpers';
import { I18nService } from 'nestjs-i18n';
import { ShareService } from '../share/share.service';
import { ProfileUpdatePasswordDto } from './dto/profile-update-password.dto';

@Injectable()
export class ProfileService {
  constructor(
    private readonly userService: UserService,
    private readonly i18n: I18nService,
    private readonly shareService: ShareService,
  ) {}

  async getProfile(user: UserEntity) {
    return this.userService.getUserRepository().findOne({
      where: { id: user.id },
      relations: {
        role: true,
      },
    });
  }

  async updateProfile(data: ProfileUpdateDto, user: UserEntity) {
    const userToUpdate = await this.userService.findOneById(user.id);
    if (!userToUpdate) {
      return throwError(
        this.i18n.t('index._not_found', { args: { o: 'user' } }),
      );
    }
    if (
      await this.userService
        .getUserRepository()
        .existsData({ email: data.email }, user.id)
    ) {
      throwError(this.i18n.t('index._exists', { args: { o: 'email' } }));
    }
    userToUpdate.name = data.name;
    userToUpdate.email = data.email;
    await this.userService.getUserRepository().save(userToUpdate);
    await this.shareService.createUserLog(
      'Profile',
      'Update',
      {
        id: userToUpdate.id,
        name: userToUpdate.name,
        email: userToUpdate.email,
      },
      { created_by: user.id },
    );
    return userToUpdate;
  }

  async updatePassword(data: ProfileUpdatePasswordDto, user: UserEntity) {
    const userToUpdate = await this.userService.findOneById(user.id, {
      selectPassword: true,
    });
    if (!userToUpdate) {
      return throwError(
        this.i18n.t('index._not_found', { args: { o: 'user' } }),
      );
    }
    if (!(await comparePassword(data.old_password, userToUpdate.password))) {
      return throwError(
        this.i18n.t('index._incorrect', { args: { o: 'old_password' } }),
      );
    }
    userToUpdate.password = await hashPassword(data.new_password);
    await this.userService.getUserRepository().save(userToUpdate);
    await this.shareService.createUserLog(
      'Profile',
      'Update Password',
      {
        id: userToUpdate.id,
        name: userToUpdate.name,
        email: userToUpdate.email,
      },
      { created_by: user.id },
    );
    return this.getProfile(user);
  }
}
