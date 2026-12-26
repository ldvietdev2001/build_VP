// Phụ huynh: các con, bài về nhà theo buổi (mở ngay sau buổi học), trang làm bài nhúng bài tập 3D / bài cố định,
// nhận kết quả bài tập gửi lên (tự nộp), và phục vụ file bài nộp (ảnh robot, file dự án .zero1.json).
import { esc, fail, html, isId, json, now, readMultipart, redirect } from './http.js';
import { backLink, page } from './layout.js';
import { COURSES, XUONG_TU_DO, courseCode, homeworkOf, practiceCatalog, previousStep, practiceItem, sessionTitle } from './courses.js';
import { canManage, isOpen, loadClass } from './classes.js';
import { byVnName } from './students.js';
import { hhmm, longDay, until, when } from './time.js';

export const ACTIVITY = { 'trac-nghiem': 'Thử thách', 'tu-lap': 'Tự lắp robot', 'lap-trinh': 'Lập trình' };
const MAX_IMAGE = 10 * 1024 * 1024, MAX_PROJECT = 5 * 1024 * 1024;

export const parseJson = (s, fallback) => { try { const v = JSON.parse(s); return v ?? fallback; } catch { return fallback; } };

/** Gợi ý điểm (thang 10) từ sao của các hoạt động có sao; chưa có sao → null. */
export function suggestScore(results) {
  const scored = results.filter(r => Number.isInteger(r.maxStars) && r.maxStars > 0);
  if (!scored.length) return null;
  const ratio = scored.reduce((s, r) => s + r.stars / r.maxStars, 0) / scored.length;
  return Math.round(ratio * 20) / 2;
}
export const stars = r => (Number.isInteger(r.maxStars) ? `<span class="stars" title="${r.stars}/${r.maxStars} sao">★ ${r.stars}/${r.maxStars}</span>` : '');
/** Điểm kiểu Việt: 9,5 */
export const showScore = s => String(s).replace('.', ',');
export function resultLines(results) {
  if (!results.length) return '';
  // dòng tóm tắt bắt đầu bằng "Thử thách: 8/9★ · …" — bỏ tên hoạt động và số sao (đã hiện ở nhãn ★ bên cạnh)
  const detail = r => r.summary.replace(/^[^:]+:\s*/, '').replace(/^\d+\/\d+★\s*(·\s*)?/, '');
  return `<ul class="results">${results.map(r => `<li><b>${esc(ACTIVITY[r.activity] || r.activity)}</b> ${stars(r)}
    <span class="meta">${esc(detail(r))}</span></li>`).join('')}</ul>`;
}

async function guardianOf(c, studentId) {
  if (!isId(studentId)) fail(404, 'Không tìm thấy học sinh.');
  const s = await c.db.prepare('SELECT s.id, s.name FROM guardians g JOIN students s ON s.id=g.student_id WHERE g.parent_id=? AND g.student_id=?')
    .bind(c.user.id, studentId).first();
  if (!s) fail(404, 'Không tìm thấy học sinh.');
  return s;
}

/** Buổi + lớp của bài, kiểm tra em đang học lớp (chưa rời lớp), lớp chưa kết thúc và bài đã mở. */
async function openMeeting(c, meetingId, studentId) {
  if (!isId(meetingId)) fail(404, 'Không tìm thấy bài.');
  const m = await c.db.prepare(`SELECT m.*, c.name AS class_name, c.course, c.closed FROM meetings m JOIN classes c ON c.id=m.class_id
    JOIN enrollments e ON e.class_id=c.id AND e.student_id=? AND e.left_at IS NULL WHERE m.id=?`).bind(studentId, meetingId).first();
  if (!m || m.closed) fail(404, 'Không tìm thấy bài.');
  const hw = homeworkOf(m.course, m.no);
  if (!hw) fail(404, 'Buổi này không có bài về nhà.');
  if (!isOpen(m)) fail(403, `Bài mở lúc ${when(m.ends_at)}, ngay sau buổi học.`);
  return { m, hw };
}

