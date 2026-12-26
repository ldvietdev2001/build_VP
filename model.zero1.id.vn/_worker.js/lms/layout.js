// Khung trang lớp học (thanh trên, menu theo vai trò) và vài mảnh giao diện dùng chung.
// Đăng nhập, đổi mật khẩu, quản lý tài khoản giáo viên / nhân sự dùng trang sẵn có của thư viện (../pages.js).
import { digest } from '../password.js';
import { esc } from './http.js';
import { topbar } from '../pages.js';


// ?v=<băm> cho css / js của app: đổi file là trình duyệt tải bản mới (băm giữ 60 giây)
const versions = new Map();
let checkedAt = 0;
export async function refreshAssets(env, request) {
  if (Date.now() - checkedAt < 60000) return;
  checkedAt = Date.now();
  await Promise.all(['/lms/app.css', '/lms/lam-bai.js', '/lms/cham.js', '/lms/chung.js'].map(async path => {
    try {
      const res = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
      if (res.ok) versions.set(path, (await digest(await res.text())).slice(0, 8));
    } catch { /* giữ bản cũ */ }
  }));
}
export const asset = path => path + (versions.has(path) ? '?v=' + versions.get(path) : '');

// thanh trên: dùng chung với trang chính (../pages.js) — cùng logo, mục, menu tài khoản; khoá mục của lớp học → khoá của trang chính
const NAV_KEY = { 'thu-vien': 'library', lop: 'classes', kho: 'practice', luyen: 'practice', con: 'kids', 'quan-tri': 'teachers' };
const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%230C2756'/%3E%3Cpath d='M9 10h12L11 22h12' fill='none' stroke='%23F26B14' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E";

export function page({ user = null, title, body, active = '', head = '', scripts = [], bare = false, wide = false }) {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#ffffff">
<title>${esc(title)} · Zero1</title>
<link rel="icon" href="${FAVICON}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="${asset('/lms/app.css')}">
${head}
</head>
<body${bare ? ' class="bare"' : ''}>
${bare ? '' : topbar(user, NAV_KEY[active] || active)}
<main class="${wide ? 'wrap wide' : 'wrap'}">${body}</main>
<script src="${asset('/lms/chung.js')}" defer></script>
${scripts.map(src => `<script src="${asset(src)}" defer></script>`).join('\n')}
</body>
</html>`;
}

// thông báo sau khi chuyển trang (?bao=…): chỉ hiện câu có sẵn, không in lại chữ trên địa chỉ
const FLASH = {
  'da-luu': 'Đã lưu.',
  'da-tao-lop': 'Đã tạo lớp và lịch học.',
  'da-them': 'Đã thêm học sinh vào lớp.',
  'da-co': 'Học sinh này đã ở trong lớp.',
  'da-xoa': 'Đã xoá học sinh khỏi lớp. Bài em đã nộp ở lớp này vẫn được giữ.',
  'da-xoa-han': 'Đã xoá hẳn mọi dữ liệu của học sinh.',
  'da-sua-hs': 'Đã lưu thông tin học sinh.',
  'vua-them': 'Học sinh này đã ở trong lớp (vừa được thêm cách đây ít giây). Nếu chưa kịp ghi mật khẩu phụ huynh, bấm “Cấp lại mật khẩu” ở dòng của em để cấp mật khẩu mới.',
  'doi-so-truoc': 'Đã lưu rồi: số điện thoại phụ huynh đã đổi ở lần bấm trước, không cần gửi lại. Nếu chưa kịp ghi mật khẩu mới, bấm “Cấp lại mật khẩu” ở dòng của em.',
  'mk-da-cap': 'Không cấp thêm mật khẩu: mật khẩu của phụ huynh này vừa được đổi. Mật khẩu cấp gần nhất vẫn dùng được — cần mật khẩu khác thì bấm Cấp lại mật khẩu lần nữa.',
  'da-doi-mk': 'Đã đổi mật khẩu.',
  'da-cham': 'Đã lưu điểm và nhận xét.',
  'da-mo': 'Đã mở bài về nhà của buổi này.',
};
export function flash(url) {
  const text = FLASH[url.searchParams.get('bao')];
  return text ? `<p class="flash ok" role="status">${text}</p>` : '';
}
export const alert = (message, kind = 'bad') => (message ? `<p class="flash ${kind}" role="alert">${esc(message)}</p>` : '');

export const backLink = (href, label) => `<a class="back" href="${href}">← ${esc(label)}</a>`;

export function errorPage(user, status, message) {
  return page({
    user, title: 'Có lỗi', body: `<section class="narrow"><div class="card empty">
  <p class="big-code">${status}</p><h1>${esc(message)}</h1><p class="error-actions"><a class="btn primary" href="/">Về trang chính</a></p></div></section>`,
  });
}

/** Khối hiện mật khẩu vừa cấp (chỉ hiện một lần) + tin nhắn mẫu gửi phụ huynh. */
export function credentialCard({ who, login, password, origin }) {
  const msg = `Zero1 – Bài tập về nhà\nĐăng nhập: ${origin}/dang-nhap\nTài khoản: ${login}\nMật khẩu: ${password}`;
  return `<div class="card cred">
  <p class="mute small">Mật khẩu chỉ hiện <b>một lần</b> — chép gửi ${esc(who)} ngay.</p>
  <dl><dt>Tài khoản</dt><dd><code>${esc(login)}</code></dd><dt>Mật khẩu</dt><dd><code class="pw">${esc(password)}</code></dd></dl>
  <textarea class="copy-src" readonly rows="4">${esc(msg)}</textarea>
  <button class="btn" type="button" data-copy>Chép tin nhắn gửi ${esc(who)}</button>
</div>`;
}
