// Tách trang mô hình một file (khuôn của skill mo-hinh-3d-vex-go) thành thư mục trên model.zero1.id.vn:
//   <tên>-3d.html  →  model.zero1.id.vn/<tên>/{index.html, model.json, model.bin}
// rồi chụp ảnh bìa (mô hình chưa có anh-bia.webp) và dựng lại trang danh sách model.zero1.id.vn/index.html.
// Chạy: node mohinh/tach-mo-hinh.mjs mohinh/rob11-bai10-xe-tu-van-hanh-3d.html [file khác…]
//       node mohinh/tach-mo-hinh.mjs              (không đối số: chụp ảnh bìa còn thiếu + dựng lại trang danh sách)
//       node mohinh/tach-mo-hinh.mjs --chup-lai   (chụp lại ảnh bìa cho mọi mô hình)
// Bài chỉ có PDF hướng dẫn của trung tâm (chưa có CAD): python3 mohinh/ban-ve.py <pdf> <thư mục> … rồi chạy script này — trang lật từng bước.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { taoXuongTuDo } from './tao-xuong-tu-do.mjs';
import { writeHomework } from './homework.mjs';
import { gomLuoi } from './luoi.mjs';

const SITE = fileURLToPath(new URL('./model.zero1.id.vn/', import.meta.url));

// Mã băm phần code app của khuôn mà viewer/lap-rap.js được lấy ra. Khuôn đổi → báo để cập nhật lap-rap.js.
const KHUON_DA_BIET = new Set(['cd5c08c5edcf747d']);

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function trangMoHinh({ title, h1, sub }) {
	return `<!DOCTYPE html>
<html lang="vi">

<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
	<title>${esc(title)}</title>
	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Open+Sans:wght@400;600;700&family=Paytone+One&display=swap"
		rel="stylesheet">
	<link rel="stylesheet" href="../viewer/viewer.css">
</head>

<body>
	<div id="app">
		<header>
			<h1>${esc(h1)}</h1>
			<span class="sub">${sub}</span>
		</header>
		<aside id="panel"></aside>
		<main>
			<canvas id="c"></canvas>
			<div class="steplabel" id="steplabel"></div>
			<div class="floatbtns">
				<button class="fb" id="bFull" title="Toàn màn hình (phím F)">⛶ Toàn màn hình</button>
				<button class="fb" id="bPanel" title="Ẩn / hiện bảng hướng dẫn để mô hình rộng hơn">☰ Ẩn hướng dẫn</button>
				<button class="fb" id="bReplay">↻ Phát lại bước</button>
				<button class="fb" id="bFade">◐ Làm mờ phần cũ</button>
				<button class="fb" id="bView">⌖ Góc nhìn chuẩn</button>
			</div>
			<div class="hint"><span class="m">Kéo để xoay · cuộn để phóng to · chuột phải để dời</span><span class="t">1 ngón: xoay · 2 ngón: chụm để phóng to, kéo để dời</span></div>
			<div id="loading">Đang tải mô hình…</div>
		</main>
		<footer>
			<button class="nav ghost" id="bPrev">◀ TRƯỚC</button>
			<div class="mid">
				<div id="dots"></div>
				<div class="track">
					<div id="prog"></div>
				</div>
			</div>
			<button class="nav" id="bNext">TIẾP ▶</button>
		</footer>
	</div>
	<!-- dùng chung: ../viewer/ · dữ liệu mô hình: model.json + model.bin cùng thư mục -->
	<script src="../viewer/three.min.js"></script>
	<script src="../viewer/orbit-controls.js"></script>
	<script src="../viewer/khung.js"></script>
	<script src="../viewer/lap-rap.js"></script>
</body>

</html>
`;
}

