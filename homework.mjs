import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const modes = [['trac-nghiem.html', 'Thử thách'], ['bai-tap.html', 'Tự lắp robot'], ['xuong-sang-tao.html?mau=1', 'Lập trình']];
// mô hình không có thiết bị điện tử (xe lò xo, bánh răng quay tay…): không có gì để lập trình → xưởng chỉ để lắp sáng tạo, không mở sa bàn
const THIET_BI = /^(Brain|Motor|LED Bumper|Mắt|Eye|Nam châm)/;
function coThietBi(site, slug) {
  try {
    const M = JSON.parse(readFileSync(join(site, slug, 'model.json'), 'utf8'));
    return M.steps.some(s => (s.items || []).some(i => THIET_BI.test(M.names[i.pn] || '')));
  } catch { return true; }
}
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"','&quot;');

// thẻ hoạt động ở trang bài: biểu tượng + mô tả ngắn (lời cho học sinh)
const svg = d => `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const HOAT_DONG = {
  'Thử thách': { mau: 'cam', mo: 'Nhìn chỗ cần lắp, chọn đúng chi tiết. Nhanh và đúng thì được nhiều sao ★.',
    icon: svg('<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>') },
  'Tự lắp robot': { mau: 'xanh', mo: 'Kéo từng chi tiết thả vào chỗ sáng cam cho đến khi xong cả robot.',
    icon: svg('<path d="M9 3h6v4h4v6h-4v4H9v-4H5V7h4z"/><circle cx="12" cy="10" r="1.6"/>') },
  'Lập trình': { mau: 'tim', mo: 'Lắp robot ở Xưởng, kéo khối lệnh rồi cho robot chạy trên sa bàn.',
    icon: svg('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>') },
  'Lắp sáng tạo': { mau: 'tim', mo: 'Lắp tự do với chi tiết của bài, tạo robot theo ý em rồi chụp ảnh nộp.',
    icon: svg('<path d="m14.5 4.5 5 5L9 20H4v-5z"/><path d="m12.5 6.5 5 5"/>') },
};
const NGAN = { 'Tự lắp robot': 'Tự lắp' };   // tên ngắn trên thẻ ở danh mục

const MARK = '<span class="mark-glyph" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 32 32"><path d="M9 10h12L11 22h12"/></svg></span>';
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Be+Vietnam+Pro:wght@400;500;600;700&family=Paytone+One&display=swap" rel="stylesheet">';

// Link tương đối: bản Zero1 phục vụ thư viện dưới /api/v1/model-library/<vé>/ (docs/robotics-homework.md §2). up = '' (btvn/) hoặc '../' (btvn/<slug>/)
// btvn.css mang ?v=<băm nội dung> (Cloudflare cache .css 4 giờ — thiếu thì HTML mới đi với CSS cũ).
// Trang nằm trong khung (app Zero1 Homework) → class "khung": bỏ thanh trên + link về danh mục, em chỉ thấy bài được giao.
function page(title, body, up, v, active) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Zero1</title>${FONTS}<link rel="stylesheet" href="${up}btvn.css?v=${v}">
<script>if (self !== top) document.documentElement.classList.add('khung')</script></head><body>
<!-- tự sinh bởi mohinh/homework.mjs (gọi từ tach-mo-hinh.mjs) — đừng sửa tay -->
<header class="topbar"><div class="topbar-inner"><a class="mark" href="${up || './'}">${MARK}<span class="mark-text">Zero1<small>Bài tập về nhà</small></span></a>
<nav class="tabs" aria-label="Bài tập về nhà"><a href="${up || './'}"${active === 'bai' ? ' aria-current="page"' : ''}>Bài tập</a><a href="${up}xuong-tu-do/">Xưởng tự do</a></nav></div></header>
${body}</body></html>\n`;
}

const anh = m => `<img src="${m.slug}/anh-bia.webp" alt="" loading="lazy" width="640" height="480">`;

