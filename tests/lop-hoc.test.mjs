// Lớp học & bài tập về nhà (_worker.js/lms/): hàm thuần (số điện thoại, lịch, Excel) và cả luồng qua HTTP —
// đăng nhập bằng số điện thoại, phân quyền 5 vai trò, bài chỉ mở sau buổi học, nộp bài (cả file), chấm bài, tạo lớp, nhận học sinh.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { openAccounts } from '../local-db.mjs';
import { openFiles } from '../local-files.mjs';
import { startModelServer } from '../model-server.mjs';
import { hashPassword } from '../model.zero1.id.vn/_worker.js/password.js';
import { normalizePhone, generatePassword } from '../model.zero1.id.vn/_worker.js/lms/tai-khoan.js';
import { birthDate, dateInput, fromVn, parts } from '../model.zero1.id.vn/_worker.js/lms/time.js';
import { buildSchedule, isOpen } from '../model.zero1.id.vn/_worker.js/lms/classes.js';
import { COURSES, homeworkOf } from '../model.zero1.id.vn/_worker.js/lms/courses.js';
import { readXlsx, writeXlsx } from '../model.zero1.id.vn/_worker.js/lms/xlsx.js';
import { TEMPLATE_COLUMNS, parseImport, templateBytes } from '../model.zero1.id.vn/_worker.js/lms/students.js';
import { suggestScore } from '../model.zero1.id.vn/_worker.js/lms/homework.js';

// ---------------- hàm thuần ----------------
test('số điện thoại phụ huynh: chuẩn hoá về 0xxxxxxxxx, sai thì null; mật khẩu cấp đủ 10 ký tự', () => {
  assert.equal(normalizePhone('+84 912 000 001'), '0912000001');
  assert.equal(normalizePhone('84912000001'), '0912000001');
  assert.equal(normalizePhone('912000001'), '0912000001');   // Excel bỏ số 0 đầu
  assert.equal(normalizePhone('0212000001'), null);
  assert.equal(normalizePhone('abc'), null);
  assert.match(generatePassword(), /^[a-z2-9]{10}$/);
});

test('ngày sinh, giờ Việt Nam, lịch 14 buổi T3 + T5', () => {
  assert.equal(birthDate('5/3/2018'), '2018-03-05');
  assert.equal(birthDate('43223'), '2018-05-03');
  assert.equal(birthDate(''), '');
  assert.equal(birthDate('31/02/2018'), null);
  assert.equal(fromVn('2026-12-01', '18:00'), Date.UTC(2026, 11, 1, 11) / 1000);
  assert.equal(fromVn('2026-02-31', '18:00'), null);
  const slots = buildSchedule('2026-12-01', '18:00', 120, 14, new Set([2, 4]));
  assert.equal(slots.length, 14);
  assert.ok(slots.every(([s, e]) => e - s === 7200 && [2, 4].includes(parts(s).wd) && parts(s).hh === 18));
  assert.equal(slots[13][0], Date.UTC(2027, 0, 14, 11) / 1000);
  assert.equal(isOpen({ open_now: 0, ends_at: 1000 }, 999), false);
  assert.equal(isOpen({ open_now: 1, ends_at: 1000 }, 0), true);
});

test('bài của từng buổi: 48 bài btvn theo syllabus + 2 bài cố định ROB 1.1 buổi 4, 9', () => {
  assert.equal(Object.keys(COURSES).length, 6);
  assert.equal(homeworkOf('rob11', 4).url, '/bai-co-dinh/rob11-bai04-ky-su-cot-co/');
  assert.equal(homeworkOf('rob11', 9).url, '/bai-co-dinh/rob11-bai09-robot-dua-thu/');
  assert.match(homeworkOf('rob11', 1).url, /^\/btvn\/rob11-bai01-/);
  assert.equal(homeworkOf('rob12', 4), null);
  let n = 0;
  for (const code of Object.keys(COURSES)) for (let no = 1; no <= 14; no++) if (homeworkOf(code, no)?.kind === 'btvn') n++;
  assert.equal(n, 48);
  assert.equal(suggestScore([{ activity: 'trac-nghiem', stars: 12, maxStars: 12 }]), 10);
});

test('Excel: file mẫu đọc lại được; nhập báo dòng lỗi, trùng dòng; CSV được, .xls báo rõ', async () => {
  const head = (await readXlsx(templateBytes(), 'Học sinh')).find(r => r?.[0] === 'STT');
  assert.deepEqual(head, TEMPLATE_COLUMNS.map(c => c.header));
  const bytes = writeXlsx([{ name: 'Học sinh', columns: TEMPLATE_COLUMNS, rows: [
    [1, 'Lê Bảo An', '12/04/2018', 'Lê Văn Hùng', '0912 345 678', ''],
    [2, 'Trần Mai', '43223', '', '987654321', 'dị ứng'],
    [3, '', '', '', '0912345679', ''],
    [4, 'Lê Bảo An', '', '', '0912345678', ''],
    [5, 'Hà Vy', '', '', '12345', ''],
  ] }]);
  const rows = await parseImport(new File([bytes], 'lop.xlsx'));
  assert.deepEqual(rows.filter(r => !r.errors.length).map(r => [r.name, r.phone, r.birth]), [['Lê Bảo An', '0912345678', '2018-04-12'], ['Trần Mai', '0987654321', '2018-05-03']]);
  assert.match(rows[2].errors.join(), /thiếu tên/);
  assert.match(rows[3].errors.join(), /trùng/);
  assert.match(rows[4].errors.join(), /không hợp lệ/);
  const csv = 'Họ và tên học sinh,Số điện thoại phụ huynh\nNgô Minh,0912000009\n';
  assert.equal((await parseImport(new File([csv], 'ds.csv')))[0].phone, '0912000009');
  await assert.rejects(parseImport(new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], 'cu.xls')), /\.xls/);
});

