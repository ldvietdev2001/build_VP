// Dữ liệu demo cho phần lớp học (chạy trên máy): 1 nhân sự phụ trách, 2 giáo viên, 2 lớp đã học được vài buổi, 8 học sinh, 7 phụ huynh.
//   node lop-demo.mjs          thêm vào CSDL trên máy (.local/accounts.sqlite hoặc MODEL_DB_PATH) — tài khoản admin / dev sẵn có giữ nguyên
//   node lop-demo.mjs --xoa    xoá hết lớp học, học sinh, bài nộp (cả file .local/tep) và tài khoản demo rồi tạo lại
// Mọi tài khoản demo dùng mật khẩu Zero1@2026. Tài khoản quản trị: dùng admin / dev của thư viện (npm run admin).
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { openAccounts } from './local-db.mjs';
import { hashPassword } from './model.zero1.id.vn/_worker.js/password.js';
import { buildSchedule } from './model.zero1.id.vn/_worker.js/lms/classes.js';
import { dateInput } from './model.zero1.id.vn/_worker.js/lms/time.js';

const PASSWORD = 'Zero1@2026';
const PHONES = ['0912000001', '0912000002', '0912000003', '0912000004', '0912000005', '0912000006', '0912000007'];
const db = openAccounts();
if (process.argv.includes('--xoa')) {
  db.batch(['submissions', 'enrollments', 'guardians', 'meetings', 'students', 'classes'].map(t => db.prepare('DELETE FROM ' + t)));
  db.prepare(`DELETE FROM accounts WHERE email LIKE '%@demo.zero1' OR (role='parent' AND email IN (${PHONES.map(() => '?').join(',')}))`).bind(...PHONES).run();
  await rm(process.env.MODEL_FILES_DIR || fileURLToPath(new URL('./.local/tep', import.meta.url)), { recursive: true, force: true });
}
if (db.prepare('SELECT COUNT(*) AS n FROM classes').first().n) {
  console.error('CSDL trên máy đã có lớp học — thêm --xoa để xoá dữ liệu lớp học + tài khoản demo và tạo lại.');
  process.exit(1);
}
const now = Math.floor(Date.now() / 1000);
const hash = await hashPassword(PASSWORD);
const id = () => crypto.randomUUID();
const user = async (name, login, role) => {
  const uid = id();
  db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,?,'active')").bind(uid, name, login, hash, role).run();
  return uid;
};

const staff = await user('Phạm Thu Thảo', 'thao@demo.zero1', 'staff');
const lan = await user('Nguyễn Thị Lan', 'lan@demo.zero1', 'teacher');
const minh = await user('Trần Quang Minh', 'minh@demo.zero1', 'teacher');

async function makeClass(name, course, teacher, weeksAgo, weekdays, time) {
  const cid = id();
  const start = dateInput(now - weeksAgo * 7 * 86400);
  db.prepare('INSERT INTO classes(id,name,course,teacher_id,staff_id,created_at) VALUES(?,?,?,?,?,?)').bind(cid, name, course, teacher, staff, now).run();
  const meetings = [];
  for (const [i, [s, e]] of buildSchedule(start, time, 120, 14, new Set(weekdays)).entries()) {
    const mid = id();
    db.prepare('INSERT INTO meetings(id,class_id,no,starts_at,ends_at) VALUES(?,?,?,?,?)').bind(mid, cid, i + 1, s, e).run();
    meetings.push({ id: mid, no: i + 1, ends_at: e });
  }
  return { id: cid, meetings };
}
// ROB 1.1 học T3 + T5 từ 3 tuần trước → đã có bài buổi 1–5; mở sớm buổi 9 để thử ngay bài cố định "Robot đưa thư"
const rob11 = await makeClass('ROB 1.1 – T3 T5 18h', 'rob11', lan, 3, [2, 4], '18:00');
db.prepare('UPDATE meetings SET open_now=1 WHERE class_id=? AND no=9').bind(rob11.id).run();
const rob21 = await makeClass('ROB 2.1 – T7 9h', 'rob21', minh, 2, [6], '09:00');

