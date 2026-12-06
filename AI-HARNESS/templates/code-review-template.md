# Code Review Checklist

- **Đúng phạm vi & Kiến trúc**: Bám sát `AGENTS.md`, `architecture-rules.md`, phân tách rõ FE/BE.
- **Nghiệp vụ & Dữ liệu**: Validate đầy đủ, tính toán phía server, dùng Transaction cho đơn hàng/tồn kho, giữ toàn vẹn lịch sử.
- **Bảo mật & Hiệu năng**: Có auth/RBAC đúng chỗ, không lộ secret, xử lý upload/cache/truy vấn hợp lý.
- **UI & Kiểm thử**: Hiển thị lỗi rõ ràng, responsive tốt, có test case cho luồng chính và luồng lỗi.
