# AGENTS.md — NamThanh Laptop E-Commerce

## 1. Tổng quan dự án
Website bán laptop và quản lý bảo hành cho **Cửa hàng NamThanh** (2 phân hệ: **Storefront / Khách hàng** và **Admin Panel / Quản trị viên**).
- **Frontend (`frontend/`)**: React.js, TailwindCSS, Axios.
- **Backend (`backend/`)**: Node.js (Express), RESTful API (`/api/v1/...`).
- **Database & Cache (`database/`, `backend/src/config/`)**: MySQL, Redis.
- **Tích hợp**: VietQR (mã QR thanh toán động & đối soát).

## 2. Nguyên tắc bất biến (Hard Invariants)
1. **Không sửa chéo phân hệ ngoài yêu cầu**: Làm việc ở `frontend/` thì bám `frontend-rules.md`; làm việc ở `backend/` thì bám `backend-rules.md` + `database-rules.md` + `api-rules.md`.
2. **Không tin dữ liệu tính toán từ Client**: Giá biến thể cấu hình, giảm giá coupon, tồn kho và tổng tiền đơn hàng phải được Backend kiểm tra và tính lại từ MySQL.
3. **Transaction cho luồng đơn hàng & kho**: Đặt hàng, trừ tồn kho, dùng voucher và hủy đơn hoàn kho bắt buộc chạy trong MySQL Transaction (`BEGIN` / `COMMIT` / `ROLLBACK`).
4. **Không xóa cứng dữ liệu có ràng buộc lịch sử**: Sản phẩm đã có đơn hàng hoặc danh mục đang có sản phẩm chỉ chuyển trạng thái ngừng kinh doanh/ẩn (`status`), không xóa cứng gây lỗi khóa ngoại.
5. **Không commit bí mật**: Tuyệt đối không ghi secret key, mật khẩu DB/Redis, API key VietQR hay `.env` vào code hoặc Git.

## 3. Bản đồ đọc tài liệu theo tác vụ (Load Only What You Need)
- **Mọi tác vụ**: `rules/coding-rules.md`, `rules/architecture-rules.md`, `checklists/before-coding.md`.
- **Làm UI / Storefront / Admin**: `rules/frontend-rules.md`, `design/DESIGN.md`, `design/components.md`, `design/responsive.md`.
- **Làm API / Nghiệp vụ / DB**: `rules/backend-rules.md`, `rules/api-rules.md`, `rules/database-rules.md`.
- **Làm VietQR / Redis**: `rules/payment-cache-rules.md`.
- **Làm Auth / Phân quyền / Form / Upload / Báo cáo**: `rules/security-rules.md`, `rules/testing-rules.md`.
- **Trước khi commit / PR**: `checklists/before-commit.md`, `rules/git-rules.md`.
