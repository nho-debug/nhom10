# Testing Rules

- **Phạm vi kiểm thử bắt buộc**:
  - Mọi tính năng mới hoặc bug fix phải có test case cho cả **luồng hợp lệ (Happy Path)** và **luồng rẽ nhánh / biên / lỗi (Negative & Edge Cases)**.
- **Các nhóm kịch bản trọng yếu của NamThanh Laptop**:
  - Auth: bỏ trống, sai mật khẩu, spam sai mật khẩu, email sai định dạng/trùng email, mật khẩu xác nhận không khớp.
  - Tìm kiếm & lọc: từ khóa đúng/không có kết quả, lọc đa tiêu chí, khoảng giá `min > max`.
  - Giỏ hàng & đặt hàng: thêm/sửa/xóa, vượt tồn kho, giỏ hàng trống, thiếu địa chỉ, áp dụng mã giảm giá hết hạn/hết lượt, trừ & hoàn tồn kho khi hủy đơn.
  - Thanh toán & bảo hành: tạo mã VietQR khớp tiền/mã đơn, đối soát thanh toán, tra cứu Serial/IMEI đúng/sai, ngày hết hạn sớm hơn ngày bắt đầu.
  - Admin & báo cáo: ràng buộc xóa danh mục đang có sản phẩm, giới hạn upload ảnh dung lượng lớn, xuất báo cáo Excel không lỗi tiếng Việt.
