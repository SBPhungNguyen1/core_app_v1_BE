import { Injectable } from '@nestjs/common';
import { hashPassword } from 'src/common/helpers';
import { UserRepository } from 'src/common/repositories/user.repository';

@Injectable()
export class StartService {
  constructor(private readonly userRepo: UserRepository) {}

  async createAdmin() {
    // const existingAdmin = await this.userRepo.findOne({
    //   where: { username: 'admin' },
    // });
    // if (!existingAdmin) {
    //   const adminUser = this.userRepo.create({
    //     name: 'Admin',
    //     username: 'admin',
    //     password: await hashPassword('123'),
    //     email: 'testing1@honeynet.vn',
    //     is_admin: 1,
    //     status: 1,
    //   });
    //   await this.userRepo.save(adminUser);
    // }
  }
}
