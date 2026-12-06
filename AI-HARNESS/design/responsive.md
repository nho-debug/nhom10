# Responsive & Performance Guidelines

## 1. Breakpoints chuẩn (TailwindCSS)
- **Mobile (`< 640px`, default)**:
  - Lưới sản phẩm 1–2 cột; bộ lọc đa tiêu chí thu gọn thành nút mở Drawer/Modal; bảng Admin cho phép cuộn ngang (`overflow-x-auto`).
- **Tablet (`md: 768px` – `lg: 1024px`)**:
  - Lưới sản phẩm 2–3 cột; trang chi tiết sản phẩm xếp dọc hoặc chia 2 cột cân đối.
- **Desktop (`xl: >= 1280px`)**:
  - Container tối đa `max-w-7xl mx-auto px-4`; lưới sản phẩm 4 cột; trang tìm kiếm chia sidebar bộ lọc bên trái (`260px–280px`) và danh sách kết quả bên phải.

## 2. Quy tắc Hiệu năng & Hình ảnh
- Ảnh sản phẩm sử dụng `loading="lazy"`, đặt kích thước/tỷ lệ khung trước để tránh nhảy bố cục (CLS).
- Kiểm tra dung lượng ảnh tải lên ở giao diện Admin (tối đa `5MB`, định dạng `JPG/PNG/WEBP`) và hiển thị cảnh báo ngay nếu vượt giới hạn.
- Mục tiêu thời gian phản hồi giao diện chính nhanh, mượt mà trên cả máy tính, máy tính bảng và điện thoại.