// ---------- /con: các con của phụ huynh ----------
// past = false: lớp đang học (chưa kết thúc, em chưa rời lớp) — mọi buổi; past = true: lớp đã kết thúc / em đã chuyển lớp — chỉ các bài đã nộp, để xem lại
async function homeworkRows(c, studentId, past = false) {
  const { results } = await c.db.prepare(`SELECT c.id AS class_id, c.name AS class_name, c.course, c.closed, e.left_at, m.id, m.no, m.starts_at, m.ends_at, m.open_now,
      sb.results, sb.submitted_at, sb.score, sb.comment, sb.graded_at
    FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN meetings m ON m.class_id=c.id
    ${past ? 'JOIN' : 'LEFT JOIN'} submissions sb ON sb.meeting_id=m.id AND sb.student_id=e.student_id
    WHERE e.student_id=? AND ${past ? '(c.closed=1 OR e.left_at IS NOT NULL)' : 'c.closed=0 AND e.left_at IS NULL'} ORDER BY c.created_at, m.no`).bind(studentId).all();
  return results.map(r => ({ ...r, hw: homeworkOf(r.course, r.no), results: parseJson(r.results, []) })).filter(r => r.hw);
}

export async function children(c) {
  const { results: kids } = await c.db.prepare('SELECT s.id, s.name FROM guardians g JOIN students s ON s.id=g.student_id WHERE g.parent_id=?')
    .bind(c.user.id).all();
  kids.sort(byVnName);
  if (kids.length === 1) return redirect(`/con/${kids[0].id}`);
  const t = now();
  const cards = [];
  for (const k of kids) {
    const rows = await homeworkRows(c, k.id);
    const todo = rows.filter(r => isOpen(r, t) && !r.submitted_at).length;
    cards.push(`<a class="card link kid" href="/con/${k.id}"><span class="avatar big">${esc(k.name.trim().split(/\s+/).pop().slice(0, 1))}</span>
      <div><h2>${esc(k.name)}</h2><p>${todo ? `<span class="chip open">${todo} bài cần làm</span>` : '<span class="chip done">Đã làm hết bài</span>'}</p></div></a>`);
  }
  return html(page({
    user: c.user, title: 'Con của tôi', active: 'con', body: `<header class="page-head"><div><h1>Con của tôi</h1>
  <p class="sub">Chọn tên con để xem và làm bài về nhà.</p></div></header>
${cards.length ? `<div class="cards">${cards.join('')}</div>` : '<div class="card empty"><h2>Chưa có học sinh nào gắn với tài khoản này</h2><p class="mute">Liên hệ trung tâm để được thêm vào lớp.</p></div>'}`,
  }));
}

