# Backend Rules (Node.js)

- **Phân tầng module**:
  - Mỗi module (`auth`, `categories`, `products`, `cart`, `orders`, `payments`, `coupons`, `warranties`, `statistics`) tuân theo luồng `routes` -> `middlewares` -> `controllers` -> `services` -> `repositories/models`.
- **Quy tắc nghiệp vụ đơn hàng & tồn kho**:
  - Khi tạo đơn: kiểm tra sản phẩm đang kinh doanh, kiểm tra tồn kho thực tế, lấy giá hiện hành tại thời điểm đặt, kiểm tra điều kiện/hạn dùng/lượt dùng của mã giảm giá, tạo `orders` + `order_details`, trừ tồn kho trong cùng một Transaction.
  - Khi cập nhật/hủy đơn: kiểm tra chuyển trạng thái hợp lệ (không chuyển đơn đã hủy/hoàn tất sang trạng thái xử lý tiếp theo); khi hủy đơn hợp lệ thì hoàn tồn kho đúng quy tắc.
- **Bảo hành & Thống kê**:
  - Tra cứu/cập nhật bảo hành kiểm tra tính hợp lệ của mã Serial/IMEI và ràng buộc ngày (`end_date >= start_date`).
  - Thống kê tính trên dữ liệu hợp lệ theo khoảng thời gian (`start_date <= end_date`); khi xuất file Excel phải đảm bảo mã hóa tiếng Việt chuẩn (UTF-8 / Unicode).
