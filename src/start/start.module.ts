import { Global, Logger, Module, OnModuleInit } from '@nestjs/common';
import { StartService } from './start.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from 'src/common/entities/user.entity';
import { UserRepository } from 'src/common/repositories/user.repository';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity])],
  providers: [StartService, UserRepository],
  exports: [StartService],
})
export class StartModule implements OnModuleInit {
  constructor(private startService: StartService) {}

  private readonly logger = new Logger(StartModule.name);

  async onModuleInit() {
    // await this.startService.createAdmin();
    // this.logger.log('Admin user created or already exists');
  }
}
