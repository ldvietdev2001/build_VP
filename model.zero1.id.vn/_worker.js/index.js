import { authPage, adminPage, failPage, managedRoles, setStylesheetVersion, teacherFilters, teacherPage, passwordPage } from './pages.js';
import { digest, hashPassword, randomToken, verifyPassword } from './password.js';
import { accountsPage, backPath, ipPage, journalPath, journalPage, likeTerm, recordVisit, setBanned, setBlocked } from './traffic.js';
import { homeworkLessons } from './lessons.js';
import { handleLms, isLmsPath } from './lms/index.js';
import { errorPage } from './lms/layout.js';
import { normalizePhone } from './lms/tai-khoan.js';

const DAYS = 7 * 86400;
const PARENT_DAYS = 60 * 86400;   // phụ huynh dùng máy ở nhà: giữ đăng nhập lâu hơn
// SAMEORIGIN: không cho website khác nhúng thư viện / trang quản trị vào khung (chống clickjacking — vd. lừa admin bấm "Xoá giáo viên")
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' };
const html = (body, status = 200) => new Response(body, { status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
const error = (body, status) => new Response(body, { status, headers });
const redirect = (to, cookie) => new Response(null, { status: 303, headers: { ...headers, Location: to, ...(cookie ? { 'Set-Cookie': cookie } : {}) } });
const now = () => Math.floor(Date.now() / 1000);
const fields = 'id, name, email, role, status, version, banned_at';
const ANSWER_ROLES = new Set(['dev', 'admin', 'staff', 'teacher']);   // được nhận đáp án sa bàn
const sharedFiles = new Set(['viewer.css', 'three.min.js', 'orbit-controls.js', 'khung.js', 'danh-sach.css', 'day-dien.js']);
const statuses = new Set(['pending', 'active', 'disabled']);
const dummy = '0'.repeat(64) + ':' + '0'.repeat(64);

function nextPath(value) {
  if (!/^\/(?!\/)/.test(value) || value.includes('\\') || [...value].some(c => c.charCodeAt(0) <= 32)) return '/';
  return value;
}
const cookieValue = token => 'z1_model=' + token;
function sessionCookie(url, token, age) {
  return cookieValue(token) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (url.protocol === 'https:' ? '; Secure' : '');
}
async function session(request, db) {
  const token = /(?:^|;\s*)z1_model=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('Cookie') || '')?.[1];
  if (!token) return null;
  const tokenHash = await digest(token);
  const account = await db.prepare(`SELECT a.id, a.name, a.role, a.version FROM sessions s JOIN accounts a ON a.id=s.account_id
    WHERE s.token_hash=? AND s.expires>? AND a.status='active' AND a.banned_at IS NULL AND s.version=a.version`).bind(tokenHash, now()).first();
  return account && { ...account, tokenHash };
}
async function limit(db, key, maximum) {
  const time = now();
  await db.prepare('DELETE FROM auth_attempts WHERE expires<=?').bind(time).run();
  const row = await db.prepare(`INSERT INTO auth_attempts(bucket,hits,expires) VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits`).bind(await digest(key), time + 900).first();
  return row.hits <= maximum;
}
function profile(form) {
  return { name: String(form.get('name') || '').trim(), email: String(form.get('email') || '').trim().toLowerCase(),
    password: String(form.get('password') || ''), status: String(form.get('status') || ''), role: String(form.get('role') || 'teacher') };
}
function invalid(p, optionalPassword = false) {
  if (!p.name || p.name.length > 100) return 'Họ và tên phải dài từ 1 đến 100 ký tự.';
  if (p.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return 'Vui lòng nhập email hợp lệ.';
  if ((!optionalPassword || p.password) && (p.password.length < 10 || p.password.length > 128)) return 'Mật khẩu cần từ 10 đến 128 ký tự.';
  return null;
}
async function authenticate(request, url, db, form) {
  const register = url.pathname === '/dang-ky';
  const next = nextPath(String((form ? form.get('next') : url.searchParams.get('next')) || '/'));
  if (!form) {
    let message = '';
    if (url.searchParams.get('sent') === '1') message = 'Đã nhận yêu cầu đăng ký. Vui lòng chờ admin duyệt.';
    if (!register && url.searchParams.get('changed') === '1') message = 'Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.';
    return html(authPage(register, next, message));
  }
  const p = profile(form);
  const fail = (msg, status) => html(authPage(register, next, msg, p), status);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (!await limit(db, url.pathname + ':' + ip, register ? 20 : 80)) return fail('Thử lại sau 15 phút.', 429);
  if (register) {
    const msg = invalid(p);
    if (msg) return fail(msg, 400);
    await db.prepare(`INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,'teacher','pending')
      ON CONFLICT(email) DO NOTHING`).bind(crypto.randomUUID(), p.name, p.email, await hashPassword(p.password)).run();
    return redirect('/dang-nhap?sent=1&next=' + encodeURIComponent(next));
  }
  // phụ huynh đăng nhập bằng số điện thoại (lưu ở cột email dạng 0xxxxxxxxx), các vai trò khác bằng email
  const login = p.email.includes('@') ? p.email : normalizePhone(p.email) || p.email;
  if (!login || login.length > 254 || p.password.length > 128) return fail('Email / số điện thoại hoặc mật khẩu chưa đúng.', 401);
  if (!await limit(db, 'login:' + login, 18)) return fail('Thử lại sau 15 phút.', 429);
  const a = await db.prepare('SELECT * FROM accounts WHERE email=?').bind(login).first();
  const valid = await verifyPassword(p.password, a?.password_hash || dummy);
  if (!a || !valid) return fail('Email / số điện thoại hoặc mật khẩu chưa đúng.', 401);
  if (a.banned_at) return fail('Tài khoản đã bị khóa.', 403);
  if (a.status !== 'active') return fail(a.status === 'pending' ? 'Tài khoản đang chờ admin duyệt.' : 'Quyền xem đã được thu hồi.', 403);
  const token = randomToken();
  await db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now()).run();
  const age = a.role === 'parent' ? PARENT_DAYS : DAYS;
  await db.prepare('INSERT INTO sessions(token_hash,account_id,version,expires) VALUES(?,?,?,?)')
    .bind(await digest(token), a.id, a.version, now() + age).run();
  return redirect(a.role === 'parent' && next === '/' ? '/con' : next, sessionCookie(url, token, age));
}
async function changePassword(url, db, user, form) {
  if (!form) return html(passwordPage(user));
  const current = form.get('currentPassword') || '';
  const password = form.get('password') || '';
  const fail = (message, status) => html(passwordPage(user, message), status);
  if (!current || current.length > 128) return fail('Vui lòng nhập mật khẩu hiện tại.', 400);
  if (password.length < 10 || password.length > 128) return fail('Mật khẩu mới cần từ 10 đến 128 ký tự.', 400);
  if (password !== form.get('confirmation')) return fail('Hai lần nhập mật khẩu mới chưa khớp.', 400);
  if (password === current) return fail('Hãy chọn mật khẩu mới khác mật khẩu hiện tại.', 400);
  if (!await limit(db, 'change-password:' + user.id, 18)) return fail('Thử lại sau 15 phút.', 429);
  const account = await db.prepare('SELECT password_hash FROM accounts WHERE id=? AND version=?')
    .bind(user.id, user.version).first();
  if (!account) return redirect('/dang-nhap', sessionCookie(url, '', 0));
  if (!await verifyPassword(current, account.password_hash)) return fail('Mật khẩu hiện tại chưa đúng.', 400);
  const result = await db.prepare("UPDATE accounts SET password_hash=?, version=version+1 WHERE id=? AND version=? AND status='active'")
    .bind(await hashPassword(password), user.id, user.version).run();
  if (!result.meta.changes) return redirect('/dang-nhap', sessionCookie(url, '', 0));
  return redirect('/dang-nhap?changed=1', sessionCookie(url, '', 0));
}

// quản lý giáo viên: admin và dev. Tài khoản bị dev khóa thì admin chỉ xem được.
async function manage(url, db, form, user) {
  const path = url.pathname;
  if (path === '/quan-tri' && !form) {
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 100);
    const loc = url.searchParams.get('loc') || '';
    const filter = Object.hasOwn(teacherFilters, loc) ? loc : '';
    const [rows, totals] = await Promise.all([
      db.prepare(`SELECT ${fields} FROM accounts WHERE role IN ('teacher','staff')
        AND (?1='' OR name LIKE ?2 ESCAPE '\\' OR email LIKE ?2 ESCAPE '\\')
        AND (?3='' OR (?3='banned' AND banned_at IS NOT NULL) OR (status=?3 AND banned_at IS NULL))
        ORDER BY banned_at IS NOT NULL, status='pending' DESC, name, email`).bind(q, likeTerm(q), filter).all(),
      db.prepare(`SELECT CASE WHEN banned_at IS NOT NULL THEN 'banned' ELSE status END AS k, COUNT(*) AS n FROM accounts
        WHERE role IN ('teacher','staff') AND (?1='' OR name LIKE ?2 ESCAPE '\\' OR email LIKE ?2 ESCAPE '\\') GROUP BY k`).bind(q, likeTerm(q)).all(),
    ]);
    const counts = Object.fromEntries(totals.results.map(r => [r.k, r.n]));
    counts[''] = totals.results.reduce((sum, r) => sum + r.n, 0);
    return html(adminPage(user, rows.results, counts, { q, loc: filter }));
  }
  const match = /^\/quan-tri\/(them|[a-f0-9-]{36})(\/xoa|\/duyet)?$/.exec(path);
  if (!match) return error('Không tìm thấy', 404);
  const [, id, sub] = match;
  const row = id === 'them' ? {} : await db.prepare(`SELECT ${fields} FROM accounts WHERE id=? AND role IN ('teacher','staff')`).bind(id).first();
  if (!row || (sub && (!form || !row.id))) return error('Không tìm thấy tài khoản', 404);
  if (!form) return html(teacherPage(user, row));
  if (row.banned_at) return html(teacherPage(user, row), 403);
  if (sub === '/xoa') {
    await db.prepare("DELETE FROM accounts WHERE id=? AND role IN ('teacher','staff') AND banned_at IS NULL").bind(id).run();
    return redirect('/quan-tri');
  }
  if (sub === '/duyet') {
    await db.prepare("UPDATE accounts SET status='active', version=version+1 WHERE id=? AND role IN ('teacher','staff') AND status='pending' AND banned_at IS NULL").bind(id).run();
    return redirect('/quan-tri');
  }
  const p = profile(form);
  const msg = invalid(p, !!row.id) || (!statuses.has(p.status) && 'Trạng thái không hợp lệ.') || (!Object.hasOwn(managedRoles, p.role) && 'Vai trò không hợp lệ.');
  if (msg) return html(teacherPage(user, { ...row, ...p }, msg), 400);
  const hash = p.password ? await hashPassword(p.password) : null;
  const result = row.id
    ? await db.prepare(`UPDATE OR IGNORE accounts SET name=?, email=?, role=?, status=?, password_hash=COALESCE(?,password_hash), version=version+1 WHERE role IN ('teacher','staff') AND id=? AND banned_at IS NULL`)
      .bind(p.name, p.email, p.role, p.status, hash, id).run()
    : await db.prepare(`INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING`)
      .bind(crypto.randomUUID(), p.name, p.email, hash, p.role, p.status).run();
  return result.meta.changes ? redirect('/quan-tri') : html(teacherPage(user, { ...row, ...p }, 'Email đã được sử dụng hoặc tài khoản đã bị xóa.'), 409);
}

