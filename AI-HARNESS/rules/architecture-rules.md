# Architecture Rules (Frontend – Backend – MySQL – Redis)

- **Mô hình Client – Server qua RESTful API**:
  - `frontend/` chỉ giao tiếp với `backend/` qua HTTP/JSON (`/api/v1/...`); không kết nối trực tiếp MySQL hoặc Redis từ Frontend.
- **Phân tách 2 phân hệ**:
  - **Khách hàng (Storefront)**: Trang chủ, tìm kiếm/lọc cấu hình, chi tiết sản phẩm & biến thể, giỏ hàng, đặt hàng, thanh toán COD/VietQR, theo dõi đơn hàng, tra cứu bảo hành theo Serial/IMEI.
  - **Quản trị viên (Admin)**: Quản lý danh mục/thương hiệu, quản lý sản phẩm/biến thể cấu hình/tồn kho, duyệt & cập nhật trạng thái đơn hàng, quản lý khuyến mãi/voucher, tiếp nhận & cập nhật bảo hành, thống kê báo cáo.
- **Ranh giới trách nhiệm**:
  - Frontend lo hiển thị, tương tác người dùng, quản lý UI state và gọi API.
  - Backend lo xác thực/phân quyền, validate nghiệp vụ, tính giá/tồn kho, transaction DB, cache Redis, sinh/đối soát VietQR và xuất báo cáo.
