-- Chạy MỘT LẦN cho CSDL tạo trước khi có vai trò dev (accounts.role chưa cho 'dev').
-- SQLite cục bộ: local-db.mjs tự chạy khi khởi động. D1: chạy file này rồi mới áp dụng lại accounts.sql.
-- Đổi CHECK của role phải dựng lại bảng accounts; DROP TABLE kéo theo xóa sessions (ON DELETE CASCADE)
-- nên giữ tạm phiên đăng nhập rồi chép lại — không ai bị đăng xuất.
CREATE TABLE sessions_tam AS SELECT * FROM sessions;
CREATE TABLE accounts_moi (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('dev', 'admin', 'teacher')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'disabled')),
  version INTEGER NOT NULL DEFAULT 1,
  banned_at INTEGER,
  banned_by TEXT
);
INSERT INTO accounts_moi(id,name,email,password_hash,role,status,version)
  SELECT id,name,email,password_hash,role,status,version FROM accounts;
DROP TABLE accounts;
ALTER TABLE accounts_moi RENAME TO accounts;
INSERT INTO sessions SELECT * FROM sessions_tam;
DROP TABLE sessions_tam;
ALTER TABLE page_visits ADD COLUMN account_id TEXT;