test('CSDL cũ (role chưa có staff / parent) được nâng cấp, không ai bị đăng xuất', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'zero1-model-lop-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'old.sqlite');
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const old = new DatabaseSync(file);
  old.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('dev', 'admin', 'teacher')), status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'disabled')),
      version INTEGER NOT NULL DEFAULT 1, banned_at INTEGER, banned_by TEXT);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, version INTEGER NOT NULL, expires INTEGER NOT NULL);
    INSERT INTO accounts VALUES ('a1','A','a@example.test','x','teacher','active',2,NULL,NULL);
    INSERT INTO sessions VALUES ('t1','a1',2,9999999999);`);
  old.close();
  const db = openAccounts(file);
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').first().n, 1);
    assert.equal(db.prepare('SELECT version FROM accounts WHERE id=?').bind('a1').first().version, 2);
    db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES('p1','P','0912000001','x','parent','active')").run();
    db.prepare("INSERT INTO classes(id,name,course,teacher_id,created_at) VALUES('c1','L','rob11','a1',1)").run();
  } finally { db.close(); }
  openAccounts(file).close();   // mở lại: không chạy nâng cấp lần nữa
});

// ---------------- cả luồng qua HTTP ----------------
const PASSWORD = 'Zero1@2026';
let server, base, dir, db, previousDb;
const ids = {};

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'zero1-model-lop-http-'));
  previousDb = process.env.MODEL_DB_PATH;
  process.env.MODEL_DB_PATH = join(dir, 'test.sqlite');
  db = openAccounts();
  const now = Math.floor(Date.now() / 1000), hash = await hashPassword(PASSWORD);
  const user = (key, name, login, role) => {
    ids[key] = crypto.randomUUID();
    db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,?,'active')").bind(ids[key], name, login, hash, role).run();
  };
  user('admin', 'Quản trị', 'admin@t.vn', 'admin');
  user('staff', 'Nhân sự', 'staff@t.vn', 'staff');
  user('lan', 'GV Lan', 'lan@t.vn', 'teacher');
  user('minh', 'GV Minh', 'minh@t.vn', 'teacher');
  user('ph1', 'PH Một', '0912000001', 'parent');
  user('ph2', 'PH Hai', '0912000002', 'parent');
  // lớp ROB 1.1 của cô Lan, học mỗi ngày từ 6 ngày trước → buổi 1–5 đã xong, buổi 9 chưa tới
  ids.cls = crypto.randomUUID();
  db.prepare('INSERT INTO classes(id,name,course,teacher_id,staff_id,created_at) VALUES(?,?,?,?,?,?)').bind(ids.cls, 'Lớp thử', 'rob11', ids.lan, ids.staff, now).run();
  ids.meet = {};
  for (const [i, [s, e]] of buildSchedule(dateInput(now - 6 * 86400), '08:00', 60, 14, new Set([0, 1, 2, 3, 4, 5, 6])).entries()) {
    ids.meet[i + 1] = crypto.randomUUID();
    db.prepare('INSERT INTO meetings(id,class_id,no,starts_at,ends_at) VALUES(?,?,?,?,?)').bind(ids.meet[i + 1], ids.cls, i + 1, s, e).run();
  }
  for (const [key, parent, name] of [['an', 'ph1', 'Lê An'], ['binh', 'ph2', 'Hà Bình']]) {
    ids[key] = crypto.randomUUID();
    db.prepare('INSERT INTO students(id,name,created_at) VALUES(?,?,?)').bind(ids[key], name, now).run();
    db.prepare('INSERT INTO guardians(parent_id,student_id) VALUES(?,?)').bind(ids[parent], ids[key]).run();
    db.prepare('INSERT INTO enrollments(class_id,student_id,joined_at) VALUES(?,?,?)').bind(ids.cls, ids[key], now).run();
  }
  server = startModelServer(fileURLToPath(new URL('../model.zero1.id.vn/', import.meta.url)), 0,
    { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css' }, false, { MODEL_FILES: openFiles(join(dir, 'tep')) });
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  await new Promise(r => server.close(r));
  db.close();
  if (previousDb === undefined) delete process.env.MODEL_DB_PATH;
  else process.env.MODEL_DB_PATH = previousDb;
  await rm(dir, { recursive: true, force: true });
});

const go = (path, { cookie, method = 'GET', body, origin = true } = {}) => fetch(base + path, {
  method, body, redirect: 'manual', headers: { ...(cookie ? { cookie } : {}), ...(method !== 'GET' && origin ? { origin: base } : {}) },
});
const form = obj => new URLSearchParams(obj);
const cookies = {};
async function as(who, password = PASSWORD) {
  if (cookies[who]) return cookies[who];
  const r = await go('/dang-nhap', { method: 'POST', body: form({ email: who, password, next: '/' }) });
  assert.equal(r.status, 303, 'đăng nhập ' + who);
  return (cookies[who] = r.headers.get('set-cookie').split(';')[0]);
}
function submission(result, files = []) {
  const f = new FormData();
  f.set('ket-qua', JSON.stringify(result));
  for (const [name, bytes] of files) f.append('tep', new Blob([bytes]), name);
  return f;
}
const quiz = { type: 'zero1-btvn', activity: 'trac-nghiem', summary: 'Thử thách: 9/12★ · đúng 9 câu', code: 'AB12', stars: 9, maxStars: 12, seconds: 300 };
const lap = { type: 'zero1-btvn', activity: 'tu-lap', summary: 'Tự lắp robot: 3/3★ · 20 chi tiết đúng', code: 'A3XY', stars: 3, maxStars: 3, seconds: 400 };

test('chưa đăng nhập: lớp học và thư viện bài tập (btvn/, bài cố định) bị chặn; chỉ css/js lớp học công khai', async () => {
  assert.equal((await go('/lop')).headers.get('location'), '/dang-nhap?next=%2Flop');
  assert.equal((await go('/lms/app.css')).status, 200);
  assert.equal((await go('/bai-co-dinh/rob11-bai04-ky-su-cot-co/')).status, 303);
  assert.equal((await go('/bai-co-dinh/rob11-bai04-ky-su-cot-co/', { cookie: await as('0912000001') })).status, 200);
  assert.equal((await go('/btvn/')).headers.get('location'), '/dang-nhap?next=%2Fbtvn%2F');
  assert.equal((await go('/luyen-them')).status, 303);
  assert.equal((await go(`/api/nop/${ids.meet[1]}/${ids.an}`, { method: 'POST', body: submission(quiz) })).status, 401);
  assert.equal((await go(`/api/nop/${ids.meet[1]}/${ids.an}`, { method: 'POST', body: submission(quiz), origin: false })).status, 403);
});

test('phụ huynh đăng nhập bằng số điện thoại (viết kiểu nào cũng được), vào thẳng trang con, không xem được thư viện', async () => {
  const r = await go('/dang-nhap', { method: 'POST', body: form({ email: '+84 912 000 001', password: PASSWORD, next: '/' }) });
  assert.equal(r.headers.get('location'), '/con');
  assert.match(r.headers.get('set-cookie'), /Max-Age=5184000/);
  const ph = await as('0912000001');
  assert.equal((await go('/', { cookie: ph })).headers.get('location'), '/con');
  assert.equal((await go('/rob11-bai01-kham-pha-vex-go/', { cookie: ph })).headers.get('location'), '/con');
  assert.equal((await go('/rob11-bai01-kham-pha-vex-go/model.json', { cookie: ph })).status, 404);
  assert.equal((await go('/quan-tri', { cookie: ph })).headers.get('location'), '/con');
  assert.equal((await go('/lop', { cookie: ph })).status, 404);
  assert.equal((await go('/doi-mat-khau', { cookie: ph })).status, 200);
});

test('phân quyền: giáo viên chỉ lớp mình; nhân sự quản lý lớp nhưng không quản trị tài khoản', async () => {
  assert.equal((await go('/', { cookie: await as('lan@t.vn') })).status, 200);   // giáo viên vẫn mở thư viện
  assert.equal((await go(`/lop/${ids.cls}`, { cookie: await as('lan@t.vn') })).status, 200);
  assert.notEqual((await go(`/lop/${ids.cls}`, { cookie: await as('minh@t.vn') })).status, 200);
  assert.equal((await go('/lop/them', { cookie: await as('lan@t.vn') })).status, 403);
  assert.equal((await go('/lop/them', { cookie: await as('staff@t.vn') })).status, 200);
  assert.equal((await go('/quan-tri', { cookie: await as('staff@t.vn') })).status, 403);
  assert.equal((await go('/con', { cookie: await as('lan@t.vn') })).status, 403);
});

test('phụ huynh: chỉ thấy con mình, bài chưa tới buổi thì chưa mở', async () => {
  const ph = await as('0912000001');
  const page = await (await go(`/con/${ids.an}`, { cookie: ph })).text();
  assert.match(page, new RegExp(`/lam/${ids.meet[1]}/${ids.an}`));
  assert.doesNotMatch(page, new RegExp(`/lam/${ids.meet[9]}/`));
  assert.equal((await go(`/con/${ids.binh}`, { cookie: ph })).status, 404);
  assert.equal((await go(`/lam/${ids.meet[1]}/${ids.an}`, { cookie: ph })).status, 200);
  assert.notEqual((await go(`/lam/${ids.meet[9]}/${ids.an}`, { cookie: ph })).status, 200);
});

test('nộp bài: kết quả thử thách; sai định dạng, bài chưa mở, con người khác đều bị từ chối', async () => {
  const ph = await as('0912000001');
  const ok = await go(`/api/nop/${ids.meet[1]}/${ids.an}`, { cookie: ph, method: 'POST', body: submission(quiz) });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).results.length, 1);
  assert.equal((await go(`/api/nop/${ids.meet[1]}/${ids.an}`, { cookie: ph, method: 'POST', body: submission({ ...quiz, summary: 'linh tinh' }) })).status, 400);
  assert.notEqual((await go(`/api/nop/${ids.meet[9]}/${ids.an}`, { cookie: ph, method: 'POST', body: submission(quiz) })).status, 200);
  assert.equal((await go(`/api/nop/${ids.meet[1]}/${ids.binh}`, { cookie: ph, method: 'POST', body: submission(quiz) })).status, 404);
});

test('nộp bài Lập trình: ảnh PNG + file dự án lưu R2; giáo viên lớp tải được, người khác thì không; nộp lại chỉ thay ảnh', async () => {
  const ph = await as('0912000001');
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const project = new TextEncoder().encode(JSON.stringify({ zero1Xuong: 1, robot: [] }));
  const code = { type: 'zero1-btvn-nop', activity: 'lap-trinh', summary: 'Lập trình: robot của em' };
  const url = `/api/nop/${ids.meet[1]}/${ids.an}`;
  assert.equal((await go(url, { cookie: ph, method: 'POST', body: submission(lap) })).status, 200);   // bài làm lần lượt: Thử thách (test trên) → Tự lắp → Lập trình
  assert.equal((await go(url, { cookie: ph, method: 'POST', body: submission(code) })).status, 400);
  assert.equal((await go(url, { cookie: ph, method: 'POST', body: submission(code, [['a.png', new Uint8Array(20)]]) })).status, 400);
  assert.equal((await go(url, { cookie: ph, method: 'POST', body: submission(code, [['robot.png', png], ['robot.zero1.json', project]]) })).status, 200);
  const files = () => JSON.parse(db.prepare('SELECT files FROM submissions WHERE meeting_id=? AND student_id=?').bind(ids.meet[1], ids.an).first().files);
  assert.equal(files().length, 2);
  const fileUrl = `/tep/${ids.meet[1]}/${ids.an}/${files().find(f => f.kind === 'anh').id}`;
  const got = await go(fileUrl, { cookie: await as('lan@t.vn') });
  assert.equal(got.status, 200);
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()), png);
  assert.notEqual((await go(fileUrl, { cookie: await as('0912000002') })).status, 200);
  assert.notEqual((await go(fileUrl, { cookie: await as('minh@t.vn') })).status, 200);
  await go(url, { cookie: ph, method: 'POST', body: submission(code, [['robot2.png', png]]) });
  assert.deepEqual(files().map(f => f.kind).sort(), ['anh', 'du-an']);
  assert.equal(files().find(f => f.kind === 'anh').name, 'robot2.png');
});

test('chấm bài: chỉ giáo viên của lớp, điểm bước 0,5; phụ huynh thấy điểm và nhận xét', async () => {
  const url = `/lop/${ids.cls}/buoi/1/hs/${ids.an}`;
  const lan = await as('lan@t.vn');
  assert.equal((await go(url, { cookie: await as('staff@t.vn'), method: 'POST', body: form({ score: '9', comment: 'x' }) })).status, 403);
  assert.equal((await go(url, { cookie: lan, method: 'POST', body: form({ score: '9,3' }) })).status, 200);   // báo lỗi, chưa lưu
  assert.equal((await go(url, { cookie: lan, method: 'POST', body: form({ score: '9,5', comment: 'Robot chắc chắn, giỏi lắm!' }) })).status, 303);
  const row = db.prepare('SELECT score, comment, graded_by FROM submissions WHERE meeting_id=? AND student_id=?').bind(ids.meet[1], ids.an).first();
  assert.deepEqual({ ...row }, { score: 9.5, comment: 'Robot chắc chắn, giỏi lắm!', graded_by: ids.lan });
  // gõ điểm sai: báo lỗi, ô điểm + ô nhận xét giữ đúng thứ vừa gõ (không trở về bản đã lưu), CSDL không đổi
  const wrong = await go(url, { cookie: lan, method: 'POST', body: form({ score: '11', comment: 'Nhận xét mới <b>chưa lưu</b>' }) });
  assert.equal(wrong.status, 200);
  const wrongHtml = await wrong.text();
  assert.match(wrongHtml, /Điểm từ 0 đến 10/);
  assert.match(wrongHtml, /name="score"[^>]*value="11"/);
  assert.match(wrongHtml, /<textarea name="comment"[^>]*>Nhận xét mới &lt;b&gt;chưa lưu&lt;\/b&gt;<\/textarea>/);
  assert.equal(db.prepare('SELECT comment FROM submissions WHERE meeting_id=? AND student_id=?').bind(ids.meet[1], ids.an).first().comment, 'Robot chắc chắn, giỏi lắm!');
  const page = await (await go(`/con/${ids.an}`, { cookie: await as('0912000001') })).text();
  assert.match(page, /9,5/);
  assert.match(page, /Robot chắc chắn, giỏi lắm!/);
});

test('giáo viên mở bài sớm: phụ huynh làm được ngay', async () => {
  assert.equal((await go(`/lop/${ids.cls}/buoi/9/sua`, { cookie: await as('lan@t.vn'), method: 'POST', body: form({ 'mo-ngay': '1' }) })).status, 303);
  assert.equal((await go(`/lam/${ids.meet[9]}/${ids.an}`, { cookie: await as('0912000001') })).status, 200);
});

test('nhân sự: tạo lớp đủ buổi; thêm học sinh tạo tài khoản phụ huynh đăng nhập được, số đã có thì dùng lại', async () => {
  const staff = await as('staff@t.vn');
  const body = form({ name: 'Lớp mới', course: 'rob12', teacher: ids.minh, staff: ids.staff, start: '2027-01-04', time: '17:30', minutes: '90', count: '14' });
  body.append('weekdays', '1'); body.append('weekdays', '3');
  const r = await go('/lop/them', { cookie: staff, method: 'POST', body });
  assert.equal(r.status, 303);
  const id = /\/lop\/([a-f0-9-]{36})/.exec(r.headers.get('location'))[1];
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM meetings WHERE class_id=?').bind(id).first().n, 14);
  const added = await go(`/lop/${id}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ name: 'Ngô Minh', phone: '+84 912 000 099', parentName: 'Ngô Hà' }) });
  assert.equal(added.status, 200);
  const password = /class="pw">([a-z2-9]{10})</.exec(await added.text())[1];
  assert.equal(db.prepare("SELECT role, status FROM accounts WHERE email='0912000099'").first().role, 'parent');
  assert.equal((await go('/dang-nhap', { method: 'POST', body: form({ email: '0912000099', password, next: '/' }) })).headers.get('location'), '/con');
  const again = await go(`/lop/${id}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ name: 'Lê An 2', phone: '0912000001' }) });
  assert.equal(again.status, 303);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE email='0912000001'").first().n, 1);
});

test('admin thêm nhân sự phụ trách ở /quan-tri; xoá giáo viên thì lớp chỉ mất giáo viên', async () => {
  const admin = await as('admin@t.vn');
  const r = await go('/quan-tri/them', { cookie: admin, method: 'POST', body: form({ name: 'Nhân sự mới', email: 'ns2@t.vn', password: 'MatKhau@2026', status: 'active', role: 'staff' }) });
  assert.equal(r.status, 303);
  assert.equal(db.prepare("SELECT role FROM accounts WHERE email='ns2@t.vn'").first().role, 'staff');
  assert.equal((await go('/lop/them', { cookie: await as('ns2@t.vn', 'MatKhau@2026') })).status, 200);
  assert.equal((await go('/quan-tri/them', { cookie: admin, method: 'POST', body: form({ name: 'X', email: 'x@t.vn', password: 'MatKhau@2026', status: 'active', role: 'admin' }) })).status, 400);
  assert.match(await (await go('/quan-tri', { cookie: admin })).text(), /ns2@t\.vn/);
  assert.doesNotMatch(await (await go('/quan-tri', { cookie: admin })).text(), /0912000001/);   // phụ huynh không nằm trong danh sách
  assert.equal((await go(`/quan-tri/${ids.minh}/xoa`, { cookie: admin, method: 'POST', body: form({}) })).status, 303);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM classes WHERE name='Lớp mới' AND teacher_id IS NULL").first().n, 1);
});

test('luyện thêm (gộp từ /btvn/): phụ huynh làm bài bất kỳ, tự nộp; giáo viên lớp xem được, người khác thì không', async () => {
  const ph = await as('0912000001');
  assert.equal((await go('/btvn/', { cookie: ph })).headers.get('location'), '/luyen-them');
  // phụ huynh này đã có 2 con (test nhân sự thêm "Lê An 2" cùng số): chọn con trước
  const chon = await (await go('/luyen-them', { cookie: ph })).text();
  assert.match(chon, new RegExp(`/con/${ids.an}/luyen-them"`));
  assert.match(chon, /<a href="\/luyen-them" aria-current="page">/);   // sáng tab Luyện thêm, không phải Bài tập của con
  assert.doesNotMatch(chon, /<a href="\/con" aria-current/);
  assert.equal((await go('/luyen-them', { cookie: await as('0912000002') })).headers.get('location'), `/con/${ids.binh}/luyen-them`);
  const list = await (await go(`/con/${ids.an}/luyen-them`, { cookie: ph })).text();
  assert.match(list, /Khoá con đang học/);
  assert.match(list, new RegExp(`/con/${ids.an}/luyen-them/rob21-bai01-`));        // cả khoá con chưa học
  assert.match(list, new RegExp(`/con/${ids.an}/luyen-them/xuong-tu-do"`));
  assert.equal((await go(`/con/${ids.binh}/luyen-them`, { cookie: ph })).status, 404);
  const slug = 'rob21-bai01-kham-pha-banh-rang';
  assert.match(await (await go(`/con/${ids.an}/luyen-them/${slug}`, { cookie: ph })).text(), new RegExp(`data-nop="/api/luyen/${ids.an}/${slug}"`));
  assert.equal((await go(`/con/${ids.an}/luyen-them/khong-co-bai-nay`, { cookie: ph })).status, 404);
  assert.equal((await go(`/api/luyen/${ids.an}/${slug}`, { cookie: ph, method: 'POST', body: submission(quiz) })).status, 200);
  assert.equal((await go(`/api/luyen/${ids.binh}/${slug}`, { cookie: ph, method: 'POST', body: submission(quiz) })).status, 404);
  // Xưởng tự do: ảnh + file dự án
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const project = new TextEncoder().encode(JSON.stringify({ zero1Xuong: 1, robot: [] }));
  const code = { type: 'zero1-btvn-nop', activity: 'lap-trinh', summary: 'Lập trình: xe tự chế' };
  assert.equal((await go(`/api/luyen/${ids.an}/xuong-tu-do`, { cookie: ph, method: 'POST', body: submission(code, [['xe.png', png], ['xe.zero1.json', project]]) })).status, 200);
  assert.match(await (await go(`/con/${ids.an}/luyen-them`, { cookie: ph })).text(), /Đã làm 1 hoạt động/);
  // giáo viên lớp: tab học sinh → trang luyện thêm của em
  const lan = await as('lan@t.vn');
  assert.match(await (await go(`/lop/${ids.cls}/hoc-sinh`, { cookie: lan })).text(), /Luyện thêm 2 bài/);
  const page = await (await go(`/lop/${ids.cls}/hoc-sinh/${ids.an}`, { cookie: lan })).text();
  assert.match(page, /Khám phá hệ thống bánh răng/);
  assert.match(page, /Xưởng tự do/);
  assert.match(page, /data-src="\/btvn\/xuong-tu-do\/\?xem"/);
  const fileId = JSON.parse(db.prepare("SELECT files FROM practice WHERE student_id=? AND slug='xuong-tu-do'").bind(ids.an).first().files).find(f => f.kind === 'anh').id;
  const fileUrl = `/tep/luyen/${ids.an}/xuong-tu-do/${fileId}`;
  assert.deepEqual(new Uint8Array(await (await go(fileUrl, { cookie: lan })).arrayBuffer()), png);
  assert.notEqual((await go(fileUrl, { cookie: await as('0912000002') })).status, 200);
  assert.equal((await go(`/lop/${ids.cls}/hoc-sinh/${ids.an}`, { cookie: await as('0912000001') })).status, 404);
  // giáo viên / nhân sự: kho bài tập
  assert.match(await (await go('/luyen-them', { cookie: lan })).text(), /Kho bài tập/);
});

