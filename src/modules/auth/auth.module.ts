import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard';
import { UserModule } from '../user/user.module';
import { ConsumerModule } from 'src/consumers/consumer.module';
import { AuthService } from './auth.service';
import { RoleModule } from '../role/role.module';

@Module({
  imports: [JwtModule, UserModule, RoleModule, ConsumerModule],
  controllers: [],
  providers: [
    AuthService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AuthModule {}