const parents = new Map();
async function student(name, birth, parentName, phone, classes) {
  if (!parents.has(phone)) parents.set(phone, await user(parentName, phone, 'parent'));
  const sid = id();
  db.prepare('INSERT INTO students(id,name,birth_date,created_at) VALUES(?,?,?,?)').bind(sid, name, birth, now).run();
  db.prepare('INSERT INTO guardians(parent_id,student_id) VALUES(?,?)').bind(parents.get(phone), sid).run();
  for (const c of classes) db.prepare('INSERT INTO enrollments(class_id,student_id,joined_at) VALUES(?,?,?)').bind(c.id, sid, now).run();
  return sid;
}
const an = await student('Nguyễn Minh An', '2018-03-12', 'Nguyễn Thu Hà', '0912000001', [rob11]);
await student('Nguyễn Minh Khang', '2015-09-01', 'Nguyễn Thu Hà', '0912000001', [rob21]);   // anh của An: cùng tài khoản phụ huynh
const binh = await student('Lê Gia Bình', '2018-07-20', 'Lê Văn Phúc', '0912000002', [rob11]);
await student('Trần Bảo Châu', '2017-11-05', 'Trần Mỹ Linh', '0912000003', [rob11]);
await student('Phạm Đức Duy', '2018-01-30', 'Phạm Quốc Huy', '0912000004', [rob11]);
await student('Võ Ngọc Hân', '2018-05-14', 'Võ Thị Mai', '0912000005', [rob11]);
await student('Đỗ Tuấn Kiệt', '2015-02-22', 'Đỗ Văn Nam', '0912000006', [rob21]);
await student('Hoàng Khánh Linh', '2016-04-18', 'Hoàng Thu Trang', '0912000007', [rob21]);

// vài bài đã nộp / đã chấm ở buổi 1–2 lớp ROB 1.1
const m1 = rob11.meetings[0], m2 = rob11.meetings[1];
const result = (activity, summary, stars, maxStars) => ({ activity, summary, code: '111-' + stars + '-1A-2B', stars, maxStars, seconds: 300, at: m1.ends_at + 3600 });
db.prepare('INSERT INTO submissions(meeting_id,student_id,results,submitted_at,score,comment,graded_by,graded_at,rev) VALUES(?,?,?,?,?,?,?,?,1)')
  .bind(m1.id, an, JSON.stringify([result('trac-nghiem', 'Thử thách: 8/9★ · 4:12', 8, 9), result('tu-lap', 'Tự lắp robot: 3/3★ · 24 chi tiết đúng · 1 lần thả sai · 0 gợi ý · 6:40', 3, 3)]),
    m1.ends_at + 3600, 9.5, 'An nhận diện linh kiện rất nhanh. Lần sau thử lắp không cần gợi ý nhé!', lan, m1.ends_at + 7200).run();
db.prepare('INSERT INTO submissions(meeting_id,student_id,results,submitted_at,rev) VALUES(?,?,?,?,1)')
  .bind(m1.id, binh, JSON.stringify([result('trac-nghiem', 'Thử thách: 6/9★ · 5:30', 6, 9)]), m1.ends_at + 5000).run();
db.prepare('INSERT INTO submissions(meeting_id,student_id,results,submitted_at,rev) VALUES(?,?,?,?,1)')
  .bind(m2.id, an, JSON.stringify([result('trac-nghiem', 'Thử thách: 9/9★ · 3:58', 9, 9)]), m2.ends_at + 3000).run();
db.close();

console.log(`Đã tạo dữ liệu lớp học demo — mật khẩu chung: ${PASSWORD}
  Phụ trách       thao@demo.zero1
  Giáo viên       lan@demo.zero1 (ROB 1.1) · minh@demo.zero1 (ROB 2.1)
  Phụ huynh       0912000001 (2 con: An – ROB 1.1, Khang – ROB 2.1) · 0912000002 … 0912000007`);
