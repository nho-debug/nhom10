# Coding Rules (Frontend & Backend)

- **Ngôn ngữ & Đặt tên**:
  - Code, biến, hàm, tên file và route API dùng tiếng Anh thống nhất (`camelCase` cho biến/hàm, `PascalCase` cho Component/Class, `kebab-case` hoặc `snake_case` nhất quán theo từng tầng).
  - Thông báo hiển thị cho người dùng cuối và tài liệu/comment nghiệp vụ dùng tiếng Việt rõ ràng.
- **Chia nhỏ & Trách nhiệm rõ ràng**:
  - Mỗi hàm/component chỉ làm một nhiệm vụ chính; tách logic phức tạp ra helper/service thay vì nhồi vào JSX hoặc route/controller.
- **Validation & Xử lý lỗi**:
  - Kiểm tra dữ liệu đầu vào ngay từ đầu (null/undefined, kiểu dữ liệu, khoảng giá trị, độ dài chuỗi, định dạng email/SĐT/Serial).
  - Không nuốt lỗi (`catch {}` rỗng); mọi lỗi phải được log có ngữ cảnh và trả thông điệp rõ ràng.