async function tach(file) {
	const html = await readFile(file, 'utf8');
	const ten = basename(file).replace(/(-3d)?\.html$/i, '');
	const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
	const data = scripts.find(s => /const MODEL\s*=/.test(s) && /const BIN_B64\s*=/.test(s));
	const app = scripts.find(s => s.includes('await inflate(BIN_B64)'));
	if (!data || !app) throw new Error(`${file}: không phải khuôn trang một file của skill (thiếu MODEL / BIN_B64)`);

	const bam = createHash('sha256').update(app.trim()).digest('hex').slice(0, 16);
	if (!KHUON_DA_BIET.has(bam)) console.warn(`  ! ${ten}: code app khác khuôn đã biết (${bam}) — kiểm tra viewer/lap-rap.js còn khớp không`);

	const mModel = /const MODEL\s*=\s*(\{[\s\S]*?\});\s*(?:\n|const BIN_B64)/.exec(data);
	const mBin = /const BIN_B64\s*=\s*"([A-Za-z0-9+/=]+)"/.exec(data);
	if (!mModel || !mBin) throw new Error(`${file}: không đọc được MODEL / BIN_B64`);
	const MODEL = JSON.parse(mModel[1]);
	const bin = Buffer.from(mBin[1], 'base64');
	if (bin[0] !== 0x1f || bin[1] !== 0x8b) throw new Error(`${file}: BIN_B64 không phải gzip`);

	const title = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || MODEL.title || ten;
	const h1 = (/<header>\s*<h1>([^<]*)<\/h1>/.exec(html) || [])[1] || MODEL.title || ten;
	const sub = (/<span class="sub">([\s\S]*?)<\/span>/.exec(html) || [])[1] || 'Hướng dẫn lắp 3D';

	const dir = join(SITE, ten);
	await mkdir(dir, { recursive: true });
	await writeFile(join(dir, 'model.json'), JSON.stringify(MODEL));
	await writeFile(join(dir, 'model.bin'), bin);
	await writeFile(join(dir, 'index.html'), trangMoHinh({ title, h1, sub }));
	console.log(`  ✓ ${ten}/  (${MODEL.steps.length} bước, json ${(JSON.stringify(MODEL).length / 1024).toFixed(0)}KB, bin ${(bin.length / 1024).toFixed(0)}KB)`);
}

// ---- ảnh bìa: chụp mô hình (chế độ ?anh-bia) bằng Edge / Chrome không giao diện ----
const TRINH_DUYET = [
	process.env.EDGE_PATH,
	'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
	'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
	'C:/Program Files/Google/Chrome/Application/chrome.exe',
	'/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge',
].filter(Boolean);
const CONG_CHUP = 5197;   // cổng tạm khi chụp, tắt ngay sau đó

async function chupAnhBia(chiThieu) {
	const dirs = (await readdir(SITE, { withFileTypes: true })).filter(d => d.isDirectory() && d.name !== 'viewer' && d.name !== 'xuong-tu-do' && existsSync(join(SITE, d.name, 'model.json')));
	const can = dirs.filter(d => !chiThieu || !existsSync(join(SITE, d.name, 'anh-bia.webp')));
	if (!can.length) return;
	const tdu = TRINH_DUYET.find(p => existsSync(p));
	if (!tdu) { console.warn('  ! không thấy Edge / Chrome (đặt EDGE_PATH) — bỏ qua ảnh bìa'); return; }

	const srv = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url)), '--render-assets'], { env: { ...process.env, PORT: String(CONG_CHUP) }, stdio: ['ignore', 'pipe', 'inherit'] });
	await new Promise((ok, fail) => { srv.stdout.once('data', ok); srv.once('exit', c => fail(new Error('server chụp ảnh thoát (' + c + ')'))); });
	try {
		for (const d of can) {
			const out = join(SITE, d.name, 'anh-bia.webp');
			spawnSync(tdu, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--mute-audio',
				'--window-size=640,480', '--virtual-time-budget=15000', '--screenshot=' + out, `http://localhost:${CONG_CHUP}/${d.name}/?anh-bia`], { stdio: 'ignore', timeout: 90000 });
			console.log(existsSync(out) ? `  ✓ ảnh bìa ${d.name}` : `  ! không chụp được ảnh bìa ${d.name}`);
		}
	} finally { srv.kill(); }
}