export async function child(c, studentId) {
  const kid = await guardianOf(c, studentId);
  const t = now();
  const rows = await homeworkRows(c, kid.id);
  const past = await homeworkRows(c, kid.id, true);
  const many = (await c.db.prepare('SELECT COUNT(*) AS n FROM guardians WHERE parent_id=?').bind(c.user.id).first()).n > 1;
  const classes = [...new Set(rows.map(r => r.class_id))];
  const item = r => {
    if (r.closed || r.left_at) return pastItem(r);
    const open = isOpen(r, t);
    const graded = r.graded_at && r.score !== null;
    let chip, action;
    if (!open) { chip = `<span class="chip lock">🔒 Mở lúc ${hhmm(r.ends_at)} ${longDay(r.ends_at)}</span> <span class="meta">${until(r.ends_at, t)}</span>`; action = ''; }
    else if (graded) { chip = `<span class="chip done">Thầy cô đã chấm: <b>${showScore(r.score)}</b>/10</span>`; action = `<a class="btn small" href="/lam/${r.id}/${kid.id}">Làm lại</a>`; }
    else if (r.submitted_at) { chip = `<span class="chip sent">Đã nộp ${when(r.submitted_at)}</span>`; action = `<a class="btn small" href="/lam/${r.id}/${kid.id}">Làm tiếp</a>`; }
    else { chip = '<span class="chip open">Cần làm</span>'; action = `<a class="btn primary" href="/lam/${r.id}/${kid.id}">Làm bài →</a>`; }
    return `<li class="row hw${open && !r.submitted_at ? ' todo' : ''}${open ? '' : ' locked'}">
  <div class="row-main"><p class="eyebrow">${esc(courseCode(r.course))} · Buổi ${r.no} · ${esc(sessionTitle(r.course, r.no))}</p>
    <p class="row-title">${esc(r.hw.title)}</p><p class="meta">${esc(r.hw.blurb)}</p>
    <p>${chip}</p>${resultLines(r.results)}
    ${graded && r.comment ? `<blockquote class="comment"><b>Nhận xét của thầy cô:</b> ${esc(r.comment)}</blockquote>` : ''}</div>
  <div class="row-side">${action}</div></li>`;
  };
  // lớp đã học: chỉ xem lại điểm, nhận xét, kết quả — không làm tiếp được
  const pastItem = r => {
    const graded = r.graded_at && r.score !== null;
    return `<li class="row hw"><div class="row-main"><p class="eyebrow">${esc(courseCode(r.course))} · Buổi ${r.no} · ${esc(sessionTitle(r.course, r.no))}</p>
    <p class="row-title">${esc(r.hw.title)}</p>
    <p>${graded ? `<span class="chip done">Thầy cô đã chấm: <b>${showScore(r.score)}</b>/10</span>` : r.submitted_at ? `<span class="chip sent">Đã nộp ${when(r.submitted_at)}</span>` : ''}</p>${resultLines(r.results)}
    ${graded && r.comment ? `<blockquote class="comment"><b>Nhận xét của thầy cô:</b> ${esc(r.comment)}</blockquote>` : ''}</div></li>`;
  };
  const pastSections = [...new Set(past.map(r => r.class_id))].map(id => {
    const mine = past.filter(r => r.class_id === id);
    return `<section class="block past"><h2>${esc(mine[0].class_name)} <span class="chip lock">${mine[0].left_at && !mine[0].closed ? 'Đã chuyển lớp' : 'Đã kết thúc'}</span></h2>
  <ol class="list">${mine.slice().reverse().map(item).join('')}</ol></section>`;
  }).join('');
  const sections = classes.map(id => {
    const mine = rows.filter(r => r.class_id === id);
    const todo = mine.filter(r => isOpen(r, t) && !r.submitted_at).reverse();
    const done = mine.filter(r => isOpen(r, t) && r.submitted_at).reverse();
    const soon = mine.filter(r => !isOpen(r, t));
    return `<section class="block"><h2>${esc(mine[0].class_name)}</h2>
  ${todo.length ? `<h3>Cần làm</h3><ol class="list">${todo.map(item).join('')}</ol>`
    : done.length ? '<p class="flash ok">Con đã làm hết bài đang mở. 🎉</p>'
    : `<p class="flash info">Chưa có bài nào mở${soon.length ? ` — bài buổi ${soon[0].no} mở lúc ${hhmm(soon[0].ends_at)} ${longDay(soon[0].ends_at)}` : ''}.</p>`}
  ${soon.length ? `<h3>Sắp mở</h3><ol class="list">${item(soon[0])}</ol>${soon.length > 1 ? `<p class="mute small">và ${soon.length - 1} bài của các buổi sau — mỗi bài mở ngay khi buổi học kết thúc.</p>` : ''}` : ''}
  ${done.length ? `<h3>Đã nộp</h3><ol class="list">${done.map(item).join('')}</ol>` : ''}
</section>`;
  }).join('');
  return html(page({
    user: c.user, title: kid.name, active: 'con', body: `${many ? '<a class="back" href="/con">← Các con</a>' : ''}
<header class="page-head"><div><p class="eyebrow">Bài về nhà</p><h1>${esc(kid.name)}</h1>
  <p class="sub">Bài của mỗi buổi mở ngay khi buổi học kết thúc. Con làm xong là bài tự nộp cho thầy cô.</p></div></header>
<a class="card link more" href="/con/${kid.id}/luyen-them"><span class="more-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M9 3h6v4h4v6h-4v4H9v-4H5V7h4z"/><circle cx="12" cy="10" r="1.6"/></svg></span><div><b>Luyện thêm</b>
  <p class="meta">Làm thêm bất kỳ bài nào trong thư viện bài tập (48 bài 3D, bài thử thách, Xưởng tự do) — kết quả gửi thầy cô xem.</p></div><span aria-hidden="true">→</span></a>
${sections || '<div class="card empty"><h2>Con chưa có lớp nào đang học</h2><p class="mute">Khi trung tâm xếp lớp, bài về nhà sẽ hiện ở đây.</p></div>'}${pastSections ? `
<h2 class="section-title">Lớp đã học</h2><p class="mute small">Bài con đã nộp ở các lớp đã kết thúc hoặc đã chuyển đi — xem lại điểm và nhận xét của thầy cô.</p>${pastSections}` : ''}`,
  }));
}