// Bài làm lần lượt, học sinh không chọn hoạt động: Thử thách → Tự lắp robot → Lập trình (bài không có thiết bị: Lắp sáng tạo).
// Mở trang bài là chuyển thẳng tới bước đang làm; xong bước nào trang kết quả tự sang bước sau (viewer/bai-tap.js, lap-ghep.js);
// bước sau chưa mở thì trang bước đó tự quay về bước trước (lap-ghep.js, xuong.js); máy chủ LMS không nhận bài nộp sai thứ tự.
// Tiến độ: trong trang làm bài của LMS là data-xong của trang cha (theo bài đã nộp); ngoài LMS là localStorage z1-xong-<bài>-<hoạt động>.
const BUOC = { 'Thử thách': 'trac-nghiem', 'Tự lắp robot': 'tu-lap', 'Lập trình': 'lap-trinh', 'Lắp sáng tạo': 'lap-trinh' };
const DI_TIEP = `<script>(function () {
  var slug = (/\\/btvn\\/([a-z0-9-]+)\\//.exec(location.pathname) || [])[1], g = null;
  try { g = parent !== window && parent.document.getElementById('lam-bai'); } catch (e) {}
  function xong(hd) {
    if (g) return (g.dataset.xong || '').split(' ').indexOf(hd) >= 0;
    try { return localStorage.getItem('z1-xong-' + slug + '-' + hd) === '1'; } catch (e) { return false; }
  }
  var buoc = [].slice.call(document.querySelectorAll('.hd[data-hd]')), tiep = null;
  buoc.forEach(function (b) {
    var ok = xong(b.dataset.hd);
    if (!ok && !tiep) tiep = b;
    b.classList.add(ok ? 'xong' : b === tiep ? 'dang' : 'khoa');
    b.querySelector('.hd-di').textContent = ok ? '✓ Đã xong' : b === tiep ? 'Đang làm' : '🔒 Làm xong bước trước';
  });
  // giáo viên mở kèm ?gv=1: sang thẳng Lập trình để xem đáp án (Xưởng tự kiểm tra có đúng giáo viên không, không thì quay về bước đang làm)
  var cuoi = buoc[buoc.length - 1].dataset.url.split('?')[0];
  if (/[?&]gv(=|&|$)/.test(location.search)) return location.replace(cuoi + '?gv=1');
  // làm xong cả 3 bước: vào lại Xưởng (giữ robot + chương trình em đã làm, không đặt lại robot mẫu)
  location.replace(tiep ? tiep.dataset.url : cuoi);
})();</script>`;

function trangBai(m, title, activities, v) {
  const the = activities.map(([url, label], i) => {
    const h = HOAT_DONG[label];
    return `<div class="hd ${h.mau}" data-hd="${BUOC[label]}" data-url="${url}"><span class="hd-icon">${h.icon}</span><span class="hd-buoc">Bước ${i + 1}</span><span class="hd-ten">${esc(label)}</span><span class="hd-mo">${esc(h.mo)}</span><span class="hd-di"></span></div>`;
  }).join('\n');
  return page(title, `<header class="hero bai"><div class="wrap">
<a class="back" href="../">← Danh mục bài tập</a>
<div class="bai-dau"><div class="bai-anh"><img src="anh-bia.webp" alt="" width="640" height="480"></div>
<div><p class="eyebrow">${esc(m.ma)} · Bài ${m.bai}</p><h1>${esc(m.ten)}</h1><p class="sub">Làm lần lượt ${activities.length} bước — xong bước này tự sang bước sau</p></div></div>
</div></header>
<main class="wrap"><div class="hd-grid">
${the}
</div>
<p class="hd-bat-dau"><a class="hd-nut" href="${activities[0][0]}">Bắt đầu <b>→</b></a></p></main>
${DI_TIEP}`, '../', v, 'bai');
}

