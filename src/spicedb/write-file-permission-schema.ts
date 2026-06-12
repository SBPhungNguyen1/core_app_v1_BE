import * as fs from 'fs';
import * as path from 'path';
import { v1 } from '@authzed/authzed-node';

const SCHEMA_PATH = path.resolve(
  process.cwd(),
  'src',
  'spicedb',
  'file-permission.schema.zed',
);

async function main() {
  loadEnvFile();

  const token = getRequiredEnv('SPICEDB_TOKEN');
  const endpoint = process.env.SPICEDB_ENDPOINT || 'localhost:50051';
  const insecure =
    isTruthyEnv(process.env.SPICEDB_INSECURE) ||
    endpoint.startsWith('localhost') ||
    endpoint.startsWith('127.0.0.1');
  const security = getClientSecurity(endpoint, insecure);
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  const client = v1.NewClient(token, endpoint, security).promises;
  const response = await client.writeSchema(
    v1.WriteSchemaRequest.create({ schema }),
  );

  console.log(`Wrote SpiceDB schema from ${SCHEMA_PATH}`);
  if (response.writtenAt?.token) {
    console.log(`Schema zed token: ${response.writtenAt.token}`);
  }
}

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    process.env[key] ??= unquoteEnvValue(value);
  }
}

function unquoteEnvValue(value: string) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function getRequiredEnv(key: string) {
  const value = process.env[key];
  if (value === undefined || value === '') {
    throw new Error(`${key} is required`);
  }
  return value;
}

function getClientSecurity(endpoint: string, insecure: boolean) {
  if (!insecure) {
    return v1.ClientSecurity.SECURE;
  }
  return endpoint.startsWith('localhost:')
    ? v1.ClientSecurity.INSECURE_LOCALHOST_ALLOWED
    : v1.ClientSecurity.INSECURE_PLAINTEXT_CREDENTIALS;
}

function isTruthyEnv(value: string | undefined) {
  return ['1', 'true', 'yes', 'on'].includes(
    (value || '').trim().toLowerCase(),
  );
}

void main().catch((error) => {
  console.error('Failed to write SpiceDB schema', error);
  process.exit(1);
});