// ---------- trang làm bài (bài của buổi và luyện thêm dùng chung) ----------
// data-goc: bài đang làm — khung đi sang trang khác (vd. link "Danh mục bài tập" trong bài) thì lam-bai.js đưa cả trang về Luyện thêm
// data-em: mã học sinh — Xưởng / sa bàn lưu bài làm dở trên máy theo từng em, các em dùng chung máy không thấy robot, code của nhau
// data-du-an + data-du-an-ma: file dự án Lập trình đã nộp — máy chưa có bản này thì Xưởng tải về để em làm tiếp (viewer/xuong.js)
// data-xong: các hoạt động đã nộp — trang bài trong khung đọc để đi lần lượt Thử thách → Tự lắp robot → Lập trình (mohinh/homework.mjs)
function workPage(c, { kid, title, sub, url, endpoint, results, project }) {
  return html(page({
    user: c.user, title, bare: true, body: `<div class="practice" id="lam-bai" data-em="${kid.id}"${project ? ` data-du-an="${project.url}" data-du-an-ma="${project.id}"` : ''} data-nop="${endpoint}" data-goc="${esc(url)}" data-luyen="/con/${kid.id}/luyen-them" data-xong="${esc(results.map(r => r.activity).join(' '))}">
  <header class="practice-top">
    <a class="icon-btn" href="/con/${kid.id}" aria-label="Quay lại danh sách bài">←</a>
    <div class="practice-title"><b>${esc(title)}</b><small>${esc(kid.name)} · ${esc(sub)}</small></div>
    <span class="pill" id="trang-thai" role="status">${results.length ? 'Đã nộp ' + results.length + ' hoạt động' : 'Làm xong là tự nộp'}</span>
  </header>
  <details class="practice-results" id="ket-qua"${results.length ? '' : ' hidden'}><summary>Kết quả đã nộp</summary><div id="ket-qua-ds">${resultLines(results)}</div></details>
  <iframe id="khung" data-src="${esc(url)}" title="${esc(title)}" allow="fullscreen"></iframe>
  <div class="may-nho" id="may-nho" hidden>
    <div class="may-nho-the">
      <div class="may-nho-hinh" aria-hidden="true">💻</div>
      <h1>Bài tập cần màn hình lớn hơn</h1>
      <p>Điện thoại quá nhỏ để xem mô hình và kéo thả khối lệnh. Phụ huynh vui lòng mở bài này trên <b>máy tính bảng</b> hoặc <b>máy tính</b>, đăng nhập cùng tài khoản phụ huynh.</p>
      <a class="btn" href="/con/${kid.id}">← Về danh sách bài</a>
    </div>
  </div>
  <noscript><p class="may-nho-the">Trình duyệt đang tắt JavaScript nên không mở được bài tập.</p></noscript>
</div>`, scripts: ['/lms/lam-bai.js'],
  }));
}

/** File dự án (robot + chương trình) của lần nộp Lập trình gần nhất: { id, url } hoặc null. `tep`: đường dẫn tải file của dòng bài nộp. */
const projectOf = (files, tep) => {
  const f = (Array.isArray(files) ? files : []).filter(x => x.kind === 'du-an' && x.activity === 'lap-trinh').pop();
  return f ? { id: f.id, url: `${tep}/${f.id}` } : null;
};

export async function practice(c, meetingId, studentId) {
  const kid = await guardianOf(c, studentId);
  const { m, hw } = await openMeeting(c, meetingId, kid.id);
  const sb = await c.db.prepare('SELECT results, files FROM submissions WHERE meeting_id=? AND student_id=?').bind(m.id, kid.id).first();
  return workPage(c, { kid, title: hw.title, sub: `${courseCode(m.course)} · Buổi ${m.no}`, url: hw.url, endpoint: `/api/nop/${m.id}/${kid.id}`,
    results: parseJson(sb?.results, []), project: projectOf(parseJson(sb?.files, []), `/tep/${m.id}/${kid.id}`) });
}

// ---------- nhận bài nộp ----------
function parseResult(raw) {
  const r = parseJson(String(raw || ''), null);
  const activity = r?.activity;
  if (!r || !Object.hasOwn(ACTIVITY, activity)) fail(400, 'Hoạt động không hợp lệ.');
  const summary = typeof r.summary === 'string' ? r.summary.trim().slice(0, 300) : '';
  if (!summary.startsWith(ACTIVITY[activity] + ':')) fail(400, 'Kết quả không hợp lệ.');
  const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
  const out = { activity, summary, at: now() };
  if (typeof r.title === 'string') out.title = r.title.slice(0, 120);
  if (activity !== 'lap-trinh') {
    if (typeof r.code !== 'string' || !r.code || r.code.length > 40) fail(400, 'Thiếu mã hoàn thành.');
    out.code = r.code;
    const maxStars = int(r.maxStars, 1, 100), starCount = maxStars ? int(r.stars, 0, maxStars) : null, seconds = int(r.seconds, 0, 86400);
    if (maxStars && starCount !== null) Object.assign(out, { stars: starCount, maxStars });
    if (seconds !== null) out.seconds = seconds;
  }
  return out;
}

