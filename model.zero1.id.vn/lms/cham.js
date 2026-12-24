// Xem robot học sinh nộp: nút [data-mo-3d="<id khung>"] mở Xưởng ở chế độ ?xem trong khung đó; khung báo sẵn sàng thì gửi file dự án
// (.zero1.json, khung giữ đường dẫn ở data-du-an) vào. Một trang có thể có nhiều khung (trang luyện thêm của một em).
(() => {
  const sent = new Set();
  window.addEventListener('message', async e => {
    if (e.origin !== location.origin || e.data?.type !== 'zero1-btvn-san-sang') return;
    const frame = [...document.querySelectorAll('iframe[data-du-an]')].find(f => f.contentWindow === e.source);
    if (!frame || sent.has(frame)) return;
    sent.add(frame);
    try {
      const res = await fetch(frame.dataset.duAn, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      frame.contentWindow.postMessage({ type: 'zero1-btvn-xem', duAn: await res.json(), hocSinh: frame.dataset.hocSinh }, location.origin);
    } catch (err) {
      frame.insertAdjacentHTML('beforebegin', '<p class="flash bad">Không mở được file dự án của em (' + String(err.message).replace(/[<>&]/g, '') + ').</p>');
    }
  });
  for (const btn of document.querySelectorAll('[data-mo-3d]')) {
    btn.addEventListener('click', () => {
      const frame = document.getElementById(btn.getAttribute('data-mo-3d'));
      if (!frame) return;
      frame.hidden = false;
      btn.hidden = true;
      frame.src = frame.dataset.src;
    });
  }
})();