// ---- bài có hướng dẫn lắp dạng bản vẽ (PDF của trung tâm, chưa có file CAD để dựng 3D) ----
// Thư mục có ban-ve.json + trang.bin (+ anh-bia.webp): sinh lại index.html mỗi lần chạy. Tạo bằng: python3 mohinh/ban-ve.py <pdf> …
function trangBanVe(J) {
	return `<!DOCTYPE html>
<html lang="vi">

<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
	<title>${esc(J.h1)}</title>
	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Open+Sans:wght@400;600;700&family=Paytone+One&display=swap"
		rel="stylesheet">
	<link rel="stylesheet" href="../viewer/ban-ve.css">
</head>

<body>
	<!-- tự sinh bởi mohinh/tach-mo-hinh.mjs từ ban-ve.json — đừng sửa tay -->
	<div id="app">
		<header>
			<h1>${esc(J.h1)}</h1>
			<span class="tag">BẢN VẼ</span>
			<span class="sub">Hướng dẫn lắp từng bước · ${J.trang.length - 1} bước</span>
		</header>
		<main id="khung">
			<img id="trang" alt="">
			<div class="so" id="so"></div>
			<div class="floatbtns">
				<button class="fb" id="bFull" type="button" title="Toàn màn hình (phím F)">⛶ Toàn màn hình</button>
				<button class="fb" id="bVua" type="button">⌖ Vừa khung</button>
			</div>
			<div class="hint">Chạm đúp / cuộn để phóng to · vuốt ngang hoặc phím ← → để chuyển bước</div>
			<div id="loading"><span>Đang tải hướng dẫn…</span><span>0%</span></div>
		</main>
		<footer>
			<button class="nav ghost" id="bPrev" type="button">◀ TRƯỚC</button>
			<div class="mid">
				<div class="nhan" id="nhan"></div>
				<input id="keo" type="range" min="0" value="0" aria-label="Chọn bước">
			</div>
			<button class="nav" id="bNext" type="button">TIẾP ▶</button>
		</footer>
	</div>
	<script src="../viewer/ban-ve.js"></script>
</body>

</html>
`;
}

async function sinhTrangBanVe() {
	const ds = [];
	for (const d of await readdir(SITE, { withFileTypes: true })) {
		if (!d.isDirectory() || d.name === 'viewer') continue;
		const f = join(SITE, d.name, 'ban-ve.json');
		if (!existsSync(f) || existsSync(join(SITE, d.name, 'model.json'))) continue;
		const J = JSON.parse(await readFile(f, 'utf8'));
		await writeFile(join(SITE, d.name, 'index.html'), trangBanVe(J));
		ds.push({ slug: d.name, ...J });
	}
	if (ds.length) console.log(`  ✓ ${ds.length} trang bản vẽ (ban-ve.json)`);
	return ds;
}

// ---- chính tả: tên chi tiết trong model.json lấy nguyên từ file CAD ("Thanh chứ L", "BRAIN", "Led BUmper"…) → sửa, viết hoa thống nhất ----
// Thay thẳng trên chữ của file (không ghi lại cả JSON, giữ nguyên cách viết số), cả tên chi tiết (names) lẫn tiêu đề bước.
// Chạy mỗi lần build: mô hình chép đè từ bản khác (dong-bo.mjs, file một trang mới tách) vẫn được sửa lại.
const SUA_TEN_CHI_TIET = [
	[/"BRAIN"/g, '"Brain"'],
	[/Led bumper/gi, 'LED Bumper'],
	[/Thanh chứ (?=[A-ZĐ])/g, 'Thanh chữ '],
	[/chứ nhật/g, 'chữ nhật'],
	[/xanh đương/g, 'xanh dương'],
	[/Mảnh Cam\b/g, 'Mảnh cam'],
];
// tên bài viết sai (tên thư mục / đường dẫn giữ nguyên): model.json (title), trang hướng dẫn, các trang btvn của bài
const SUA_TEN_BAI = [[/Cơ cấu Grap\b/g, 'Cơ cấu Grab']];
async function suaChinhTa() {
	const sua = async (f, luat) => {
		if (!existsSync(f)) return 0;
		const cu = await readFile(f, 'utf8');
		const moi = luat.reduce((s, [a, b]) => s.replace(a, b), cu);
		if (moi === cu) return 0;
		await writeFile(f, moi);
		return 1;
	};
	let n = 0;
	for (const d of await readdir(SITE, { withFileTypes: true })) {
		if (!d.isDirectory() || ['viewer', 'btvn', '_worker.js'].includes(d.name)) continue;
		n += await sua(join(SITE, d.name, 'model.json'), [...SUA_TEN_CHI_TIET, ...SUA_TEN_BAI]);
		n += await sua(join(SITE, d.name, 'index.html'), SUA_TEN_BAI);
		const btvn = join(SITE, 'btvn', d.name);
		if (existsSync(btvn)) for (const f of await readdir(btvn)) if (f.endsWith('.html')) n += await sua(join(btvn, f), SUA_TEN_BAI);
	}
	if (n) console.log(`  ✓ sửa chính tả tên chi tiết / tên bài: ${n} file`);
}

