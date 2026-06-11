import { RoleModule } from './../role/role.module';
import { Module } from '@nestjs/common';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from 'src/common/entities/user.entity';
import { UserRepository } from 'src/common/repositories/user.repository';
import { BullModule } from '@nestjs/bullmq';
import { QUEUE_NAME_EXTERNAL_NODE_SYNC } from 'src/common/constants';
@Module({
  imports: [
    RoleModule,
    TypeOrmModule.forFeature([UserEntity]),
    BullModule.registerQueue({ name: QUEUE_NAME_EXTERNAL_NODE_SYNC }),
  ],
  controllers: [UserController],
  providers: [UserService, UserRepository],
  exports: [UserService],
})
export class UserModule {}
