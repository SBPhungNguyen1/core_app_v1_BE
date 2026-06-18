# UHS Core App v1 Backend

Backend API cho UHS Core App v1, xây dựng bằng NestJS 11 và TypeScript. Hệ thống cung cấp API xác thực bằng Keycloak JWT, quản lý user/role cơ bản, hồ sơ cá nhân, upload tạm, lưu trữ file/folder theo storage provider, chia sẻ node bằng SpiceDB, đồng bộ metadata file từ MinIO ngoài, queue nền và tài liệu Swagger.

## Mục lục

- [Tổng quan công nghệ](#tong-quan-cong-nghe)
- [Kiến trúc hệ thống](#kien-truc-he-thong)
- [Yêu cầu môi trường](#yeu-cau-moi-truong)
- [Cài đặt local](#cai-dat-local)
- [Biến môi trường](#bien-moi-truong)
- [Database và migration](#database-va-migration)
- [Chạy ứng dụng](#chay-ung-dung)
- [API chính](#api-chinh)
- [Storage nội bộ](#storage-noi-bo)
- [External nodes](#external-nodes)
- [Phân quyền node bằng SpiceDB](#phan-quyen-node-bang-spicedb)
- [Build, test và vận hành](#build-test-va-van-hanh)
- [Cấu trúc thư mục](#cau-truc-thu-muc)
- [Tài liệu liên quan](#tai-lieu-lien-quan)

## Tổng quan công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Framework | NestJS 11 |
| Ngôn ngữ | TypeScript 5 |
| Database | PostgreSQL + TypeORM |
| Queue | Redis + BullMQ |
| Auth | Keycloak JWT Bearer Token, JWKS |
| Permission graph | SpiceDB/Authzed |
| Storage | MinIO/S3-compatible, Google Drive |
| File metadata sync | MinIO external bucket webhook/scan |
| Validation/i18n | `nestjs-i18n`, `class-validator` |
| API docs | Swagger tại `/api-docs` |
| Package manager | pnpm |
| Process manager | PM2 |

## Kiến trúc hệ thống

`AppModule` là root module và cấu hình các hạ tầng dùng chung:

- `ConfigModule`: đọc `.env`.
- `TypeOrmModule`: kết nối PostgreSQL, đặt timezone session theo `TZ`.
- `I18nModule`: validation/message đa ngôn ngữ.
- `BullModule`: kết nối Redis cho queue.
- `MailerModule`: template email bằng Handlebars.
- `ServeStaticModule`: phục vụ file trong thư mục `uploads` qua `/uploads`.
- `ScheduleModule`: cron job, chỉ nên bật cron trên một instance bằng `ENABLE_CRON=true`.
- Global `AuthGuard`: mặc định bảo vệ API bằng Bearer token từ Keycloak, trừ route có `@Public()`.
- Global `ResponseInterceptor` và `HttpExceptionFilter`: chuẩn hóa response và lỗi.

Các module nghiệp vụ chính:

- `auth`: guard xác thực Keycloak JWT và map token vào user nội bộ.
- `user`: API danh sách user, dùng permission `user.list`.
- `role`: định nghĩa permission constants; controller role hiện chưa mở các endpoint CRUD.
- `profile`: API lấy hồ sơ user hiện tại.
- `upload`: upload file/image tạm vào `uploads/temp`.
- `storage-provider`: khởi tạo và liệt kê storage provider của user.
- `node`: quản lý file/folder nội bộ, download, move, copy, rename, trash và cleanup.
- `node-share`: grant/revoke/list node được chia sẻ, kiểm tra permission qua SpiceDB.
- `external-node`: đồng bộ metadata file từ MinIO ngoài và cung cấp API đọc/download.
- `user-log`: tra cứu log thao tác người dùng.
- `setting`: module cấu hình hệ thống; controller hiện chưa mở endpoint.
- `consumers`: consumer nền cho BullMQ.
- `tasks`: scheduled/background tasks.
- `spicedb`: service tích hợp SpiceDB/Authzed cho permission graph.

## Yêu cầu môi trường

- Node.js 22 LTS.
- pnpm.
- PostgreSQL có extension `ltree`.
- Redis.
- Keycloak realm phát hành access token RS256.
- SpiceDB/Authzed nếu dùng chia sẻ node.
- MinIO hoặc S3-compatible storage cho storage nội bộ.
- Google Drive credentials nếu bật provider Google Drive.
- PM2 khi deploy server.

## Cài đặt local

```bash
pnpm install
cp .env.ex .env
cp ecosystem.config.js.dist ecosystem.config.js
```

Sau đó chỉnh `.env` theo môi trường local hoặc server.

`ecosystem.config.js` cho phép chạy bằng PM2 với tên app `uhs_core_app_v1_be` và tự động load biến môi trường từ `.env`. Các biến môi trường trong ecosystem config sẽ override `.env` khi chạy bằng PM2, nên đảm bảo đồng bộ nếu có thay đổi.

Lưu ý: chỉ bật cron trên một instance nếu chạy nhiều.

## Biến môi trường

Ví dụ đầy đủ nằm trong `.env.ex`.

```env
# Application
NODE_ENV=development
HOST=localhost
PORT=3000
FALLBACK_LANGUAGE=vi
TZ=Asia/Ho_Chi_Minh
REQUEST_BODY_LIMIT=50mb
ENABLE_CRON=false

# Database
DB_HOST=postgresql
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=
DB_DATABASE=uhs_core_app_v1

# Keycloak
KEYCLOAK_ISSUER=http://keycloak:8080/realms/uhs
KEYCLOAK_JWKS_URI=
KEYCLOAK_AUDIENCE=
KEYCLOAK_CLIENT_ID=
KEYCLOAK_USER_CLAIM=preferred_username
KEYCLOAK_USER_LOOKUP_FIELD=username
KEYCLOAK_JWKS_CACHE_TTL_SECONDS=300

# Redis
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_PREFIX=uhs_core_app_v1

# MinIO storage nội bộ
MINIO_ENDPOINT=https://minio.systems.vn
MINIO_PORT=
MINIO_USE_SSL=false
MINIO_REGION=us-east-1
MINIO_ACCESS_KEY=
MINIO_SECRET_KEY=
MINIO_BUCKET_NAME=user-data

# External MinIO metadata sync
EXTERNAL_MINIO_ENDPOINT=https://minio.systems.vn
EXTERNAL_MINIO_PORT=
EXTERNAL_MINIO_USE_SSL=false
EXTERNAL_MINIO_REGION=us-east-1
EXTERNAL_MINIO_ACCESS_KEY=
EXTERNAL_MINIO_SECRET_KEY=
EXTERNAL_MINIO_APPS_JSON=[{"bucket":"bucket-a","name":"App A"}]
EXTERNAL_MINIO_WEBHOOK_SECRET=some_random_secret_for_webhook_validation

# Google Drive
GOOGLE_DRIVE_CLIENT_ID=
GOOGLE_DRIVE_CLIENT_SECRET=
GOOGLE_DRIVE_REDIRECT_URI=
GOOGLE_DRIVE_REFRESH_TOKEN=

# SpiceDB
SPICEDB_ENDPOINT=spicedb:50051
SPICEDB_TOKEN=
SPICEDB_INSECURE=true
```

Ghi chú:

- `TZ` là timezone dùng cho Node.js và PostgreSQL session.
- `REQUEST_BODY_LIMIT` cấu hình giới hạn body JSON/urlencoded.
- `ENABLE_CRON=true` bật các cron job như cleanup trash và external node sync hằng ngày. Khi chạy nhiều instance, chỉ bật trên một process được chỉ định.
- `KEYCLOAK_JWKS_URI` có thể để trống để backend tự lấy từ OpenID discovery theo `KEYCLOAK_ISSUER`.
- `KEYCLOAK_USER_LOOKUP_FIELD` hỗ trợ `username`, `email`, `id`.
- `EXTERNAL_MINIO_APPS_JSON` là whitelist bucket MinIO ngoài được phép đồng bộ.

## Database và migration

Các lệnh vận hành bên dưới chạy JavaScript đã biên dịch trong `dist`, vì
vậy cần chạy `pnpm build` trước trên cả local và production.

Ứng dụng hiện cấu hình TypeORM `synchronize: true` trong `AppModule`, nên entity schema được đồng bộ khi app khởi động. Tuy vậy, một số database object/raw index vẫn cần migration, ví dụ `ltree`, GiST index cho `path`, unique partial index cho `node_shares`, và index tối ưu aggregate external nodes.

Chạy migration:

```bash
pnpm migration:run
```

Ghi schema phân quyền file/folder vào SpiceDB sau khi cấu hình `SPICEDB_*`
và trước khi start server lần đầu, hoặc mỗi khi
`src/spicedb/file-permission.schema.zed` thay đổi:

```bash
pnpm spicedb:write-schema
```

Revert migration mới nhất:

```bash
pnpm migration:revert
```

Các migration hiện có nằm trong `src/database/migrations`. Sau khi build,
TypeORM CLI dùng datasource tại `dist/database/data-source.js` và đọc cấu hình
từ `.env`.

Sau khi bật SpiceDB cho dữ liệu node đã tồn tại, backfill relationship:

```bash
pnpm spicedb:backfill-nodes
```

## Chạy ứng dụng

Trước khi start server ở môi trường mới, đảm bảo đã chạy:

```bash
pnpm build
pnpm migration:run
pnpm spicedb:write-schema
```

Chạy development watch:

```bash
pnpm dev
```

Hoặc:

```bash
pnpm start:dev
```

Mặc định:

- API: `http://localhost:3000`
- Swagger: `http://localhost:3000/api-docs`
- Static uploads: `http://localhost:3000/uploads/...`

Build và chạy production:

```bash
pnpm build
pnpm start:prod
```

## API chính

Swagger là nguồn tra cứu request/response chi tiết nhất: `GET /api-docs`.

Các nhóm endpoint đang active:

| Nhóm | Endpoint tiêu biểu | Mô tả |
| --- | --- | --- |
| Profile | `GET /profile` | Lấy thông tin user hiện tại. |
| Users | `GET /users` | Danh sách user, yêu cầu permission `user.list`. |
| Upload | `POST /upload/image`, `POST /upload/file` | Upload tạm vào `uploads/temp`; image tối đa 2MB, file tối đa 5MB. |
| Storage providers | `GET /storage-providers/my-list` | Khởi tạo nếu thiếu và liệt kê storage provider của current user. |
| Nodes | `GET /nodes`, `POST /nodes/folder`, `POST /nodes/file`, `GET /nodes/:id/download` | Quản lý file/folder nội bộ. |
| Trash | `GET /nodes/trash`, `POST /nodes/trash/restore`, `DELETE /nodes/trash/permanent`, `DELETE /nodes/trash/empty` | Quản lý thùng rác và xóa vĩnh viễn. |
| Node actions | `PUT /nodes/:id/move`, `POST /nodes/:id/copy`, `PUT /nodes/:id/rename` | Move/copy/rename node. |
| Node share | `POST /node-share/grant`, `POST /node-share/revoke`, `GET /node-share/shared-with-me`, `GET /node-share/:nodeId/permission` | Chia sẻ và kiểm tra quyền node. |
| External nodes | `GET /external-nodes/apps`, `GET /external-nodes`, `GET /external-nodes/:id/detail`, `GET /external-nodes/:id/download` | Đọc/download metadata file từ MinIO ngoài. |
| External webhook | `POST /external-nodes/webhook/sync` | Public route nhận webhook MinIO, bắt buộc bearer secret. |
| User logs | `GET /user-logs`, `GET /user-logs/:id/detail` | Tra cứu log người dùng. |

Tất cả API nghiệp vụ mặc định cần header:

```http
Authorization: Bearer <keycloak_access_token>
```

Webhook external node dùng secret riêng:

```http
Authorization: Bearer <EXTERNAL_MINIO_WEBHOOK_SECRET>
```

## Storage nội bộ

Node nội bộ là cây file/folder gắn với `storage_provider_id`. Provider hiện hỗ trợ MinIO/S3-compatible và Google Drive qua contract chung trong `src/common/storage`.

Luồng chính:

1. User gọi `GET /storage-providers/my-list` để có provider mặc định.
2. Client tạo folder bằng `POST /nodes/folder` hoặc upload file bằng `POST /nodes/file`.
3. Backend ghi object lên provider trước, sau đó lưu metadata `nodes` trong transaction.
4. Move/rename/copy cập nhật provider và database, có rollback best-effort nếu lỗi.
5. Delete là soft delete; cleanup hoặc permanent delete mới xóa provider object và DB row.

Trash giữ item đã xóa trong cửa sổ 30 ngày. Cleanup tự động chỉ chạy khi `ENABLE_CRON=true`.

## External nodes

External nodes là bản chiếu metadata từ MinIO ngoài vào database. Backend không copy object vào storage nội bộ; khi download, backend stream trực tiếp từ MinIO ngoài sau khi kiểm tra quyền theo `user_id`.

Điều kiện object MinIO ngoài:

- Bucket nằm trong `EXTERNAL_MINIO_APPS_JSON`.
- Object có tag `app_id` là UUID external app.
- Object có tag `user_id` là UUID user nội bộ đang active.
- Object không phải folder placeholder kết thúc bằng `/`.

Chạy full sync:

```bash
pnpm build
pnpm external-nodes:sync
```

Chạy sync cho một user:

```bash
pnpm external-nodes:sync -- --user-id=<uuid>
```

Webhook MinIO:

```http
POST /external-nodes/webhook/sync
Authorization: Bearer <EXTERNAL_MINIO_WEBHOOK_SECRET>
Content-Type: application/json
```

Các event được xử lý gồm `s3:ObjectCreated:*`, `s3:ObjectCreated:PutTagging` và `s3:ObjectRemoved:*`.

## Phân quyền node bằng SpiceDB

Node sharing dùng SpiceDB làm source of truth cho authorization. Bảng `node_shares` chỉ là projection phục vụ hiển thị và lọc dữ liệu.

Mô hình chính:

- Object: `node:<node_id>`
- Subject: `user:<user_id>`
- Relations: `owner`, `viewer`, `editor`, `parent`
- Permissions: `view`, `edit`, `delete`, `share`

`parent` relationship giúp share folder được kế thừa xuống descendants. `viewer` có `view`; `editor` có `view` và `edit`; chỉ `owner` có `delete` và `share`.

Các thao tác node chính kiểm tra SpiceDB:

- `view`: detail, download, copy source.
- `edit`: tạo file/folder trong shared folder, rename, move source, move/copy destination folder.
- `delete`: soft delete.
- `share`: grant/revoke quyền node.

## Build, test và vận hành

Các lệnh thường dùng:

```bash
pnpm build
pnpm lint
pnpm test
pnpm test:e2e
pnpm test:cov
```

Theo quy ước dự án, sau khi chỉnh code chỉ cần chạy build nếu không có yêu cầu test cụ thể.

Chạy bằng PM2:

```bash
pnpm build
pm2 start ecosystem.config.js
pm2 save
```

Lệnh vận hành:

```bash
pm2 list
pm2 status uhs_core_app_v1_be
pm2 logs uhs_core_app_v1_be
pm2 reload uhs_core_app_v1_be --update-env
pm2 restart uhs_core_app_v1_be
pm2 stop uhs_core_app_v1_be
```

Deploy cập nhật source:

```bash
git pull
pnpm install
pnpm build
pnpm migration:run
pnpm spicedb:write-schema
pm2 reload uhs_core_app_v1_be --update-env
```

Artifact production tối thiểu cần có `dist`, `package.json`, lockfile và các
production dependencies. Không cần copy TypeScript source hoặc cài devDependencies
để chạy các lệnh migration, SpiceDB và external node sync sau khi build.

## Cấu trúc thư mục

```text
src/
├── common/              # Base entity/repository, decorators, filters, interceptors, helpers, storage clients
├── consumers/           # BullMQ consumers
├── database/            # TypeORM datasource, migrations, schema helpers
├── i18n/                # Message và validation đa ngôn ngữ
├── mail-templates/      # Handlebars email templates
├── modules/             # Feature modules
│   ├── auth/            # Keycloak JWT guard
│   ├── external-node/   # Sync/read external MinIO metadata
│   ├── node/            # File/folder tree, storage operations, trash
│   ├── node-share/      # Share node qua SpiceDB
│   ├── profile/         # Current user profile
│   ├── role/            # Permission constants/role service
│   ├── setting/         # System settings service
│   ├── storage-provider/# User storage providers
│   ├── upload/          # Temporary upload
│   ├── user/            # Users
│   └── user-log/        # User logs
├── spicedb/             # SpiceDB integration and backfill script
├── start/               # Startup service/module
├── tasks/               # Scheduled tasks
├── app.module.ts        # Root module
└── main.ts              # Bootstrap, Swagger, CORS, validation pipe
```

## Tài liệu liên quan

- `docs/ai/keycloak-auth.md`: luồng xác thực Keycloak/JWKS.
- `docs/ai/storage.md`: storage clients, node APIs, trash, migration liên quan storage.
- `docs/ai/node-share.md`: SpiceDB authorization và node sharing.
- `docs/ai/external-nodes.md`: external MinIO sync, webhook, API và checklist triển khai.

Khi thay đổi kiến trúc, module, API, database schema, permission, testing, deployment hoặc thuật ngữ nghiệp vụ, cập nhật tài liệu tương ứng trong `docs/ai`.