// ---- tên buổi theo syllabus (_worker.js/lms/courses.js — chỉ bản bán riêng có): bài N của khoá là buổi N ----
// Thẻ thư viện giữ tên robot, thêm dòng "Buổi N · <tên buổi>" khi tên buổi khác tên robot (bỏ qua phần trong ngoặc, "Ôn tập –").
let KHOA_HOC = null;
try { ({ COURSES: KHOA_HOC } = await import('./model.zero1.id.vn/_worker.js/lms/courses.js')); } catch { /* bản Zero1: không có lớp học */ }
const gonTen = s => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/^ôn tập\s*[–·-]\s*/, '').replace(/[–·-]/g, ' ').replace(/\s+/g, ' ').trim();
function tenBuoi(m) {
	const t = KHOA_HOC?.[`rob${m.nam}${m.level}`]?.sessions[m.bai - 1];
	return t && gonTen(t) !== gonTen(m.ten) ? t : '';
}

// ---- trang danh sách: thẻ mô hình chia theo Năm → Level ----
// "ROB 1.2 · Bài 6 – Cỗ máy thu gom" → năm 1, level 2, bài 6. Không phải ROB: đọc "Ngoại khoá N1-L3" ở dòng phụ.
function phanLoai(h1, sub, slug) {
	const r = /ROB\s*(\d+)\.(\d+)\s*·\s*Bài\s*(\d+)\s*[–-]\s*(.+)/i.exec(h1);
	if (r) return { nam: +r[1], level: +r[2], bai: +r[3], ten: r[4].trim(), ma: `ROB ${r[1]}.${r[2]}` };
	const nk = /N(\d+)\s*-\s*L(\d+)/i.exec(sub);
	if (nk) return { nam: +nk[1], level: +nk[2], bai: 999, ten: h1, ngoaiKhoa: true, ma: `ROB ${nk[1]}.${nk[2]}` };
	return { nam: 0, level: 0, bai: 999, ten: h1 || slug };
}