const isPng = bytes => bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
async function checkFiles(activity, list) {
  if (!list.length) {
    if (activity === 'lap-trinh') fail(400, 'Bài Lập trình cần ảnh robot và file dự án.');
    return [];
  }
  if (activity !== 'lap-trinh') fail(400, 'Hoạt động này không nộp file.');
  if (list.length > 2) fail(400, 'Mỗi lần nộp tối đa 2 file.');
  const out = [];
  for (const f of list) {
    if (!(f instanceof File) || !f.size) fail(400, 'File rỗng.');
    const name = String(f.name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(-120);
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.zero1\.json$/i.test(name)) {
      if (bytes.length > MAX_PROJECT) fail(413, 'File dự án quá lớn.');
      const p = parseJson(new TextDecoder().decode(bytes), null);
      if (!p || p.zero1Xuong !== 1 || !Array.isArray(p.robot)) fail(400, 'File dự án không đúng định dạng Xưởng sáng tạo.');
      out.push({ name, bytes, type: 'application/json', kind: 'du-an' });
    } else if (/\.png$/i.test(name)) {
      if (bytes.length > MAX_IMAGE) fail(413, 'Ảnh quá lớn.');
      if (!isPng(bytes)) fail(400, 'Ảnh robot không phải PNG.');
      out.push({ name, bytes, type: 'image/png', kind: 'anh' });
    } else fail(400, 'Chỉ nhận ảnh .png và file dự án .zero1.json.');
  }
  if (new Set(out.map(f => f.kind)).size !== out.length) fail(400, 'Hai file cùng loại.');
  return out;
}
const kindOf = name => (/\.zero1\.json$/i.test(name) ? 'du-an' : 'anh');

/**
 * Ghi một lần nộp vào bảng `table` (submissions: bài của buổi · practice: luyện thêm), dòng xác định bởi `keys` = `values`.
 * File lên R2 dưới `prefix/`; rev chống hai lần nộp cùng lúc đè nhau; file cũ cùng loại bị thay chỉ xoá sau khi đã ghi CSDL.
 */
async function store(c, { table, keys, values, prefix, item, tep }) {
  const form = await readMultipart(c.request, 25 * 1024 * 1024);
  const result = parseResult(form.get('ket-qua'));
  const incoming = await checkFiles(result.activity, form.getAll('tep'));
  const where = keys.map(k => k + '=?').join(' AND ');
  // bài 3D làm lần lượt: chưa nộp bước trước thì không nhận (kết quả đã nộp không bị xoá nên kiểm một lần là đủ)
  const before = previousStep(item, result.activity);
  if (before) {
    const row = await c.db.prepare(`SELECT results FROM ${table} WHERE ${where}`).bind(...values).first();
    if (!parseJson(row?.results, []).some(r => r.activity === before)) fail(400, `Em cần làm xong "${ACTIVITY[before]}" trước khi nộp "${ACTIVITY[result.activity]}".`);
  }
  const stored = [];
  for (const f of incoming) {
    const id = crypto.randomUUID();
    const key = `${prefix}/${id}${f.kind === 'du-an' ? '.zero1.json' : '.png'}`;
    await c.env.MODEL_FILES.put(key, f.bytes, { httpMetadata: { contentType: f.type } });
    stored.push({ id, key, name: f.name, type: f.type, size: f.bytes.length, activity: result.activity, kind: f.kind, at: now() });
  }
  let saved = null;
  try {
    for (let attempt = 0; attempt < 5 && !saved; attempt++) {
      const row = await c.db.prepare(`SELECT results, files, rev FROM ${table} WHERE ${where}`).bind(...values).first();
      const results = parseJson(row?.results, []).filter(r => r.activity !== result.activity);
      results.push(result);
      results.sort((a, b) => Object.keys(ACTIVITY).indexOf(a.activity) - Object.keys(ACTIVITY).indexOf(b.activity));
      const old = parseJson(row?.files, []);
      // nộp lại: ảnh mới thay ảnh cũ, file dự án mới thay file dự án cũ — không xoá nhầm loại kia
      const replaced = old.filter(f => f.activity === result.activity && stored.some(s => s.kind === (f.kind || kindOf(f.name))));
      const files = [...old.filter(f => !replaced.includes(f)), ...stored];
      const t = now();
      const done = row
        ? await c.db.prepare(`UPDATE ${table} SET results=?, files=?, submitted_at=?, rev=rev+1 WHERE ${where} AND rev=?`)
          .bind(JSON.stringify(results), JSON.stringify(files), t, ...values, row.rev).run()
        : await c.db.prepare(`INSERT INTO ${table}(${keys.join(',')},results,files,submitted_at,rev) VALUES(${keys.map(() => '?').join(',')},?,?,?,1) ON CONFLICT DO NOTHING`)
          .bind(...values, JSON.stringify(results), JSON.stringify(files), t).run();
      if (done.meta.changes) saved = { results, replaced, files };
    }
  } catch (error) {
    if (stored.length) await c.env.MODEL_FILES.delete(stored.map(f => f.key));
    throw error;
  }
  if (!saved) {
    if (stored.length) await c.env.MODEL_FILES.delete(stored.map(f => f.key));
    return fail(409, 'Đang có lần nộp khác cùng lúc — thử lại.');
  }
  if (saved.replaced.length) await c.env.MODEL_FILES.delete(saved.replaced.map(f => f.key)).catch(() => {});
  return json({ ok: true, results: saved.results, html: resultLines(saved.results), duAn: projectOf(saved.files, tep) });
}

