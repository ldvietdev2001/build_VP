// Học sinh của lớp: thêm từng em, nhập từ Excel theo mẫu, tài khoản phụ huynh (đăng nhập bằng số điện thoại), cấp lại mật khẩu.
import { esc, fail, fold, html, isId, now, readForm, readMultipart, redirect, sameName, str } from './http.js';
import { alert, backLink, credentialCard, page } from './layout.js';
import { canManage, classHeader, loadClass } from './classes.js';
import { generatePassword, normalizePhone } from './tai-khoan.js';
import { hashPassword } from '../password.js';
import { birthDate, showDate } from './time.js';
import { XLSX_TYPE, readCsv, readXlsx, writeXlsx } from './xlsx.js';

/** Sắp tên kiểu Việt: theo tên (chữ cuối) rồi tới họ đệm. */
export const byVnName = (a, b) => {
  const key = n => { const w = fold(n).split(' '); return w[w.length - 1] + ' ' + w.join(' '); };
  return key(a.name).localeCompare(key(b.name));
};

// ---------- mẫu Excel ----------
export const TEMPLATE_COLUMNS = [
  { header: 'STT', width: 6 },
  { header: 'Họ và tên học sinh (*)', width: 28 },
  { header: 'Ngày sinh (dd/mm/yyyy)', width: 22 },
  { header: 'Họ và tên phụ huynh', width: 28 },
  { header: 'Số điện thoại phụ huynh (*)', width: 26 },
  { header: 'Ghi chú', width: 30 },
];
export function templateBytes() {
  return writeXlsx([
    { name: 'Học sinh', columns: TEMPLATE_COLUMNS, rows: [], note: 'Điền từ dòng 3. Cột có (*) là bắt buộc. Không đổi tên cột, không thêm dòng trống ở giữa.' },
    { name: 'Hướng dẫn', columns: [{ header: 'Cột', width: 30 }, { header: 'Cách điền', width: 70 }, { header: 'Ví dụ', width: 26 }], rows: [
      ['Họ và tên học sinh (*)', 'Họ tên đầy đủ, có dấu.', 'Nguyễn Minh Anh'],
      ['Ngày sinh (dd/mm/yyyy)', 'Không bắt buộc. Ngày/tháng/năm.', '03/05/2018'],
      ['Họ và tên phụ huynh', 'Không bắt buộc. Để trống thì ghi "Phụ huynh <tên học sinh>".', 'Trần Thu Hà'],
      ['Số điện thoại phụ huynh (*)', 'Số di động 10 số. Đây là tên đăng nhập của phụ huynh. Anh/chị em ruột dùng chung một số → một tài khoản thấy được cả các con.', '0912345678'],
      ['Ghi chú', 'Không bắt buộc.', 'Học bù từ lớp T7'],
      ['', '', ''],
      ['Sau khi nhập', 'Hệ thống tạo tài khoản cho phụ huynh mới và cho tải danh sách mật khẩu. Số điện thoại đã có tài khoản thì giữ nguyên mật khẩu cũ.', ''],
    ] },
  ]);
}
export function template() {
  return new Response(templateBytes(), { headers: { 'Content-Type': XLSX_TYPE, 'Content-Disposition': "attachment; filename*=UTF-8''mau-nhap-hoc-sinh.xlsx",
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

// ---------- kiểm tra một dòng ----------
function checkRow(raw) {
  const name = String(raw.name ?? '').replace(/\s+/g, ' ').trim();
  const parentName = String(raw.parentName ?? '').replace(/\s+/g, ' ').trim();
  const note = String(raw.note ?? '').trim().slice(0, 200);
  const errors = [];
  if (!name) errors.push('thiếu tên học sinh');
  else if (name.length > 100) errors.push('tên học sinh quá dài');
  if (parentName.length > 100) errors.push('tên phụ huynh quá dài');
  const phone = normalizePhone(raw.phone);
  if (!String(raw.phone ?? '').trim()) errors.push('thiếu số điện thoại');
  else if (!phone) errors.push(`số điện thoại "${String(raw.phone).slice(0, 20)}" không hợp lệ`);
  const birth = birthDate(raw.birth);
  if (birth === null) errors.push(`ngày sinh "${String(raw.birth).slice(0, 20)}" không đúng dd/mm/yyyy`);
  return { name, parentName, phone, birth: birth || '', note, errors };
}

/**
 * Thêm một học sinh vào lớp: tìm / tạo tài khoản phụ huynh theo số điện thoại, tìm con cùng tên của phụ huynh đó (không thì tạo mới),
 * rồi ghi danh vào lớp. Trả về { status: 'them' | 'da-co' | 'loi' | 'hoi', password? (chỉ khi vừa tạo phụ huynh) }.
 * 'hoi': phụ huynh đã có em tên gần giống (chỉ khác dấu: "Lê Ân" / "Lê An") hoặc trùng tên mà khác ngày sinh — chưa ghi gì, `near` là các em đó;
 * gọi lại với `pick` = id của em (cùng một em) hoặc 'moi' (em khác). `batch`: id các em đã xử lý trong cùng một lần nhập — không hỏi lại với các em này.
 */
export async function enroll(db, classId, row, { pick = '', batch = null } = {}) {
  let parent = await db.prepare('SELECT id, name, role FROM accounts WHERE email=?').bind(row.phone).first();
  let password = null;
  if (parent && parent.role !== 'parent') return { status: 'loi', error: 'số điện thoại trùng tài khoản giáo viên / nhân sự' };
  if (!parent) {
    password = generatePassword();
    const id = crypto.randomUUID(), name = row.parentName || `Phụ huynh ${row.name}`;
    const done = await db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,'parent','active') ON CONFLICT(email) DO NOTHING")
      .bind(id, name, row.phone, await hashPassword(password)).run();
    if (done.meta.changes) parent = { id, name };
    else { password = null; parent = await db.prepare("SELECT id, name FROM accounts WHERE email=? AND role='parent'").bind(row.phone).first();
    if (!parent) return { status: 'loi', error: 'số điện thoại trùng tài khoản giáo viên / nhân sự' }; }
  }
  const { results: kids } = await db.prepare('SELECT s.id, s.name, s.birth_date FROM guardians g JOIN students s ON s.id=g.student_id WHERE g.parent_id=?')
    .bind(parent.id).all();
  let student = null;
  if (pick !== 'moi') {
    const otherBirth = k => row.birth && k.birth_date && row.birth !== k.birth_date;
    student = kids.find(k => k.id === pick) || kids.find(k => sameName(k.name, row.name) && !otherBirth(k)) || null;
    if (!student) {
      const near = kids.filter(k => fold(k.name) === fold(row.name) && !batch?.has(k.id));
      if (near.length) return { status: 'hoi', near };
    }
  }
  if (!student) {
    student = { id: crypto.randomUUID(), name: row.name };
    await db.batch([
      db.prepare('INSERT INTO students(id,name,birth_date,note,created_at) VALUES(?,?,?,?,?)').bind(student.id, row.name, row.birth || null, row.note || null, now()),
      db.prepare('INSERT INTO guardians(parent_id,student_id) VALUES(?,?)').bind(parent.id, student.id),
    ]);
  } else if (row.birth && !student.birth_date) {
    await db.prepare('UPDATE students SET birth_date=? WHERE id=?').bind(row.birth, student.id).run();
  }
  const added = await db.prepare('INSERT INTO enrollments(class_id,student_id,joined_at) VALUES(?,?,?) ON CONFLICT DO NOTHING')
    .bind(classId, student.id, now()).run();
  batch?.add(student.id);
  return { status: added.meta.changes ? 'them' : 'da-co', student, parent: { ...parent, login: row.phone }, password };
}

// ---------- tab học sinh ----------
export async function tab(c, id, extra = {}) {
  const cls = await loadClass(c, id);
  const manage = canManage(c.user);
  const { results: kids } = await c.db.prepare(`SELECT s.id, s.name, s.birth_date, s.note FROM enrollments e JOIN students s ON s.id=e.student_id
    WHERE e.class_id=?`).bind(cls.id).all();
  const { results: links } = await c.db.prepare(`SELECT g.student_id, u.id, u.name, u.email AS login, u.version, u.status='active' AND u.banned_at IS NULL AS active FROM enrollments e
    JOIN guardians g ON g.student_id=e.student_id JOIN accounts u ON u.id=g.parent_id WHERE e.class_id=? ORDER BY u.name`).bind(cls.id).all();
  const { results: counts } = await c.db.prepare(`SELECT p.student_id, COUNT(*) AS n FROM enrollments e JOIN practice p ON p.student_id=e.student_id
    WHERE e.class_id=? GROUP BY p.student_id`).bind(cls.id).all();
  const practiced = new Map(counts.map(r => [r.student_id, r.n]));
  kids.sort(byVnName);
  const rows = kids.map((s, i) => {
    const parents = links.filter(p => p.student_id === s.id);
    return `<li class="row">
  <div class="row-main"><p class="row-title"><span class="no">${i + 1}</span>${esc(s.name)}</p>
    <p class="meta">${s.birth_date ? 'Sinh ' + showDate(s.birth_date) : 'Chưa có ngày sinh'}${s.note ? ' · ' + esc(s.note) : ''}
      · <a href="/lop/${cls.id}/hoc-sinh/${s.id}">${practiced.get(s.id) ? `Luyện thêm ${practiced.get(s.id)} bài` : 'Chưa luyện thêm'}</a></p>
    ${parents.map(p => `<div class="parent"><span>👤 ${esc(p.name)} · <a href="tel:${esc(p.login)}">${esc(p.login)}</a>${p.active ? '' : ' <span class="chip lock">đã khoá</span>'}</span>
      ${manage ? `<form method="post" action="/lop/${cls.id}/phu-huynh/${p.id}/mat-khau" data-confirm="Cấp mật khẩu mới cho ${esc(p.name)}? Mật khẩu cũ sẽ không dùng được nữa.">
        <input type="hidden" name="ver" value="${p.version}"><button class="link" type="submit">Cấp lại mật khẩu</button></form>` : ''}</div>`).join('')}
  </div>
  ${manage ? `<div class="row-side"><a class="btn small ghost" href="/lop/${cls.id}/hoc-sinh/${s.id}/sua">Sửa</a><form method="post" action="/lop/${cls.id}/hoc-sinh/${s.id}/xoa" data-confirm="Xoá ${esc(s.name)} khỏi lớp ${esc(cls.name)}? Bài đã nộp vẫn được giữ.">
    <button class="btn small ghost danger" type="submit">Xoá khỏi lớp</button></form></div>` : ''}
</li>`;
  }).join('');
  const v = extra.values || {};
  const addForm = manage ? `<details class="card add"${extra.message || extra.near ? ' open' : ''}><summary><b>+ Thêm học sinh</b> <span class="mute">từng em</span></summary>
  <form class="form" method="post" action="/lop/${cls.id}/hoc-sinh/them">
    ${alert(extra.message)}
    <div class="grid2">
      <label class="field"><span>Họ và tên học sinh</span><input name="name" value="${esc(v.name)}" maxlength="100" required></label>
      <label class="field"><span>Ngày sinh (không bắt buộc)</span><input name="birth" value="${esc(v.birth)}" placeholder="dd/mm/yyyy" maxlength="10"></label>
      <label class="field"><span>Họ và tên phụ huynh</span><input name="parentName" value="${esc(v.parentName)}" maxlength="100"></label>
      <label class="field"><span>Số điện thoại phụ huynh (tên đăng nhập)</span><input name="phone" value="${esc(v.phone)}" inputmode="tel" maxlength="20" required></label>
    </div>
    ${extra.near ? `<fieldset class="choice" role="alert"><p>Phụ huynh này đã có em tên gần giống. "${esc(v.name)}" là:</p>
      ${extra.near.map(k => `<label class="check"><input type="radio" name="trung" value="${k.id}" required><span>Cùng một em với <b>${esc(k.name)}</b>${k.birth_date ? ` (sinh ${showDate(k.birth_date)})` : ''}</span></label>`).join('')}
      <label class="check"><input type="radio" name="trung" value="moi" required><span>Em khác — tạo hồ sơ mới</span></label></fieldset>` : ''}
    <p class="mute small">Số điện thoại đã có tài khoản (vd. anh / chị của em đang học) thì dùng chung tài khoản đó, không cấp mật khẩu mới.</p>
    <button class="btn primary" type="submit">Thêm vào lớp</button>
  </form></details>` : '';
  return html(page({
    user: c.user, title: cls.name, active: 'lop', body: `${classHeader(c, cls, 'hoc-sinh')}
${extra.cred || ''}
<div class="toolbar"><p class="sub"><b>${kids.length}</b> học sinh</p>
  ${manage ? `<div class="actions"><a class="btn" href="/lop/${cls.id}/nhap">Nhập từ Excel</a><a class="btn ghost" href="/mau-nhap-hoc-sinh.xlsx">Tải file mẫu</a></div>` : ''}</div>
${addForm}
${rows ? `<ol class="list">${rows}</ol>` : `<div class="card empty"><h2>Lớp chưa có học sinh</h2><p class="mute">${manage ? 'Thêm từng em hoặc nhập cả lớp từ file Excel theo mẫu.' : 'Nhân sự phụ trách sẽ thêm học sinh vào lớp.'}</p></div>`}`,
  }));
}

export async function add(c, id) {
  const cls = await loadClass(c, id);
  const f = await readForm(c.request);
  const values = { name: str(f, 'name', 120), birth: str(f, 'birth', 20), parentName: str(f, 'parentName', 120), phone: str(f, 'phone', 30) };
  const row = checkRow(values);
  if (row.errors.length) return tab(c, cls.id, { message: 'Chưa thêm được: ' + row.errors.join(', ') + '.', values });
  const pick = str(f, 'trung', 36);
  const r = await enroll(c.db, cls.id, row, { pick });
  if (r.status === 'hoi') return tab(c, cls.id, { near: r.near, values });
  if (r.status === 'loi') return tab(c, cls.id, { message: 'Chưa thêm được: ' + r.error + '.', values });
  if (r.password) {
    return tab(c, cls.id, { cred: `<div class="flash ok">Đã thêm <b>${esc(row.name)}</b> và tạo tài khoản cho phụ huynh.</div>` +
      credentialCard({ who: 'phụ huynh', login: r.parent.login, password: r.password, origin: c.url.origin }) });
  }
  return redirect(`/lop/${cls.id}/hoc-sinh?bao=${r.status === 'them' ? 'da-them' : 'da-co'}`);
}

export async function remove(c, id, studentId) {
  const cls = await loadClass(c, id);
  if (!isId(studentId)) fail(404, 'Không tìm thấy học sinh.');
  await readForm(c.request, 1024);
  await c.db.prepare('DELETE FROM enrollments WHERE class_id=? AND student_id=?').bind(cls.id, studentId).run();
  return redirect(`/lop/${cls.id}/hoc-sinh?bao=da-xoa`);
}

export async function resetParent(c, id, parentId) {
  const cls = await loadClass(c, id);
  if (!isId(parentId)) fail(404, 'Không tìm thấy phụ huynh.');
  // ver: số phiên bản tài khoản lúc hiện nút. Tải lại trang (F5) gửi lại biểu mẫu cũ thì số này đã cũ → không sinh thêm mật khẩu làm hỏng mật khẩu vừa gửi phụ huynh
  const version = Number(str(await readForm(c.request, 1024), 'ver', 12)) || 0;
  const parent = await c.db.prepare(`SELECT u.id, u.name, u.email AS login FROM accounts u WHERE u.id=? AND u.role='parent'
    AND EXISTS (SELECT 1 FROM guardians g JOIN enrollments e ON e.student_id=g.student_id WHERE g.parent_id=u.id AND e.class_id=?)`).bind(parentId, cls.id).first();
  if (!parent) fail(404, 'Phụ huynh này không có con trong lớp.');
  const password = generatePassword();
  const done = await c.db.prepare("UPDATE accounts SET password_hash=?, version=version+1 WHERE id=? AND role='parent' AND version=?")
    .bind(await hashPassword(password), parent.id, version).run();
  if (!done.meta.changes) return redirect(`/lop/${cls.id}/hoc-sinh?bao=mk-da-cap`);
  return tab(c, cls.id, { cred: `<div class="flash ok">Đã cấp mật khẩu mới cho <b>${esc(parent.name)}</b>. Các máy đang đăng nhập bằng mật khẩu cũ sẽ bị đăng xuất.</div>` +
    credentialCard({ who: 'phụ huynh', login: parent.login, password, origin: c.url.origin }) });
}

// ---------- sửa thông tin học sinh / phụ huynh ----------
const kidsOf = async (db, parentId) => (await db.prepare('SELECT s.id, s.name FROM guardians g JOIN students s ON s.id=g.student_id WHERE g.parent_id=?').bind(parentId).all()).results;
const move = (db, from, to, studentId) => [
  db.prepare('INSERT INTO guardians(parent_id,student_id) VALUES(?,?) ON CONFLICT DO NOTHING').bind(to, studentId),
  db.prepare('DELETE FROM guardians WHERE parent_id=? AND student_id=?').bind(from, studentId),
];

/**
 * Đổi số điện thoại phụ huynh `parent` của em `kid`. Hồ sơ học sinh giữ nguyên id nên bài đã nộp, điểm, nhận xét còn đủ; số cũ không còn thấy em.
 *  - số mới đã có tài khoản phụ huynh: chuyển em (hoặc cả các con khi `all`) sang tài khoản đó, dùng mật khẩu sẵn có;
 *  - số mới chưa có tài khoản: `all` → đổi tên đăng nhập của chính tài khoản này; không `all` → tạo tài khoản mới cho riêng em. Cả hai đều cấp mật khẩu mới
 *    (người giữ số cũ biết mật khẩu cũ) và các máy đang đăng nhập bị thoát.
 */
async function changePhone(db, { parent, kid, phone, name, all }) {
  const taken = { error: `số ${phone} trùng tài khoản giáo viên / nhân sự` };
  const target = await db.prepare('SELECT id, name, role FROM accounts WHERE email=?').bind(phone).first();
  if (target && target.role !== 'parent') return taken;
  const moving = all ? await kidsOf(db, parent.id) : [kid];
  if (target) {
    const there = await kidsOf(db, target.id);
    const twin = moving.find(k => there.some(t => t.id !== k.id && sameName(t.name, k.name)));
    if (twin) return { error: `phụ huynh số ${phone} đã có một em tên "${twin.name}" — nếu là hồ sơ thêm nhầm thì đổi tên em đó trước` };
    await db.batch(moving.flatMap(k => move(db, parent.id, target.id, k.id)));
    return { linked: target };
  }
  const password = generatePassword(), hash = await hashPassword(password);
  if (all) {
    const done = await db.prepare(`UPDATE accounts SET email=?1, name=?2, password_hash=?3, version=version+1 WHERE id=?4 AND role='parent'
      AND NOT EXISTS (SELECT 1 FROM accounts WHERE email=?1)`).bind(phone, name, hash, parent.id).run();
    return done.meta.changes ? { password, name } : { error: `số ${phone} vừa được dùng cho tài khoản khác` };
  }
  const id = crypto.randomUUID();
  const done = await db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,'parent','active') ON CONFLICT(email) DO NOTHING").bind(id, name, phone, hash).run();
  if (!done.meta.changes) return { error: `số ${phone} vừa được dùng cho tài khoản khác` };
  await db.batch(move(db, parent.id, id, kid.id));
  return { password, name };
}

/** /lop/:id/hoc-sinh/:sid/sua — nhân sự sửa tên, ngày sinh, ghi chú của em và tên / số điện thoại phụ huynh nhập sai. */
export async function edit(c, id, studentId) {
  const cls = await loadClass(c, id);
  const kid = isId(studentId) ? await c.db.prepare('SELECT s.id, s.name, s.birth_date, s.note FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=? AND s.id=?')
    .bind(cls.id, studentId).first() : null;
  if (!kid) fail(404, 'Học sinh không có trong lớp.');
  const { results: parents } = await c.db.prepare("SELECT u.id, u.name, u.email AS login FROM guardians g JOIN accounts u ON u.id=g.parent_id WHERE g.student_id=? AND u.role='parent' ORDER BY u.name")
    .bind(kid.id).all();
  for (const p of parents) p.others = (await kidsOf(c.db, p.id)).filter(k => k.id !== kid.id);
  const show = (message = '', f = null, status = 200) => {
    const v = (key, value) => esc(f ? str(f, key, 200) : value);
    return html(page({ user: c.user, title: 'Sửa thông tin ' + kid.name, active: 'lop', body: `${backLink(`/lop/${cls.id}/hoc-sinh`, 'Học sinh của lớp ' + cls.name)}
<header class="page-head"><div><p class="eyebrow">${esc(cls.name)}</p><h1>Sửa thông tin ${esc(kid.name)}</h1>
  <p class="sub">Bài đã nộp, điểm và nhận xét của em được giữ nguyên.</p></div></header>
<form class="card form" method="post" action="/lop/${cls.id}/hoc-sinh/${kid.id}/sua">
  ${alert(message)}
  <div class="grid2">
    <label class="field"><span>Họ và tên học sinh</span><input name="name" value="${v('name', kid.name)}" maxlength="100" required></label>
    <label class="field"><span>Ngày sinh (không bắt buộc)</span><input name="birth" value="${v('birth', kid.birth_date ? showDate(kid.birth_date) : '')}" placeholder="dd/mm/yyyy" maxlength="10"></label>
    <label class="field"><span>Ghi chú</span><input name="note" value="${v('note', kid.note || '')}" maxlength="200"></label>
  </div>
  ${parents.map(p => `<h2>Phụ huynh</h2><div class="grid2">
    <label class="field"><span>Họ và tên phụ huynh</span><input name="ten-${p.id}" value="${v('ten-' + p.id, p.name)}" maxlength="100" required></label>
    <label class="field"><span>Số điện thoại (tên đăng nhập)</span><input name="sdt-${p.id}" value="${v('sdt-' + p.id, p.login)}" inputmode="tel" maxlength="20" required></label>
  </div>
  ${p.others.length ? `<fieldset class="choice"><p>Tài khoản này còn có ${esc(p.others.map(k => k.name).join(', '))}. Nếu đổi số điện thoại thì áp dụng cho:</p>
    <label class="check"><input type="radio" name="pham-vi-${p.id}" value="tat-ca"${f?.get('pham-vi-' + p.id) === 'tat-ca' ? ' checked' : ''}><span>Tất cả các con — phụ huynh đổi số</span></label>
    <label class="check"><input type="radio" name="pham-vi-${p.id}" value="rieng"${f?.get('pham-vi-' + p.id) === 'rieng' ? ' checked' : ''}><span>Chỉ ${esc(kid.name)} — em bị gắn nhầm vào số này</span></label></fieldset>` : ''}`).join('')}
  <p class="mute small">Đổi sang số chưa có tài khoản thì hệ thống cấp <b>mật khẩu mới</b>, chỉ hiện một lần. Người giữ số cũ không còn xem được em.</p>
  <button class="btn primary" type="submit">Lưu</button> <a class="btn ghost" href="/lop/${cls.id}/hoc-sinh">Huỷ</a>
</form>` }), status);
  };
  if (c.request.method !== 'POST') return show();

  const f = await readForm(c.request);
  const row = checkRow({ name: str(f, 'name', 120), birth: str(f, 'birth', 20), note: str(f, 'note', 200), phone: '0900000000' });   // số điện thoại kiểm riêng từng phụ huynh
  const errors = [...row.errors], changes = [];
  for (const p of parents) {
    const name = str(f, 'ten-' + p.id, 120).replace(/\s+/g, ' '), raw = str(f, 'sdt-' + p.id, 30), phone = normalizePhone(raw), scope = f.get('pham-vi-' + p.id);
    if (!name || name.length > 100) errors.push('tên phụ huynh trống hoặc quá dài');
    if (!phone) errors.push(`số điện thoại "${raw.slice(0, 20)}" không hợp lệ`);
    if (phone && phone !== p.login && p.others.length && scope !== 'tat-ca' && scope !== 'rieng') errors.push('chọn đổi số cho tất cả các con hay chỉ em này');
    if (p.others.some(k => sameName(k.name, row.name))) errors.push(`phụ huynh này đã có em khác tên "${row.name}"`);
    changes.push({ parent: p, name, phone, all: !p.others.length || scope === 'tat-ca' });
  }
  if (new Set(changes.map(x => x.phone)).size !== changes.length) errors.push('hai phụ huynh trùng số điện thoại');
  if (errors.length) return show('Chưa lưu: ' + errors.join(', ') + '.', f, 400);

  await c.db.prepare('UPDATE students SET name=?, birth_date=?, note=? WHERE id=?').bind(row.name, row.birth || null, row.note || null, kid.id).run();
  const cards = [], notes = [];
  for (const x of changes) {
    if (x.phone === x.parent.login) {
      if (x.name !== x.parent.name) await c.db.prepare("UPDATE accounts SET name=? WHERE id=? AND role='parent'").bind(x.name, x.parent.id).run();
      continue;
    }
    const r = await changePhone(c.db, { parent: x.parent, kid: { id: kid.id, name: row.name }, phone: x.phone, name: x.name, all: x.all });
    if (r.error) return show('Đã lưu thông tin học sinh nhưng chưa đổi được số điện thoại: ' + r.error + '.', f, 400);
    if (r.linked) notes.push(`<div class="flash ok">Đã chuyển sang tài khoản sẵn có của <b>${esc(r.linked.name)}</b> (${esc(x.phone)}) — phụ huynh dùng mật khẩu đang có.</div>`);
    else cards.push(`<div class="flash ok">Đã đổi số điện thoại phụ huynh thành <b>${esc(x.phone)}</b>. Số cũ ${esc(x.parent.login)} không còn xem được em.</div>` +
      credentialCard({ who: 'phụ huynh', login: x.phone, password: r.password, origin: c.url.origin }));
  }
  return cards.length || notes.length ? tab(c, cls.id, { cred: notes.join('') + cards.join('') }) : redirect(`/lop/${cls.id}/hoc-sinh?bao=da-sua-hs`);
}

// ---------- nhập Excel ----------
function mapColumns(header) {
  const h = header.map(x => fold(x));
  const find = test => h.findIndex(test);
  const cols = {
    name: find(x => x.includes('hoc sinh') && (x.includes('ten') || x.includes('ho'))),
    birth: find(x => x.includes('ngay sinh')),
    parentName: find(x => x.includes('phu huynh') && x.includes('ten')),
    phone: find(x => x.includes('dien thoai') || x.includes('sdt')),
    note: find(x => x.includes('ghi chu')),
  };
  if (cols.name < 0) cols.name = find(x => x === 'ho va ten' || x === 'ho ten' || x === 'ten');
  return cols;
}

/** File → các dòng đã kiểm tra. Lỗi định dạng → Error có thông báo cho người dùng. */
export async function parseImport(file) {
  const name = (file.name || '').toLowerCase();
  const bytes = await file.arrayBuffer();
  let rows;
  try {
    rows = name.endsWith('.csv') ? readCsv(new TextDecoder().decode(bytes)) : await readXlsx(bytes, 'Học sinh');
  } catch (e) {
    throw new Error(name.endsWith('.xls') ? 'File .xls (Excel cũ) chưa đọc được — mở bằng Excel rồi "Lưu thành" .xlsx.' : 'Không đọc được file: ' + e.message + '.');
  }
  const headAt = rows.slice(0, 10).findIndex(r => { const m = mapColumns(r || []); return m.name >= 0 && m.phone >= 0; });
  if (headAt < 0) throw new Error('Không thấy cột "Họ và tên học sinh" và "Số điện thoại phụ huynh" — dùng đúng file mẫu.');
  const cols = mapColumns(rows[headAt]);
  const out = [];
  const seen = new Set();
  rows.slice(headAt + 1).forEach((r, i) => {
    if (!r || r.every(x => !String(x ?? '').trim())) return;
    const get = k => (cols[k] >= 0 ? String(r[cols[k]] ?? '') : '');
    const row = { line: headAt + i + 2, ...checkRow({ name: get('name'), birth: get('birth'), parentName: get('parentName'), phone: get('phone'), note: get('note') }) };
    const key = row.name.normalize('NFC').toLowerCase() + '|' + row.phone;   // giữ dấu: "Lê Ân" và "Lê An" là hai em
    if (!row.errors.length && seen.has(key)) row.errors.push('trùng với một dòng phía trên');
    seen.add(key);
    out.push(row);
  });
  if (!out.length) throw new Error('File chưa có dòng học sinh nào.');
  if (out.length > 500) throw new Error('Mỗi lần nhập tối đa 500 học sinh — chia file nhỏ hơn.');
  return out;
}

function importPage(c, cls, inner) {
  return page({
    user: c.user, title: 'Nhập học sinh', active: 'lop', body: `${backLink(`/lop/${cls.id}/hoc-sinh`, 'Học sinh của lớp ' + cls.name)}
<header class="page-head"><div><p class="eyebrow">${esc(cls.name)}</p><h1>Nhập học sinh từ Excel</h1></div></header>${inner}`,
  });
}

export async function importFile(c, id) {
  const cls = await loadClass(c, id);
  const form = (message = '') => importPage(c, cls, `<ol class="steps">
  <li><b>Tải file mẫu</b><span>6 cột: STT · Họ tên học sinh · Ngày sinh · Họ tên phụ huynh · SĐT phụ huynh · Ghi chú.</span><a class="btn small" href="/mau-nhap-hoc-sinh.xlsx">⬇ mau-nhap-hoc-sinh.xlsx</a></li>
  <li><b>Điền danh sách</b><span>Mỗi học sinh một dòng. Số điện thoại phụ huynh là tên đăng nhập; anh chị em dùng chung một số.</span></li>
  <li><b>Chọn file và kiểm tra</b><span>Hệ thống đọc thử, báo dòng lỗi trước khi nhập thật.</span></li>
</ol>
<form class="card form" method="post" action="/lop/${cls.id}/nhap" enctype="multipart/form-data">
  ${alert(message)}
  <label class="field"><span>File danh sách (.xlsx hoặc .csv)</span><input type="file" name="tep" accept=".xlsx,.csv,${XLSX_TYPE},text/csv" required></label>
  <button class="btn primary" type="submit">Đọc file</button>
</form>`);
  if (c.request.method !== 'POST') return html(form());
  const data = await readMultipart(c.request, 3 * 1024 * 1024);
  const file = data.get('tep');
  if (!(file instanceof File) || !file.size) return html(form('Chọn file danh sách.'), 400);
  let rows;
  try { rows = await parseImport(file); } catch (e) { return html(form(e.message), 400); }
  const good = rows.filter(r => !r.errors.length);
  const list = rows.map(r => `<li class="row${r.errors.length ? ' bad' : ''}"><div class="row-main">
    <p class="row-title"><span class="no">${r.line}</span>${esc(r.name || '(trống)')}</p>
    <p class="meta">${r.birth ? showDate(r.birth) + ' · ' : ''}${esc(r.parentName || 'Phụ huynh ' + r.name)} · ${esc(r.phone || '—')}${r.note ? ' · ' + esc(r.note) : ''}</p>
    ${r.errors.length ? `<p class="err">Dòng ${r.line}: ${esc(r.errors.join(', '))}</p>` : ''}</div></li>`).join('');
  const payload = JSON.stringify(good.map(({ line, name, birth, parentName, phone, note }) => ({ line, name, birth, parentName, phone, note })));
  return html(importPage(c, cls, `<div class="card">
  <p><b>${esc(file.name)}</b>: ${rows.length} dòng — <span class="chip done">${good.length} hợp lệ</span>${rows.length - good.length ? ` <span class="chip warn">${rows.length - good.length} lỗi</span>` : ''}</p>
  ${rows.length - good.length ? '<p class="mute small">Dòng lỗi sẽ được bỏ qua. Muốn nhập cả dòng lỗi: sửa trong Excel rồi đọc lại file.</p>' : ''}
  ${good.length ? `<form method="post" action="/lop/${cls.id}/nhap/xac-nhan"><input type="hidden" name="du-lieu" value="${esc(payload)}">
    <button class="btn primary" type="submit">Nhập ${good.length} học sinh vào lớp</button> <a class="btn ghost" href="/lop/${cls.id}/nhap">Chọn file khác</a></form>`
    : `<a class="btn" href="/lop/${cls.id}/nhap">Chọn file khác</a>`}
</div>
<ol class="list preview">${list}</ol>`));
}

export async function importConfirm(c, id) {
  const cls = await loadClass(c, id);
  const f = await readForm(c.request, 1024 * 1024);
  let input;
  try { input = JSON.parse(String(f.get('du-lieu') || '')); } catch { input = null; }
  if (!Array.isArray(input) || !input.length || input.length > 500) fail(400, 'Dữ liệu nhập không hợp lệ — đọc lại file.');
  const results = [], batch = new Set();
  for (const raw of input) {
    const row = { line: Number(raw?.line) || 0, ...checkRow(raw || {}) };
    if (row.errors.length) { results.push({ row, status: 'loi', error: row.errors.join(', ') }); continue; }
    const r = await enroll(c.db, cls.id, row, { batch });
    results.push(r.status === 'hoi' ? { row, status: 'loi', error: `phụ huynh đã có em tên gần giống ("${r.near.map(k => k.name).join('", "')}") — thêm em này bằng nút "+ Thêm học sinh" để chọn cùng một em hay em khác` } : { row, ...r });
  }
  const added = results.filter(r => r.status === 'them').length, already = results.filter(r => r.status === 'da-co').length;
  const errors = results.filter(r => r.status === 'loi');
  const accounts = results.filter(r => r.password);
  const sheet = writeXlsx([{ name: 'Tài khoản phụ huynh', note: `Lớp ${cls.name} · đăng nhập tại ${c.url.origin} · mật khẩu chỉ có trong file này, giữ kín.`,
    columns: [{ header: 'Học sinh', width: 28 }, { header: 'Phụ huynh', width: 28 }, { header: 'Tên đăng nhập (SĐT)', width: 20 }, { header: 'Mật khẩu', width: 14 }, { header: 'Ghi chú', width: 30 }],
    rows: results.filter(r => r.status !== 'loi').map(r => [r.row.name, r.parent.name, r.parent.login, r.password || '', r.password ? 'Tài khoản mới' : 'Đã có tài khoản — dùng mật khẩu cũ']) }]);
  let b64 = '';
  for (let i = 0; i < sheet.length; i += 0x8000) b64 += String.fromCharCode(...sheet.subarray(i, i + 0x8000));
  b64 = btoa(b64);
  return html(importPage(c, cls, `<div class="card">
  <h2>Đã nhập xong</h2>
  <p><span class="chip done">${added} học sinh vào lớp</span>${already ? ` <span class="chip lock">${already} đã có trong lớp</span>` : ''}${errors.length ? ` <span class="chip warn">${errors.length} lỗi</span>` : ''}</p>
  <p>${accounts.length ? `<b>${accounts.length}</b> tài khoản phụ huynh mới. Tải danh sách mật khẩu <b>ngay bây giờ</b> — rời trang này là không xem lại được (chỉ cấp lại được mật khẩu mới).`
    : 'Không có tài khoản phụ huynh mới (các số điện thoại đều đã có tài khoản).'}</p>
  <p><a class="btn primary" download="tai-khoan-phu-huynh.xlsx" href="data:${XLSX_TYPE};base64,${b64}">⬇ Tải danh sách tài khoản (Excel)</a>
    <a class="btn ghost" href="/lop/${cls.id}/hoc-sinh">Xem học sinh của lớp</a></p>
</div>
${errors.length ? `<ol class="list">${errors.map(r => `<li class="row bad"><div class="row-main"><p class="row-title">${esc(r.row.name)}</p><p class="err">Dòng ${r.row.line}: ${esc(r.error)}</p></div></li>`).join('')}</ol>` : ''}
${accounts.length ? `<ol class="list">${accounts.map(r => `<li class="row"><div class="row-main"><p class="row-title">${esc(r.row.name)}</p>
  <p class="meta">${esc(r.parent.name)} · <code>${esc(r.parent.login)}</code> · mật khẩu <code class="pw">${esc(r.password)}</code></p></div></li>`).join('')}</ol>` : ''}`));
}