// nhật ký & khóa truy cập: chỉ dev
async function journal(request, url, db, form, user) {
  const path = url.pathname;
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (!form) {
    if (path === journalPath) return html(await journalPage(db, user, ip, url));
    if (path === journalPath + '/ip') return html(await ipPage(db, user, ip));
    if (path === journalPath + '/tai-khoan') return html(await accountsPage(db, user, url));
    return error('Không tìm thấy', 404);
  }
  const operation = path.slice(journalPath.length + 1);
  const back = backPath(form.get('ve'));
  let message;
  if (operation === 'khoa' || operation === 'mo-khoa') message = await setBlocked(db, form.get('ip'), ip, user.id, operation === 'khoa');
  else if (operation === 'khoa-tai-khoan' || operation === 'mo-khoa-tai-khoan') message = await setBanned(db, form.get('id'), user.id, operation === 'khoa-tai-khoan');
  else return error('Không tìm thấy', 404);
  return message ? html(failPage(user, message, back), 400) : redirect(back);
}

// băm tai-khoan.css (giữ 60 giây) → link ?v= trong mọi trang tài khoản / quản trị
let stylesheetCheckedAt = 0;
async function refreshStylesheetVersion(request, env) {
  if (Date.now() - stylesheetCheckedAt < 60000) return;
  stylesheetCheckedAt = Date.now();
  try {
    const result = await env.ASSETS.fetch(new Request(new URL('/tai-khoan.css', request.url)));
    if (result.ok) setStylesheetVersion((await digest(await result.text())).slice(0, 8));
  } catch { /* giữ phiên bản cũ */ }
}

