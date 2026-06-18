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

- `GET /nodes` lists non-deleted nodes for the current user in the required `storage_provider_id`. Without `parent_id`, it returns root nodes only and `breadcrumb: []`. With `parent_id`, it returns only direct children of that parent, not deeper descendants, and includes a top-level `breadcrumb` from root to the current parent folder. Optional filters: `type`, `name`, plus paging/sort.
- `GET /nodes/info` returns file/folder counts, size in bytes, and `storage_quota` for the resolved storage provider. `storage_quota.limit_bytes` comes from `NODE_STORAGE_QUOTA_BYTES`, `used_bytes` is active storage used by the current user in that provider, and `remaining_bytes` is never negative.
- `GET /nodes/:id/detail` returns one non-deleted node the current user can
  `view` in SpiceDB, with `breadcrumb` from root to the returned node.
- `POST /nodes/folder` creates a folder.
- `POST /nodes/file` uploads multipart field `file_upload`.
- `GET /nodes/:id/download` streams file content. Folder download is not supported.
- `DELETE /nodes` soft-deletes files/folders by ids. Folder deletes include all
  active descendants under the folder path, including descendants created by
  shared editors.
- `GET /nodes/trash` lists current-user trash root items that were deleted within the 30-day retention window. Descendants whose parent is also in trash are hidden from this list. Optional filters: `storage_provider_id`, `type`, `name`, plus paging/sort. Allowed trash sort fields include `deleted_at`.
- `POST /nodes/trash/restore` restores trash items by ids. Folder restore also restores deleted descendants still within retention. If a restored item's parent is still in trash and is not restored in the same batch, the item is restored to root.
- `DELETE /nodes/trash/permanent` permanently deletes selected trash items and their deleted descendants immediately, including deleted descendants created by shared editors and descendants that are already outside the 30-day list window but have not yet been cleaned by the cron job.
- Scheduled cleanup cron handlers run only when `ENABLE_CRON=true`. When deploying multiple app instances, enable it on only one cron-designated instance/process.
- `DELETE /nodes/trash/empty` permanently deletes all current-user trash items still within retention, optionally filtered by `storage_provider_id`. Folder cleanup includes all deleted descendants under the folder path, including descendants created by shared editors.
- `PUT /nodes/:id/move` moves a file/folder to another folder or root in the same storage provider.
- `POST /nodes/:id/copy` copies a file/folder to another folder or root in the same storage provider. Shared nodes can only be copied into an editable destination folder; root copy is owner-only.
- `PUT /nodes/:id/rename` renames a file/folder.

Node operations generally scope data by `created_by` and `is_deleted = 0`. If `parent_id` is provided, the child inherits its parent storage provider; otherwise `storage_provider_id` or the user's default provider is used. Duplicate names with the same type under the same parent/provider are rejected.

Active node storage is limited per user and storage provider by `NODE_STORAGE_QUOTA_BYTES` (default `16106127360`, 15 GiB). Upload, copy, and trash restore check the active usage before creating or restoring rows. Soft-deleted nodes do not count against active usage until they are restored.

Node responses include only `id`, `name`, and `type` for nested `parent` and `storage_provider` objects. Node breadcrumbs are ordered by `depth ASC` and each item includes `id`, `name`, `type`, `parent_id`, and `depth`.

Delete only updates DB soft-delete fields (`is_deleted`, `deleted_by`, `deleted_at`) on the selected node and descendants. It does not delete storage objects immediately. Trash management is scoped to `created_by = current user.id` for selecting top-level trash items and exposes only items with `deleted_at` in the last 30 days. When a selected trash item is a folder, permanent cleanup follows the folder path and includes all deleted descendants even when they were created by shared editors. `NodeTaskService` runs a daily cleanup job that permanently deletes provider objects and DB rows after retention. Manual permanent delete and empty trash use the same cleanup path. Cleanup processes deeper nodes before parents; if provider deletion fails for any node, that node plus related ancestors/descendants in the same cleanup batch are kept in DB so a later cleanup can retry the subtree. Provider "not found" responses are treated as already deleted, so the matching DB rows can still be permanently removed. Successful cleanup rows are permanently deleted from deepest depth to root depth.

Create/upload/copy write the provider object first and then save node rows inside a DB transaction; if DB persistence fails, created provider objects are removed on a best-effort basis. Move/rename write the provider move first and then save node rows in a DB transaction; if DB persistence fails, the provider move is rolled back best-effort.

`path` stores an `ltree` hierarchy built from sanitized node UUIDs, and `depth` is recalculated when moving/copying folder trees. Moving or renaming a folder updates descendant `path`, `depth`, and storage key prefix for both active and soft-deleted descendants so deferred cleanup can still delete MinIO objects after the folder prefix changes.
`idx_nodes_path_gist` is a GiST index on `nodes.path` for `ltree` descendant/ancestor queries such as `path <@ parent_path` and `path @> child_path`.

Run `pnpm build` first, then run pending database migrations with `pnpm migration:run`. Revert the latest migration with `pnpm migration:revert`. Both scripts use the compiled `dist/database/data-source.js`, which loads database connection values from `.env`.

## File activity

`src/modules/file-activity` stores node-level activity rows in
`file_activities`. TypeORM schema sync creates this table; migrations for this
area should only cover database objects that entity sync cannot model safely,
such as complex indexes. It records these actions after the main operation
succeeds: `create_folder`, `upload`, `copy`, `move`, `delete`, `share_grant`,
and `share_revoke`.

`GET /file-activity/node/:nodeId` lists activity for one active node. The API
checks SpiceDB `view` on that node before reading the table. Optional filters:
`action`, `actor_user_id`, `date_range`, plus paging/sort. Activity is direct to
the requested node only; folder activity does not expand into descendant node
activity.

Each row snapshots `node_id`, `node_name`, `node_type`, `parent_id`,
`storage_provider_id`, `actor_user_id`, and `metadata`. Action metadata is
intentionally small:

- `create_folder`: parent id.
- `upload`: file size and MIME type.
- `copy`: copied node id/name and destination parent id.
- `move`: previous parent id and current parent id.
- `delete`: deletion timestamp.
- `share_grant`: shared user id, new role, and previous role when applicable.
- `share_revoke`: shared user id, revoked role, and revoke timestamp.

## Config

Node storage quota:

```env
NODE_STORAGE_QUOTA_BYTES=16106127360
```

MinIO config fields:

```json
{
  "endpoint": "https://minio.systems.vn",
  "port": 9000,
  "use_ssl": true,
  "region": "us-east-1",
  "access_key": "...",
  "secret_key": "...",
  "bucket_name": "uhs",
  "prefix": "app"
}
```

`endpoint` may be a plain host (`minio`) or a URL (`https://minio.systems.vn`). URL endpoints are normalized before the MinIO SDK client is created, because the SDK expects `endPoint` to be only the host name and receives SSL/port as separate options.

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
