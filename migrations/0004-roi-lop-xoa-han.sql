-- Chạy MỘT LẦN cho CSDL tạo trước khi có "rời lớp" (enrollments chưa có cột left_at).
-- SQLite cục bộ: local-db.mjs tự chạy khi khởi động. D1: chạy file này rồi áp dụng lại accounts.sql.
-- left_at: em đã chuyển / rời lớp (NULL = đang học). Ghi danh cũ giữ lại để phụ huynh và giáo viên lớp cũ còn xem được bài đã nộp, điểm, nhận xét.
ALTER TABLE enrollments ADD COLUMN left_at INTEGER;
