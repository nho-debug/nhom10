# Security Rules

- **Mật khẩu & Xác thực**:
  - Băm mật khẩu bằng `bcrypt` hoặc `argon2`, không bao giờ lưu plain-text hoặc log mật khẩu ra console/file.
  - Kiểm tra trạng thái tài khoản trước khi cấp phiên đăng nhập (từ chối tài khoản bị khóa/vô hiệu hóa).
  - Áp dụng cơ chế giới hạn/chống spam đăng nhập sai liên tiếp (rate limit / khóa tạm thời theo cấu hình).
- **Phân quyền (RBAC) & Quyền sở hữu dữ liệu**:
  - Mọi API quản trị (`categories`, `products`, `orders` quản lý, `coupons`, `warranties` cập nhật, `statistics`) bắt buộc kiểm tra token/session hợp lệ và vai trò `ADMIN`.
  - Khách hàng chỉ được xem/theo dõi đơn hàng và thông tin cá nhân của chính mình.
- **Chống tấn công & Kiểm soát file**:
  - Dùng parameterized query / ORM an toàn để chống SQL Injection; escape/validate input để chống XSS và bật bảo vệ CSRF/CORS phù hợp.
  - Giới hạn kích thước và loại MIME của file upload ở cả Frontend và Backend (ví dụ ảnh tối đa 5MB, chỉ cho phép `jpg`, `jpeg`, `png`, `webp`).
