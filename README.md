# NVQS V1 Backend

Backend API cho hệ thống NVQS V1, xây dựng bằng NestJS 11 và TypeScript. Ứng dụng cung cấp REST API cho xác thực, phân quyền, quản lý người dùng, vai trò, cấu hình hệ thống, upload file, log người dùng và gửi email nền qua queue.

## Tổng quan

| Thành phần      | Công nghệ                        |
| --------------- | -------------------------------- |
| Framework       | NestJS 11                        |
| Language        | TypeScript                       |
| Database        | PostgreSQL + TypeORM             |
| Queue           | Redis + BullMQ                   |
| Auth            | Keycloak JWT Bearer Token        |
| Validation/i18n | `nestjs-i18n`, `class-validator` |
| API docs        | Swagger tại `/api-docs`          |
| Package manager | pnpm                             |
| Process manager | PM2                              |

## Module chính

- `auth`: đăng nhập, đăng xuất, quên mật khẩu, xác thực OTP, đặt lại mật khẩu.
- `profile`: xem/cập nhật hồ sơ cá nhân và đổi mật khẩu.
- `user`: quản lý người dùng.
- `role`: quản lý vai trò và danh sách quyền.
- `setting`: cấu hình hệ thống và cấu hình email.
- `upload`: upload ảnh/file và phục vụ file tĩnh qua `/uploads`.
- `user-log`: tra cứu log thao tác người dùng.
- `master-category`: nhóm danh mục dùng chung.
- `share`: service chia sẻ logic dùng chung.
- `consumers`: xử lý background jobs, hiện dùng cho email queue.

## Yêu cầu

- Node.js 22 LTS được khuyến nghị.
- pnpm.
- PostgreSQL.
- Redis.
- PM2 khi chạy trên server.

## Cài đặt

```bash
pnpm install
cp .env.ex .env
cp ecosystem.config.js.dist ecosystem.config.js
```

Sau đó cập nhật `.env` theo môi trường đang chạy.

## Biến môi trường

```env
NODE_ENV=development
HOST=localhost
PORT=3000
APP_LANGUAGE=vi
FALLBACK_LANGUAGE=vi
TZ=Asia/Ho_Chi_Minh
REQUEST_BODY_LIMIT=50mb

DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=nvqs_v1

KEYCLOAK_ISSUER=http://keycloak:8080/realms/uhs
KEYCLOAK_JWKS_URI=
KEYCLOAK_AUDIENCE=
KEYCLOAK_CLIENT_ID=
KEYCLOAK_USER_CLAIM=preferred_username
KEYCLOAK_USER_LOOKUP_FIELD=username
KEYCLOAK_JWKS_CACHE_TTL_SECONDS=300

REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_PREFIX=nvqs_v1
```

`TZ` là nguồn timezone duy nhất cho Node.js và PostgreSQL session. Dùng tên timezone IANA, ví dụ `Asia/Ho_Chi_Minh`.
`REQUEST_BODY_LIMIT` cấu hình giới hạn body JSON/urlencoded cho các request lớn như commit dữ liệu import công dân.
Auth guard xác thực access token từ Keycloak bằng JWKS của realm. `KEYCLOAK_ISSUER` là issuer realm, `KEYCLOAK_JWKS_URI` có thể để trống để ứng dụng tự đọc OpenID discovery, `KEYCLOAK_AUDIENCE` và `KEYCLOAK_CLIENT_ID` là tùy chọn để siết token theo audience/client, còn `KEYCLOAK_USER_CLAIM` và `KEYCLOAK_USER_LOOKUP_FIELD` dùng để map token vào user nội bộ.

## Chạy local

```bash
pnpm dev
```

Mặc định ứng dụng chạy tại:

- API: `http://localhost:3000`
- Swagger: `http://localhost:3000/api-docs`
- Static uploads: `http://localhost:3000/uploads/...`

## Build và kiểm tra

```bash
pnpm build
pnpm lint
pnpm test
pnpm test:e2e
pnpm test:cov
```

Theo quy ước dự án, khi kiểm tra sau thay đổi code chỉ cần chạy build nếu không có yêu cầu test cụ thể.

## Chạy bằng PM2

```bash
pnpm build
pm2 start ecosystem.config.js
pm2 save
```

Các lệnh thường dùng:

```bash
pm2 list
pm2 status nvqs_v1_be
pm2 logs nvqs_v1_be
pm2 reload nvqs_v1_be --update-env
pm2 restart nvqs_v1_be
pm2 stop nvqs_v1_be
```

Ứng dụng PM2 chạy từ `dist/main.js`, vì vậy sau khi cập nhật source cần build lại trước khi reload:

```bash
git pull
pnpm install
pnpm build
pm2 reload nvqs_v1_be --update-env
```

## Database

TypeORM tự động đồng bộ schema khi `NODE_ENV=development`. Khi chạy môi trường khác, đặc biệt production, cần đảm bảo schema PostgreSQL đã được chuẩn bị đúng trước khi deploy.

## Cấu trúc thư mục

```text
src/
├── common/           # Base entity/repository, decorators, filters, interceptors, helpers
├── consumers/        # BullMQ consumers
├── i18n/             # Message và validation đa ngôn ngữ
├── mail-templates/   # Handlebars templates cho email
├── modules/          # Feature modules
├── start/            # Startup service/module
├── app.module.ts     # Root module, database, queue, mailer, i18n, static uploads
└── main.ts           # Bootstrap, Swagger, CORS, global validation pipe
```

## CI/CD

Pipeline hiện deploy trên branch `master` và dùng NVM để chọn Node `22.22.2`, sau đó chạy script deploy trên server:

```yaml
nvm use 22.22.2
./script_nvqs_v1_be.sh
```
