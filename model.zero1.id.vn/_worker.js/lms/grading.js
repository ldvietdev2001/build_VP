// Giáo viên xem bài nộp của một buổi và chấm từng em: kết quả từng hoạt động, ảnh robot, xem robot 3D + chạy thử chương trình
// (Xưởng sáng tạo ở chế độ ?xem nạp file .zero1.json em đã nộp), điểm thang 10 (gợi ý từ số sao) và nhận xét gửi phụ huynh.
import { esc, fail, html, isId, now, readForm, redirect } from './http.js';
import { alert, backLink, flash, page } from './layout.js';
import { canGrade, canSchedule, isOpen, loadClass, loadMeeting } from './classes.js';
import { courseCode, homeworkOf, sessionTitle } from './courses.js';
import { byVnName } from './students.js';
import { ACTIVITY, parseJson, resultLines, showScore, stars, suggestScore } from './homework.js';
import { hhmm, longDay, when } from './time.js';

// em đang học + em đã chuyển / rời lớp mà có bài nộp ở buổi này (bài cũ vẫn chấm, xem được)
async function roster(c, cls, m) {
  const { results } = await c.db.prepare(`SELECT st.id, st.name, e.left_at, sb.results, sb.files, sb.submitted_at, sb.score, sb.comment, sb.graded_at
    FROM enrollments e JOIN students st ON st.id=e.student_id
    LEFT JOIN submissions sb ON sb.meeting_id=? AND sb.student_id=st.id WHERE e.class_id=? AND (e.left_at IS NULL OR sb.submitted_at IS NOT NULL)`).bind(m.id, cls.id).all();
  return results.map(r => ({ ...r, results: parseJson(r.results, []), files: parseJson(r.files, []) })).sort(byVnName);
}
const statusOf = r => (r.graded_at && r.score !== null
  ? (r.submitted_at > r.graded_at ? ['warn', 'Nộp lại sau khi chấm'] : ['done', `Đã chấm ${showScore(r.score)}/10`])
  : r.submitted_at ? ['sent', 'Chờ chấm'] : ['lock', 'Chưa nộp']);

export async function meeting(c, id, no) {
  const cls = await loadClass(c, id);
  const m = await loadMeeting(c, cls, no);
  const hw = homeworkOf(cls.course, m.no);
  if (!hw) fail(404, 'Buổi này không có bài về nhà.');
  const open = isOpen(m);
  const list = await roster(c, cls, m);
  const sent = list.filter(r => r.submitted_at).length, graded = list.filter(r => r.graded_at && r.score !== null).length;
  const rows = list.map(r => {
    const [kind, label] = statusOf(r);
    return `<li class="row"><div class="row-main"><p class="row-title">${esc(r.name)}${r.left_at ? ' <span class="chip lock">đã chuyển lớp</span>' : ''}</p>
    <p><span class="chip ${kind}">${label}</span>${r.submitted_at ? ` <span class="meta">nộp ${when(r.submitted_at)}</span>` : ''}</p>
    ${r.results.map(x => `<span class="tag">${esc(ACTIVITY[x.activity])} ${stars(x)}</span>`).join(' ')}${r.files.some(f => f.kind === 'du-an') ? ' <span class="tag">🤖 có robot 3D</span>' : ''}</div>
    <div class="row-side"><a class="btn small${r.submitted_at && kind !== 'done' ? ' primary' : ''}" href="/lop/${cls.id}/buoi/${m.no}/hs/${r.id}">${canGrade(c.user, cls) ? (kind === 'done' ? 'Xem / sửa điểm' : 'Chấm') : 'Xem'}</a></div></li>`;
  }).join('');
  return html(page({
    user: c.user, title: `Buổi ${m.no} – ${cls.name}`, active: 'lop', body: `${backLink(`/lop/${cls.id}`, cls.name)}
<header class="page-head"><div><p class="eyebrow">${esc(courseCode(cls.course))} · Buổi ${m.no} · ${longDay(m.starts_at)} ${hhmm(m.starts_at)}</p>
  <h1>${esc(sessionTitle(cls.course, m.no))}</h1>
  <p class="sub">Bài về nhà: <a href="${hw.url}" target="_blank" rel="noopener"><b>${esc(hw.title)}</b></a> · ${open ? `đã mở cho học sinh` : `mở lúc ${when(m.ends_at)}`}</p></div>
  ${!open && canSchedule(c.user, cls) ? `<form method="post" action="/lop/${cls.id}/buoi/${m.no}/sua" data-confirm="Mở bài về nhà của buổi ${m.no} ngay bây giờ?" class="actions">
    <input type="hidden" name="mo-ngay" value="1"><button class="btn" type="submit">Mở bài ngay</button></form>` : ''}
</header>
${flash(c.url)}
<p class="toolbar"><span class="chip sent">${sent}/${list.length} đã nộp</span> <span class="chip done">${graded} đã chấm</span></p>
${rows ? `<ol class="list">${rows}</ol>` : `<div class="card empty"><h2>Lớp chưa có học sinh</h2><p><a href="/lop/${cls.id}/hoc-sinh">Sang tab Học sinh để thêm em vào lớp →</a></p></div>`}`,
  }));
}

