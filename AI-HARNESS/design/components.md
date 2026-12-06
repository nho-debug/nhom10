# Components Specification — Chuẩn Component UI

## 1. Storefront Components
- **Header & Search Bar**:
  - Logo `NAMTHANH LAPTOP STORE` bên trái; thanh tìm kiếm ở giữa có placeholder gợi ý dòng máy; bên phải gồm nút Yêu thích (badge số lượng), Giỏ hàng (badge số lượng) và Tài khoản/Đăng nhập.
  - Thanh danh mục nhanh bên dưới: `Tất cả sản phẩm`, `Laptop Gaming`, `Văn Phòng / Học Sinh`, `Đồ Họa - Kỹ Thuật`, `MacBook / Apple`, `Tra cứu Bảo Hành`.
- **Brand Filter & Sort Bar**:
  - Các nút pill chọn nhanh thương hiệu (`Tất cả`, `Asus`, `Lenovo`, `Dell`, `MSI`, `Apple`, `HP`) kết hợp dropdown sắp xếp (`Nổi bật nhất`, `Giá tăng dần`, `Giá giảm dần`).
- **ProductCard**:
  - Ảnh tỷ lệ cố định (`aspect-[4/3]`, `object-contain`), badge phân loại góc trái, nút yêu thích góc phải.
  - Hiển thị tên hãng, tên laptop, chip/RAM tóm tắt, giá gốc gạch ngang, giá ưu đãi màu đỏ và nút thêm nhanh vào giỏ.
- **ProductDetail & VariantSelector**:
  - Album ảnh + thumbnail chuyển ảnh, badge thời hạn bảo hành (ví dụ `+ Bảo hành 24T`).
  - Bộ chọn phiên bản cấu hình (RAM/SSD/màu): đổi option phải cập nhật ngay giá bán và tồn kho.
  - Bộ điều chỉnh số lượng (`-`, input số nguyên dương, `+` giới hạn theo tồn kho) và 2 nút CTA: `Thêm vào giỏ hàng` + `Mua ngay`.
- **CartDrawer & Checkout / VietQRBox**:
  - Danh sách item trong giỏ (tăng/giảm số lượng, xóa), ô nhập mã giảm giá + nút `Áp dụng`, hiển thị rõ `Tạm tính`, `Giảm giá Voucher`, `Tổng tiền`.
  - Khi chọn thanh toán VietQR: hiển thị ảnh mã QR động, số tiền chính xác, nội dung chuyển khoản gắn mã đơn và trạng thái chờ/xác nhận thanh toán.

## 2. Admin Dashboard Components
- **AdminTopbar & Tab Navigation**:
  - Thanh điều hướng quản trị chuyển nhanh giữa các tab: `Quản lý Sản Phẩm`, `Quản lý Đơn Hàng`, `Danh Mục Hãng`, `Mã Giảm Giá`, `Quản lý Bảo Hành`, `Thống Kê`.
- **DataTable**:
  - Cột tiêu đề viết hoa chữ nhỏ (`STT`, `SẢN PHẨM`, `THƯƠNG HIỆU`, `CẤU HÌNH`, `GIÁ BÁN`, `TỒN KHO`, `TRẠNG THÁI`, `THAO TÁC`), có trạng thái trống và xác nhận trước khi xóa/ngừng kinh doanh.
- **Form Modal (Thêm/Sửa Laptop, Biến thể, Khuyến mãi, Bảo hành)**:
  - Validate trực tiếp từng trường, hiển thị thông báo lỗi ngay dưới input khi nhập sai, khóa nút submit khi đang gửi request (`isSubmitting`).
