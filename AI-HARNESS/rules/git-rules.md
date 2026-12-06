# Git Rules (Làm việc nhóm)

- **Quy ước nhánh**:
  - Nhánh chính: `main` (ổn định), `develop` (tích hợp).
  - Nhánh phát triển: `feat/<fe|be>-<ten-tinh-nang>`, `fix/<fe|be>-<ten-loi>`, `docs/<noi-dung>`.
- **Commit Message**:
  - Dùng định dạng `<type>(<scope>): <mô tả ngắn gọn>` (ví dụ: `feat(be-orders): add transaction for order creation and stock deduction`, `fix(fe-auth): show validation error when password mismatch`).
- **Vệ sinh repository**:
  - Không commit `.env`, `node_modules/`, file build tạm hoặc dữ liệu nhạy cảm.
  - Mỗi PR cần mô tả rõ thay đổi, cách kiểm thử và đính kèm checklist/review tương ứng.
