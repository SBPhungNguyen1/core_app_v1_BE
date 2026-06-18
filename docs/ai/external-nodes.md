# External nodes

External nodes là tính năng đồng bộ metadata file từ một MinIO bên ngoài vào
database backend. Backend không copy object vào MinIO nội bộ; backend chỉ lưu
bản chiếu metadata trong bảng `external_apps` và `external_nodes`, sau đó stream
object trực tiếp từ MinIO ngoài khi người dùng download.

## Mục tiêu triển khai

Luồng cần hiểu theo thứ tự:

1. Hệ thống bên ngoài upload object vào bucket MinIO ngoài.
2. Object phải có tag `app_id` và `user_id`.
3. Backend đọc bucket whitelist từ env `EXTERNAL_MINIO_APPS_JSON`.
4. Sync job scan hoặc nhận webhook để upsert metadata vào database và cập nhật
   cache visibility `external_user_apps`.
5. Client gọi API `/external-nodes` để liệt kê app, thư mục, file.
6. Khi download, backend kiểm tra quyền theo `user_id`, rồi stream object từ
   MinIO ngoài.

External nodes là read-only. Không có API upload, rename, move, copy, delete,
share cho external nodes.

## 1. Cấu hình env

Các biến bắt buộc:

- `EXTERNAL_MINIO_ENDPOINT`
- `EXTERNAL_MINIO_ACCESS_KEY`
- `EXTERNAL_MINIO_SECRET_KEY`
- `EXTERNAL_MINIO_APPS_JSON`
- `EXTERNAL_MINIO_WEBHOOK_SECRET`

Các biến tùy chọn:

- `EXTERNAL_MINIO_PORT`
- `EXTERNAL_MINIO_USE_SSL`
- `EXTERNAL_MINIO_REGION`

Ví dụ:

```env
EXTERNAL_MINIO_ENDPOINT=https://minio.systems.vn
EXTERNAL_MINIO_PORT=
EXTERNAL_MINIO_USE_SSL=false
EXTERNAL_MINIO_REGION=us-east-1
EXTERNAL_MINIO_ACCESS_KEY=
EXTERNAL_MINIO_SECRET_KEY=
EXTERNAL_MINIO_APPS_JSON=[{"bucket":"bucket-a","name":"App A"}]
EXTERNAL_MINIO_WEBHOOK_SECRET=some_random_secret_for_webhook_validation
```

`EXTERNAL_MINIO_APPS_JSON` là danh sách bucket được phép sync. Mỗi bucket được
xem như một app. Tên app lấy từ config này, còn app id lấy từ tag `app_id` trên
object.

## 2. Chuẩn bị dữ liệu trên MinIO ngoài

Object cần được upload vào bucket nằm trong whitelist
`EXTERNAL_MINIO_APPS_JSON`.

Mỗi file object phải có đủ tag:

- `app_id`: UUID của external app.
- `user_id`: UUID của user trong hệ thống backend.

Ví dụ object:

```text
bucket-a/reports/2026/report.pdf
```

Tags:

```text
app_id=11111111-1111-4111-8111-111111111111
user_id=22222222-2222-4222-8222-222222222222
```

Lưu ý:

- `app_id` và `user_id` phải là UUID hợp lệ.
- `user_id` phải tồn tại và đang active trong backend.
- Một bucket chỉ được gắn với một `app_id`. Nếu cùng bucket có object mang
  `app_id` khác, object đó bị skip.
- Object key kết thúc bằng `/` được xem là folder placeholder và bị skip.

## 3. Database và schema

Các bảng chính:

- `external_apps`: lưu app ngoài theo `app_id`, `name`, `bucket_name`, `status`.
- `external_nodes`: lưu cây thư mục/file ảo theo `bucket_name`, `object_key`,
  `user_id`, `parent_id`, `path`, `type`, `status`.
- `external_user_apps`: cache quan hệ user-app để API list app không phải join
  trực tiếp vào bảng lớn `external_nodes`.