test('bài 3D làm lần lượt Thử thách → Tự lắp robot → Lập trình: nộp sai thứ tự bị từ chối; trang bài tự chuyển tới bước đang làm', async () => {
  const ph = await as('0912000001');
  const slug = 'rob11-bai05-xe-motor';
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const project = new TextEncoder().encode(JSON.stringify({ zero1Xuong: 1, robot: [] }));
  const code = submission({ type: 'zero1-btvn-nop', activity: 'lap-trinh', summary: 'Lập trình: xe motor' }, [['xe.png', png], ['xe.zero1.json', project]]);
  const pageUrl = `/con/${ids.an}/luyen-them/${slug}`, api = `/api/luyen/${ids.an}/${slug}`;
  const post = body => go(api, { cookie: ph, method: 'POST', body });
  assert.match(await (await go(pageUrl, { cookie: ph })).text(), /data-xong=""/);
  const early = await post(submission(lap));
  assert.equal(early.status, 400);
  assert.match((await early.json()).loi, /"Thử thách" trước khi nộp "Tự lắp robot"/);
  assert.equal((await post(submission(quiz))).status, 200);
  const noRobot = await post(code);
  assert.equal(noRobot.status, 400);
  assert.match((await noRobot.json()).loi, /"Tự lắp robot" trước khi nộp "Lập trình"/);
  assert.equal((await post(submission(lap))).status, 200);
  assert.match(await (await go(pageUrl, { cookie: ph })).text(), /data-xong="trac-nghiem tu-lap"/);
  const ok = await post(code);
  assert.equal(ok.status, 200);
  assert.deepEqual((await ok.json()).results.map(r => r.activity), ['trac-nghiem', 'tu-lap', 'lap-trinh']);
  // Xưởng tự do và bài cố định không theo thứ tự
  assert.equal((await go(`/api/luyen/${ids.an}/xuong-tu-do`, { cookie: ph, method: 'POST', body: code })).status, 200);
  // trang bài sinh sẵn: 3 bước (không còn thẻ chọn), đoạn chuyển thẳng tới bước đang làm; bài không có thiết bị thì bước 3 là Lắp sáng tạo
  const site = fileURLToPath(new URL('../model.zero1.id.vn/btvn/', import.meta.url));
  const { readFileSync } = await import('node:fs');
  const bai05 = readFileSync(join(site, slug, 'index.html'), 'utf8'), bai01 = readFileSync(join(site, 'rob11-bai01-kham-pha-vex-go', 'index.html'), 'utf8');
  assert.deepEqual([...bai05.matchAll(/data-hd="([a-z-]+)" data-url="([^"]+)"/g)].map(m => m[1] + ' ' + m[2]),
    ['trac-nghiem trac-nghiem.html', 'tu-lap bai-tap.html', 'lap-trinh xuong-sang-tao.html?mau=1']);
  assert.match(bai05, /location\.replace/);
  assert.doesNotMatch(bai05, /<a class="hd /);
  assert.match(bai01, /data-hd="lap-trinh" data-url="xuong-sang-tao.html"><span class="hd-icon">[^]*?Lắp sáng tạo/);
});

test('đáp án sa bàn chỉ gửi cho thầy cô: phụ huynh nhận đề + tiêu chí chấm, không có đáp án; trang bài có ?gv=1 sang thẳng Lập trình', async () => {
  const url = '/btvn/rob11-bai05-xe-motor/sa-ban.json';
  const ph = await go(url, { cookie: await as('0912000001') });
  assert.equal(ph.status, 200);
  const dePh = (await ph.json()).de;
  assert.ok(dePh.length && dePh.every(d => d.cham && d.ghi && !('dapan' in d)));
  for (const who of ['lan@t.vn', 'staff@t.vn', 'admin@t.vn']) {
    const de = (await (await go(url, { cookie: await as(who) })).json()).de;
    assert.ok(de.some(d => Array.isArray(d.dapan) && d.dapan.length), who);
  }
  const { readFileSync } = await import('node:fs');
  const site = fileURLToPath(new URL('../model.zero1.id.vn/btvn/', import.meta.url));
  assert.match(readFileSync(join(site, 'rob11-bai05-xe-motor', 'index.html'), 'utf8'), /location\.replace\(cuoi \+ '\?gv=1'\)/);
  assert.match(readFileSync(join(site, 'viewer', 'xuong.js'), 'utf8'), /const GV_THAT=[^\n]*d\.dapan/);
});

test('trang làm bài: chỉ chặn điện thoại (cạnh ngắn < 520px), máy tính bảng 8–9" (~601px, phóng to một nấc vẫn > 520) làm được', async () => {
  const { readFileSync } = await import('node:fs');
  const js = readFileSync(fileURLToPath(new URL('../model.zero1.id.vn/lms/lam-bai.js', import.meta.url)), 'utf8');
  assert.match(js, /Math\.min\(screen\.width, screen\.height\) < 520\)/);
});

