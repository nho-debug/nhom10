# Typography & Data Formatting — Kiểu chữ & Định dạng dữ liệu

## 1. Hệ thống Font
- **Font chính**: `Inter`, `system-ui`, `-apple-system`, `sans-serif` (hỗ trợ đầy đủ dấu tiếng Việt Unicode).
- **Font mã & số liệu (Monospace / Tabular)**: `tabular-nums` cho giá tiền, số lượng tồn kho, mã đơn hàng (`#DH101`), mã giảm giá (`LAPTOPHAUI`) và mã Serial/IMEI (`SN-ASUS9981`).

## 2. Thang kích thước chữ (Type Scale)
- **Hero / Banner Title**: `28px – 36px` (`text-3xl` / `text-4xl`), `font-bold`, `leading-tight`.
- **Page / Modal Title**: `20px – 24px` (`text-xl` / `text-2xl`), `font-bold`.
- **Product Card Title**: `15px – 16px` (`text-base`), `font-semibold`, giới hạn tối đa 2 dòng (`line-clamp-2`).
- **Body / Spec Text**: `14px` (`text-sm`), `font-normal` hoặc `font-medium` cho nhãn thông số.
- **Badge / Caption / Helper**: `12px` (`text-xs`), `font-medium`.

## 3. Quy chuẩn định dạng hiển thị
- **Tiền tệ VNĐ**: Phân cách hàng nghìn bằng dấu chấm, kèm ký hiệu `₫` (ví dụ: `18.990.000 ₫`).
- **Thông số kỹ thuật tóm tắt**: Hiển thị gọn theo cấu trúc `CPU / RAM / SSD / VGA` (ví dụ: `Ryzen 5 7535HS / 16GB DDR5 / 512GB NVMe / RTX 3050 4GB`).
- **Ngày tháng**: Định dạng Việt Nam `DD/MM/YYYY` (ví dụ: `24/10/2026`).
