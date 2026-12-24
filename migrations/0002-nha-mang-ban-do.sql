-- Chạy MỘT LẦN cho CSDL tạo trước khi nhật ký có nhà mạng và tọa độ.
-- SQLite cục bộ: local-db.mjs tự chạy khi khởi động. D1: chạy file này trước khi triển khai Worker mới.
ALTER TABLE page_visits ADD COLUMN isp TEXT;
ALTER TABLE page_visits ADD COLUMN lat REAL;
ALTER TABLE page_visits ADD COLUMN lon REAL;