const tabOf = async (cookie, cls) => (await go(`/lop/${cls}/hoc-sinh`, { cookie })).text();
const kidIds = name => db.prepare('SELECT id FROM students WHERE name=?').bind(name).all().results.map(r => r.id);
const parentOf = login => db.prepare("SELECT id, name, version FROM accounts WHERE email=?").bind(login).first();
const login = async (email, password) => (await go('/dang-nhap', { method: 'POST', body: form({ email, password, next: '/' }) }));
const cookieOf = r => r.headers.get('set-cookie').split(';')[0];
const pwOf = text => /class="pw">([a-z2-9]{10})</.exec(text)?.[1];

test('sửa học sinh: đổi tên, ngày sinh, số phụ huynh nhập sai — bài đã nộp còn nguyên, số cũ không còn thấy em', async () => {
  const staff = await as('staff@t.vn');
  const add = await (await go(`/lop/${ids.cls}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ name: 'Bé Gõ Nhầm', parentName: 'Mẹ Bé', phone: '0987111111' }) })).text();
  const wrong = cookieOf(await login('0987111111', pwOf(add)));
  const [kid] = kidIds('Bé Gõ Nhầm'), p = parentOf('0987111111'), url = `/lop/${ids.cls}/hoc-sinh/${kid}/sua`;
  assert.equal((await go(`/api/nop/${ids.meet[1]}/${kid}`, { cookie: wrong, method: 'POST', body: submission(quiz) })).status, 200);
  assert.match(await tabOf(staff, ids.cls), new RegExp(`${kid}/sua"`));
  assert.equal((await go(url, { cookie: staff })).status, 200);
  for (const who of ['lan@t.vn', '0912000002']) assert.notEqual((await go(url, { cookie: await as(who) })).status, 200);   // chỉ nhân sự / admin / dev
  const save = extra => go(url, { cookie: staff, method: 'POST', body: form({ name: 'Bé Gõ Đúng', birth: '02/03/2018', note: '', [`ten-${p.id}`]: 'Mẹ Bé', [`sdt-${p.id}`]: '0987111111', ...extra }) });
  for (const bad of [{ name: '' }, { birth: '31/02/2018' }, { [`sdt-${p.id}`]: '123' }, { [`ten-${p.id}`]: '' }]) assert.equal((await save(bad)).status, 400);
  assert.equal(kidIds('Bé Gõ Nhầm').length, 1);   // sai thì chưa lưu gì
  // số của giáo viên / nhân sự không dùng được cho phụ huynh
  db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,'teacher','active')").bind(crypto.randomUUID(), 'GV số', '0987999999', 'x:y').run();
  assert.equal((await save({ [`sdt-${p.id}`]: '0987999999' })).status, 400);
  const done = await save({ [`sdt-${p.id}`]: '+84 987 222 222' });
  assert.equal(done.status, 200);
  const password = pwOf(await done.text());
  assert.equal((await go('/con', { cookie: wrong })).headers.get('location')?.startsWith('/dang-nhap'), true);   // máy giữ số cũ bị thoát
  assert.equal((await login('0987111111', pwOf(add))).headers.get('set-cookie'), null);
  const right = cookieOf(await login('0987222222', password));
  assert.match(await (await go(`/con/${kid}`, { cookie: right })).text(), /Bé Gõ Đúng[\s\S]*Đã nộp/);   // cùng hồ sơ: bài cũ còn
  assert.equal(db.prepare('SELECT birth_date FROM students WHERE id=?').bind(kid).first().birth_date, '2018-03-02');
});

test('sửa số phụ huynh khi tài khoản có nhiều con: phải chọn phạm vi; chỉ một em thì anh chị em giữ nguyên', async () => {
  const staff = await as('staff@t.vn'), add = body => go(`/lop/${ids.cls}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form(body) });
  const first = pwOf(await (await add({ name: 'Con Cả', parentName: 'Ba Hai Con', phone: '0987333331' })).text());
  await add({ name: 'Con Lạc', phone: '0987333331' });
  const p = parentOf('0987333331'), [lac] = kidIds('Con Lạc'), [ca] = kidIds('Con Cả');
  const save = extra => go(`/lop/${ids.cls}/hoc-sinh/${lac}/sua`, { cookie: staff, method: 'POST', body: form({ name: 'Con Lạc', [`ten-${p.id}`]: 'Mẹ Lạc', [`sdt-${p.id}`]: '0987333332', ...extra }) });
  assert.equal((await save({})).status, 400);
  assert.ok(pwOf(await (await save({ [`pham-vi-${p.id}`]: 'rieng' })).text()));
  const kids = login => db.prepare('SELECT g.student_id AS id FROM guardians g JOIN accounts a ON a.id=g.parent_id WHERE a.email=?').bind(login).all().results.map(r => r.id);
  assert.deepEqual([kids('0987333331'), kids('0987333332')], [[ca], [lac]]);
  assert.ok((await login('0987333331', first)).headers.get('set-cookie'));   // phụ huynh cũ không bị ảnh hưởng
  // chuyển về số đã có tài khoản: không cấp mật khẩu mới
  const q = parentOf('0987333332');
  const back = await go(`/lop/${ids.cls}/hoc-sinh/${lac}/sua`, { cookie: staff, method: 'POST', body: form({ name: 'Con Lạc', [`ten-${q.id}`]: 'Mẹ Lạc', [`sdt-${q.id}`]: '0987333331' }) });
  assert.equal(pwOf(await back.text()), undefined);
  assert.equal(kids('0987333331').length, 2);
  // cả nhà đổi số
  assert.ok(pwOf(await (await save({ [`sdt-${p.id}`]: '0987333339', [`pham-vi-${p.id}`]: 'tat-ca' })).text()));
  assert.equal(kids('0987333339').length, 2);
  assert.equal(parentOf('0987333331'), null);
});

test('hai em tên chỉ khác dấu ("Lê Ân" / "Lê An"): hỏi lại, không tự gộp; gõ khác hoa thường vẫn là một em', async () => {
  const staff = await as('staff@t.vn'), phone = '0987444441', add = body => go(`/lop/${ids.cls}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ phone, ...body }) });
  const n = () => db.prepare('SELECT COUNT(*) AS n FROM guardians g JOIN accounts a ON a.id=g.parent_id WHERE a.email=?').bind(phone).first().n;
  await add({ name: 'Vũ Ân' });
  assert.match((await add({ name: ' vũ  ân ' })).headers.get('location'), /da-co|vua-them/);
  const ask = await add({ name: 'Vũ An' }), text = await ask.text(), [an] = kidIds('Vũ Ân');
  assert.match(text, /tên gần giống/);
  assert.match(text, new RegExp(`name="trung" value="${an}"`));
  assert.equal(n(), 1);
  assert.match((await add({ name: 'Vũ An', trung: an })).headers.get('location'), /da-co|vua-them/);   // cùng một em
  assert.equal(n(), 1);
  assert.match((await add({ name: 'Vũ An', trung: 'moi' })).headers.get('location'), /da-them/);
  assert.equal(n(), 2);
  // Excel: hai dòng khác dấu trong cùng file là hai em; gần giống em đã có từ trước thì báo để thêm tay
  const csv = 'Họ và tên học sinh,Số điện thoại phụ huynh\nĐỗ Hoà,0987444442\nĐỗ Hoa,0987444442\nVu An,0987444441\n';
  const rows = await parseImport(new File([csv], 'ds.csv'));
  assert.equal(rows.filter(r => r.errors.length).length, 0);
  const r = await (await go(`/lop/${ids.cls}/nhap/xac-nhan`, { cookie: staff, method: 'POST', body: form({ 'du-lieu': JSON.stringify(rows) }) })).text();
  assert.match(r, /2 học sinh vào lớp/);
  assert.match(r, /tên gần giống/);
  assert.equal(n(), 2);
});

