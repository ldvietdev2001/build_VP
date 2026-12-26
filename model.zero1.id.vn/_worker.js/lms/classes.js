// Lớp học (chỉ để quản lý bài về nhà): danh sách, tạo lớp + sinh lịch buổi, sửa lớp, dời buổi / mở bài sớm.
import { esc, fail, html, isId, now, readForm, redirect, str } from './http.js';
import { alert, backLink, flash, page } from './layout.js';
import { COURSES, courseCode, homeworkOf, sessionTitle } from './courses.js';
import { THU, dateInput, day, fromVn, hhmm, longDay, parts, when } from './time.js';

export const isAdmin = user => user.role === 'admin' || user.role === 'dev';
export const canManage = user => isAdmin(user) || user.role === 'staff';
export const canGrade = (user, cls) => isAdmin(user) || (user.role === 'teacher' && cls.teacher_id === user.id);
export const canSchedule = (user, cls) => canManage(user) || (user.role === 'teacher' && cls.teacher_id === user.id);
/** Bài về nhà của buổi đã mở chưa: buổi học đã kết thúc, hoặc giáo viên đã bấm mở sớm. */
export const isOpen = (m, t = now()) => m.open_now === 1 || t >= m.ends_at;

export async function loadClass(c, id) {
  if (!isId(id)) fail(404, 'Không tìm thấy lớp.');
  const cls = await c.db.prepare(`SELECT c.*, t.name AS teacher_name, s.name AS staff_name FROM classes c
    LEFT JOIN accounts t ON t.id=c.teacher_id LEFT JOIN accounts s ON s.id=c.staff_id WHERE c.id=?`).bind(id).first();
  if (!cls) fail(404, 'Không tìm thấy lớp.');
  if (c.user.role === 'teacher' && cls.teacher_id !== c.user.id) fail(403, 'Lớp này do giáo viên khác phụ trách.');
  return cls;
}
export async function loadMeeting(c, cls, no) {
  const m = await c.db.prepare('SELECT * FROM meetings WHERE class_id=? AND no=?').bind(cls.id, Number(no)).first();
  if (!m) fail(404, 'Không tìm thấy buổi học.');
  return m;
}

