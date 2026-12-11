# NamThanh Laptop — Website bán laptop & quản lý bảo hành

Dự án gồm Storefront và Admin, sử dụng React/Vite, Node.js/Express, MySQL, Redis và VietQR.

## Yêu cầu

- Node.js và npm
- XAMPP để chạy MySQL (hoặc Docker Desktop nếu muốn chạy cả MySQL bằng Docker)
- Docker Desktop để chạy Redis bằng container

> Docker Desktop là ứng dụng cung cấp Docker Engine. Extension Docker trong VS Code chỉ hỗ trợ quản lý container, không thay thế Docker Desktop.

## Cách 1: XAMPP chạy MySQL, Docker chạy Redis

### 1. Khởi động MySQL và tạo database

1. Mở XAMPP Control Panel, bấm **Start** ở dòng **MySQL**.
2. Mở `http://localhost/phpmyadmin`.
3. Chọn tab **Import**, chọn `database/schema.sql`, rồi bấm **Import/Go**. Script sẽ tạo database `namthanh_laptop` và các bảng.
4. Chọn database `namthanh_laptop`, mở tab **Import**, chọn `database/seed.sql`, rồi bấm **Import/Go** để nạp dữ liệu mẫu.

Nếu dùng MySQL mặc định của XAMPP, cấu hình `backend/.env` như sau (điều chỉnh nếu bạn đã đặt mật khẩu riêng):

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=namthanh_laptop
```

Nếu cổng `3306` đang bị chiếm, dừng MySQL/Docker MySQL khác trước khi bấm **Start** trong XAMPP.

### 2. Cài và khởi động Redis bằng Docker Desktop

1. Cài và mở Docker Desktop, chờ Docker báo đang chạy.
2. Mở PowerShell tại thư mục dự án và tạo container Redis:

```powershell
docker run -d --name namthanh-redis --restart unless-stopped -p 6379:6379 -v namthanh-redis-data:/data redis:7-alpine redis-server --appendonly yes
```

Nếu container `namthanh-redis` đã được tạo trước đó, chỉ cần bật lại:

```powershell
docker start namthanh-redis
```

Kiểm tra Redis:

```powershell
docker exec namthanh-redis redis-cli ping
```

Kết quả đúng là `PONG`. Trong `backend/.env`, đặt:

```env
REDIS_URL=redis://localhost:6379
```

### 3. Cài dependencies và chạy ứng dụng

Mở hai cửa sổ PowerShell tại thư mục dự án.

Terminal 1 — Backend:

```powershell
cd backend
npm install
npm run dev
```

Terminal 2 — Frontend:

```powershell
cd frontend
npm install
npm run dev
```

Mở địa chỉ Vite hiện trong terminal, thường là `http://localhost:5173`. Backend mặc định chạy ở `http://localhost:5000`; có thể kiểm tra tại `http://localhost:5000/api/v1/health`.

## Cách 2: Chạy cả MySQL và Redis bằng Docker Compose

Nếu không dùng MySQL của XAMPP, mở Docker Desktop rồi chạy tại thư mục dự án:

```powershell
docker compose up -d
```

Compose sẽ chạy MySQL và Redis, đồng thời tự nạp `database/schema.sql` và `database/seed.sql` khi khởi tạo volume MySQL lần đầu. Cấu hình DB trong `backend/.env` theo `backend/.env.example`:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=namthanh_user
DB_PASSWORD=namthanh_password
DB_NAME=namthanh_laptop
REDIS_URL=redis://localhost:6379
```

Không chạy đồng thời MySQL của XAMPP và MySQL trong Compose trên cùng cổng `3306`. Nếu cần dừng các container Compose:

```powershell
docker compose down
```

Lệnh trên giữ dữ liệu trong Docker volumes. Không thêm `-v` nếu muốn giữ database và dữ liệu Redis.

## Đăng nhập Admin mẫu

Sau khi đã nạp `database/seed.sql`, dùng tài khoản phát triển sau để vào Admin:

- Email: `admin@namthanh.vn`
- Mật khẩu: `Password@123`

Đây là thông tin đăng nhập mẫu cho môi trường local/dev. Hãy đổi mật khẩu trước khi triển khai hoặc dùng trong môi trường thật.

## Đăng nhập khách hàng mẫu

Sau khi đã nạp `database/seed.sql`, dùng tài khoản sau để kiểm thử luồng khách hàng:

- Email: `test.customer@namthanh.vn`
- Mật khẩu: `Customer@123`

Tài khoản này có vai trò `CUSTOMER` và chỉ dùng cho môi trường local/dev.

## Cấu hình môi trường

- Sao chép `backend/.env.example` thành `backend/.env`, rồi chỉnh cấu hình MySQL/Redis theo cách chạy đã chọn.
- Sao chép `frontend/.env.example` thành `frontend/.env` nếu cần đổi URL API; mặc định dùng `http://localhost:5000/api/v1`.
- Không commit file `.env` hoặc thông tin bí mật lên Git.

## Cấu trúc thư mục

- `frontend/`: Giao diện React/Vite.
- `backend/`: REST API Express, nghiệp vụ, MySQL và Redis.
- `database/schema.sql`: Khởi tạo database và bảng.
- `database/seed.sql`: Dữ liệu mẫu.
- `AI-HARNESS/`: Quy chuẩn dự án và checklist.
