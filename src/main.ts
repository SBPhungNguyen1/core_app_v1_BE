import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { I18nValidationPipe } from 'nestjs-i18n';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get<ConfigService>(ConfigService);
  const requestBodyLimit =
    configService.get<string>('REQUEST_BODY_LIMIT') ?? '50mb';

  app.useBodyParser('json', { limit: requestBodyLimit });
  app.useBodyParser('urlencoded', {
    limit: requestBodyLimit,
    extended: true,
  });

  const config = new DocumentBuilder()
    .setTitle('UHS Core App v1')
    .setDescription('The UHS Core App API description')
    .setVersion('1.0')
    .addTag('Auth')
    .addTag('Profile')
    .addTag('Roles')
    .addTag('Users')
    .addTag('Upload')
    .addTag('Settings')
    .addTag('User Logs')
    .addTag('Storage Providers')
    .addTag('Nodes')
    .addTag('Node Share')
    .addTag('File Activities')
    .addTag('External Nodes')
    .addBearerAuth()
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api-docs', app, documentFactory, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });
  app.useGlobalPipes(new I18nValidationPipe({ transform: true }));
  app.enableCors();
  const port = configService.get<number>('PORT') ?? 3000;
  const host = configService.get<string>('HOST') ?? 'localhost';
  await app.listen(port, host);

  // Print the URL where the API documentation can be accessed
  console.log(`Server is running at http://${host}:${port}`);
  console.log(`API documentation available at http://${host}:${port}/api-docs`);
}
bootstrap();
