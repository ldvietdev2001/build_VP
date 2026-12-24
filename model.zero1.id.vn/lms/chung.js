// Dùng chung mọi trang: hỏi lại trước thao tác khó hoàn tác (data-confirm), nút chép tin nhắn tài khoản (data-copy), đóng menu khi bấm ra ngoài.
document.addEventListener('submit', e => {
  const msg = e.target.closest('[data-confirm]')?.dataset.confirm;
  if (msg && !confirm(msg)) e.preventDefault();
});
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
