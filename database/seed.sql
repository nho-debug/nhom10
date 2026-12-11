USE namthanh_laptop;

-- Tai khoan mau duoc luu mat khau duoi dang bcrypt hash.
INSERT IGNORE INTO users (id, full_name, email, phone, password_hash, role, address, is_active)
VALUES
  (1, 'Admin NamThanh', 'admin@namthanh.vn', '0900000001', '$2a$10$3kTXrseR..vc8kbgAK99v.8YKGemTH7z4sbXvhBryikBwK3rjPWge', 'ADMIN', 'Ha Noi', 1),
  (2, 'Khach Hang Mau', 'customer@namthanh.vn', '0987654321', '$2b$10$8K1p/a0dL1LXMw0fS5L3SO3N7K9q3sP1v6Y8s2v6Y8s2v6Y8s2v6a', 'CUSTOMER', '299 Cau Giay, Ha Noi', 1);

-- Tai khoan khach hang test: test.customer@namthanh.vn / Customer@123
INSERT IGNORE INTO users (full_name, email, phone, password_hash, role, address, is_active) VALUES ('Khach Hang Test', 'test.customer@namthanh.vn', '0912345678', '$2a$10$KVoa.yhsGLWDTlSIiGib3eyO/H.OPNwKlmloYff4VStoUfeblSIUO', 'CUSTOMER', 'Ha Noi', 1);

INSERT IGNORE INTO categories (id, name, slug, brand, description, status)
VALUES
  (1, 'Laptop Gaming', 'laptop-gaming', 'Asus', 'Laptop hieu nang cao cho choi game va do hoa', 1),
  (2, 'Van Phong / Hoc Sinh', 'van-phong-hoc-sinh', 'Dell', 'Laptop gon nhe, ben bi cho hoc tap va van phong', 1),
  (3, 'Do Hoa - Ky Thuat', 'do-hoa-ky-thuat', 'Lenovo', 'Laptop man hinh chuan mau, CPU/GPU manh', 1),
  (4, 'MacBook / Apple', 'macbook-apple', 'Apple', 'Dong may Apple MacBook chinh hang', 1);

INSERT IGNORE INTO products (id, category_id, name, slug, brand, usage_type, base_price, original_price, warranty_months, thumbnail_url, description, is_featured, status)
VALUES
  (1, 1, 'Asus TUF Gaming A15 FA506NC', 'asus-tuf-gaming-a15-fa506nc', 'Asus', 'Gaming', 18990000, 21990000, 24, 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=800', 'Laptop gaming bền bỉ, tản nhiệt tốt, màn hình 144Hz.', 1, 1),
  (2, 3, 'Lenovo Legion 5 16IRX9 2024', 'lenovo-legion-5-16irx9-2024', 'Lenovo', 'Gaming', 26500000, 29990000, 24, 'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?w=800', 'Hiệu năng vượt trội cho gaming và đồ họa 3D.', 1, 1),
  (3, 2, 'Dell Inspiron 14 5430 Ultra 5', 'dell-inspiron-14-5430-ultra-5', 'Dell', 'Van phong', 15490000, 17490000, 12, 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=800', 'Thiết kế mỏng nhẹ, phù hợp văn phòng và sinh viên.', 1, 1),
  (4, 4, 'Apple MacBook Air M2 13.6 inch', 'apple-macbook-air-m2-13-6', 'Apple', 'Mong nhe', 24990000, 27990000, 12, 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800', 'Chip Apple M2, thời lượng pin dài, thiết kế nhôm nguyên khối.', 1, 1);

INSERT IGNORE INTO product_variants (id, product_id, sku, cpu, ram, ssd, gpu, screen, color, import_price, price, stock_quantity, status)
VALUES
  (1, 1, 'AS-FA506NC-16-512', 'AMD Ryzen 5 7535HS', '16GB DDR5', '512GB NVMe PCIe', 'NVIDIA GeForce RTX 3050 4GB', '15.6 inch FHD 144Hz', 'Graphite Black', 16500000, 18990000, 15, 1),
  (2, 1, 'AS-FA506NC-32-1TB', 'AMD Ryzen 5 7535HS', '32GB DDR5', '1TB NVMe PCIe', 'NVIDIA GeForce RTX 3050 4GB', '15.6 inch FHD 144Hz', 'Graphite Black', 18500000, 21490000, 8, 1),
  (3, 2, 'LN-L5-16IRX9-16-1TB', 'Intel Core i7-13650HX', '16GB DDR5', '1TB NVMe Gen4', 'NVIDIA GeForce RTX 4060 8GB', '16 inch WUXGA 165Hz', 'Luna Grey', 23500000, 26500000, 8, 1),
  (4, 3, 'DL-5430-U5-16-512', 'Intel Core Ultra 5 125H', '16GB LPDDR5', '512GB NVMe', 'Intel Arc Graphics', '14 inch FHD+', 'Platinum Silver', 13500000, 15490000, 20, 1),
  (5, 4, 'AP-MBA-M2-8-256', 'Apple M2 8-Core', '8GB Unified', '256GB SSD', 'Apple GPU 8-Core', '13.6 inch Liquid Retina', 'Midnight', 22000000, 24990000, 12, 1);

INSERT IGNORE INTO coupons (id, code, description, discount_type, discount_value, min_order_amount, max_discount_amount, quantity, used_count, start_date, end_date, status)
VALUES
  (1, 'LAPTOPHAUI', 'Giam 500.000d cho don tu 10.000.000d', 'FIXED', 500000, 10000000, 500000, 50, 0, '2026-01-01 00:00:00', '2027-12-31 23:59:59', 1),
  (2, 'NAMTHANH2026', 'Giam 1.000.000d cho don tu 15.000.000d', 'FIXED', 1000000, 15000000, 1000000, 30, 0, '2026-01-01 00:00:00', '2027-12-31 23:59:59', 1);

INSERT IGNORE INTO warranties (id, serial_number, product_id, variant_id, customer_phone, start_date, end_date, status, note)
VALUES
  (1, 'SN-ASUS9981', 1, 1, '0987654321', '2025-10-15', '2027-10-15', 'ACTIVE', 'Bao hanh chinh hang 24 thang tai NamThanh'),
  (2, 'SN-LEGION2026', 2, 3, '0912345678', '2026-05-01', '2028-05-01', 'ACTIVE', 'Bao hanh 24 thang');