async function trangDanhSach(banVe = []) {
	let ds = [];
	for (const d of await readdir(SITE, { withFileTypes: true })) {
		if (!d.isDirectory() || d.name === 'viewer' || d.name === 'btvn' || d.name === '_worker.js') continue;
		let html, M; try { html = await readFile(join(SITE, d.name, 'index.html'), 'utf8'); M = JSON.parse(await readFile(join(SITE, d.name, 'model.json'), 'utf8')); } catch { continue; }
		const h1 = (/<h1>([^<]*)<\/h1>/.exec(html) || [])[1] || d.name;
		const sub = (/<span class="sub">([\s\S]*?)<\/span>/.exec(html) || [])[1] || '';
		ds.push({
			slug: d.name, h1, ...phanLoai(h1, sub, d.name),
			buoc: M.steps.length, chang: (M.phases || []).length, chiTiet: M.steps.reduce((a, s) => a + (s.items ? s.items.length : 0), 0),
			anh: existsSync(join(SITE, d.name, 'anh-bia.webp')),
		});
	}
	for (const b of banVe) {
		ds.push({
			slug: b.slug, h1: b.h1, ...phanLoai(b.h1, '', b.slug), banVe: true, buoc: b.trang.length - 1,
			anh: existsSync(join(SITE, b.slug, 'anh-bia.webp')),
		});
	}
	ds.sort((a, b) => (a.nam || 99) - (b.nam || 99) || a.level - b.level || a.bai - b.bai || a.ten.localeCompare(b.ten, 'vi'));
	ds.forEach(m => { m.buoi = m.ngoaiKhoa ? '' : tenBuoi(m); });
	await writeHomework(SITE, ds);
	ds = ds.filter(m => !m.banVe);

	const anhThe = m => m.anh ? `<img src="${m.slug}/anh-bia.webp" alt="" loading="lazy" width="640" height="480">` : '<div class="trong">3D</div>';
	const metaThe = m => m.banVe ? `<b>${m.buoc}</b> bước · hướng dẫn bản vẽ`
		: `<b>${m.buoc}</b> bước · ${m.chang} chặng${m.chiTiet ? ` · ${m.chiTiet} chi tiết` : ''}`;
	const the = m => `\t\t\t\t\t<a class="card${m.banVe ? ' banve' : ''}" href="${m.slug}/" data-nam="${m.nam}" data-tim="${esc(`${m.h1} ${m.buoi} ${m.ma || ''} bai ${m.bai} ${m.ngoaiKhoa ? 'ngoai khoa' : ''} ${m.banVe ? 'ban ve' : ''}`)}">
						<div class="anh">${anhThe(m)}</div>
						<div class="body">
							<div class="tags">${m.ngoaiKhoa ? '<span class="tag nk">Ngoại khoá</span>' : `<span class="tag">Bài ${m.bai}</span>`}${m.ma ? `<span class="tag">${m.ma}</span>` : ''}${m.banVe ? '<span class="tag bv">Bản vẽ</span>' : ''}</div>
							<div class="ten">${esc(m.ten)}</div>${m.buoi ? `
							<div class="buoi">Buổi ${m.bai} · ${esc(m.buoi)}</div>` : ''}
							<div class="meta">${metaThe(m)}</div>
						</div>
					</a>`;

	const nams = [...new Set(ds.map(m => m.nam))];
	const khoi = nams.map(n => {
		const cua = ds.filter(m => m.nam === n);
		const levels = [...new Set(cua.map(m => m.level))];
		const lv = levels.map(l => {
			const ms = cua.filter(m => m.level === l);
			return `\t\t\t<div class="level">
				<h3>${l ? `<span class="lv">Level ${l}</span><small>ROB ${n}.${l} · ${ms.length} mô hình</small>` : `<small>${ms.length} mô hình</small>`}</h3>
				<div class="grid">
${ms.map(the).join('\n')}
				</div>
			</div>`;
		}).join('\n');
		return `\t\t<section class="nam" id="nam-${n}">
			<h2>${n ? 'Năm ' + n : 'Khác'}</h2>
${lv}
		</section>`;
	}).join('\n');

	const chips = [`<button class="chip on" data-nam="all">Tất cả <small>${ds.length}</small></button>`,
		...nams.map(n => `<button class="chip" data-nam="${n}">${n ? 'Năm ' + n : 'Khác'} <small>${ds.filter(m => m.nam === n).length}</small></button>`)];

	await writeFile(join(SITE, 'index.html'), `<!DOCTYPE html>
<html lang="vi">

<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>Mô hình 3D – Zero1</title>
	<meta name="description" content="Hướng dẫn lắp mô hình VEX GO dạng 3D, xoay được, bấm từng bước.">
	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Be+Vietnam+Pro:wght@400;500;600;700&family=Open+Sans:wght@400;600;700&family=Paytone+One&display=swap"
		rel="stylesheet">
	<link rel="stylesheet" href="viewer/danh-sach.css">
</head>

<body>
	<!-- tự sinh bởi mohinh/tach-mo-hinh.mjs — đừng sửa tay -->
	<header class="topbar">
		<div class="topbar-inner">
			<a class="mark" href="./"><span class="mark-glyph" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 32 32"><path d="M9 10h12L11 22h12"/></svg></span><span class="mark-text">Zero1<small>Thư viện 3D</small></span></a>
			<nav class="tabs" aria-label="Mục chính"><a href="./" aria-current="page">Thư viện<span class="tab-dai">&nbsp;3D</span></a><a id="lop-link" href="lop" hidden>Lớp học</a><a id="kho-link" href="luyen-them" hidden><span class="tab-dai">Kho bài tập</span><span class="tab-ngan">Bài tập</span></a><a id="admin-link" class="tab-rong" href="quan-tri" hidden>Tài khoản</a><a id="nhat-ky-link" class="tab-rong" href="quan-tri/nhat-ky" hidden>Nhật ký &amp; khóa</a></nav>
			<details class="account" hidden><summary aria-label="Tài khoản"><span class="avatar" id="avatar" aria-hidden="true"></span><span class="account-name"><span id="ten-tk">Tài khoản</span><small id="vai-tro"></small></span><svg class="caret" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg></summary>
				<div class="menu"><a id="admin-menu" class="chi-dt" href="quan-tri" hidden>Tài khoản</a><a id="nhat-ky-menu" class="chi-dt" href="quan-tri/nhat-ky" hidden>Nhật ký &amp; khóa</a><a href="doi-mat-khau">Đổi mật khẩu</a><form method="post" action="dang-xuat"><button class="menu-item">Đăng xuất</button></form></div></details>
		</div>
	</header>
	<header class="hero">
		<div class="wrap">
			<p class="eyebrow">Robotics VEX GO</p>
			<h1>Mô hình 3D – Hướng dẫn lắp</h1>
			<p class="sub">${ds.length} mô hình 3D tự dựng</p>
		</div>
	</header>
	<nav class="filters">
		<div class="wrap">
			${chips.join('\n\t\t\t')}
			<input class="search" id="tim" type="search" placeholder="Tìm mô hình…" aria-label="Tìm mô hình">
		</div>
	</nav>
	<main class="wrap">
${khoi}
		<p class="empty">Không có mô hình phù hợp.</p>
	</main>
	<script src="viewer/danh-sach.js"></script>
</body>

</html>
`);
	console.log(`  ✓ index.html — ${ds.length} mô hình`);
}

