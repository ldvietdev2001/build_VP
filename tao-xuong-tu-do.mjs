// Xưởng tự do: model.zero1.id.vn/xuong-tu-do/ — sa bàn lắp tự do với MỌI loại chi tiết VEX GO có trong các mô hình 3D tự dựng
// (mỗi loại một bản, lấy bản lắp đầu tiên gặp được), không gắn với bài nào. Dùng viewer/xuong.js như Xưởng sáng tạo của từng bài.
// tach-mo-hinh.mjs tự gọi mỗi lần chạy. Chạy riêng:   node mohinh/tao-xuong-tu-do.mjs
// Sinh: model.json + model.bin (thư viện chi tiết), index.html, chi-tiet.json (dò sẵn lỗ / thể tích bằng Edge / Chrome không giao diện —
// chỉ dò lại khi thư viện đổi).
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { docMoHinh, gomLuoi } from './luoi.mjs';

// thư mục có mô hình 3D: model.json + (model.bin hoặc geoms có h — thư viện lưới)
function coMoHinh(dir) {
	if (!existsSync(join(dir, 'model.json'))) return false;
	if (existsSync(join(dir, 'model.bin'))) return true;
	try { const g = JSON.parse(readFileSync(join(dir, 'model.json'), 'utf8')).geoms; return Array.isArray(g) && g.length > 0 && g[0].h !== undefined; } catch { return false; }
}

// Thiết bị điện tử trong CAD có kèm dây cáp duỗi thẳng (dài tới 15 cm) — trên sa bàn tự do dây cứng này vướng mọi thứ, nên bỏ:
// lấy hộp thân = vùng nhựa xám của thiết bị, nới 2 mm; tam giác có tâm nằm ngoài hộp thân (dây, đầu cắm) bị bỏ.
const BO_DAY = /^(Motor|Pin|Mắt|Nam châm điện|LED)/i;
function boDay(buf, g) {
	const pos = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + g.nv * 12));
	const col = buf.subarray(g.nv * 12, g.nv * 12 + g.nv * 3);
	const io = buf.byteOffset + g.nv * 12 + g.nc, idx = new Uint32Array(buf.buffer.slice(io, io + g.ni * 4));
	// thân thiết bị VEX GO là nhựa xám (≈178,180,178); dây cáp đen + đầu cắm trắng/vàng/đỏ/xanh nằm ngoài vùng xám
	const xam = i => { const r = col[i * 3], g2 = col[i * 3 + 1], b = col[i * 3 + 2]; return r >= 170 && r <= 186 && Math.abs(r - g2) < 4 && Math.abs(r - b) < 4; };
	const e = 2, hop = [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]];
	for (let i = 0; i < g.nv; i++) if (xam(i)) for (let k = 0; k < 3; k++) { hop[k][0] = Math.min(hop[k][0], pos[i * 3 + k] - e); hop[k][1] = Math.max(hop[k][1], pos[i * 3 + k] + e); }
	if (hop[0][0] > hop[0][1]) return { buf, g, bo: 0 };
	const moi = new Int32Array(g.nv).fill(-1), P = [], C = [], I = []; let bo = 0;
	for (let t = 0; t < g.ni; t += 3) {
		const tam = [0, 1, 2].map(k => (pos[idx[t] * 3 + k] + pos[idx[t + 1] * 3 + k] + pos[idx[t + 2] * 3 + k]) / 3);
		if (!tam.every((v, k) => v >= hop[k][0] && v <= hop[k][1])) { bo++; continue; }
		for (let q = 0; q < 3; q++) { const v = idx[t + q]; if (moi[v] < 0) { moi[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); C.push(col[v * 3], col[v * 3 + 1], col[v * 3 + 2]); } I.push(moi[v]); } }
	const nv = P.length / 3, nc = Math.ceil(nv * 3 / 4) * 4, ni = I.length;
	const out = Buffer.alloc(nv * 12 + nc + ni * 4);
	Buffer.from(new Float32Array(P).buffer).copy(out, 0); Buffer.from(C).copy(out, nv * 12); Buffer.from(new Uint32Array(I).buffer).copy(out, nv * 12 + nc);
	return { buf: out, g: { nv, ni, nc }, bo };
}

const PHIEN_BAN_CHI_TIET = 4;   // tăng cùng lúc với v trong xuatTT() của viewer/xuong.js mỗi khi đổi cách dò lỗ / thể tích