export async function submit(c, meetingId, studentId) {
  const kid = await guardianOf(c, studentId);
  const { m, hw } = await openMeeting(c, meetingId, kid.id);
  return store(c, { table: 'submissions', keys: ['meeting_id', 'student_id'], values: [m.id, kid.id], prefix: `nop/${m.id}/${kid.id}`, item: hw, tep: `/tep/${m.id}/${kid.id}` });
}

// ---------- tải file bài nộp ----------
function sendFile(c, files, fileId) {
  const f = parseJson(files, []).find(x => x.id === fileId);
  return (f ? c.env.MODEL_FILES.get(f.key) : Promise.resolve(null)).then(obj => {
    if (!obj) fail(404, 'Không tìm thấy file.');
    return new Response(obj.body, { headers: {
      'Content-Type': f.type === 'image/png' ? 'image/png' : 'application/json; charset=utf-8',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    } });
  });
}
const isGuardian = (c, studentId) => c.db.prepare('SELECT 1 AS ok FROM guardians WHERE parent_id=? AND student_id=?').bind(c.user.id, studentId).first();

export async function file(c, meetingId, studentId, fileId) {
  if (![meetingId, studentId, fileId].every(isId)) fail(404, 'Không tìm thấy file.');
  const row = await c.db.prepare(`SELECT sb.files, c.teacher_id FROM submissions sb JOIN meetings m ON m.id=sb.meeting_id JOIN classes c ON c.id=m.class_id
    WHERE sb.meeting_id=? AND sb.student_id=?`).bind(meetingId, studentId).first();
  if (!row) fail(404, 'Không tìm thấy file.');
  const u = c.user;
  let allowed = canManage(u) || (u.role === 'teacher' && row.teacher_id === u.id);
  if (u.role === 'parent') allowed = !!await isGuardian(c, studentId);
  if (!allowed) fail(404, 'Không tìm thấy file.');
  return sendFile(c, row.files, fileId);
}

// ---------- Luyện thêm: cả thư viện bài tập (trước là trang công khai /btvn/) ----------
const SLUG = /^[a-z0-9-]{1,80}$/;
const cover = item => (item.kind === 'btvn' ? `<img src="${item.url}anh-bia.webp" alt="" loading="lazy">` : `<span aria-hidden="true">${item.kind === 'xuong' ? '🧰' : '🏁'}</span>`);
const card = (item, href, extra = '') => `<a class="card link lesson" href="${href}"><div class="lesson-cover">${cover(item)}</div>
  <div class="lesson-body">${item.course ? `<p class="eyebrow">${esc(courseCode(item.course))} · Buổi ${item.no}${item.kind === 'co-dinh' ? ' · bài cố định' : ''}</p>` : '<p class="eyebrow">Lắp tự do</p>'}
  <p class="row-title">${esc(item.title)}</p><p class="meta">${esc(item.blurb)}</p>${extra}</div></a>`;