export async function grade(c, id, no, studentId) {
  const cls = await loadClass(c, id);
  const m = await loadMeeting(c, cls, no);
  const hw = homeworkOf(cls.course, m.no);
  if (!hw || !isId(studentId)) fail(404, 'Không tìm thấy bài.');
  const list = await roster(c, cls, m);
  const at = list.findIndex(r => r.id === studentId);
  if (at < 0) fail(404, 'Học sinh không có trong lớp.');
  const s = list[at];
  const can = canGrade(c.user, cls);
  let message = '';
  let typed = null;   // điểm sai: giữ nguyên điểm + nhận xét giáo viên vừa gõ, không lấy lại bản cũ trong CSDL
  if (c.request.method === 'POST') {
    if (!can) fail(403, 'Chỉ giáo viên của lớp được chấm bài.');
    const f = await readForm(c.request, 16384);
    const raw = String(f.get('score') ?? '').trim().replace(',', '.');
    const score = Number(raw);
    const comment = String(f.get('comment') ?? '').trim().slice(0, 1000);
    if (!raw || !Number.isFinite(score) || score < 0 || score > 10 || Math.round(score * 2) !== score * 2) {
      message = 'Điểm từ 0 đến 10, bước 0,5.';
      typed = { score: String(f.get('score') ?? '').slice(0, 20), comment: String(f.get('comment') ?? '').slice(0, 1000) };
    }
    else {
      await c.db.prepare(`INSERT INTO submissions(meeting_id,student_id,score,comment,graded_by,graded_at) VALUES(?,?,?,?,?,?)
        ON CONFLICT(meeting_id,student_id) DO UPDATE SET score=excluded.score, comment=excluded.comment, graded_by=excluded.graded_by,
        graded_at=excluded.graded_at, rev=rev+1`).bind(m.id, s.id, score, comment || null, c.user.id, now()).run();
      const next = f.get('tiep') === '1' ? list.slice(at + 1).find(r => r.submitted_at && !(r.graded_at && r.score !== null && r.graded_at >= r.submitted_at)) : null;
      return redirect(next ? `/lop/${cls.id}/buoi/${m.no}/hs/${next.id}?bao=da-cham` : `/lop/${cls.id}/buoi/${m.no}?bao=da-cham`);
    }
  }
  const project = s.files.find(f => f.kind === 'du-an');
  const images = s.files.filter(f => f.kind === 'anh');
  const fileUrl = f => `/tep/${m.id}/${s.id}/${f.id}`;
  const suggested = suggestScore(s.results);
  const value = typed ? typed.score : showScore(s.score ?? suggested ?? '');
  const commentText = typed ? typed.comment : s.comment || '';
  const [kind, label] = statusOf(s);
  const prev = list[at - 1], next = list[at + 1];
  return html(page({
    user: c.user, title: `Chấm bài – ${s.name}`, active: 'lop', wide: true, body: `${backLink(`/lop/${cls.id}/buoi/${m.no}`, `Buổi ${m.no} · ${sessionTitle(cls.course, m.no)}`)}
<header class="page-head"><div><p class="eyebrow">${esc(cls.name)} · ${esc(hw.title)}</p><h1>${esc(s.name)}</h1>
  <p><span class="chip ${kind}">${label}</span>${s.submitted_at ? ` <span class="meta">nộp lần cuối ${when(s.submitted_at)}</span>` : ''}</p></div>
  <nav class="pager">${prev ? `<a class="btn small ghost" href="/lop/${cls.id}/buoi/${m.no}/hs/${prev.id}">← ${esc(prev.name)}</a>` : ''}
    ${next ? `<a class="btn small ghost" href="/lop/${cls.id}/buoi/${m.no}/hs/${next.id}">${esc(next.name)} →</a>` : ''}</nav>
</header>
${flash(c.url)}
<div class="grade">
  <section class="grade-work">
    <div class="card"><h2>Kết quả các hoạt động</h2>
      ${s.results.length ? resultLines(s.results) + s.results.filter(r => r.code).map(r => `<p class="meta">Mã hoàn thành ${esc(ACTIVITY[r.activity])}: <code>${esc(r.code)}</code></p>`).join('')
        : '<p class="mute">Em chưa nộp hoạt động nào.</p>'}</div>
    ${images.length ? `<div class="card"><h2>Ảnh robot em lắp</h2>${images.map(f => `<a href="${fileUrl(f)}" target="_blank" rel="noopener"><img class="shot" src="${fileUrl(f)}" alt="Ảnh robot ${esc(f.name)}"></a>`).join('')}</div>` : ''}
    ${project && hw.kind === 'btvn' ? `<div class="card"><h2>Robot 3D & chương trình</h2>
      <p class="mute small">Xoay xem robot em lắp, bấm <b>▶ CHẠY THỬ</b> để xem chương trình chạy trên sa bàn.</p>
      <button class="btn" type="button" data-mo-3d="xem-3d">Mở robot 3D</button>
      <iframe class="viewer" id="xem-3d" hidden title="Robot 3D của ${esc(s.name)}" data-src="${hw.url}xuong-sang-tao.html?xem" data-du-an="${fileUrl(project)}" data-hoc-sinh="${esc(s.name)}"></iframe>
      <p><a class="small" href="${fileUrl(project)}" download="${esc(project.name)}">Tải file dự án</a></p></div>` : ''}
  </section>
  <aside class="grade-form">
    <form class="card form sticky" method="post" action="/lop/${cls.id}/buoi/${m.no}/hs/${s.id}">
      <h2>Chấm điểm</h2>
      ${alert(message)}
      ${can ? `<label class="field"><span>Điểm (0–10)</span><input name="score" inputmode="decimal" value="${esc(value)}" required pattern="[0-9]{1,2}([.,]5|[.,]0)?" maxlength="4"></label>
      ${suggested !== null && s.score === null ? `<p class="mute small">Gợi ý ${showScore(suggested)} theo số sao em đạt.</p>` : ''}
      <label class="field"><span>Nhận xét gửi phụ huynh</span><textarea name="comment" rows="5" maxlength="1000" placeholder="Em lắp chắc chắn, lần sau thử…">${esc(commentText)}</textarea></label>
      <div class="actions"><button class="btn primary" type="submit" name="tiep" value="1">Lưu & sang bài tiếp</button><button class="btn" type="submit">Lưu</button></div>`
        : `<p>${s.score !== null && s.score !== undefined ? `Điểm: <b>${showScore(s.score)}</b>/10` : 'Chưa chấm.'}</p>${s.comment ? `<blockquote class="comment">${esc(s.comment)}</blockquote>` : ''}<p class="mute small">Chỉ giáo viên của lớp chấm bài.</p>`}
    </form>
  </aside>
</div>`, scripts: project ? ['/lms/cham.js'] : [],
  }));
}