export async function taoXuongTuDo(SITE, { trinhDuyet, inNguon = false } = {}) {
	const RA = join(SITE, 'btvn', 'xuong-tu-do');
	const thuMuc = readdirSync(SITE, { withFileTypes: true })
		.filter(d => d.isDirectory() && !['xuong-tu-do', 'viewer', 'btvn'].includes(d.name) && coMoHinh(join(SITE, d.name)))
		.map(d => d.name).sort();
	const geoms = [], steps = [], names = {}, khoi = [], nguon = {}, an = [];
	// mã chi tiết (pn) đã có trong thư viện trước: robot học sinh đã lưu ghi theo pn → không được bỏ. Hai pn trùng tên (vd. sau khi sửa chính tả
	// "Thanh chứ L" → "Thanh chữ L") thì pn đến sau vẫn giữ nhưng ẩn khỏi khay (an), chỉ để nạp lại robot cũ.
	let pnCu = new Set();
	try { pnCu = new Set(Object.keys(JSON.parse(readFileSync(join(RA, 'model.json'), 'utf8')).names || {})); } catch { /* chưa có thư viện */ }
	let off = 0;
	const daCo = new Set();   // theo tên chi tiết (cùng tên = cùng loại, kể cả khác mã pn giữa các mô hình)
	for (const d of thuMuc) {
		const { MODEL: M, raw } = docMoHinh(SITE, join(SITE, d));   // model.bin cũ hoặc thư viện lưới viewer/luoi/ (luoi.mjs)
		const gMoi = new Map();
		for (const st of M.steps) {
			const it0 = st.items && st.items[0]; if (!it0) continue;
			const pn = it0.pn, ten = (M.names[pn] || '').trim(); if (!ten) continue;
			const khoa = ten.toLowerCase();
			if (names[pn]) continue;
			const trung = daCo.has(khoa);
			if (trung && !pnCu.has(pn)) continue;
			const items = st.items.filter(it => it.inst === 0 && it.pn === pn);
			if (!items.length) continue;
			if (trung) an.push(pn); else { daCo.add(khoa); nguon[ten] = d; }
			names[pn] = ten;
			steps.push({
				phase: 0, title: ten, hints: [], fly: [0, 0, 0], count: 1,
				items: items.map(it => {
					if (!gMoi.has(it.g)) {
						let g = M.geoms[it.g], buf = raw.subarray(g.off, g.off + g.nv * 12 + g.nc + g.ni * 4);
						if (BO_DAY.test(ten)) { const r = boDay(buf, g); if (r.bo) { buf = r.buf; g = r.g; nguon[ten] += ` (bỏ dây cáp: ${r.bo} tam giác)`; } }
						khoi.push(buf);
						geoms.push({ off, nv: g.nv, ni: g.ni, nc: g.nc });
						gMoi.set(it.g, geoms.length - 1); off += buf.length;
					}
					return { ...it, g: gMoi.get(it.g) };
				}),
			});
		}
	}
	steps.sort((a, b) => a.title.localeCompare(b.title, 'vi'));
	mkdirSync(RA, { recursive: true });
	const json = JSON.stringify({
		title: 'Xưởng tự do – tất cả chi tiết VEX GO',
		core: { c: [0, 0, 0], r: 160 }, geoms, steps,
		phases: [{ title: 'Chi tiết', first: 0, last: steps.length - 1 }], names, ...(an.length ? { an: an.sort() } : {}),
	});
	const bin = Buffer.concat(khoi), pJson = join(RA, 'model.json'), pBin = join(RA, 'model.bin');
	// so theo nội dung (bản đang có có thể đã gom sang thư viện lưới: geoms có h, không có model.bin)
	const chuan = M => JSON.stringify({ ...M, geoms: M.geoms.map(g => ({ off: g.off, nv: g.nv, ni: g.ni, nc: g.nc })) });
	let cuMH = null; try { cuMH = coMoHinh(RA) ? docMoHinh(SITE, RA) : null; } catch { /* bản cũ hỏng → dựng lại */ }
	const doi = !cuMH || chuan(cuMH.MODEL) !== chuan(JSON.parse(json)) || !cuMH.raw.equals(bin);
	if (doi) { writeFileSync(pJson, json); writeFileSync(pBin, gzipSync(bin, { level: 9 })); gomLuoi(SITE); }
	writeFileSync(join(RA, 'index.html'), TRANG);
	console.log(`  ✓ xuong-tu-do: ${steps.length - an.length} loại chi tiết${an.length ? ` (+${an.length} mã cũ ẩn)` : ''} từ ${thuMuc.length} mô hình${doi ? ' (thư viện mới)' : ''}`);
	if (inNguon) for (const t of Object.keys(nguon).sort((a, b) => a.localeCompare(b, 'vi'))) console.log(`     ${t}  ←  ${nguon[t]}`);
	// chi-tiet.json phải cùng phiên bản dò với viewer/xuong.js (xuatTT trả v); khác thì dò lại
	let cu = null; try { cu = JSON.parse(readFileSync(join(RA, 'chi-tiet.json'), 'utf8')).v; } catch { }
	if (doi || cu !== PHIEN_BAN_CHI_TIET) await doChiTiet(SITE, trinhDuyet);
}

