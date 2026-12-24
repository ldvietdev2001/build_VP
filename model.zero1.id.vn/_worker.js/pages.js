const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
const labels = { pending: 'Chờ duyệt', active: 'Được xem 3D', disabled: 'Đã thu hồi' };
export const roleLabels = { dev: 'Dev', admin: 'Admin', staff: 'Nhân sự', teacher: 'Giáo viên', parent: 'Phụ huynh' };
// vai trò admin tạo / sửa được ở /quan-tri (phụ huynh do nhân sự tạo trong lớp học)
export const managedRoles = { teacher: 'Giáo viên — xem thư viện 3D, chấm bài lớp mình dạy', staff: 'Nhân sự phụ trách — tạo lớp, nhận học sinh, xem thư viện' };
export const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

// link CSS có ?v=<băm nội dung> (index.js cập nhật): Cloudflare cache .css ~4 giờ, thiếu phiên bản thì HTML mới đi với CSS cũ
let stylesheet = '/tai-khoan.css';
export const setStylesheetVersion = version => { stylesheet = '/tai-khoan.css' + (version ? '?v=' + version : ''); };

const favicon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%230C2756'/%3E%3Cpath d='M9 10h12L11 22h12' fill='none' stroke='%23F26B14' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E";
// trang đăng nhập giữ Open Sans + Paytone One; khu quản trị dùng Be Vietnam Pro (dấu tiếng Việt đẹp, đủ độ đậm 400–700)
const fonts = app => app
  ? 'family=Be+Vietnam+Pro:wght@400;500;600;700'
  : 'family=Open+Sans:wght@400;600;700&family=Paytone+One';
const head = (title, app = false) => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="theme-color" content="${app ? '#ffffff' : '#0C2756'}"><title>${escape(title)} · Zero1</title><link rel="icon" href="${favicon}">
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?${fonts(app)}&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="${stylesheet}"></head>`;

const initials = name => {
  const words = String(name || '?').trim().split(/\s+/);
  return (words[0][0] + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase();
};

// thanh trên dùng chung cho mọi trang (quản trị, lớp học lms/layout.js; trang thư viện index.html dựng cùng mục bằng viewer/danh-sach.js):
// logo · mục theo vai trò · menu tài khoản. Phụ huynh: bài của con + luyện thêm; còn lại: thư viện, lớp học, kho bài tập (+ tài khoản, nhật ký)
export function topbar(user, active) {
  const tab = (key, href, label, cls = '') => `<a ${cls ? `class="${cls}" ` : ''}href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`;
  const tabs = [];
  // điện thoại hiện nhãn ngắn (.tab-dai ẩn, .tab-ngan hiện) để cả thanh vừa 375px
  if (user?.role === 'parent') tabs.push(tab('kids', '/con', 'Bài tập<span class="tab-dai">&nbsp;của con</span>'), tab('practice', '/luyen-them', 'Luyện thêm'));
  else if (user) tabs.push(tab('library', '/', 'Thư viện<span class="tab-dai">&nbsp;3D</span>'), tab('classes', '/lop', 'Lớp học'),
    tab('practice', '/luyen-them', '<span class="tab-dai">Kho bài tập</span><span class="tab-ngan">Bài tập</span>'));
  // mục quản trị: điện thoại không đủ chỗ → ẩn khỏi thanh (.tab-rong), hiện trong menu tài khoản (.chi-dt)
  const admin = [];
  if (user?.role === 'admin' || user?.role === 'dev') admin.push(['teachers', '/quan-tri', 'Tài khoản']);
  if (user?.role === 'dev') admin.push(['journal', '/quan-tri/nhat-ky', 'Nhật ký &amp; khóa']);
  for (const [key, href, label] of admin) tabs.push(tab(key, href, label, 'tab-rong'));
  const account = user ? `<details class="account"><summary aria-label="Tài khoản"><span class="avatar ${user.role}">${escape(initials(user.name))}</span>
      <span class="account-name">${escape(user.name)}<small>${roleLabels[user.role]}</small></span><svg class="caret" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg></summary>
      <div class="menu">${admin.map(([key, href, label]) => `<a class="chi-dt" href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`).join('')}<a href="/doi-mat-khau"${active === 'password' ? ' aria-current="page"' : ''}>Đổi mật khẩu</a>
        <form method="post" action="/dang-xuat"><button class="menu-item">Đăng xuất</button></form></div></details>` : '';
  return `<header class="topbar"><div class="topbar-inner">
    <a class="mark" href="${user?.role === 'parent' ? '/con' : '/'}"><span class="mark-glyph" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 32 32"><path d="M9 10h12L11 22h12"/></svg></span><span class="mark-text">Zero1<small>${user?.role === 'parent' ? 'Bài tập về nhà' : 'Thư viện 3D'}</small></span></a>
    ${tabs.length ? `<nav class="tabs" aria-label="Mục chính">${tabs.join('')}</nav>` : '<span class="tabs"></span>'}
    <div class="topbar-end">${account}</div>
  </div></header>`;
}

// trang quản trị: thanh trên + nội dung
export function layout(title, content, user = null, active = '') {
  return `${head(title, true)}<body class="app"><a class="skip" href="#noi-dung">Bỏ qua menu</a>${topbar(user, active)}
    <main id="noi-dung">${content}</main></body></html>`;
}

// đầu trang: nhãn nhỏ + tiêu đề + mô tả, nút hành động bên phải
export const pageHead = (eyebrow, title, sub = '', actions = '') => `<div class="page-head"><div>
    ${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}<h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;

