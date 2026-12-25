// Trang làm bài: bài tập (3D hoặc bài cố định) chạy trong khung; làm xong trang bài gửi kết quả lên bằng postMessage và trang này tự nộp.
//  - 'zero1-btvn'     : màn kết quả Thử thách / Tự lắp robot / bài cố định — dòng tóm tắt, sao, mã hoàn thành
//  - 'zero1-btvn-nop' : nút "Nộp cho thầy cô" ở Xưởng sáng tạo — ảnh robot (.png) + file dự án (.zero1.json)
// Gửi lần lượt; mất mạng thì giữ lại và gửi khi có mạng. Cùng hoạt động mà chưa gửi kịp thì bài mới thay bài cũ trong hàng chờ.
(() => {
  const root = document.getElementById('lam-bai');
  const frame = document.getElementById('khung');
  const pill = document.getElementById('trang-thai');
  const panel = document.getElementById('ket-qua');
  const endpoint = root.dataset.nop;

  // Điện thoại (cạnh ngắn màn hình < 520px) không làm bài: không tải khung bài, chỉ hiện trang báo dùng máy tính bảng / máy tính.
  // Ngưỡng 520 chứ không phải 600: máy tính bảng 8–9" (Tab A9 / A11) chỉ rộng ~601px, chỉnh cỡ hiển thị to một nấc là xuống dưới 600;
  // điện thoại lớn nhất cũng chỉ ~430–480px.
  // Đo theo màn hình chứ không theo cửa sổ để máy tính thu nhỏ cửa sổ vẫn làm được.
  if (Math.min(screen.width, screen.height) < 520) {
    frame.remove();
    pill.hidden = true;
    document.getElementById('may-nho').hidden = false;
    return;
  }
  frame.src = frame.dataset.src;
  // bài trong khung bấm sang trang khác (link "Danh mục bài tập", "Xưởng tự do" của trang bài 3D): đưa cả trang về Luyện thêm
  // — bài khác thì mở đúng bài đó — thay vì hiện danh mục lồng trong khung
  const goc = root.dataset.goc, luyen = root.dataset.luyen;
  frame.addEventListener('load', () => {
    let path;
    try { path = frame.contentWindow.location.pathname; } catch { return; }
    if (!goc || !luyen || frame.contentWindow.location.href === 'about:blank' || path.startsWith(goc)) return;
    const other = /^\/(?:btvn|bai-co-dinh)\/([a-z0-9-]+)\//.exec(path);
    location.href = other ? luyen + '/' + other[1] : luyen;
  });
  const LABEL = { 'trac-nghiem': 'Thử thách:', 'tu-lap': 'Tự lắp robot:', 'lap-trinh': 'Lập trình:' };
  const MAX_FILE = 10 * 1024 * 1024;
  const queue = [];
  let busy = false, timer = 0, delay = 3000;

  const show = (text, kind = '') => { pill.textContent = text; pill.className = 'pill ' + kind; };
  const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);

  function parse(m) {
    if (!m || (m.type !== 'zero1-btvn' && m.type !== 'zero1-btvn-nop')) return null;
    if (!(m.activity in LABEL) || typeof m.summary !== 'string' || m.summary.length > 300 || !m.summary.startsWith(LABEL[m.activity])) return null;
    const result = { activity: m.activity, summary: m.summary };
    if (typeof m.title === 'string') result.title = m.title.slice(0, 120);
    if (m.type === 'zero1-btvn') {
      if (m.activity === 'lap-trinh' || typeof m.code !== 'string' || m.code.length > 40) return null;
      Object.assign(result, { code: m.code, stars: int(m.stars, 0, 100), maxStars: int(m.maxStars, 1, 100), seconds: int(m.seconds, 0, 86400) });
      return { result, files: [] };
    }
    const files = (Array.isArray(m.files) ? m.files : [])
      .filter(f => typeof f?.name === 'string' && f.name.length <= 120 && f.blob instanceof Blob && f.blob.size > 0 && f.blob.size <= MAX_FILE)
      .slice(0, 2);
    return files.length ? { result, files } : null;
  }

  window.addEventListener('message', e => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
    const item = parse(e.data);
    if (!item) return;
    // xong một bước → mở bước sau ngay (trang bài trong khung đọc data-xong: Thử thách → Tự lắp robot → Lập trình);
    // hàng chờ gửi theo thứ tự nên máy chủ nhận bước trước trước bước sau
    const done = new Set((root.dataset.xong || '').split(' ').filter(Boolean)).add(item.result.activity);
    root.dataset.xong = [...done].join(' ');
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].result.activity === item.result.activity && !queue[i].sending) queue.splice(i, 1);
    queue.push(item);
    show('Đang nộp bài…', 'cho');
    pump();
  });

  async function pump() {
    if (busy) return;   // vòng gửi đang chạy sẽ tự lấy nốt bài mới trong hàng chờ
    busy = true;
    clearTimeout(timer);
    try {
      while (queue.length) {
        if (!navigator.onLine) { show('Mất mạng — có mạng lại sẽ tự nộp', 'loi'); return; }
        const item = queue[0];
        item.sending = true;
        const body = new FormData();
        body.append('ket-qua', JSON.stringify(item.result));
        for (const f of item.files) body.append('tep', f.blob, f.name);
        let res;
        try { res = await fetch(endpoint, { method: 'POST', body, credentials: 'same-origin' }); }
        catch { item.sending = false; retry(); return; }
        if (res.ok) {
          queue.shift();
          delay = 3000;
          const data = await res.json().catch(() => null);
          if (data?.duAn) {   // bài vừa nộp là bản mới nhất: báo Xưởng ghi lại để lần sau mở không tải đè lên phần em sửa thêm
            root.dataset.duAn = data.duAn.url;
            root.dataset.duAnMa = data.duAn.id;
            try { frame.contentWindow.dispatchEvent(new frame.contentWindow.Event('zero1-da-nop')); } catch { /* khung đang chuyển trang */ }
          }
          if (data?.html !== undefined) { document.getElementById('ket-qua-ds').innerHTML = data.html; panel.hidden = false; }
          show(queue.length ? 'Đang nộp bài…' : '✓ Đã nộp cho thầy cô', queue.length ? 'cho' : 'ok');
          continue;
        }
        item.sending = false;
        if (res.status === 401) { show('Hết phiên đăng nhập — đăng nhập lại rồi nộp lại', 'loi'); return; }
        if (res.status >= 400 && res.status < 500 && res.status !== 409 && res.status !== 429) {
          queue.shift();   // bài không hợp lệ: bỏ, không thử lại mãi
          const data = await res.json().catch(() => null);
          show(data?.loi || 'Chưa nộp được bài này', 'loi');
          continue;
        }
        retry();
        return;
      }
    } finally { busy = false; }
  }
  function retry() {
    show('Chưa nộp được — đang thử lại…', 'loi');
    timer = setTimeout(pump, delay);
    delay = Math.min(delay * 2, 60000);
  }
  window.addEventListener('online', pump);
  window.addEventListener('beforeunload', e => { if (queue.length) { e.preventDefault(); e.returnValue = ''; } });
})();
