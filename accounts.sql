-- Vai trò: dev, admin, teacher (xem thư viện 3D + chấm bài lớp mình), staff (nhân sự phụ trách lớp), parent (phụ huynh: chỉ cho con làm bài).
-- email: tên đăng nhập — phụ huynh dùng số điện thoại (0xxxxxxxxx), các vai trò khác dùng email.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('dev', 'admin', 'staff', 'teacher', 'parent')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'disabled')),
  version INTEGER NOT NULL DEFAULT 1,
  -- dev khóa tài khoản: admin không mở / sửa / xóa được, chỉ dev mở khóa
  banned_at INTEGER,
  banned_by TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS auth_attempts (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS page_visits (
  id INTEGER PRIMARY KEY,
  visited_at INTEGER NOT NULL,
  ip TEXT NOT NULL,
  location TEXT NOT NULL,
  path TEXT NOT NULL,
  blocked INTEGER NOT NULL CHECK (blocked IN (0,1)),
  account_id TEXT,
  -- nhà mạng / tổ chức sở hữu IP và tọa độ gần đúng (Cloudflare, sai số hàng chục km)
  isp TEXT,
  lat REAL,
  lon REAL
);
CREATE INDEX IF NOT EXISTS page_visits_time ON page_visits(visited_at);
CREATE INDEX IF NOT EXISTS page_visits_ip ON page_visits(ip);
CREATE INDEX IF NOT EXISTS page_visits_account ON page_visits(account_id);
CREATE TRIGGER IF NOT EXISTS prune_page_visits AFTER INSERT ON page_visits
BEGIN
  DELETE FROM page_visits WHERE visited_at < NEW.visited_at - 2592000;
END;
CREATE TABLE IF NOT EXISTS blocked_ips (
  ip TEXT PRIMARY KEY,
  blocked_at INTEGER NOT NULL,
  admin_id TEXT NOT NULL -- tài khoản dev đã khóa
);

-- ================= Lớp học & bài tập về nhà (_worker.js/lms/) =================
-- Giờ lưu bằng giây UTC; hiển thị theo giờ Việt Nam (+07:00) — xem _worker.js/lms/time.js.
-- Lớp: chỉ để quản lý bài tập về nhà. course = mã khoá trong courses.js (rob11 … rob23)
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  course TEXT NOT NULL,
  teacher_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  staff_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  closed INTEGER NOT NULL DEFAULT 0 CHECK (closed IN (0, 1)),
  created_at INTEGER NOT NULL
);

-- Buổi học của lớp. Bài về nhà của buổi mở khi buổi học kết thúc (ends_at), hoặc sớm hơn nếu giáo viên bấm "Mở bài ngay" (open_now)
CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  no INTEGER NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  open_now INTEGER NOT NULL DEFAULT 0 CHECK (open_now IN (0, 1)),
  UNIQUE (class_id, no)
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  birth_date TEXT,
  note TEXT,
  created_at INTEGER NOT NULL
);

-- phụ huynh ↔ con (một phụ huynh nhiều con, một con có thể nhiều phụ huynh)
CREATE TABLE IF NOT EXISTS guardians (
  parent_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  PRIMARY KEY (parent_id, student_id)
);
CREATE INDEX IF NOT EXISTS guardians_student ON guardians(student_id);

CREATE TABLE IF NOT EXISTS enrollments (
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  left_at INTEGER,   -- em đã chuyển / rời lớp lúc này (NULL = đang học); giữ dòng để còn xem bài cũ (migrations/0004)
  PRIMARY KEY (class_id, student_id)
);
CREATE INDEX IF NOT EXISTS enrollments_student ON enrollments(student_id);

-- Bài làm của một học sinh cho một buổi: mỗi hoạt động một dòng kết quả (làm lại thì thay), file ở R2 (MODEL_FILES)
-- results: JSON [{activity,title,summary,code,stars,maxStars,seconds,at}] · files: JSON [{id,key,name,type,size,activity,at}]
-- rev tăng mỗi lần ghi — hai lần nộp cùng lúc không đè mất kết quả của nhau
CREATE TABLE IF NOT EXISTS submissions (
  meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  results TEXT NOT NULL DEFAULT '[]',
  files TEXT NOT NULL DEFAULT '[]',
  submitted_at INTEGER,
  score REAL,
  comment TEXT,
  graded_by TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  graded_at INTEGER,
  rev INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (meeting_id, student_id)
);
CREATE INDEX IF NOT EXISTS submissions_student ON submissions(student_id);

-- Nhật ký xoá hẳn dữ liệu một em (phụ huynh yêu cầu): chỉ ghi mã hồ sơ, người xoá, số dòng / file đã xoá — không giữ tên hay thông tin của em
CREATE TABLE IF NOT EXISTS data_deletions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  deleted_by TEXT NOT NULL,
  deleted_at INTEGER NOT NULL,
  detail TEXT NOT NULL
);

-- Luyện thêm: em làm bất kỳ bài nào trong thư viện bài tập (btvn/, bài cố định, Xưởng tự do), ngoài bài của buổi.
-- Mỗi em một dòng cho mỗi bài (slug); làm lại thì thay kết quả cùng hoạt động. Giáo viên lớp em học xem được.
CREATE TABLE IF NOT EXISTS practice (
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  results TEXT NOT NULL DEFAULT '[]',
  files TEXT NOT NULL DEFAULT '[]',
  submitted_at INTEGER,
  rev INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (student_id, slug)
);
