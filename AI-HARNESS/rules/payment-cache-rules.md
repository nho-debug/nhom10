# Payment (VietQR) & Cache (Redis) Rules

- **VietQR**:
  - Sinh mã QR động khớp chính xác số tiền thanh toán và nội dung chuyển khoản gắn với mã đơn hàng.
  - Phân biệt rõ trạng thái thanh toán (`UNPAID` / `PAID` hoặc `PENDING` / `COMPLETED`).
  - Việc tạo mã QR không đồng nghĩa đã thanh toán; chỉ cập nhật `PAID` khi có xác nhận đối soát hợp lệ và kiểm tra chống xác nhận trùng (`idempotency` theo mã giao dịch/đơn hàng).
- **Redis Cache**:
  - Cache các dữ liệu đọc nhiều, ít biến động: danh mục, thương hiệu, cấu hình lọc, danh sách sản phẩm nổi bật.
  - Đặt TTL hợp lý cho từng loại key và **xóa/invalidate cache ngay** khi Admin thêm, sửa, xóa hoặc đổi trạng thái danh mục/sản phẩm/khuyến mãi.
  - Không để cache che giấu lỗi DB; nếu Redis lỗi kết nối, fallback an toàn sang truy vấn DB có kiểm soát.