test('cấp lại mật khẩu: tải lại trang gửi lại biểu mẫu cũ không sinh mật khẩu thứ hai', async () => {
  const staff = await as('staff@t.vn');
  await go(`/lop/${ids.cls}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ name: 'Bé F Năm', phone: '0987555551' }) });
  const p = parentOf('0987555551'), url = `/lop/${ids.cls}/phu-huynh/${p.id}/mat-khau`;
  assert.match(await tabOf(staff, ids.cls), new RegExp(`${p.id}/mat-khau"[\\s\\S]{0,200}name="ver" value="${p.version}"`));
  const reset = ver => go(url, { cookie: staff, method: 'POST', body: form({ ver }) });
  const password = pwOf(await (await reset(p.version)).text());
  assert.ok(password);
  const again = await reset(p.version);
  assert.equal(again.status, 303);
  assert.match(again.headers.get('location'), /mk-da-cap/);
  assert.ok((await login('0987555551', password)).headers.get('set-cookie'));   // mật khẩu vừa gửi phụ huynh vẫn dùng được
  assert.ok(pwOf(await (await reset(p.version + 1)).text()));                     // bấm lại từ trang mới thì cấp bình thường
});

test('làm tiếp bài trên máy khác: trang làm bài đưa file dự án đã nộp, mỗi em một ngăn lưu', async () => {
  const ph = await as('0912000002'), url = `/lam/${ids.meet[3]}/${ids.binh}`, nop = body => go(`/api/nop/${ids.meet[3]}/${ids.binh}`, { cookie: ph, method: 'POST', body });
  const before = await (await go(url, { cookie: ph })).text();
  assert.match(before, new RegExp(`data-em="${ids.binh}"`));
  assert.doesNotMatch(before, /data-du-an/);
  await nop(submission(quiz)); await nop(submission(lap));
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]), project = JSON.stringify({ zero1Xuong: 1, robot: [], khoi: { blocks: {} } });
  const r = await (await nop(submission({ activity: 'lap-trinh', summary: 'Lập trình: robot "X"' }, [['a.png', png], ['a.zero1.json', project]]))).json();
  const page = await (await go(url, { cookie: ph })).text();
  assert.match(page, new RegExp(`data-du-an="${r.duAn.url}" data-du-an-ma="${r.duAn.id}"`));
  assert.equal(await (await go(r.duAn.url, { cookie: ph })).text(), project);
  assert.equal((await go(r.duAn.url, { cookie: await as('0912000001') })).status, 404);
});