/** Đầu trang lớp + thanh chuyển mục (Buổi học · Học sinh · Thông tin lớp). */
export function classHeader(c, cls, tab) {
  const tabs = [['buoi', `/lop/${cls.id}`, 'Buổi học'], ['hoc-sinh', `/lop/${cls.id}/hoc-sinh`, 'Học sinh'],
    ...(canManage(c.user) ? [['sua', `/lop/${cls.id}/sua`, 'Thông tin lớp']] : [])];
  return `${backLink('/lop', 'Danh sách lớp')}
<header class="page-head">
  <div><p class="eyebrow">${esc(courseCode(cls.course))} · ${esc(COURSES[cls.course]?.name || '')}</p>
  <h1>${esc(cls.name)}${cls.closed ? ' <span class="chip lock">Đã kết thúc</span>' : ''}</h1>
  <p class="sub">Giáo viên: <b>${esc(cls.teacher_name || 'chưa gán')}</b> · Phụ trách: <b>${esc(cls.staff_name || 'chưa gán')}</b></p></div>
</header>
<nav class="tabs" aria-label="Mục của lớp">${tabs.map(([k, href, label]) => `<a href="${href}"${k === tab ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
${flash(c.url)}`;
}

// ---------- danh sách lớp ----------
export async function list(c) {
  const closed = c.url.searchParams.get('xem') === 'da-ket-thuc' ? 1 : 0;
  const mine = c.user.role === 'teacher';
  const t = now();
  const { results } = await c.db.prepare(`SELECT c.id, c.name, c.course, c.closed, t.name AS teacher_name, s.name AS staff_name,
      (SELECT COUNT(*) FROM enrollments e WHERE e.class_id=c.id AND e.left_at IS NULL) AS students,
      (SELECT MIN(m.starts_at) FROM meetings m WHERE m.class_id=c.id AND m.ends_at>?1) AS next_at,
      (SELECT COUNT(*) FROM meetings m WHERE m.class_id=c.id) AS total,
      (SELECT COUNT(*) FROM meetings m WHERE m.class_id=c.id AND m.ends_at<=?1) AS done,
      (SELECT COUNT(*) FROM submissions sb JOIN meetings m ON m.id=sb.meeting_id JOIN enrollments e ON e.class_id=c.id AND e.student_id=sb.student_id
        WHERE m.class_id=c.id AND sb.submitted_at IS NOT NULL AND (sb.graded_at IS NULL OR sb.submitted_at>sb.graded_at)) AS to_grade
    FROM classes c LEFT JOIN accounts t ON t.id=c.teacher_id LEFT JOIN accounts s ON s.id=c.staff_id
    WHERE c.closed=?2 AND (?3=0 OR c.teacher_id=?4) ORDER BY c.created_at DESC`).bind(t, closed, mine ? 1 : 0, c.user.id).all();
  const cards = results.map(r => `<a class="card link class-card" href="/lop/${r.id}">
    <p class="eyebrow">${esc(courseCode(r.course))}</p>
    <h2>${esc(r.name)}</h2>
    <p class="meta">GV ${esc(r.teacher_name || '—')} · ${r.students} học sinh · đã học ${r.done}/${r.total} buổi</p>
    <p class="meta">${r.next_at ? `Buổi tới: <b>${when(r.next_at)}</b>` : 'Đã học hết các buổi'}</p>
    ${r.to_grade ? `<span class="chip warn">${r.to_grade} bài chờ chấm</span>` : '<span class="chip done">Đã chấm hết</span>'}
  </a>`).join('');
  return html(page({
    user: c.user, title: 'Lớp học', active: 'lop', body: `<header class="page-head">
  <div><h1>Lớp học</h1><p class="sub">${mine ? 'Các lớp bạn dạy' : 'Tất cả lớp của trung tâm'} — bài về nhà tự mở ngay sau mỗi buổi học.</p></div>
  ${canManage(c.user) ? '<div class="actions"><a class="btn primary" href="/lop/them">+ Tạo lớp</a></div>' : ''}
</header>
<nav class="tabs" aria-label="Lọc lớp"><a href="/lop"${closed ? '' : ' aria-current="page"'}>Đang học</a><a href="/lop?xem=da-ket-thuc"${closed ? ' aria-current="page"' : ''}>Đã kết thúc</a></nav>
${flash(c.url)}
${cards ? `<div class="cards">${cards}</div>` : `<div class="card empty"><h2>${closed ? 'Chưa có lớp nào kết thúc' : 'Chưa có lớp nào'}</h2>
  <p class="mute">${canManage(c.user) && !closed ? 'Tạo lớp, chọn khoá và lịch học — hệ thống tự sinh các buổi.' : ''}</p></div>`}`,
  }));
}

// ---------- tạo lớp ----------
async function people(c) {
  const { results } = await c.db.prepare("SELECT id, name, role FROM accounts WHERE role IN ('dev','admin','staff','teacher') AND status='active' AND banned_at IS NULL ORDER BY name").all();
  return { teachers: results.filter(u => u.role === 'teacher'), staff: results.filter(u => u.role !== 'teacher') };
}
const options = (rows, selected, empty) =>
  `<option value="">${empty}</option>` + rows.map(u => `<option value="${u.id}"${u.id === selected ? ' selected' : ''}>${esc(u.name)}</option>`).join('');

function createForm(c, ppl, v, message = '') {
  const wd = new Set((v.weekdays || []).map(String));
  return page({
    user: c.user, title: 'Tạo lớp', active: 'lop', body: `${backLink('/lop', 'Danh sách lớp')}
<header class="page-head"><div><h1>Tạo lớp</h1><p class="sub">Chọn khoá và lịch học. Mỗi buổi học xong, bài về nhà của buổi đó tự mở cho học sinh.</p></div></header>
<form class="card form" method="post" action="/lop/them">
  ${alert(message)}
  <input type="hidden" name="once" value="${esc(v.once || crypto.randomUUID())}">
  <div class="grid2">
    <label class="field"><span>Tên lớp</span><input name="name" value="${esc(v.name)}" maxlength="100" required placeholder="VD: ROB 1.1 – T3 T5 18h"></label>
    <label class="field"><span>Khoá học</span><select name="course" required>${Object.entries(COURSES).map(([k, co]) =>
      `<option value="${k}"${k === v.course ? ' selected' : ''}>${co.code} · ${esc(co.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Giáo viên</span><select name="teacher">${options(ppl.teachers, v.teacher, '— chưa gán —')}</select></label>
    <label class="field"><span>Nhân sự phụ trách</span><select name="staff">${options(ppl.staff, v.staff, '— chưa gán —')}</select></label>
  </div>
  <fieldset class="field"><legend>Học vào các ngày</legend><div class="weekdays">${[1, 2, 3, 4, 5, 6, 0].map(d =>
    `<label class="check"><input type="checkbox" name="weekdays" value="${d}"${wd.has(String(d)) ? ' checked' : ''}><span>${THU[d]}</span></label>`).join('')}</div></fieldset>
  <div class="grid4">
    <label class="field"><span>Ngày học buổi 1 (hoặc trước đó)</span><input type="date" name="start" value="${esc(v.start)}" required></label>
    <label class="field"><span>Giờ vào học</span><input type="time" name="time" value="${esc(v.time)}" required></label>
    <label class="field"><span>Thời lượng (phút)</span><input type="number" name="minutes" value="${esc(v.minutes)}" min="30" max="300" step="5" required></label>
    <label class="field"><span>Số buổi</span><input type="number" name="count" value="${esc(v.count)}" min="1" max="30" required></label>
  </div>
  <p class="mute small">Buổi nghỉ / học bù: sau khi tạo lớp, vào từng buổi bấm <b>Dời buổi</b>.</p>
  <button class="btn primary" type="submit">Tạo lớp</button>
</form>`,
  });
}

/** Lịch các buổi: từ ngày bắt đầu, lấy lần lượt các ngày trong tuần đã chọn. */
export function buildSchedule(start, time, minutes, count, weekdays) {
  const first = fromVn(start, time);
  if (first === null) return null;
  const out = [];
  for (let t = first, i = 0; out.length < count && i < 800; i++, t += 86400) if (weekdays.has(parts(t).wd)) out.push([t, t + minutes * 60]);
  return out;
}

export async function create(c) {
  const ppl = await people(c);
  if (c.request.method !== 'POST') {
    return html(createForm(c, ppl, { course: 'rob11', staff: c.user.role === 'staff' ? c.user.id : '', time: '18:00', minutes: 120, count: 14,
      start: dateInput(now()), weekdays: [] }));
  }
  const f = await readForm(c.request);
  const v = { name: str(f, 'name', 100), course: str(f, 'course', 10), teacher: str(f, 'teacher', 36), staff: str(f, 'staff', 36), start: str(f, 'start', 10),
    once: isId(str(f, 'once', 36)) ? str(f, 'once', 36) : '', time: str(f, 'time', 5), minutes: Number(f.get('minutes')), count: Number(f.get('count')), weekdays: f.getAll('weekdays').map(Number).filter(d => d >= 0 && d <= 6) };
  const bad = msg => html(createForm(c, ppl, v, msg), 400);
  if (!v.name) return bad('Nhập tên lớp.');
  if (!COURSES[v.course]) return bad('Chọn khoá học.');
  if (v.teacher && !ppl.teachers.some(u => u.id === v.teacher)) return bad('Giáo viên không hợp lệ.');
  if (v.staff && !ppl.staff.some(u => u.id === v.staff)) return bad('Nhân sự phụ trách không hợp lệ.');
  if (!v.weekdays.length) return bad('Chọn ít nhất một ngày học trong tuần.');
  if (!Number.isInteger(v.minutes) || v.minutes < 30 || v.minutes > 300) return bad('Thời lượng từ 30 đến 300 phút.');
  if (!Number.isInteger(v.count) || v.count < 1 || v.count > 30) return bad('Số buổi từ 1 đến 30.');
  const slots = buildSchedule(v.start, v.time, v.minutes, v.count, new Set(v.weekdays));
  if (!slots) return bad('Ngày / giờ bắt đầu không hợp lệ.');
  // form mang sẵn một id ngẫu nhiên (once) làm id lớp: bấm gửi 2 lần / F5 thì lần sau gặp lớp đã có → mở lớp đó, không tạo trùng
  const id = v.once || crypto.randomUUID();
  const made = () => c.db.prepare('SELECT 1 FROM classes WHERE id=?').bind(id).first();
  if (v.once && await made()) return redirect(`/lop/${id}?bao=da-tao-lop`);
  try { await c.db.batch([
    c.db.prepare('INSERT INTO classes(id,name,course,teacher_id,staff_id,created_at) VALUES(?,?,?,?,?,?)')
      .bind(id, v.name, v.course, v.teacher || null, v.staff || null, now()),
    ...slots.map(([s, e], i) => c.db.prepare('INSERT INTO meetings(id,class_id,no,starts_at,ends_at) VALUES(?,?,?,?,?)')
      .bind(crypto.randomUUID(), id, i + 1, s, e)),
  ]); } catch (e) { if (!(v.once && await made())) throw e; }   // hai lần gửi chạy song song: lần sau vấp khoá chính
  return redirect(`/lop/${id}?bao=da-tao-lop`);
}

// ---------- trang lớp: các buổi học ----------
export async function show(c, id) {
  const cls = await loadClass(c, id);
  const t = now();
  const { results } = await c.db.prepare(`SELECT m.*,
      (SELECT COUNT(*) FROM submissions sb JOIN enrollments e ON e.class_id=m.class_id AND e.student_id=sb.student_id
        WHERE sb.meeting_id=m.id AND sb.submitted_at IS NOT NULL) AS sent,
      (SELECT COUNT(*) FROM submissions sb JOIN enrollments e ON e.class_id=m.class_id AND e.student_id=sb.student_id
        WHERE sb.meeting_id=m.id AND sb.submitted_at IS NOT NULL AND (sb.graded_at IS NULL OR sb.submitted_at>sb.graded_at)) AS waiting
    FROM meetings m WHERE m.class_id=? ORDER BY m.no`).bind(cls.id).all();
  const students = (await c.db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE class_id=? AND left_at IS NULL').bind(cls.id).first()).n;
  const nextNo = results.find(m => m.ends_at > t)?.no;
  const rows = results.map(m => {
    const hw = homeworkOf(cls.course, m.no);
    const open = isOpen(m, t);
    let state;
    if (!hw) state = '<span class="chip lock">Không có bài về nhà</span>';
    else if (open) state = `<span class="chip open">Đã mở bài</span> <span class="meta">${m.sent}/${students} đã nộp</span>${m.waiting ? ` <span class="chip warn">${m.waiting} chờ chấm</span>` : ''}`;
    else if (t >= m.starts_at) state = `<span class="chip sent">Đang học</span> <span class="meta">bài mở lúc ${hhmm(m.ends_at)}</span>`;
    else state = `<span class="chip lock">Bài mở lúc ${hhmm(m.ends_at)} ${day(m.ends_at)}</span>`;
    return `<li class="row${m.no === nextNo ? ' next' : ''}">
  <div class="row-main"><p class="row-title"><span class="no">${m.no}</span>${esc(sessionTitle(cls.course, m.no))}</p>
    <p class="meta">${longDay(m.starts_at)} · ${hhmm(m.starts_at)}–${hhmm(m.ends_at)}${hw ? ` · Bài: <a href="${hw.url}" target="_blank" rel="noopener">${esc(hw.title)}</a>${hw.kind === 'co-dinh' ? ' <span class="tag">bài cố định</span>' : ''}` : ''}</p>
    <p>${state}</p></div>
  <div class="row-side">${hw ? `<a class="btn small${open ? ' primary' : ''}" href="/lop/${cls.id}/buoi/${m.no}">${open ? 'Bài nộp & chấm' : 'Xem'}</a>` : ''}
    ${canSchedule(c.user, cls) ? `<a class="btn small ghost" href="/lop/${cls.id}/buoi/${m.no}/sua">Dời buổi</a>` : ''}</div>
</li>`;
  }).join('');
  return html(page({
    user: c.user, title: cls.name, active: 'lop', body: `${classHeader(c, cls, 'buoi')}
<ol class="list meetings">${rows}</ol>`,
  }));
}

// ---------- sửa thông tin lớp ----------
export async function edit(c, id) {
  const cls = await loadClass(c, id);
  const ppl = await people(c);
  let message = '';
  if (c.request.method === 'POST') {
    const f = await readForm(c.request);
    const name = str(f, 'name', 100), teacher = str(f, 'teacher', 36), staff = str(f, 'staff', 36), closed = f.get('closed') === '1' ? 1 : 0;
    if (!name) message = 'Nhập tên lớp.';
    else if (teacher && !ppl.teachers.some(u => u.id === teacher)) message = 'Giáo viên không hợp lệ.';
    else if (staff && !ppl.staff.some(u => u.id === staff)) message = 'Nhân sự phụ trách không hợp lệ.';
    else {
      await c.db.prepare('UPDATE classes SET name=?, teacher_id=?, staff_id=?, closed=? WHERE id=?').bind(name, teacher || null, staff || null, closed, cls.id).run();
      return redirect(`/lop/${cls.id}/sua?bao=da-luu`);
    }
  }
  return html(page({
    user: c.user, title: 'Thông tin lớp', active: 'lop', body: `${classHeader(c, cls, 'sua')}
<form class="card form" method="post" action="/lop/${cls.id}/sua">
  ${alert(message)}
  <div class="grid2">
    <label class="field"><span>Tên lớp</span><input name="name" value="${esc(cls.name)}" maxlength="100" required></label>
    <label class="field"><span>Khoá học</span><input value="${esc(courseCode(cls.course))} · ${esc(COURSES[cls.course]?.name || '')}" disabled></label>
    <label class="field"><span>Giáo viên</span><select name="teacher">${options(ppl.teachers, cls.teacher_id, '— chưa gán —')}</select></label>
    <label class="field"><span>Nhân sự phụ trách</span><select name="staff">${options(ppl.staff, cls.staff_id, '— chưa gán —')}</select></label>
  </div>
  <label class="check"><input type="checkbox" name="closed" value="1"${cls.closed ? ' checked' : ''}><span>Lớp đã kết thúc — phụ huynh không còn thấy bài của lớp này</span></label>
  <button class="btn primary" type="submit">Lưu</button>
</form>`,
  }));
}

// ---------- dời buổi / mở bài sớm ----------
export async function editMeeting(c, id, no) {
  const cls = await loadClass(c, id);
  if (!canSchedule(c.user, cls)) fail(403, 'Bạn không sửa được lịch của lớp này.');
  const m = await loadMeeting(c, cls, no);
  let message = '';
  const v = { date: dateInput(m.starts_at), time: hhmm(m.starts_at), minutes: Math.round((m.ends_at - m.starts_at) / 60), open: m.open_now === 1 };
  if (c.request.method === 'POST') {
    const f = await readForm(c.request);
    if (f.get('mo-ngay') === '1') {
      await c.db.prepare('UPDATE meetings SET open_now=1 WHERE id=?').bind(m.id).run();
      return redirect(`/lop/${cls.id}/buoi/${m.no}?bao=da-mo`);
    }
    Object.assign(v, { date: str(f, 'date', 10), time: str(f, 'time', 5), minutes: Number(f.get('minutes')), open: f.get('open') === '1' });
    const start = fromVn(v.date, v.time);
    if (start === null) message = 'Ngày / giờ không hợp lệ.';
    else if (!Number.isInteger(v.minutes) || v.minutes < 30 || v.minutes > 300) message = 'Thời lượng từ 30 đến 300 phút.';
    else {
      await c.db.prepare('UPDATE meetings SET starts_at=?, ends_at=?, open_now=? WHERE id=?').bind(start, start + v.minutes * 60, v.open ? 1 : 0, m.id).run();
      return redirect(`/lop/${cls.id}?bao=da-luu`);
    }
  }
  const hw = homeworkOf(cls.course, m.no);
  return html(page({
    user: c.user, title: 'Dời buổi', active: 'lop', body: `${backLink(`/lop/${cls.id}`, cls.name)}
<header class="page-head"><div><p class="eyebrow">Buổi ${m.no}</p><h1>${esc(sessionTitle(cls.course, m.no))}</h1>
  <p class="sub">Hiện tại: ${longDay(m.starts_at)} · ${hhmm(m.starts_at)}–${hhmm(m.ends_at)}</p></div></header>
<form class="card form" method="post" action="/lop/${cls.id}/buoi/${m.no}/sua">
  ${alert(message)}
  <div class="grid4">
    <label class="field"><span>Ngày học</span><input type="date" name="date" value="${esc(v.date)}" required></label>
    <label class="field"><span>Giờ vào học</span><input type="time" name="time" value="${esc(v.time)}" required></label>
    <label class="field"><span>Thời lượng (phút)</span><input type="number" name="minutes" value="${esc(v.minutes)}" min="30" max="300" step="5" required></label>
  </div>
  ${hw ? `<label class="check"><input type="checkbox" name="open" value="1"${v.open ? ' checked' : ''}><span>Mở bài về nhà ngay, không đợi hết buổi học</span></label>
  <p class="mute small">Bình thường bài <b>${esc(hw.title)}</b> tự mở khi buổi học kết thúc.</p>` : '<p class="mute small">Buổi này không có bài về nhà.</p>'}
  <button class="btn primary" type="submit">Lưu lịch</button>
</form>`,
  }));
}