File object dạng `a/b/file.txt` sẽ tạo cây ảo:

```text
a/             -> folder
a/b/           -> folder
a/b/file.txt   -> file
```

Folder ảo không cần tồn tại thật trên MinIO. Backend tạo folder từ prefix của
object key.

`external_user_apps` không phải source of truth. Source of truth vẫn là
`external_nodes`; sync service aggregate lại các active file trong
`external_nodes` để cập nhật `external_user_apps.active_file_count`. Folder ảo
không được tính vào `active_file_count`. App visible với user khi membership có
`status = active` và `active_file_count > 0`.

External node tables/columns được tạo bằng schema sync từ `AppModule`. Không tạo
migration chỉ để tạo bảng/cột external node. Chỉ thêm migration khi cần phần
schema sync không tạo đúng, ví dụ GiST index cho `external_nodes.path`.
Production migrations hiện có thêm partial index
`idx_external_nodes_active_file_bucket_user_app` để tối ưu bước aggregate
`external_user_apps`.

## 4. Chạy sync thủ công bằng script

Script nằm ở:

```text
src/modules/external-node/sync-external-nodes.ts
```

Chạy full sync:

```bash
pnpm build
pnpm external-nodes:sync
```

Chạy sync cho một user:

```bash
pnpm external-nodes:sync -- --user-id=<uuid>
```

Kết quả script trả JSON:

```json
{"scanned":10,"synced":8,"skipped":1,"inactivated":1}
```

Script bootstrap `AppModule` để dùng lại đầy đủ cấu hình database, MinIO và
repository. Vì `AppModule` cũng khởi tạo các provider dài hạn như i18n watcher,
schedule và BullMQ queue/consumer, entrypoint CLI phải đóng Nest context rồi gọi
`process.exit(0)` sau khi in kết quả. Nếu cleanup của provider bên thứ ba giữ
event loop quá lâu, script dùng timeout ngắn cho `app.close()` để không bị treo
sau khi sync đã hoàn tất.

Ý nghĩa:

- `scanned`: số object đã duyệt.
- `synced`: số object đã upsert thành công vào database.
- `skipped`: số object bị bỏ qua do thiếu tag, sai UUID, user không tồn tại,
  folder placeholder, bucket/app conflict, hoặc không thuộc user đang sync.
- `inactivated`: số node cũ được đánh dấu inactive vì không còn thấy trong lần
  sync hiện tại.

Sau khi cấu hình lần đầu, nên chạy full sync một lần để tạo dữ liệu nền.

## 5. Sync tự động bằng queue và webhook

Queue dùng BullMQ:

```text
queue name: external_node_sync
jobs: sync_all, sync_user, sync_event
```

Webhook endpoint:

```http
POST /external-nodes/webhook/sync
Authorization: Bearer <EXTERNAL_MINIO_WEBHOOK_SECRET>
Content-Type: application/json
```

Endpoint này là public route nhưng bắt buộc có bearer secret. Controller parse
MinIO notification payload và enqueue một `sync_event` job cho mỗi record.

Các event được hỗ trợ:

- `s3:ObjectCreated:*`: đọc tag/stat object từ MinIO ngoài rồi upsert tree.
- `s3:ObjectCreated:PutTagging`: cũng được xử lý như upsert, dùng khi object
  được upload trước rồi mới gắn tag sau.
- `s3:ObjectRemoved:*`: đánh dấu file exact `object_key` là inactive và prune
  các folder ảo rỗng.

Với event tạo/cập nhật tag, backend đọc tag hiện tại trên object. Nếu tag
`user_id`/`app_id` thay đổi sang user/app khác, metadata active cũ của cùng
`bucket/object_key` sẽ bị đánh dấu inactive, folder rỗng sẽ được prune và cache
visibility của user cũ được refresh. Nếu tag hiện tại thiếu hoặc không hợp lệ,
metadata active hiện có của object đó cũng bị inactive để tránh user cũ tiếp tục
nhìn thấy file không còn đủ điều kiện visibility.