async function asset(request, env, pathname, privateFile = false) {
  const url = new URL(request.url);
  url.pathname = pathname;
  const result = await env.ASSETS.fetch(new Request(url, request));
  const out = new Response(result.body, result);
  out.headers.set('X-Frame-Options', 'SAMEORIGIN');
  if (privateFile) {
    out.headers.set('Cache-Control', 'private, no-store');
    out.headers.append('Vary', 'Cookie');
  }
  return out;
}
async function handle(request, env, context = {}) {
  const url = new URL(request.url);
  const path = url.pathname;
  // All project asset names use ASCII slugs. Treat path segments identically on Windows and Pages.
  if (!/^\/(?:[a-zA-Z0-9._/-]*)$/.test(path) || path.includes('//') || path.split('/').some(s => s.startsWith('.') || s.endsWith('.')) || path.startsWith('/_')) return error('Không tìm thấy', 404);
  const read = request.method === 'GET' || request.method === 'HEAD';
  if (!read && request.method !== 'POST') return error('Phương thức không hợp lệ', 405);
  if (read) {
    // thư viện lưới chi tiết dùng chung (luoi.mjs): lưới một chi tiết VEX GO riêng lẻ không phải bí mật (bí mật là cách lắp
    // trong model.json) → công khai, tên theo nội dung nên cache vĩnh viễn, dùng chung mọi bài
    const luoi = /^\/(?:btvn\/)?viewer\/luoi\/([0-9a-f]{16})\.bin$/.exec(path);
    if (luoi) {
      const result = await asset(request, env, '/viewer/luoi/' + luoi[1] + '.bin');
      const out = new Response(result.body, result);
      if (result.ok) out.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      return out;
    }
    const hasLesson = env.hasLocalHomework || (slug => homeworkLessons.has(slug));
    const old = /^\/(rob[\w-]+)\/(bai-tap|trac-nghiem|xuong-sang-tao)(?:\.html)?$/.exec(path);
    if (old && hasLesson(old[1])) return redirect('/btvn/' + old[1] + '/' + old[2] + '.html' + url.search);
    if (/^\/xuong-tu-do\/?$/.test(path)) return redirect('/btvn/xuong-tu-do/' + url.search);
    if (path === '/btvn') return redirect('/btvn/' + url.search);
    // ảnh bìa (ảnh robot đã lắp xong, không lộ cách lắp): công khai — trang đăng nhập dùng làm hình minh hoạ
    const bia = /^\/btvn\/([a-z0-9-]+)\/anh-bia\.webp$/.exec(path);
    if (bia && hasLesson(bia[1])) return asset(request, env, '/' + bia[1] + '/anh-bia.webp');
    if (path.startsWith('/btvn/') || path.startsWith('/bai-co-dinh/')) {
      // thư viện bài tập (bài 3D + bài cố định) gộp vào lớp học: phải đăng nhập (phụ huynh cho con làm ở Luyện thêm, giáo viên xem ở Kho bài tập);
      // danh mục cũ /btvn/ chuyển về /luyen-them
      // localAssetPreview: chỉ serve.mjs --render-assets đặt (máy build, nghe 127.0.0.1, không có CSDL tài khoản) để trình duyệt không giao diện
      // dò chi-tiet.json của xuong-tu-do — biến môi trường Cloudflare luôn là chuỗi nên không bao giờ === true
      const user = env.localAssetPreview === true ? { role: 'dev' } : await session(request, env.MODEL_DB);
      context.user = user;
      if (!user) return !/\.(?!html$)[\w]+$/.test(path) ? redirect('/dang-nhap?next=' + encodeURIComponent(path + url.search)) : error('Vui lòng đăng nhập', 401);
      if (path === '/btvn/' || path === '/btvn/index.html') return redirect('/luyen-them');
      const [, , slug, file] = path.split('/');
      let result;
      if (path === '/btvn/' + slug + '/' + file && slug === 'viewer' && sharedFiles.has(file)) result = await asset(request, env, '/viewer/' + file);
      else if (path === '/btvn/' + slug + '/' + file && ['model.json','model.bin','anh-bia.webp'].includes(file) && hasLesson(slug)) result = await asset(request, env, '/' + slug + '/' + file);
      else result = await asset(request, env, path);
      // đáp án sa bàn (sa-ban.json: de[].dapan) chỉ gửi cho thầy cô / nhân sự / admin / dev — phụ huynh nhận đề và tiêu chí chấm, không có đáp án.
      // Xưởng dựa vào đây để biết ?gv=1 có thật là giáo viên không (có đáp án mới bỏ qua thứ tự bước, hiện nút Nạp đáp án)
      if (file === 'sa-ban.json' && request.method === 'GET' && result.ok && !ANSWER_ROLES.has(user.role)) {
        const data = await result.json();
        (data.de || []).forEach(d => { delete d.dapan; });
        const headers = new Headers(result.headers);
        headers.delete('Content-Length');
        headers.delete('ETag');
        result = new Response(JSON.stringify(data), { status: 200, headers });
      }
      result.headers.set('Cache-Control', 'private, no-cache');
      result.headers.append('Vary', 'Cookie');
      return result;
    }
    if (path === '/tai-khoan.css') return asset(request, env, path);
    // biểu tượng tab (trình duyệt tự xin /favicon.ico ở mọi trang, kể cả trang đăng nhập): công khai, cache một tuần
    if (path === '/favicon.ico') {
      const result = await asset(request, env, path);
      const out = new Response(result.body, result);
      if (result.ok) out.headers.set('Cache-Control', 'public, max-age=604800');
      return out;
    }
    if (path.startsWith('/lms/')) return asset(request, env, path);
  }
  let form = null;
  const lms = isLmsPath(path);
  if (!read && request.headers.get('Origin') !== url.origin) return error('Nguồn yêu cầu không hợp lệ', 403);
  if (!read && !lms) {
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded') return error('Biểu mẫu không hợp lệ', 415);
    if (Number(request.headers.get('Content-Length')) > 8192) return error('Biểu mẫu quá lớn', 413);
    const body = await request.text();
    if (body.length > 8192) return error('Biểu mẫu quá lớn', 413);
    form = new URLSearchParams(body);
  }
  await refreshStylesheetVersion(request, env);
  if (path === '/dang-nhap' || path === '/dang-ky') return authenticate(request, url, env.MODEL_DB, form);
  const user = await session(request, env.MODEL_DB);
  context.user = user;
  if (path === '/dang-xuat' && form) {
    if (user) await env.MODEL_DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(user.tokenHash).run();
    return redirect('/dang-nhap', sessionCookie(url, '', 0));
  }
  if (!user) return read && !/\.(?!html$)[\w]+$/.test(path) ? redirect('/dang-nhap?next=' + encodeURIComponent(path + url.search)) : error('Vui lòng đăng nhập', 401);
  if (path === '/doi-mat-khau') return changePassword(url, env.MODEL_DB, user, form);
  if (path === '/phien' && read) return Response.json({ role: user.role, name: user.name }, { headers });
  if (lms) return handleLms(request, env, url, user);
  // phụ huynh chỉ dùng phần bài tập của con: không xem thư viện 3D, không vào quản trị
  if (user.role === 'parent') return read && !/\.(?!html$)[\w]+$/.test(path) ? redirect('/con') : error('Không tìm thấy', 404);
  if (path === journalPath || path.startsWith(journalPath + '/')) {
    return user.role === 'dev' ? journal(request, url, env.MODEL_DB, form, user) : error('Chỉ dev được xem nhật ký và khóa truy cập.', 403);
  }
  if (path === '/quan-tri' || path.startsWith('/quan-tri/')) {
    return user.role === 'admin' || user.role === 'dev' ? manage(url, env.MODEL_DB, form, user) : error('Chỉ admin được quản lý tài khoản', 403);
  }
  if (!read) return error('Phương thức không hợp lệ', 405);
  return asset(request, env, path, true);
}
// lỗi khi mở trang trong trình duyệt (404, 403…): trang báo lỗi cùng giao diện với trang chính thay cho chữ trơn; tệp / API / POST giữ nguyên
async function prettyError(request, response, user) {
  if (response.status < 400 || request.method !== 'GET' || !(request.headers.get('accept') || '').includes('text/html')) return response;
  if (!(response.headers.get('content-type') || 'text/plain').startsWith('text/plain')) return response;
  if (/\.(?!html$)[\w]+$/.test(new URL(request.url).pathname)) return response;
  return new Response(errorPage(user ?? null, response.status, await response.text()),
    { status: response.status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

export default {
  async fetch(request, env) {
    try {
      if (env.localAssetPreview === true) return await prettyError(request, await handle(request, env), null);
      const ip = request.headers.get('cf-connecting-ip') || '';
      const blocked = Boolean(ip && await env.MODEL_DB.prepare('SELECT 1 AS found FROM blocked_ips WHERE ip=?').bind(ip).first());
      const context = {};
      const response = await prettyError(request, blocked ? error('Địa chỉ IP này đã bị khóa truy cập.', 403) : await handle(request, env, context), context.user);
      if (response.ok && response.headers.get('content-type')?.startsWith('text/html')) response.headers.set('Cache-Control', 'private, no-store');
      await recordVisit(env.MODEL_DB, request, response, ip, blocked, context.user?.id ?? null);
      return response;
    }
    catch (e) { console.error('Model request failed', e.name); return error('Dịch vụ tạm thời chưa sẵn sàng.', 503); }
  }
};