// ---- phiên bản: gắn ?v=<băm nội dung> vào mọi đường dẫn viewer/*.js|css trong các trang, để trình duyệt / Cloudflare
// không giữ bản cũ sau khi cập nhật (Cloudflare cho .js .css cache 4 giờ). Trang .html tự nó luôn được hỏi lại.
async function ganPhienBan() {
	const bam = {};
	for (const viewer of [join(SITE, 'viewer'), join(SITE, 'btvn', 'viewer')])
		for (const f of await readdir(viewer)) if (/\.(js|css)$/.test(f)) bam[f] = createHash('sha1').update(await readFile(join(viewer, f))).digest('hex').slice(0, 8);
	const trang = [join(SITE, 'index.html')];
	for (const d of await readdir(SITE, { withFileTypes: true })) if (d.isDirectory() && d.name !== 'viewer')
		for (const f of await readdir(join(SITE, d.name))) if (f.endsWith('.html')) trang.push(join(SITE, d.name, f));
	const homework = join(SITE, 'btvn');
	for (const d of await readdir(homework, { withFileTypes: true })) if (d.isDirectory() && d.name !== 'viewer')
		for (const f of await readdir(join(homework, d.name))) if (f.endsWith('.html')) trang.push(join(homework, d.name, f));
	let doi = 0;
	for (const f of trang) {
		if (!existsSync(f)) continue;
		const cu = await readFile(f, 'utf8');
		const moi = cu.replace(/((?:\.\.\/)?viewer\/)([\w.-]+\.(?:js|css))(?:\?v=[0-9a-f]+)?/g, (m, dau, ten) => bam[ten] ? `${dau}${ten}?v=${bam[ten]}` : m);
		if (moi !== cu) { await writeFile(f, moi); doi++; }
	}
	console.log(`  ✓ phiên bản viewer gắn vào ${doi} trang`);
}

const args = process.argv.slice(2);
const chupLai = args.includes('--chup-lai');   // chụp lại ảnh bìa cho tất cả (mặc định chỉ chụp mô hình chưa có)
for (const f of args.filter(a => !a.startsWith('--'))) await tach(f);
await suaChinhTa();
await chupAnhBia(!chupLai);
const banVe = await sinhTrangBanVe();
await taoXuongTuDo(SITE, { trinhDuyet: TRINH_DUYET.find(p => existsSync(p)) });
gomLuoi(SITE);   // model.bin mới tách → thư viện lưới dùng chung viewer/luoi/ (luoi.mjs)
await trangDanhSach(banVe);
await ganPhienBan();
