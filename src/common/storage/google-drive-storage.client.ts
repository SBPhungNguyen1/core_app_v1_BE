import { Readable } from 'stream';
import { drive_v3, google } from 'googleapis';
import { StorageProviderType } from '../entities/storage-provider.entity';
import {
  StorageClient,
  StorageCreateFolderInput,
  StorageCopyNodeInput,
  StorageListInput,
  StorageMetadata,
  StorageMoveNodeInput,
  StorageNodeInfo,
  StorageUploadInput,
} from './storage.types';

const GOOGLE_DRIVE_FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

export interface GoogleDriveStorageConfig {
  client_id: string;
  client_secret: string;
  redirect_uri: string;
  refresh_token: string;
  root_folder_id?: string;
}

export class GoogleDriveStorageClient implements StorageClient {
  readonly providerType = StorageProviderType.GOOGLE_DRIVE;

  private readonly drive: drive_v3.Drive;
  private readonly rootFolderId?: string;

  constructor(config: GoogleDriveStorageConfig) {
    const oauth2Client = new google.auth.OAuth2(
      config.client_id,
      config.client_secret,
      config.redirect_uri,
    );
    oauth2Client.setCredentials({ refresh_token: config.refresh_token });
    this.drive = google.drive({ version: 'v3', auth: oauth2Client });
    this.rootFolderId = config.root_folder_id;
  }

  async ensureReady(): Promise<void> {
    if (!this.rootFolderId) {
      return;
    }
    await this.drive.files.get({
      fileId: this.rootFolderId,
      fields: 'id,name,mimeType,trashed',
      supportsAllDrives: true,
    });
  }

  async createFolder(
    input: StorageCreateFolderInput,
  ): Promise<StorageNodeInfo> {
    const response = await this.drive.files.create({
      requestBody: {
        name: input.name,
        mimeType: GOOGLE_DRIVE_FOLDER_MIME_TYPE,
        parents: [this.resolveParentKey(input.parentKey)],
        properties: toDriveProperties(input.metadata),
      },
      fields: nodeFields(),
      supportsAllDrives: true,
    });
    return this.mapDriveFile(response.data, input.parentKey);
  }

  async uploadFile(input: StorageUploadInput): Promise<StorageNodeInfo> {
    const response = await this.drive.files.create({
      requestBody: {
        name: input.name,
        mimeType: input.mimeType,
        parents: [this.resolveParentKey(input.parentKey)],
        properties: toDriveProperties(input.metadata),
      },
      media: {
        mimeType: input.mimeType,
        body: input.body,
      },
      fields: nodeFields(),
      supportsAllDrives: true,
    });
    return this.mapDriveFile(response.data, input.parentKey);
  }

  async getFileStream(key: string): Promise<Readable> {
    const response = await this.drive.files.get(
      {
        fileId: key,
        alt: 'media',
        supportsAllDrives: true,
      },
      { responseType: 'stream' },
    );
    return response.data;
  }

  async getNodeInfo(key: string): Promise<StorageNodeInfo> {
    const response = await this.drive.files.get({
      fileId: key,
      fields: nodeFields(),
      supportsAllDrives: true,
    });
    return this.mapDriveFile(response.data);
  }

  async listNodes(input: StorageListInput = {}): Promise<StorageNodeInfo[]> {
    const parentKey = this.resolveParentKey(input.parentKey);
    const files: drive_v3.Schema$File[] = [];
    let pageToken: string | undefined;

    do {
      const response = await this.drive.files.list({
        q: `'${escapeDriveQueryValue(parentKey)}' in parents and trashed = false`,
        fields: `nextPageToken,files(${nodeFields()})`,
        pageToken,
        pageSize: 1000,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      files.push(...(response.data.files ?? []));
      pageToken = response.data.nextPageToken ?? undefined;
    } while (pageToken);

    if (!input.recursive) {
      return files.map((file) => this.mapDriveFile(file, parentKey));
    }

    const nested = await Promise.all(
      files
        .filter((file) => file.mimeType === GOOGLE_DRIVE_FOLDER_MIME_TYPE)
        .map((file) =>
          this.listNodes({ parentKey: file.id ?? undefined, recursive: true }),
        ),
    );
    return [
      ...files.map((file) => this.mapDriveFile(file, parentKey)),
      ...nested.flat(),
    ];
  }

  async deleteNode(key: string): Promise<void> {
    await this.drive.files.delete({
      fileId: key,
      supportsAllDrives: true,
    });
  }

  async moveNode(input: StorageMoveNodeInput): Promise<StorageNodeInfo> {
    const current = await this.drive.files.get({
      fileId: input.key,
      fields: 'parents',
      supportsAllDrives: true,
    });
    const previousParents = current.data.parents?.join(',');
    const response = await this.drive.files.update({
      fileId: input.key,
      addParents: this.resolveParentKey(input.destinationParentKey),
      removeParents: previousParents,
      requestBody: {
        name: input.name,
      },
      fields: nodeFields(),
      supportsAllDrives: true,
    });
    return this.mapDriveFile(response.data, input.destinationParentKey);
  }

  async copyNode(input: StorageCopyNodeInput): Promise<StorageNodeInfo> {
    if (input.type === 'folder') {
      return this.createFolder({
        name: input.name,
        parentKey: input.destinationParentKey,
      });
    }

    const response = await this.drive.files.copy({
      fileId: input.key,
      requestBody: {
        name: input.name,
        parents: [this.resolveParentKey(input.destinationParentKey)],
      },
      fields: nodeFields(),
      supportsAllDrives: true,
    });
    return this.mapDriveFile(response.data, input.destinationParentKey);
  }

  private resolveParentKey(parentKey?: string): string {
    return parentKey ?? this.rootFolderId ?? 'root';
  }

  private mapDriveFile(
    file: drive_v3.Schema$File,
    parentKey?: string,
  ): StorageNodeInfo {
    return {
      key: file.id ?? '',
      name: file.name ?? '',
      type: file.mimeType === GOOGLE_DRIVE_FOLDER_MIME_TYPE ? 'folder' : 'file',
      mimeType: file.mimeType ?? undefined,
      size: file.size ? Number(file.size) : undefined,
      checksum: file.md5Checksum ?? undefined,
      parentKey,
      metadata: file.properties ?? undefined,
      updatedAt: file.modifiedTime ? new Date(file.modifiedTime) : undefined,
    };
  }
}

function nodeFields(): string {
  return 'id,name,mimeType,size,md5Checksum,properties,modifiedTime';
}

function toDriveProperties(
  metadata?: StorageMetadata,
): Record<string, string> | undefined {
  if (!metadata) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(metadata)
      .filter(([, value]) => value !== null && value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  );
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
