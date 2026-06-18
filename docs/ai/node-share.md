# Node share and SpiceDB authorization

Node sharing uses SpiceDB as the source of truth for authorization. The
PostgreSQL table `node_shares` is only a projection for web display, filtering,
and share metadata. Do not authorize requests from `node_shares`.

## SpiceDB model

Schema: `src/spicedb/file-permission.schema.zed`.

Write or update the schema in SpiceDB with:

```bash
pnpm build
pnpm spicedb:write-schema
```

- Object: `node:<node_id>`
- Subject: `user:<user_id>`
- Relations: `owner`, `viewer`, `editor`, `parent`
- Permissions: `view`, `edit`, `delete`, `share`

`parent` relationships connect child nodes to parent nodes, so folder shares are
inherited by descendants through the schema. `viewer` grants `view`; `editor`
grants `view` and `edit`; only `owner` grants `delete` and `share`.

## Runtime configuration

The backend uses `@authzed/authzed-node` through `SpiceDbService`.

Required env:

- `SPICEDB_TOKEN`: SpiceDB/Authzed preshared key or token.

Optional env:

- `SPICEDB_ENDPOINT`: gRPC `host:port`, defaults to `localhost:50051`.
- `SPICEDB_INSECURE`: set to `true` for local plaintext connections.

Localhost endpoints are treated as insecure by default. Non-local plaintext
endpoints such as Docker service names still require `SPICEDB_INSECURE=true`.

## API behavior

`POST /node-share/grant` checks `share` in SpiceDB, writes the `viewer` or
`editor` relationship, then upserts the active `node_shares` projection row. On
success it records `share_grant` in `file_activities`.

`POST /node-share/revoke` checks `share`, deletes the stored SpiceDB
relationship, then marks the projection row as `revoked`. On success it records
`share_revoke` in `file_activities`.

`GET /node-share/:nodeId/permission` checks `view`, `edit`, `delete`, and
`share` directly in SpiceDB.

`GET /node-share/shared-with-me` uses SpiceDB lookup for `view` first, then
pages direct share rows from `node_shares` whose node IDs are still visible.
The root shared list returns `breadcrumb: []`. When browsing a shared folder
with `parent_id`, the service first checks `view` in SpiceDB and then lists
active child nodes from `nodes`; the response includes `breadcrumb` from root to
the current parent folder. Breadcrumb items are ordered by `depth ASC` and
include `id`, `name`, `type`, `parent_id`, and `depth`.

`GET /node-share/:nodeId/shared-users` checks `share` in SpiceDB, then pages
active direct share rows for that node from `node_shares` and joins safe user
summary fields for display. This endpoint only reports users shared directly
with the node; it does not expand inherited access from shared parent folders.

The main node APIs also enforce SpiceDB permissions for shared nodes:

- `view`: detail, download, and copy source.
- `edit`: create folder/file inside a shared folder, rename, move source, and
  move/copy destination folder.
- `delete`: soft delete.

Moving a node to the user root remains owner-only because root is outside the
shared folder permission tree.
Copying a shared node to root is also blocked; shared users must copy into a
destination folder where they have `edit`. Copy and move never cross
`storage_provider_id` boundaries.

The database must enforce one active projection row for each
`(node_id, share_with_user_id)` pair. Production migrations create the
`node_shares` projection table in `1781140000000-CreateNodeShares`, then create
the partial unique index in `1781150000000-AddNodeSharesActiveUniqueIndex`:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS uq_node_shares_active_node_user
ON public."node_shares" (node_id, share_with_user_id)
WHERE status = 'active';
```

Run it with `pnpm migration:run` in every environment before enabling concurrent
grant traffic.

For environments that intentionally use TypeORM schema sync, set
`DB_SYNCHRONIZE=true` or `TYPEORM_SYNCHRONIZE=true`, then run:

```bash
pnpm schema:sync
```

The script refuses to run unless the synchronize flag is enabled.
After TypeORM sync, it also creates raw database objects that entity sync cannot
model safely: `ltree`, `idx_nodes_path_gist`, and
`uq_node_shares_active_node_user`.

If a SpiceDB relationship write succeeds but the projection write fails, the
service attempts a best-effort rollback of the SpiceDB relationship before
returning the error.

## Consistency and backfill

Node create/upload/copy stores provider objects before DB rows. If DB or
SpiceDB sync fails, the service rolls provider objects back and deletes any
SpiceDB relationships already written for newly-created node IDs. Root nodes get
a direct SpiceDB `owner`; nodes created inside a parent folder inherit
`delete/share` from the parent instead of making the editor a direct owner. Move
and restore operations pass the previous parent to SpiceDB sync so parent
relationship rollback can restore the old parent if the DB transaction fails.

Permanent cleanup deletes SpiceDB relationships before deleting storage objects
or DB rows. If SpiceDB deletion fails, cleanup stops before storage is touched.
Regression tests in `src/modules/node/node.service.spec.ts` cover parent
relationship sync for child create/upload, move, restore, and copy into shared
folders so inherited shares keep matching the database tree.

Existing active nodes created before SpiceDB sync was enabled must be backfilled:

```bash
pnpm build
pnpm spicedb:backfill-nodes
```

The backfill script reads active nodes from PostgreSQL and syncs `owner` plus the
current `parent` relationship into SpiceDB in depth order.
