# Storage clients

`src/common/storage` contains provider clients for managing storage nodes as files and folders.

## Providers

- `MinioStorageClient` uses the `minio` SDK against an S3-compatible bucket. Folders are represented as empty objects with a trailing `/`.
- `GoogleDriveStorageClient` uses `googleapis` Drive v3 with an OAuth2 refresh token. Folders use the Google Drive folder MIME type.

## Common contract

Both providers implement `StorageClient`:

- `ensureReady()` validates the backing provider. MinIO also creates the configured bucket when missing.
- `createFolder()` creates a folder node and returns provider metadata.
- `uploadFile()` uploads a file and returns metadata that can be stored on `NodeEntity`.
- `getFileStream()` returns a readable stream for downloads.
- `getNodeInfo()` reads provider metadata for one node.
- `listNodes()` lists children under a parent key.
- `deleteNode()` removes the provider node.
- `moveNode()` moves or renames one node in the provider.
- `copyNode()` copies one node in the provider. Folder copy creates the folder node; callers copy descendants recursively.

`createStorageClient(provider, options)` builds a client from a `StorageProviderEntity`. Runtime config may come from `provider.config` and can be supplemented by `options.minio` or `options.googleDrive`.

## Node APIs

`src/modules/node` exposes authenticated file/folder management APIs:

- `GET /node` lists non-deleted nodes for the current user. Filters: `parent_id`, `storage_provider_id`, `type`, `name`, plus paging/sort.
- `GET /node/:id/detail` returns one non-deleted node owned by the current user.
- `POST /node/folder` creates a folder.
- `POST /node/file` uploads multipart field `file_upload`.
- `GET /node/:id/download` streams file content. Folder download is not supported.
- `DELETE /node` soft-deletes files/folders by ids.
- `PUT /node/:id/move` moves a file/folder to another folder or root in the same storage provider.
- `POST /node/:id/copy` copies a file/folder to another folder or root in the same storage provider.
- `PUT /node/:id/rename` renames a file/folder.

Node operations always scope data by `created_by` and `is_deleted = 0`. If `parent_id` is provided, the child inherits its parent storage provider; otherwise `storage_provider_id` or the user's default provider is used. Duplicate names with the same type under the same parent/provider are rejected.

Delete only updates DB soft-delete fields (`is_deleted`, `deleted_by`, `deleted_at`) on the selected node and descendants. It does not delete storage objects immediately; physical cleanup is expected to run later from a cron/scheduled job.

`path` stores an `ltree` hierarchy built from sanitized node UUIDs, and `depth` is recalculated when moving/copying folder trees.

## Config

MinIO config fields:

```json
{
  "endpoint": "minio",
  "port": 9000,
  "useSsl": false,
  "region": "us-east-1",
  "accessKey": "...",
  "secretKey": "...",
  "bucketName": "uhs",
  "prefix": "app"
}
```

Google Drive config fields:

```json
{
  "clientId": "...",
  "clientSecret": "...",
  "redirectUri": "...",
  "refreshToken": "...",
  "rootFolderId": "..."
}
```
