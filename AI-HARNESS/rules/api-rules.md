# API Rules (RESTful JSON)

- **Đường dẫn & Method**:
  - Tiền tố chuẩn: `/api/v1/<resource>` (số nhiều, chữ thường, dùng dấu gạch ngang nếu nhiều từ, ví dụ `/api/v1/products`, `/api/v1/orders`, `/api/v1/warranties`).
  - Dùng đúng HTTP method: `GET` (đọc/tìm kiếm), `POST` (tạo mới), `PUT`/`PATCH` (cập nhật), `DELETE` (xóa khi được phép).
- **Cấu trúc phản hồi chuẩn**:
  - Thành công: `{ "success": true, "message": "...", "data": ..., "meta": ... }`.
  - Lỗi: `{ "success": false, "message": "...", "errors": [...] }` kèm mã HTTP phù hợp (`400`, `401`, `403`, `404`, `409`, `422`, `500`).
- **Phân trang, Lọc & Tìm kiếm**:
  - Hỗ trợ `page`, `limit`, `sort` và các tham số lọc (`keyword`, `categoryId`, `brand`, `minPrice`, `maxPrice`, `cpu`, `ram`, `ssd`, `vga`, `screen`).
  - Validate `minPrice <= maxPrice` và `page >= 1`, `limit > 0`.
