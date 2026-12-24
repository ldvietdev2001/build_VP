-- Chạy MỘT LẦN cho CSDL tạo trước khi có lớp học (accounts.role chưa cho 'staff', 'parent').
-- SQLite cục bộ: local-db.mjs tự chạy khi khởi động. D1: chạy file này rồi mới áp dụng lại accounts.sql (accounts.sql tạo bảng lớp học trỏ tới accounts).
-- Đổi CHECK của role phải dựng lại bảng accounts; giữ tạm phiên đăng nhập như 0001 — không ai bị đăng xuất.
CREATE TABLE sessions_tam AS SELECT * FROM sessions;
CREATE TABLE accounts_moi (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('dev', 'admin', 'staff', 'teacher', 'parent')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'disabled')),
  version INTEGER NOT NULL DEFAULT 1,
  banned_at INTEGER,
  banned_by TEXT
);
INSERT INTO accounts_moi(id,name,email,password_hash,role,status,version,banned_at,banned_by)
  SELECT id,name,email,password_hash,role,status,version,banned_at,banned_by FROM accounts;
DROP TABLE accounts;
ALTER TABLE accounts_moi RENAME TO accounts;
INSERT INTO sessions SELECT * FROM sessions_tam;
DROP TABLE sessions_tam;
