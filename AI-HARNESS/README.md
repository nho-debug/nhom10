# AI-HARNESS — Hướng dẫn sử dụng cho nhóm NamThanh Laptop

## Mục đích
`AI-HARNESS/` giữ cho AI coding agent và các thành viên trong nhóm làm việc thống nhất về kiến trúc Frontend/Backend, chuẩn API, cấu trúc bảng MySQL, luồng thanh toán/bảo hành và quy trình kiểm thử.

## Cấu trúc thư mục
- `AGENTS.md`: Điểm vào ngắn gọn cho AI agent, liệt kê nguyên tắc bất biến và cách chọn file rule.
- `rules/`: Quy tắc kỹ thuật theo từng mảng (coding, kiến trúc, frontend, backend, database, API, VietQR & Redis, bảo mật, kiểm thử, Git).
- `design/`: Quy chuẩn giao diện, màu sắc, chữ/giá tiền/thông số laptop, component và responsive.
- `templates/`: Mẫu mô tả tính năng (`feature`), báo lỗi (`bug-fix`) và review code (`code-review`).
- `checklists/`: Cổng kiểm tra ở 3 mốc `before-coding`, `before-commit`, `before-release`.

## Cách dùng nhanh
1. Trước khi làm tính năng mới: điền `templates/feature-template.md` và rà `checklists/before-coding.md`.
2. Khi gặp bug: ghi lại theo `templates/bug-fix-template.md` và bổ sung test case vào `rules/testing-rules.md`.
3. Trước khi đẩy code lên branch: chạy đủ mục trong `checklists/before-commit.md` và tuân thủ `rules/git-rules.md`.
