# Database Rules (MySQL)

- **Kiểu dữ liệu & Ràng buộc**:
  - Giá tiền và mức giảm dùng kiểu số chính xác (`DECIMAL` hoặc số nguyên VNĐ thống nhất), không dùng `FLOAT` gây sai số làm tròn tiền tệ.
  - Khóa ngoại (`FOREIGN KEY`) phải đồng nhất kiểu dữ liệu và unsigned/signed với cột khóa chính tham chiếu (ví dụ `product_id` giữa `products` và `product_variants` phải cùng kiểu).
  - Các trường thời gian tạo/cập nhật dùng tên nhất quán (`created_at`, `updated_at`).
- **Toàn vẹn dữ liệu & Lịch sử**:
  - Lưu đơn giá tại thời điểm đặt trong bảng chi tiết đơn hàng (`order_details.price`) để không đổi khi giá sản phẩm thay đổi sau này.
  - Không xóa cứng sản phẩm đã có trong đơn hàng hoặc danh mục đang có sản phẩm; dùng trạng thái kích hoạt/ngừng kinh doanh (`status`).
  - Mọi thay đổi schema phải có file migration/SQL cập nhật kèm theo.