test('CSDL cũ (enrollments chưa có left_at) được thêm cột rời lớp, ghi danh cũ giữ nguyên', async t => {
  const dir2 = await mkdtemp(join(tmpdir(), 'zero1-model-roi-lop-'));
  t.after(() => rm(dir2, { recursive: true, force: true }));
  const file = join(dir2, 'old.sqlite');
  openAccounts(file).close();
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const old = new DatabaseSync(file);
  old.exec(`PRAGMA foreign_keys=OFF; DROP TABLE enrollments;
    CREATE TABLE enrollments (class_id TEXT NOT NULL, student_id TEXT NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (class_id, student_id));
    INSERT INTO enrollments VALUES ('c1','s1',1);`);
  old.close();
  const db2 = openAccounts(file);
  try { assert.deepEqual({ ...db2.prepare('SELECT class_id, left_at FROM enrollments').first() }, { class_id: 'c1', left_at: null }); }
  finally { db2.close(); }
  openAccounts(file).close();
});

// thêm một em mới (phụ huynh mới) vào lớp qua tab Học sinh → { sid, ph: cookie phụ huynh }
async function newKid(classId, name, phone) {
  const r = await go(`/lop/${classId}/hoc-sinh/them`, { cookie: await as('staff@t.vn'), method: 'POST', body: form({ name, phone }) });
  assert.equal(r.status, 200, 'thêm ' + name);
  const password = /class="pw">([a-z2-9]{10})</.exec(await r.text())[1];
  const sid = db.prepare('SELECT s.id FROM students s JOIN guardians g ON g.student_id=s.id JOIN accounts u ON u.id=g.parent_id WHERE u.email=?').bind(phone).first().id;
  return { sid, ph: await as(phone, password) };
}
// lớp ROB 1.2 học mỗi ngày từ 6 ngày trước (buổi 1–5 đã mở bài)
function pastClass(name) {
  const id = crypto.randomUUID(), t = Math.floor(Date.now() / 1000), meet = {};
  db.prepare('INSERT INTO classes(id,name,course,teacher_id,staff_id,created_at) VALUES(?,?,?,?,?,?)').bind(id, name, 'rob12', ids.lan, ids.staff, t).run();
  for (const [i, [s, e]] of buildSchedule(dateInput(t - 6 * 86400), '08:00', 60, 14, new Set([0, 1, 2, 3, 4, 5, 6])).entries()) {
    meet[i + 1] = crypto.randomUUID();
    db.prepare('INSERT INTO meetings(id,class_id,no,starts_at,ends_at) VALUES(?,?,?,?,?)').bind(meet[i + 1], id, i + 1, s, e).run();
  }
  return { id, meet };
}