// dò lỗ / thể tích từng chi tiết: mở trang ?xuat-chi-tiet bằng trình duyệt không giao diện, lấy JSON in trong <pre id="chi-tiet-json">
async function doChiTiet(SITE, trinhDuyet) {
	const tdu = trinhDuyet || [process.env.EDGE_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
		'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find(p => existsSync(p));
	if (!tdu) { console.warn('  ! không thấy Edge / Chrome (đặt EDGE_PATH) — chưa dò chi-tiet.json, trang sẽ tự dò khi mở (chậm hơn)'); return; }
	const CONG = 5198;
	const srv = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url)), '--render-assets'], { env: { ...process.env, PORT: String(CONG) }, stdio: ['ignore', 'pipe', 'inherit'] });
	await new Promise((ok, fail) => { srv.stdout.once('data', ok); srv.once('exit', c => fail(new Error('server thoát (' + c + ')'))); });
	try {
		console.log('  … dò lỗ các chi tiết cho xuong-tu-do (khoảng 1 phút)');
		const r = spawnSync(tdu, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--window-size=1000,700',
			'--virtual-time-budget=600000', '--dump-dom', `http://127.0.0.1:${CONG}/btvn/xuong-tu-do/?xuat-chi-tiet`], { encoding: 'utf8', timeout: 600000, maxBuffer: 64 << 20 });
		const m = /<pre id="chi-tiet-json">([\s\S]*?)<\/pre>/.exec(r.stdout || '');
		if (!m) { console.warn('  ! không dò được chi-tiet.json (trang sẽ tự dò khi mở)'); return; }
		const txt = m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
		JSON.parse(txt); writeFileSync(join(SITE, 'btvn', 'xuong-tu-do', 'chi-tiet.json'), txt);
		console.log('  ✓ xuong-tu-do/chi-tiet.json');
	} finally { srv.kill(); }
}

const TRANG = `<!DOCTYPE html>
<html lang="vi">

<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
	<title>Xưởng tự do – Lắp robot VEX GO với mọi chi tiết – Zero1</title>
	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Open+Sans:wght@400;600;700&family=Paytone+One&display=swap"
		rel="stylesheet">
	<link rel="stylesheet" href="../viewer/viewer.css">
	<link rel="stylesheet" href="../viewer/bai-tap.css">
</head>

<body>
	<!-- tự sinh bởi mohinh/tao-xuong-tu-do.mjs — đừng sửa tay -->
	<div id="app">
		<header>
			<h1>Xưởng tự do · VEX GO</h1>
			<span class="sub">Lắp tự do<br>Mọi chi tiết VEX GO</span>
		</header>
		<aside id="panel"></aside>
		<main>
			<canvas id="c"></canvas>
			<div class="steplabel" id="steplabel"></div>
			<div class="floatbtns">
				<button class="fb" id="bFull" title="Toàn màn hình (phím F)">⛶ Toàn màn hình</button>
				<button class="fb" id="bPanel" title="Ẩn / hiện bảng chi tiết để sa bàn rộng hơn">☰ Ẩn hướng dẫn</button>
				<button class="fb" id="bReplay">↻ Phát lại</button>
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
	<script>window.XUONG_TU_DO = true;</script>
	<script src="../viewer/three.min.js"></script>
	<script src="../viewer/orbit-controls.js"></script>
	<script src="../viewer/khung.js"></script>
	<script src="../viewer/xuong.js"></script>
</body>

</html>
`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
	await taoXuongTuDo(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), 'model.zero1.id.vn'), { inNguon: true });