// trang đăng nhập / đăng ký / mở từ LMS: chia đôi — bên trái giới thiệu thư viện, bên phải biểu mẫu
function authLayout(title, content) {
  return `${head(title)}<body class="auth"><div class="auth-shell">
    <aside class="auth-hero"><a class="brand" href="/">ZERO1 <span>Robotics</span></a>
      <div class="hero-copy"><p class="kicker">Thư viện giáo viên</p><h2>Mô hình 3D<br>VEX GO</h2>
        <p>Hướng dẫn lắp từng bước xoay được 360°, bản vẽ, xưởng lắp tự do — dựng từ file CAD gốc.</p>
        <ul class="perks"><li>Mô hình theo chương trình 2 năm · 6 level</li><li>Chạy mượt trên máy tính bảng</li><li>Lớp học: bài về nhà mở sau mỗi buổi, tự nộp, thầy cô chấm</li></ul></div>
      <div class="hero-model" aria-hidden="true"><div class="model-card"></div></div>
    </aside>
    <main class="auth-main">${content}</main></div></body></html>`;
}
export const notice = (message, kind = '') => message ? `<p class="notice ${kind}" role="status">${escape(message)}</p>` : '';
const nameField = name => `<label>Họ và tên<input name="name" autocomplete="name" required maxlength="100" value="${escape(name)}"></label>`;
const emailField = email => `<label>Email<input type="email" name="email" autocomplete="username" required maxlength="254" value="${escape(email)}"></label>`;
const loginField = login => `<label>Email hoặc số điện thoại<input name="email" autocomplete="username" inputmode="email" required maxlength="254" value="${escape(login)}" placeholder="giáo viên: email · phụ huynh: số điện thoại"></label>`;
const passwordField = (current, optional = false) => `<label>${optional ? 'Mật khẩu mới (nếu đổi)' : 'Mật khẩu'}<input name="password" type="password" autocomplete="${current ? 'current-password' : 'new-password'}" ${optional ? '' : 'required'} ${current ? '' : 'minlength="10"'} maxlength="128"></label>`;

// bài tập về nhà không còn mở công khai: học sinh làm qua tài khoản phụ huynh (số điện thoại trung tâm cấp)
const parentNote = `<p class="student-link"><span><strong>Phụ huynh, học sinh?</strong> Đăng nhập bằng số điện thoại trung tâm đã cấp để làm bài tập về nhà. Quên mật khẩu: liên hệ trung tâm.</span></p>`;

