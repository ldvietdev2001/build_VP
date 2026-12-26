// Dùng chung mọi trang: hỏi lại trước thao tác khó hoàn tác (data-confirm), nút chép tin nhắn tài khoản (data-copy), đóng menu khi bấm ra ngoài.
// Bấm gửi lần hai khi trang chưa kịp chuyển (mạng chậm, chạm đúp) thì bỏ qua: tránh tạo lớp trùng / mất trang có mật khẩu vừa cấp.
// Không dùng disabled (nút bị disabled không gửi name=value của nó); mở lại sau 15 giây phòng form tải file không chuyển trang.
document.addEventListener('submit', e => {
  const form = e.target;
  if (form.dataset.dangGui) { e.preventDefault(); return; }
  const msg = form.closest('[data-confirm]')?.dataset.confirm;
  if (msg && !confirm(msg)) { e.preventDefault(); return; }
  form.dataset.dangGui = '1';
  for (const b of form.querySelectorAll('button[type=submit], button:not([type]), input[type=submit]')) b.setAttribute('aria-disabled', 'true');
  setTimeout(() => moKhoa(form), 15000);
});
function moKhoa(form) {
  delete form.dataset.dangGui;
  for (const b of form.querySelectorAll('[aria-disabled=true]')) b.removeAttribute('aria-disabled');
}
// quay lại trang bằng Back (bfcache): form còn khoá từ lần gửi trước → mở
addEventListener('pageshow', () => { for (const f of document.querySelectorAll('form[data-dang-gui]')) moKhoa(f); });
document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-copy]');
  if (btn) {
    const src = btn.parentElement.querySelector('.copy-src');
    try { await navigator.clipboard.writeText(src.value); } catch { src.select(); document.execCommand('copy'); }
    const label = btn.textContent;
    btn.textContent = '✓ Đã chép';
    setTimeout(() => { btn.textContent = label; }, 1800);
  }
  for (const d of document.querySelectorAll('details.menu[open]')) if (!d.contains(e.target)) d.open = false;
});
// Esc đóng menu tài khoản đang mở, trả con trỏ về nút mở menu
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  for (const d of document.querySelectorAll('details.account[open], details.menu[open]')) { d.open = false; d.querySelector('summary')?.focus(); }
});