function trangDanhMuc(lessons, v) {
  const the = l => `<a class="card" href="${l.slug}/" data-nam="${l.nam}" data-tim="${esc(`${l.title} bai ${l.bai}`)}">
<div class="anh">${anh(l)}</div>
<div class="body"><div class="tags"><span class="tag">Bài ${l.bai}</span><span class="tag">${esc(l.level)}</span></div>
<div class="ten">${esc(l.ten)}</div>
<div class="meta">${l.hoatDong.map(h => `<span>${esc(NGAN[h] || h)}</span>`).join('')}</div></div></a>`;
  const nams = [...new Set(lessons.map(l => l.nam))];
  const khoi = nams.map(n => {
    const cua = lessons.filter(l => l.nam === n);
    const levels = [...new Set(cua.map(l => l.level))];
    return `<section class="nam" id="nam-${n}"><h2>${n ? 'Năm ' + n : 'Khác'}</h2>
${levels.map(lv => {
    const ds = cua.filter(l => l.level === lv);
    const so = /\.(\d+)$/.exec(lv);
    return `<div class="level"><h3>${so ? `<span class="lv">Level ${so[1]}</span>` : ''}<small>${esc(lv)} · ${ds.length} bài</small></h3>
<div class="grid">
${ds.map(the).join('\n')}
</div></div>`;
  }).join('\n')}
</section>`;
  }).join('\n');
  const chips = [`<button class="chip on" data-nam="all">Tất cả <small>${lessons.length}</small></button>`,
    ...nams.map(n => `<button class="chip" data-nam="${n}">${n ? 'Năm ' + n : 'Khác'} <small>${lessons.filter(l => l.nam === n).length}</small></button>`)];
  return page('Bài tập về nhà', `<header class="hero"><div class="wrap">
<p class="eyebrow">Robotics VEX GO</p><h1>Bài tập về nhà</h1>
<p class="sub">${lessons.length} bài · mỗi bài có Thử thách, Tự lắp robot và Lập trình</p>
</div></header>
<nav class="filters"><div class="wrap">
${chips.join('\n')}
<input class="search" id="tim" type="search" placeholder="Tìm bài…" aria-label="Tìm bài">
</div></nav>
<main class="wrap">
<a class="xuong" href="xuong-tu-do/"><span class="hd-icon">${HOAT_DONG['Lắp sáng tạo'].icon}</span><span><b>Xưởng tự do</b><small>Lắp sáng tạo với mọi chi tiết VEX GO, không gắn với bài nào</small></span><span class="hd-di">Mở xưởng <b>→</b></span></a>
${khoi}
<p class="empty">Không có bài phù hợp.</p>
</main>
<script>
// lọc theo năm + tìm theo tên (không dấu cũng được) — giống viewer/danh-sach.js. Không có JS trang vẫn hiện đủ.
(function () {
  var boDau = function (s) { return s.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); };
  var chips = [].slice.call(document.querySelectorAll('.chip')), tim = document.getElementById('tim');
  var cards = [].slice.call(document.querySelectorAll('.card')), nam = 'all';
  cards.forEach(function (c) { c.dataset.key = boDau(c.dataset.tim); });
  function apply() {
    var q = boDau(tim.value.trim());
    cards.forEach(function (c) { c.hidden = (nam !== 'all' && c.dataset.nam !== nam) || (q && c.dataset.key.indexOf(q) < 0); });
    document.querySelectorAll('.level').forEach(function (l) { l.hidden = !l.querySelector('.card:not([hidden])'); });
    document.querySelectorAll('.nam').forEach(function (n) { n.hidden = !n.querySelector('.level:not([hidden])'); });
    document.querySelector('.empty').style.display = cards.some(function (c) { return !c.hidden; }) ? 'none' : 'block';
    chips.forEach(function (ch) { ch.classList.toggle('on', ch.dataset.nam === nam); });
    try { history.replaceState(null, '', nam === 'all' ? location.pathname : '#nam-' + nam); } catch (e) {}
  }
  chips.forEach(function (ch) { ch.addEventListener('click', function () { nam = ch.dataset.nam; apply(); }); });
  tim.addEventListener('input', apply);
  var h = /^#nam-(\\d+)$/.exec(location.hash);
  if (h && chips.some(function (ch) { return ch.dataset.nam === h[1]; })) nam = h[1];
  apply();
})();
</script>`, '', v, 'bai');
}

export async function writeHomework(site, models) {
  const root = join(site, 'btvn');
  const v = createHash('sha1').update(readFileSync(join(root, 'btvn.css'))).digest('hex').slice(0, 8);
  const lessons = [];
  for (const m of models) {
    const lapTrinh = coThietBi(site, m.slug);
    const activities = modes.filter(([url]) => existsSync(join(root, m.slug, url.split('?')[0])))
      .map(a => a[0].startsWith('xuong-sang-tao') && !lapTrinh ? ['xuong-sang-tao.html', 'Lắp sáng tạo'] : a);
    if (!activities.length) continue;
    const title = m.ma + ' · Bài ' + m.bai + ' – ' + m.ten;
    lessons.push({ slug: m.slug, title, level: m.ma, nam: m.nam, bai: m.bai, ten: m.ten, hoatDong: activities.map(a => a[1]) });
    await writeFile(join(root, m.slug, 'index.html'), trangBai(m, title, activities, v));
  }
  await writeFile(join(root, 'index.html'), trangDanhMuc(lessons, v));
  // catalog.json giữ đúng 3 trường (API Zero1 và _worker.js đọc): slug, title, level
  await writeFile(join(root, 'catalog.json'), JSON.stringify(lessons.map(({ slug, title, level }) => ({ slug, title, level })), null, 2) + '\n');
  // chỉ bản bán riêng có _worker.js (Cloudflare Pages); bản Zero1 đọc catalog.json
  if (existsSync(join(site, '_worker.js'))) await writeFile(join(site, '_worker.js', 'lessons.js'), 'export const homeworkLessons = new Set(' + JSON.stringify(lessons.map(l => l.slug), null, 2) + ');\n');
}