export function authPage(register, next, message = '', values = {}) {
  const title = register ? 'Đăng ký giáo viên' : 'Đăng nhập thư viện 3D';
  const otherUrl = (register ? '/dang-nhap' : '/dang-ky') + '?next=' + encodeURIComponent(next);
  return authLayout(title, `<section class="auth-card"><p class="section-name">${register ? 'Tài khoản mới' : 'Chào mừng trở lại'}</p>
    <h1>${register ? 'Đăng ký giáo viên' : 'Đăng nhập'}</h1>
    <p class="lead">${register ? 'Gửi thông tin, admin sẽ duyệt quyền xem thư viện cho bạn.' : 'Giáo viên, nhân sự dùng email. Phụ huynh dùng số điện thoại trung tâm đã cấp tài khoản.'}</p>
    ${notice(message)}<form method="post" action="${register ? '/dang-ky' : '/dang-nhap'}"><input type="hidden" name="next" value="${escape(next)}">
    ${register ? nameField(values.name) + emailField(values.email) : loginField(values.email)}${passwordField(!register)}
    <button class="cta">${register ? 'Gửi đăng ký' : 'Đăng nhập'}</button></form>
    <p class="switch">${register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'} <a href="${escape(otherUrl)}">${register ? 'Đăng nhập' : 'Đăng ký giáo viên'}</a></p>
    ${register ? '' : parentNote}</section>`);
}

export const statusBadge = row => row.banned_at
  ? '<span class="status banned">Bị dev khóa</span>'
  : `<span class="status ${row.status}">${labels[row.status]}</span>`;
export const roleTag = role => `<span class="role ${role}">${roleLabels[role]}</span>`;
export const avatar = row => `<span class="avatar ${row.role || 'teacher'}" aria-hidden="true">${escape(initials(row.name))}</span>`;

// bộ lọc danh sách giáo viên: '' = tất cả, còn lại là trạng thái hoặc 'banned'
export const teacherFilters = { '': 'Tất cả', pending: 'Chờ duyệt', active: 'Được xem 3D', disabled: 'Đã thu hồi', banned: 'Bị dev khóa' };

export function adminPage(user, rows, counts, query, message = '') {
  const link = filter => '/quan-tri' + (filter || query.q ? '?' + new URLSearchParams({ ...(filter ? { loc: filter } : {}), ...(query.q ? { q: query.q } : {}) }) : '');
  const chips = Object.entries(teacherFilters).map(([key, label]) =>
    `<a class="seg" href="${escape(link(key))}"${key === query.loc ? ' aria-current="true"' : ''}>${label}<b>${counts[key] || 0}</b></a>`).join('');
  const list = rows.map(row => `<li class="row">${avatar(row)}<div class="who-cell"><strong>${escape(row.name)}</strong><small>${escape(row.email)}</small></div>${row.role === 'staff' ? roleTag('staff') : ''}
    ${statusBadge(row)}<div class="actions">
      ${row.status === 'pending' && !row.banned_at ? `<form method="post" action="/quan-tri/${row.id}/duyet"><button class="small">Duyệt</button></form>` : ''}
      <a class="small-link" href="/quan-tri/${row.id}">${row.banned_at ? 'Xem' : 'Sửa'}</a></div></li>`).join('');
  const empty = query.q || query.loc ? 'Không có tài khoản khớp bộ lọc.' : 'Chưa có giáo viên đăng ký.';
  return layout('Quản lý tài khoản', `${pageHead('Quản trị', 'Giáo viên &amp; nhân sự', `${counts[''] || 0} tài khoản · duyệt giáo viên đăng ký, thêm nhân sự phụ trách lớp, sửa quyền hoặc thu hồi. Phụ huynh do nhân sự cấp trong từng lớp.`,
      '<a class="primary" href="/quan-tri/them"><span aria-hidden="true">+</span> Thêm tài khoản</a>')}
    ${notice(message)}
    ${counts.pending ? `<a class="callout" href="${escape(link('pending'))}"><span class="pulse" aria-hidden="true"></span><span><strong>${counts.pending} giáo viên</strong> đang chờ duyệt</span><span aria-hidden="true">→</span></a>` : ''}
    <section class="surface">
      <div class="surface-bar"><nav class="segmented" aria-label="Lọc theo trạng thái">${chips}</nav>
        <form class="search" method="get" action="/quan-tri" role="search">${query.loc ? `<input type="hidden" name="loc" value="${escape(query.loc)}">` : ''}
          <input type="search" name="q" value="${escape(query.q)}" placeholder="Tìm tên hoặc email" maxlength="100" aria-label="Tìm tài khoản"></form></div>
      ${list ? `<ul class="rows">${list}</ul>` : `<p class="empty">${empty}</p>`}</section>`, user, 'teachers');
}