Sau mỗi lần sync bucket thành công hoặc webhook thay đổi file, backend refresh
`external_user_apps` cho bucket/user liên quan. Nếu scan MinIO lỗi, backend không
refresh cache visibility để tránh ẩn nhầm app khi dữ liệu nguồn chưa được đọc
đầy đủ.

Các bước upsert object metadata và refresh `external_user_apps` chạy trong
transaction. Membership cache được ghi bằng database upsert theo unique key
`(user_id, app_id)` để tránh duplicate khi nhiều webhook/worker xử lý đồng thời.

Payload ví dụ đang được lưu tại:

- `docs/examples/minio_event_response.txt`
- `docs/examples/minio_event_res_put_tag.txt`
- `docs/examples/minio_event_res_delete.txt`

Startup của app không chạy full sync ngay lập tức. Muốn có dữ liệu ban đầu thì
chạy script thủ công hoặc cấu hình webhook từ MinIO ngoài.

Ngoài webhook realtime, backend có cron `external_node_sync` chạy hằng ngày lúc
01:00 theo timezone của process (`TZ` trong env). Cron chỉ enqueue khi
`ENABLE_CRON=true`; khi deploy nhiều instance, chỉ bật biến này trên một
instance/process chạy cron. Cron enqueue job `sync_all` vào queue
`external_node_sync` để scan lại toàn bộ bucket whitelist, đối soát metadata và
tự đánh dấu inactive những node không còn hợp lệ trên MinIO ngoài. Job scan vẫn
được xử lý bởi BullMQ consumer như các job sync khác.

## 6. Sync khi tạo user từ Keycloak

Khi `UserService.syncFromKeycloak` tạo user mới, backend enqueue job
`sync_user` với `userId` tương ứng.

Mục đích: nếu object trên MinIO ngoài đã tồn tại trước khi user được tạo trong
backend, lần sync user này sẽ kéo metadata của riêng user đó về sau khi user có
record active.

## 7. API cho client

Tất cả API đọc external nodes đều kiểm tra theo current user. User chỉ nhìn thấy
node active có `user_id` bằng `user.id`.

### List apps

```http
GET /external-nodes/apps
Authorization: Bearer <access_token>
```

Trả về các external app có ít nhất một active file thuộc current user. API này
query qua `external_user_apps`, không join trực tiếp vào `external_nodes`.

### List nodes

```http
GET /external-nodes?page=1&limit=20
Authorization: Bearer <access_token>
```

Không truyền `parent_id` thì trả root nodes. Truyền `parent_id` thì trả children
trực tiếp của folder đó.

Query hỗ trợ:

- `parent_id`: UUID folder cha.
- `app_id`: UUID external app.
- `name`: tìm theo tên node.
- `type`: `folder` hoặc `file`.
- Các field phân trang/sort từ `BaseListDto`.

Sort field an toàn:

- `name`
- `type`
- `depth`
- `size`
- `source_last_modified_at`
- `last_synced_at`
- `created_at`
- `updated_at`

Nếu sort field không hợp lệ, backend fallback về `created_at`.

### Detail node

```http
GET /external-nodes/:id/detail
Authorization: Bearer <access_token>
```

Trả metadata của một active node thuộc current user.

### Download file

```http
GET /external-nodes/:id/download
Authorization: Bearer <access_token>
```

Backend kiểm tra:

1. Node tồn tại.
2. Node thuộc current user.
3. Node đang active.
4. Node có `type = file`.

Sau đó backend gọi MinIO ngoài bằng `bucket_name` và `object_key`, trả
`StreamableFile` với:

- `Content-Type`: lấy từ metadata object, fallback `application/octet-stream`.
- `Content-Disposition`: có ASCII `filename` fallback và UTF-8 `filename*`.

## 8. Luồng xử lý trong code