test('chuyển lớp giữa khoá: bài cũ, điểm, nhận xét còn xem được (phụ huynh: Lớp đã học; giáo viên lớp cũ: đã chuyển lớp); lớp cũ không làm tiếp được', async () => {
  const staff = await as('staff@t.vn'), lan = await as('lan@t.vn');
  const { sid, ph } = await newKid(ids.cls, 'Đỗ Chuyển', '0912000033');
  assert.equal((await go(`/api/nop/${ids.meet[2]}/${sid}`, { cookie: ph, method: 'POST', body: submission(quiz) })).status, 200);
  assert.equal((await go(`/lop/${ids.cls}/buoi/2/hs/${sid}`, { cookie: lan, method: 'POST', body: form({ score: '8', comment: 'Em lắp nhanh, cần soát dây' }) })).status, 303);
  // xoá khỏi lớp cũ (đã có bài) → chỉ đánh dấu rời lớp
  assert.equal((await go(`/lop/${ids.cls}/hoc-sinh/${sid}/xoa`, { cookie: staff, method: 'POST', body: form({}) })).status, 303);
  assert.ok(db.prepare('SELECT left_at FROM enrollments WHERE class_id=? AND student_id=?').bind(ids.cls, sid).first().left_at > 0);
  const B = pastClass('Lớp mới chuyển tới');
  assert.equal((await go(`/lop/${B.id}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ name: 'Đỗ Chuyển', phone: '0912000033' }) })).headers.get('location'), `/lop/${B.id}/hoc-sinh?bao=da-them`);
  const page = await (await go(`/con/${sid}`, { cookie: ph })).text();
  assert.match(page, /Lớp đã học/);
  assert.match(page, /Lớp thử <span class="chip lock">Đã chuyển lớp/);
  assert.match(page, /<b>8<\/b>\/10/);
  assert.match(page, /Em lắp nhanh, cần soát dây/);
  assert.doesNotMatch(page, new RegExp(`/lam/${ids.meet[2]}/`));          // lớp cũ: chỉ xem lại
  assert.match(page, new RegExp(`/lam/${B.meet[1]}/${sid}`));             // lớp mới mở đúng lịch
  assert.equal((await go(`/lam/${ids.meet[2]}/${sid}`, { cookie: ph })).status, 404);
  assert.equal((await go(`/api/nop/${ids.meet[2]}/${sid}`, { cookie: ph, method: 'POST', body: submission(quiz) })).status, 404);
  // giáo viên lớp cũ: buổi có bài → vẫn thấy, chấm / xem được; buổi không có bài → không hiện em; tab Học sinh: mục Đã rời lớp
  assert.match(await (await go(`/lop/${ids.cls}/buoi/2`, { cookie: lan })).text(), /Đỗ Chuyển <span class="chip lock">đã chuyển lớp/);
  assert.doesNotMatch(await (await go(`/lop/${ids.cls}/buoi/3`, { cookie: lan })).text(), /Đỗ Chuyển/);
  assert.equal((await go(`/lop/${ids.cls}/buoi/2/hs/${sid}`, { cookie: lan })).status, 200);
  const tab = await (await go(`/lop/${ids.cls}/hoc-sinh`, { cookie: staff })).text();
  assert.match(tab, /Đã rời lớp<\/b> <span class="mute">1 em/);
  assert.doesNotMatch(tab, /Xoá Đỗ Chuyển khỏi lớp/);
  // thêm lại vào lớp cũ: học tiếp, bài cũ còn nguyên
  await go(`/lop/${ids.cls}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ name: 'Đỗ Chuyển', phone: '0912000033' }) });
  assert.equal(db.prepare('SELECT left_at FROM enrollments WHERE class_id=? AND student_id=?').bind(ids.cls, sid).first().left_at, null);
  assert.equal(db.prepare('SELECT score FROM submissions WHERE meeting_id=? AND student_id=?').bind(ids.meet[2], sid).first().score, 8);
  // em chưa nộp bài nào (thêm nhầm): xoá khỏi lớp là xoá hẳn ghi danh
  await go(`/lop/${B.id}/hoc-sinh/${sid}/xoa`, { cookie: staff, method: 'POST', body: form({}) });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE class_id=? AND student_id=?').bind(B.id, sid).first().n, 0);
});

