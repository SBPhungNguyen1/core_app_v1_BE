import { Readable } from 'stream';
import { StorageProviderType } from '../entities/storage-provider.entity';

export type StorageNodeType = 'file' | 'folder';
export type StorageBody = Buffer | Readable | string;

export type StorageMetadata = Record<
  string,
  string | number | boolean | null | undefined
>;

export interface StorageNodeInfo {
  key: string;
  name: string;
  type: StorageNodeType;
  mimeType?: string;
  size?: number;
  checksum?: string;
  parentKey?: string;
  metadata?: StorageMetadata;
  updatedAt?: Date;
}

export interface StorageUploadInput {
  key?: string;
  name: string;
  parentKey?: string;
  body: StorageBody;
  size?: number;
  mimeType?: string;
  metadata?: StorageMetadata;
}

export interface StorageCreateFolderInput {
  key?: string;
  name: string;
  parentKey?: string;
  metadata?: StorageMetadata;
}

export interface StorageListInput {
  parentKey?: string;
  recursive?: boolean;
}

export interface StorageMoveNodeInput {
  key: string;
  name: string;
  type: StorageNodeType;
  destinationParentKey?: string;
}

export interface StorageCopyNodeInput {
  key: string;
  name: string;
  type: StorageNodeType;
  destinationParentKey?: string;
}

export interface StorageClient {
  readonly providerType: StorageProviderType;

  ensureReady(): Promise<void>;
  createFolder(input: StorageCreateFolderInput): Promise<StorageNodeInfo>;
  uploadFile(input: StorageUploadInput): Promise<StorageNodeInfo>;
  getFileStream(key: string): Promise<Readable>;
  getNodeInfo(key: string): Promise<StorageNodeInfo>;
  listNodes(input?: StorageListInput): Promise<StorageNodeInfo[]>;
  deleteNode(key: string): Promise<void>;
  moveNode(input: StorageMoveNodeInput): Promise<StorageNodeInfo>;
  copyNode(input: StorageCopyNodeInput): Promise<StorageNodeInfo>;
  getSignedUrl?(key: string, expiresInSeconds?: number): Promise<string>;
}