/** /luyen-them (và /btvn/ cũ): phụ huynh chọn con; giáo viên / nhân sự xem kho bài tập. */
export async function library(c) {
  if (c.user.role === 'parent') {
    const { results: kids } = await c.db.prepare('SELECT s.id, s.name FROM guardians g JOIN students s ON s.id=g.student_id WHERE g.parent_id=?').bind(c.user.id).all();
    if (kids.length === 1) return redirect(`/con/${kids[0].id}/luyen-them`);
    kids.sort(byVnName);
    return html(page({ user: c.user, title: 'Luyện thêm', active: 'luyen', body: `<header class="page-head"><div><h1>Luyện thêm</h1>
  <p class="sub">Chọn con để làm thêm bài trong thư viện bài tập.</p></div></header>
<div class="cards">${kids.map(k => `<a class="card link kid" href="/con/${k.id}/luyen-them"><span class="avatar big">${esc(k.name.trim().split(/\s+/).pop().slice(0, 1))}</span><div><h2>${esc(k.name)}</h2></div></a>`).join('')}</div>` }));
  }
  const groups = Object.entries(COURSES).map(([code, co]) => {
    const items = practiceCatalog().filter(i => i.course === code);
    return items.length ? `<section class="block"><h2>${esc(co.code)} <small class="mute">${esc(co.name)}</small></h2>
  <div class="lessons">${items.map(i => card(i, i.url)).join('')}</div></section>` : '';
  }).join('');
  return html(page({ user: c.user, title: 'Kho bài tập', active: 'kho', wide: true, body: `<header class="page-head"><div><p class="eyebrow">Bài tập về nhà</p><h1>Kho bài tập</h1>
  <p class="sub">Mọi bài trong thư viện: bài của từng buổi theo syllabus và Xưởng tự do. Phụ huynh mở các bài này ở mục <b>Luyện thêm</b> của con — kết quả tự nộp, thầy cô xem ở tab Học sinh của lớp.</p></div></header>
<div class="lessons">${card(XUONG_TU_DO, XUONG_TU_DO.url)}</div>${groups}` }));
}

/** /con/:sid/luyen-them — khoá con đang học xếp trước, các khoá khác sau. */
export async function practiceList(c, studentId) {
  const kid = await guardianOf(c, studentId);
  const { results: mine } = await c.db.prepare(`SELECT DISTINCT c.course FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.student_id=? AND c.closed=0 AND e.left_at IS NULL`)
    .bind(kid.id).all();
  const { results: done } = await c.db.prepare('SELECT slug, results FROM practice WHERE student_id=?').bind(kid.id).all();
  const doneBy = new Map(done.map(d => [d.slug, parseJson(d.results, [])]));
  const status = item => {
    const r = doneBy.get(item.slug);
    return r?.length ? `<p><span class="chip sent">Đã làm ${r.length} hoạt động</span> ${r.map(stars).join(' ')}</p>` : '';
  };
  const own = new Set(mine.map(m => m.course));
  const order = [...Object.keys(COURSES).filter(k => own.has(k)), ...Object.keys(COURSES).filter(k => !own.has(k))];
  const groups = order.map(code => {
    const items = practiceCatalog().filter(i => i.course === code);
    return items.length ? `<section class="block"><h2>${esc(COURSES[code].code)} <small class="mute">${esc(COURSES[code].name)}</small>${own.has(code) ? ' <span class="chip open">Khoá con đang học</span>' : ''}</h2>
  <div class="lessons">${items.map(i => card(i, `/con/${kid.id}/luyen-them/${i.slug}`, status(i))).join('')}</div></section>` : '';
  }).join('');
  return html(page({ user: c.user, title: 'Luyện thêm – ' + kid.name, active: 'luyen', wide: true, body: `<a class="back" href="/con/${kid.id}">← Bài về nhà của ${esc(kid.name)}</a>
<header class="page-head"><div><p class="eyebrow">Luyện thêm</p><h1>Thư viện bài tập</h1>
  <p class="sub">Ngoài bài của buổi, con làm thêm bất kỳ bài nào ở đây. Làm xong là kết quả tự gửi thầy cô xem — không tính điểm.</p></div></header>
<div class="lessons">${card(XUONG_TU_DO, `/con/${kid.id}/luyen-them/${XUONG_TU_DO.slug}`, status(XUONG_TU_DO))}</div>${groups}` }));
}

function practiceOf(slug) {
  const item = SLUG.test(slug) ? practiceItem(slug) : null;
  if (!item) fail(404, 'Không tìm thấy bài.');
  return item;
}

export async function practiceFree(c, studentId, slug) {
  const kid = await guardianOf(c, studentId);
  const item = practiceOf(slug);
  const row = await c.db.prepare('SELECT results, files FROM practice WHERE student_id=? AND slug=?').bind(kid.id, item.slug).first();
  return workPage(c, { kid, title: item.title, sub: item.course ? `Luyện thêm · ${courseCode(item.course)} · Buổi ${item.no}` : 'Luyện thêm',
    url: item.url, endpoint: `/api/luyen/${kid.id}/${item.slug}`, results: parseJson(row?.results, []),
    project: projectOf(parseJson(row?.files, []), `/tep/luyen/${kid.id}/${item.slug}`) });
}

export async function submitFree(c, studentId, slug) {
  const kid = await guardianOf(c, studentId);
  const item = practiceOf(slug);
  return store(c, { table: 'practice', keys: ['student_id', 'slug'], values: [kid.id, item.slug], prefix: `luyen/${kid.id}/${item.slug}`, item, tep: `/tep/luyen/${kid.id}/${item.slug}` });
}

