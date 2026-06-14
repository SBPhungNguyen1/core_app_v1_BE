## Agent skills

- Codex: Khi thực hiện công việc, kết hợp sử dụng các skill trong `.agents/skills` của lúc cần thiết và hợp lý.
- Claude Code: Khi thực hiện công việc, kết hợp sử dụng các skill trong `.agents/skills` lúc cần thiết và hợp lý.

## Quy tắc làm việc

- Trước khi thực hiện yêu cầu, đọc CodeGraph để nắm cấu trúc, symbol và quan hệ trong source.
- Tìm code thì dùng semble.
- Sau khi thực hiện xong, chạy `codegraph index` để re-index toàn bộ (KHÔNG dùng `codegraph sync` — sync không re-parse file đã sửa đúng cách):
- Khi cần kiểm tra kết quả, kiểm tra bằng lệnh build là đủ, không cần start dev server.
- Khi có thay đổi liên quan đến kiến trúc, module, API, database schema, permission, testing, deployment, known issues hoặc thuật ngữ nghiệp vụ, phải cập nhật tài liệu tương ứng trong `docs/ai`.
- Luôn luôn nắm rõ và tuân thủ các quy tắc trong dự án trước khi chỉnh sửa code hoặc tài liệu.

## Agentmemory — Quy tắc chuẩn

### TRƯỚC mỗi task
Gọi `memory_smart_search` với keywords cụ thể liên quan đến task (feature name, file, module):
```
memory_smart_search(query: "kanban task-comments uhs_core_app_v1_be", limit: 5)
```
Không dùng `memory_recall` với query chung chung — nó dùng semantic search, dễ miss.

### SAU mỗi task
Gọi `memory_save` ngay sau khi hoàn thành, theo cấu trúc sau:
```
memory_save(
  type: "fact",           // fact | pattern | architecture | bug | workflow
  content: "<Mô tả task đã làm, quyết định kỹ thuật, kết quả, lưu ý>",
  concepts: [
    "uhs_core_app_v1_be",             // LUÔN có tag project
    "<feature-name>",     // tên feature chính
    "<module>",           // module liên quan
    "<keyword-phụ>"       // thêm keyword giúp tìm kiếm
  ],
  files: [
    "F:\\nodejs_codes\\uhs_core_app_v1\\uhs_core_app_v1_be\\...",   // full path 
  ]
)
```

### Quy tắc đặt concepts (quan trọng nhất)
- **Luôn có** `"uhs_core_app_v1_be"` để phân biệt với project khác
- **Tên feature** bằng tiếng Anh, dùng kebab-case: `"task-comments"`, `"kanban-board"`
- **Module backend/frontend**: `"task"`, `"project"`, `"auth"`, `"kanban"`, `"board"`
- **Loại thay đổi**: `"api-endpoint"`, `"database-schema"`, `"ui-component"`, `"bug-fix"`
- Tối thiểu 4 concepts, tối đa 8

### Loại memory (type) khi nào dùng gì
| type | Khi nào |
|---|---|
| `fact` | Task hoàn thành, feature mới, thay đổi schema |
| `pattern` | Cách làm lặp đi lặp lại trong project |
| `architecture` | Quyết định kiến trúc lớn |
| `bug` | Bug đã fix, nguyên nhân, cách giải quyết |
| `workflow` | Quy trình, quy tắc làm việc |

## Quy tắc Code Search

Use `semble search` to find code by describing what it does or naming a symbol/identifier, instead of grep.

Examples:

```bash
semble search "authentication flow" .
semble search "save_pretrained" .
semble search "database connection config" . --content all --top-k 10
```

## Ghi chú nghiệp vụ Node Share

- API danh sách user được share với một node phải kiểm tra quyền bằng SpiceDB `share`.
- Dữ liệu hiển thị lấy từ projection `node_shares`, nhưng không dùng projection này để quyết định quyền truy cập.
- API này chỉ trả về user được share trực tiếp với node, không mở rộng quyền kế thừa từ folder cha.