test('lớp kết thúc: phụ huynh vẫn xem điểm và nhận xét cũ ở mục Lớp đã học, không làm tiếp được', async () => {
  const C = pastClass('Lớp sắp kết thúc');
  const { sid, ph } = await newKid(C.id, 'Vũ Kết', '0912000034');
  assert.equal((await go(`/api/nop/${C.meet[1]}/${sid}`, { cookie: ph, method: 'POST', body: submission(quiz) })).status, 200);
  assert.equal((await go(`/lop/${C.id}/buoi/1/hs/${sid}`, { cookie: await as('lan@t.vn'), method: 'POST', body: form({ score: '7,5', comment: 'Cố gắng thêm phần lập trình' }) })).status, 303);
  db.prepare('UPDATE classes SET closed=1 WHERE id=?').bind(C.id).run();
  const page = await (await go(`/con/${sid}`, { cookie: ph })).text();
  assert.match(page, /Lớp sắp kết thúc <span class="chip lock">Đã kết thúc/);
  assert.match(page, /<b>7,5<\/b>\/10/);
  assert.match(page, /Cố gắng thêm phần lập trình/);
  assert.doesNotMatch(page, /\/lam\//);
  assert.equal((await go(`/lam/${C.meet[1]}/${sid}`, { cookie: ph })).status, 404);
});

test('xoá hẳn dữ liệu một em: chỉ admin, phải gõ lại tên; xoá hồ sơ mọi lớp, bài nộp, luyện thêm, file R2, tài khoản phụ huynh không còn con; có nhật ký không tên', async () => {
  const admin = await as('admin@t.vn'), staff = await as('staff@t.vn');
  const { sid, ph } = await newKid(ids.cls, 'Phạm Xoá', '0912000044');
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const code = { type: 'zero1-btvn-nop', activity: 'lap-trinh', summary: 'Lập trình: robot của em' };
  const url = `/api/nop/${ids.meet[1]}/${sid}`;
  for (const body of [submission(quiz), submission(lap), submission(code, [['robot.png', png]])]) assert.equal((await go(url, { cookie: ph, method: 'POST', body })).status, 200);
  const key = JSON.parse(db.prepare('SELECT files FROM submissions WHERE student_id=?').bind(sid).first().files)[0].key;
  assert.ok(await openFiles(join(dir, 'tep')).get(key));
  const purge = `/lop/${ids.cls}/hoc-sinh/${sid}/xoa-han`;
  assert.equal((await go(purge, { cookie: staff, method: 'POST', body: form({ 'xac-nhan': 'Phạm Xoá' }) })).status, 403);
  assert.doesNotMatch(await (await go(`/lop/${ids.cls}/hoc-sinh/${sid}/sua`, { cookie: staff })).text(), /Xoá hẳn dữ liệu/);
  assert.match(await (await go(`/lop/${ids.cls}/hoc-sinh/${sid}/sua`, { cookie: admin })).text(), /Xoá hẳn dữ liệu/);
  assert.equal((await go(purge, { cookie: admin, method: 'POST', body: form({ 'xac-nhan': 'Phạm Xo' }) })).headers.get('location'), `/lop/${ids.cls}/hoc-sinh/${sid}/sua?bao=xoa-han-sai-ten`);
  assert.ok(db.prepare('SELECT 1 AS ok FROM students WHERE id=?').bind(sid).first());
  assert.equal((await go(purge, { cookie: admin, method: 'POST', body: form({ 'xac-nhan': 'phạm xoá' }) })).headers.get('location'), `/lop/${ids.cls}/hoc-sinh?bao=da-xoa-han`);
  for (const table of ['students WHERE id=?', 'enrollments WHERE student_id=?', 'submissions WHERE student_id=?', 'practice WHERE student_id=?', 'guardians WHERE student_id=?'])
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ' + table).bind(sid).first().n, 0, table);
  assert.equal(await openFiles(join(dir, 'tep')).get(key), null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE email='0912000044'").first().n, 0);
  assert.equal((await go('/con', { cookie: ph })).status, 303);   // phiên của phụ huynh đã bị xoá theo tài khoản
  const log = db.prepare('SELECT deleted_by, detail FROM data_deletions WHERE student_id=?').bind(sid).first();
  assert.equal(log.deleted_by, ids.admin);
  assert.deepEqual(JSON.parse(log.detail), { submissions: 1, practice: 0, enrollments: 1, files: 1, parentAccounts: 1 });
  assert.doesNotMatch(log.detail, /Phạm/);
});

test('favicon: /favicon.ico công khai (cả trang đăng nhập), cache được', async () => {
  const r = await go('/favicon.ico');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control'), /public/);
  const b = new Uint8Array(await r.arrayBuffer());
  assert.deepEqual([...b.slice(0, 4)], [0, 0, 1, 0]);   // ICONDIR
  assert.equal((await go('/btvn/xuong-tu-do/')).status, 303);   // bỏ qua đăng nhập chỉ có ở serve.mjs --render-assets
});

test('bấm gửi 2 lần / F5: tạo lớp không trùng; thêm, sửa học sinh lần sau báo mật khẩu đã cấp ở lần trước', async () => {
  const staff = await as('staff@t.vn');
  const page = await (await go('/lop/them', { cookie: staff })).text();
  const once = /name="once" value="([a-f0-9-]{36})"/.exec(page)[1];
  const body = () => { const b = form({ once, name: 'Lớp bấm đúp', course: 'rob11', start: '2027-02-01', time: '17:30', minutes: '90', count: '14' }); b.append('weekdays', '1'); return b; };
  const [a, b] = await Promise.all([go('/lop/them', { cookie: staff, method: 'POST', body: body() }), go('/lop/them', { cookie: staff, method: 'POST', body: body() })]);
  const c = await go('/lop/them', { cookie: staff, method: 'POST', body: body() });
  assert.deepEqual([a.status, b.status, c.status], [303, 303, 303]);
  assert.equal(new Set([a, b, c].map(r => r.headers.get('location'))).size, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM classes WHERE name='Lớp bấm đúp'").first().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM meetings WHERE class_id=?').bind(once).first().n, 14);
  assert.notEqual(/name="once" value="([a-f0-9-]{36})"/.exec(await (await go('/lop/them', { cookie: staff })).text())[1], once);   // mỗi lần mở form một mã mới

  // thêm học sinh: lần gửi thứ hai không còn "đã ở trong lớp" trống trơn
  const add = () => go(`/lop/${ids.cls}/hoc-sinh/them`, { cookie: staff, method: 'POST', body: form({ name: 'Bé Bấm Đúp', phone: '0986121211' }) });
  const first = await add(), firstText = await first.text(), password = pwOf(firstText);
  assert.ok(password);
  assert.match((await add()).headers.get('location'), /bao=vua-them$/);
  assert.match(await (await go(`/lop/${ids.cls}/hoc-sinh?bao=vua-them`, { cookie: staff })).text(), /Cấp lại mật khẩu/);
  assert.ok((await login('0986121211', password)).headers.get('set-cookie'));

  // sửa học sinh đổi số: gửi lại đúng form cũ (có ph / goc-…) → báo đã đổi ở lần trước, không cấp mật khẩu thứ hai
  const [kid] = kidIds('Bé Bấm Đúp'), p = parentOf('0986121211'), url = `/lop/${ids.cls}/hoc-sinh/${kid}/sua`;
  const editPage = await (await go(url, { cookie: staff })).text();
  assert.match(editPage, new RegExp(`name="goc-${p.id}" value="0986121211"`));
  const save = () => { const f = form({ name: 'Bé Bấm Đúp', ph: p.id, [`goc-${p.id}`]: '0986121211', [`ten-${p.id}`]: 'Mẹ Bé', [`sdt-${p.id}`]: '0986121212' }); return go(url, { cookie: staff, method: 'POST', body: f }); };
  const done = await save(), newPw = pwOf(await done.text());
  assert.ok(newPw);
  const again = await save();
  assert.equal(again.status, 303);
  assert.match(again.headers.get('location'), /bao=doi-so-truoc$/);
  assert.ok((await login('0986121212', newPw)).headers.get('set-cookie'));   // mật khẩu của lần đầu vẫn dùng được
});