Các file chính:

- `src/modules/external-node/external-node.controller.ts`: API list, detail,
  download, webhook.
- `src/modules/external-node/external-node.service.ts`: query dữ liệu active
  theo current user và stream download.
- `src/modules/external-node/external-node-sync.service.ts`: full sync,
  targeted user sync, webhook event sync, tạo folder ảo, mark stale inactive,
  refresh `external_user_apps`.
- `src/modules/external-node/external-node-queue.service.ts`: enqueue jobs.
- `src/modules/external-node/external-node-schedule.service.ts`: cron 01:00
  hằng ngày enqueue full sync job.
- `src/modules/external-node/external-node-sync.consumer.ts`: consume BullMQ
  jobs và gọi sync service.
- `src/modules/external-node/external-minio.service.ts`: wrapper MinIO client,
  đọc config, list object, get tags, stat, stream object.
- `src/modules/external-node/sync-external-nodes.ts`: script CLI.
- `src/common/entities/external-app.entity.ts`: entity external app.
- `src/common/entities/external-node.entity.ts`: entity external node.
- `src/common/entities/external-user-app.entity.ts`: cache visibility user-app.

## 9. Checklist triển khai

1. Chuẩn bị bucket trên MinIO ngoài.
2. Cấp access key/secret key có quyền list bucket, get object, stat object,
   get object tagging.
3. Cấu hình env `EXTERNAL_MINIO_*` trong backend.
4. Thêm bucket vào `EXTERNAL_MINIO_APPS_JSON`.
5. Đảm bảo object được gắn tag `app_id` và `user_id`.
6. Đảm bảo user tương ứng đã tồn tại và active trong backend.
7. Chạy `pnpm external-nodes:sync` để kéo metadata lần đầu.
8. Gọi `GET /external-nodes/apps` để kiểm tra app hiển thị.
9. Gọi `GET /external-nodes` để kiểm tra cây thư mục/file.
10. Gọi `GET /external-nodes/:id/download` để kiểm tra stream file.
11. Cấu hình MinIO bucket notification trỏ về
    `POST /external-nodes/webhook/sync`.
12. Test upload, tagging, delete object trên MinIO ngoài để kiểm tra webhook
    `sync_event`.
13. Kiểm tra queue/worker lúc 01:00 hằng ngày để xác nhận cron
    `external_node_sync` enqueue và xử lý job `sync_all`.

## 10. Các lỗi thường gặp

Không thấy app/file sau sync:

- Bucket chưa nằm trong `EXTERNAL_MINIO_APPS_JSON`.
- Object thiếu tag `app_id` hoặc `user_id`.
- Tag không phải UUID hợp lệ.
- `user_id` chưa tồn tại hoặc user không active trong backend.
- Bucket đã được map với một `app_id` khác.
- Object là folder placeholder kết thúc bằng `/`.

Download lỗi:

- Node không thuộc current user.
- Node inactive.
- Node là folder, không phải file.
- Object đã bị xóa khỏi MinIO ngoài nhưng webhook delete chưa chạy hoặc metadata
  chưa được inactive.
- Access key không có quyền `getObject`.

Webhook không enqueue:

- Thiếu header `Authorization: Bearer <secret>`.
- Secret không khớp `EXTERNAL_MINIO_WEBHOOK_SECRET`.
- Payload không có `EventName`/`Key` hoặc `Records`.
- Event không thuộc nhóm `s3:ObjectCreated:*` hoặc `s3:ObjectRemoved:*`.

## 11. Kiểm tra nhanh sau triển khai

Chạy build:

```bash
pnpm build
```

Chạy sync:

```bash
pnpm external-nodes:sync
```

Kiểm tra API:

```bash
curl -H "Authorization: Bearer <access_token>" \
  "http://localhost:3000/external-nodes/apps"

curl -H "Authorization: Bearer <access_token>" \
  "http://localhost:3000/external-nodes?page=1&limit=20"
```