/** Giáo viên xem được bài luyện thêm của em đang học lớp mình (lớp chưa kết thúc). */
async function teachesStudent(c, studentId) {
  return !!await c.db.prepare('SELECT 1 AS ok FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.student_id=? AND c.teacher_id=?').bind(studentId, c.user.id).first();
}

export async function fileFree(c, studentId, slug, fileId) {
  if (!isId(studentId) || !isId(fileId) || !SLUG.test(slug)) fail(404, 'Không tìm thấy file.');
  const u = c.user;
  const allowed = canManage(u) || (u.role === 'teacher' && await teachesStudent(c, studentId)) || (u.role === 'parent' && await isGuardian(c, studentId));
  if (!allowed) fail(404, 'Không tìm thấy file.');
  const row = await c.db.prepare('SELECT files FROM practice WHERE student_id=? AND slug=?').bind(studentId, slug).first();
  if (!row) fail(404, 'Không tìm thấy file.');
  return sendFile(c, row.files, fileId);
}

/** /lop/:id/hoc-sinh/:sid — bài luyện thêm của một em (giáo viên lớp, nhân sự, admin). */
export async function studentPractice(c, classId, studentId) {
  const cls = await loadClass(c, classId);
  if (!isId(studentId)) fail(404, 'Không tìm thấy học sinh.');
  const s = await c.db.prepare('SELECT s.id, s.name FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=? AND e.student_id=?').bind(cls.id, studentId).first();
  if (!s) fail(404, 'Học sinh không có trong lớp.');
  const { results } = await c.db.prepare('SELECT slug, results, files, submitted_at FROM practice WHERE student_id=? ORDER BY submitted_at DESC').bind(s.id).all();
  const items = results.map((r, i) => {
    const item = practiceItem(r.slug) || { title: r.slug, blurb: '', kind: 'btvn', url: `/btvn/${r.slug}/` };
    const res = parseJson(r.results, []), files = parseJson(r.files, []);
    const url = f => `/tep/luyen/${s.id}/${r.slug}/${f.id}`;
    const project = files.find(f => f.kind === 'du-an');
    const viewer = item.kind === 'xuong' ? `${item.url}?xem` : item.kind === 'btvn' ? `${item.url}xuong-sang-tao.html?xem` : '';
    return `<li class="row"><div class="row-main">
  <p class="eyebrow">${item.course ? `${esc(courseCode(item.course))} · Buổi ${item.no}` : 'Lắp tự do'} · nộp ${when(r.submitted_at)}</p>
  <p class="row-title">${esc(item.title)}</p>${resultLines(res)}
  ${res.filter(x => x.code).map(x => `<p class="meta">Mã hoàn thành ${esc(ACTIVITY[x.activity])}: <code>${esc(x.code)}</code></p>`).join('')}
  ${files.filter(f => f.kind === 'anh').map(f => `<a href="${url(f)}" target="_blank" rel="noopener"><img class="shot" src="${url(f)}" alt="Ảnh robot ${esc(f.name)}"></a>`).join('')}
  ${project && viewer ? `<p><button class="btn small" type="button" data-mo-3d="xem-3d-${i}">Mở robot 3D</button> <a class="small" href="${url(project)}" download="${esc(project.name)}">Tải file dự án</a></p>
  <iframe class="viewer" id="xem-3d-${i}" hidden title="Robot 3D của ${esc(s.name)}" data-src="${esc(viewer)}" data-du-an="${url(project)}" data-hoc-sinh="${esc(s.name)}"></iframe>` : ''}
</div></li>`;
  });
  return html(page({ user: c.user, title: 'Luyện thêm – ' + s.name, active: 'lop', wide: true, body: `${backLink(`/lop/${cls.id}/hoc-sinh`, 'Học sinh của lớp ' + cls.name)}
<header class="page-head"><div><p class="eyebrow">${esc(cls.name)} · Luyện thêm</p><h1>${esc(s.name)}</h1>
  <p class="sub">Bài em tự làm thêm trong thư viện bài tập (ngoài bài của buổi). Không chấm điểm — để thầy cô theo dõi.</p></div></header>
${items.length ? `<ol class="list">${items.join('')}</ol>` : '<div class="card empty"><h2>Em chưa làm thêm bài nào</h2></div>'}`,
    scripts: results.some(r => parseJson(r.files, []).some(f => f.kind === 'du-an')) ? ['/lms/cham.js'] : [] }));
}
