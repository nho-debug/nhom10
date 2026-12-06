# Frontend Rules (React.js)

- **Layout & Route**:
  - Tách biệt `StorefrontLayout` và `AdminLayout`.
  - Mọi route quản trị phải qua guard kiểm tra đăng nhập và quyền `ADMIN`; truy cập trái phép phải điều hướng hoặc báo lỗi `403` rõ ràng.
- **Nghiệp vụ bán laptop**:
  - **Bộ lọc & tìm kiếm**: Hỗ trợ từ khóa và tiêu chí cấu hình (hãng, khoảng giá, CPU, RAM, SSD, VGA, màn hình), đồng bộ query param trên URL.
  - **Biến thể cấu hình**: Đổi phiên bản cấu hình (RAM/SSD/màu...) phải cập nhật giá bán và số lượng tồn kho tương ứng.
  - **Giỏ hàng & đặt hàng**: Không cho đặt mua sản phẩm ngừng kinh doanh hoặc vượt tồn kho; hiển thị rõ tạm tính, giảm giá voucher và tổng tiền.
- **Trạng thái giao diện & Media**:
  - Mọi view/widget gọi API phải xử lý đủ trạng thái `loading`, `empty`, `error`, `success`.
  - Khi gửi form lỗi (ví dụ mật khẩu xác nhận không khớp, thiếu trường bắt buộc), phải hiển thị thông báo lỗi cụ thể, không để form đứng im.
  - Kiểm tra định dạng và dung lượng file ảnh ở client trước khi upload để tránh treo trình duyệt.
