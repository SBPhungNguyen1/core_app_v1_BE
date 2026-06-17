import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from 'src/app.module';
import { ExternalNodeSyncService } from './external-node-sync.service';

const APP_CLOSE_TIMEOUT_MS = 5_000;

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const service = app.get(ExternalNodeSyncService);
    const userId = getArgValue('--user-id');
    const result = userId
      ? await service.syncUser(userId)
      : await service.syncAll();
    console.log(JSON.stringify(result));
  } finally {
    await closeApp(app);
  }
}

async function closeApp(app: INestApplicationContext) {
  let timeout: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      app.close(),
      new Promise<void>((resolve) => {
        timeout = setTimeout(resolve, APP_CLOSE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

function getArgValue(name: string) {
  const prefix = `${name}=`;
  const arg = process.argv.find((item) => item.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
}

void main()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('External node sync failed', error);
    process.exit(1);
  });
