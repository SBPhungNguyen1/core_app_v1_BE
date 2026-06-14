import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { RoleModule } from './modules/role/role.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  AcceptLanguageResolver,
  HeaderResolver,
  I18nModule,
  QueryResolver,
} from 'nestjs-i18n';
import * as path from 'path';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StartModule } from './start/start.module';
import { UserLogModule } from './modules/user-log/user-log.module';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ShareModule } from './modules/share/share.module';
import { ProfileModule } from './modules/profile/profile.module';
import { UploadModule } from './modules/upload/upload.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { createDirectoryIfNotExists, getBaseDirectory } from './common/helpers';
import { SettingModule } from './modules/setting/setting.module';
import { BullModule } from '@nestjs/bullmq';
import { ConsumerModule } from './consumers/consumer.module';
import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/adapters/handlebars.adapter';
import { ScheduleModule } from '@nestjs/schedule';
import { TaskModule } from './tasks/task.module';
import { StorageProviderModule } from './modules/storage-provider/storage-provider.module';
import { NodeModule } from './modules/node/node.module';
import { NodeShareModule } from './modules/node-share/node-share.module';
import { ExternalNodeModule } from './modules/external-node/external-node.module';
import { FileActivityModule } from './modules/file-activity/file-activity.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    TypeOrmModule.forRootAsync({
      useFactory: (configService: ConfigService) => {
        const timezone = configService.getOrThrow<string>('TZ');
        process.env.TZ = timezone;

        return {
          type: 'postgres',
          host: configService.getOrThrow<string>('DB_HOST'),
          port: configService.getOrThrow<number>('DB_PORT'),
          username: configService.getOrThrow<string>('DB_USERNAME'),
          password: configService.getOrThrow<string>('DB_PASSWORD'),
          database: configService.getOrThrow<string>('DB_DATABASE'),
          entities: [__dirname + '/**/*.entity{.ts,.js}'],
          synchronize: true,
          extra: {
            options: `-c timezone=${timezone}`,
          },
        };
      },
      inject: [ConfigService],
    }),
    I18nModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        fallbackLanguage: configService.getOrThrow<string>('FALLBACK_LANGUAGE'),
        loaderOptions: {
          path: path.join(__dirname, '/i18n/'),
          watch: true,
        },
      }),
      resolvers: [
        { use: QueryResolver, options: ['lang'] },
        AcceptLanguageResolver,
        new HeaderResolver(['x-lang']),
      ],
      inject: [ConfigService],
    }),
    ServeStaticModule.forRoot({
      rootPath: createDirectoryIfNotExists(
        path.join(getBaseDirectory(), 'uploads'),
      ),
      serveRoot: '/uploads',
    }),
    BullModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.getOrThrow<string>('REDIS_HOST'),
          port: configService.getOrThrow<number>('REDIS_PORT'),
          password: configService.get<string>('REDIS_PASSWORD') || undefined,
          prefix: configService.getOrThrow<string>('REDIS_PREFIX'),
        },
      }),
      inject: [ConfigService],
    }),
    MailerModule.forRoot({
      transport: {
        streamTransport: true,
      },
      template: {
        dir: path.join(__dirname, 'mail-templates'),
        adapter: new HandlebarsAdapter(),
        options: {
          strict: true,
        },
      },
    }),
    ScheduleModule.forRoot(),
    StartModule,
    TaskModule,
    AuthModule,
    UserModule,
    RoleModule,
    UserLogModule,
    ShareModule,
    ProfileModule,
    UploadModule,
    SettingModule,
    ConsumerModule,
    StorageProviderModule,
    NodeModule,
    NodeShareModule,
    ExternalNodeModule,
    FileActivityModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
  ],
})
export class AppModule {}