const narrow = (back, head, body) => `<div class="narrow">${back ? `<a class="back" href="${back[0]}">← ${back[1]}</a>` : ''}${head}<section class="panel">${body}</section></div>`;

export function passwordPage(user, message = '') {
  return layout('Đổi mật khẩu', narrow(null, pageHead('Tài khoản', 'Đổi mật khẩu', 'Sau khi đổi, bạn cần đăng nhập lại trên mọi thiết bị.'), `${notice(message)}
    <form method="post" action="/doi-mat-khau">
      <label>Mật khẩu hiện tại<input name="currentPassword" type="password" autocomplete="current-password" maxlength="128" required></label>
      <label>Mật khẩu mới (10–128 ký tự)<input name="password" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>
      <label>Nhập lại mật khẩu mới<input name="confirmation" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>
      <button>Đổi mật khẩu</button>
    </form>`), user, 'password');
}

export function teacherPage(user, row, message = '') {
  const title = row.id ? 'Quyền tài khoản' : 'Thêm tài khoản';
  const action = '/quan-tri/' + (row.id || 'them');
  const back = ['/quan-tri', 'Danh sách tài khoản'];
  if (row.banned_at) {
    return layout(title, narrow(back, pageHead('Giáo viên', escape(row.name), escape(row.email)), `${statusBadge(row)}
      <p class="notice danger-note">Tài khoản này đã bị dev khóa lúc ${date.format(row.banned_at * 1000)}. Admin không sửa, duyệt hay xóa được cho đến khi dev mở khóa.</p>
      ${user.role === 'dev' ? '<a class="primary" href="/quan-tri/nhat-ky/tai-khoan">Mở trang khóa tài khoản</a>' : ''}`), user, 'teachers');
  }
  return layout(title, narrow(back, pageHead('Giáo viên', title, row.id ? escape(row.email) : 'Tài khoản tạo ở đây không cần chờ duyệt.'), `${notice(message)}
    <form method="post" action="${action}">${nameField(row.name)}${emailField(row.email)}${passwordField(false, !!row.id)}
    <label>Vai trò<select name="role">${Object.entries(managedRoles).map(([value, label]) =>
      `<option value="${value}" ${value === (row.role || 'teacher') ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <label>Quyền truy cập<select name="status">${Object.entries(labels).map(([value, label]) =>
      `<option value="${value}" ${value === (row.status || 'active') ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <button>Lưu tài khoản</button></form>${row.id ? `<details class="danger-zone"><summary>Xóa tài khoản</summary>
      <p>Tài khoản sẽ mất quyền truy cập (giáo viên phải đăng ký lại). Lớp đang phụ trách sẽ trống giáo viên / nhân sự.</p><form method="post" action="${action}/xoa"><button class="danger">Xác nhận xóa tài khoản</button></form></details>` : ''}`), user, 'teachers');
}

// trang báo lỗi thao tác trong khu quản trị (vd. khóa IP không hợp lệ)
export function failPage(user, message, back) {
  return layout('Không thực hiện được', narrow([escape(back), 'Quay lại'], pageHead('', 'Không thực hiện được'), notice(message, 'danger-note')), user);
}
