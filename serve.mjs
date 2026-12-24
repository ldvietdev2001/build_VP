// Server tĩnh, không cần thư viện ngoài. Mặc định phục vụ ./model.zero1.id.vn ở cổng 4454.
// Chạy: node mohinh/serve.mjs  (hoặc npm run dev) — đổi cổng bằng PORT=...
//       node mohinh/serve.mjs <thư mục> <cổng>   — phục vụ thư mục khác (vd. npm run dev:scratch → scratch/site, cổng 4455)
// Trang danh sách / là model.zero1.id.vn/index.html (tach-mo-hinh.mjs sinh ra), giống khi đưa lên Cloudflare Pages.
import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join, normalize, extname, sep, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const render = process.argv[2] === '--render-assets';
const [argRoot, argPort] = render ? [] : process.argv.slice(2);
const modelRoot = fileURLToPath(new URL('./model.zero1.id.vn/', import.meta.url));
const ROOT = argRoot ? resolve(argRoot) + sep : modelRoot;
const PORT = Number(process.env.PORT) || Number(argPort) || 4454;

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.bin': 'application/octet-stream',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.wav': 'audio/wav',
	'.mp3': 'audio/mpeg',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.sb3': 'application/x.scratch.sb3',
	'.map': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json',
};

function send(res, code, body, type = 'text/plain; charset=utf-8') {
	res.writeHead(code, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body) });
	res.end(body);
}

if (resolve(ROOT) === resolve(modelRoot)) {
  const { startModelServer } = await import('./model-server.mjs');
  try {
    await once(startModelServer(ROOT, PORT, MIME, render), 'listening');
  } catch (error) {
    if (error.code === 'EADDRINUSE' && !render && await isModelLibrary(PORT)) {
      // không khởi động bản mới: một tiến trình khác (có thể là bản cũ, terminal đã đóng) đang giữ cổng — nói rõ để khỏi tưởng đã chạy lại
      console.log(`Thư viện 3D đã chạy sẵn ở http://localhost:${PORT}/ (tiến trình khác) — KHÔNG khởi động bản mới.`);
      console.log(`Muốn chạy bản vừa sửa: tắt tiến trình đang giữ cổng ${PORT} (PowerShell: Get-NetTCPConnection -LocalPort ${PORT} | % { Stop-Process -Id $_.OwningProcess }) rồi chạy lại.`);
    } else {
      console.error(error.code === 'EADDRINUSE'
        ? `Cổng ${PORT} đang được sử dụng. Hãy chọn cổng khác bằng biến môi trường PORT.`
        : `Không khởi động được thư viện 3D: ${error.message}`);
      process.exitCode = 1;
    }
  }
} else createServer(async (req, res) => {
	if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Chỉ hỗ trợ GET');
	let path;
	try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 400, 'Đường dẫn không hợp lệ'); }

	const file = normalize(join(ROOT, path));
	if (!file.startsWith(ROOT) && file + sep !== ROOT) return send(res, 403, 'Không được phép');

	let st;
	try { st = await stat(file); } catch { return send(res, 404, 'Không tìm thấy'); }

	let target = file;
	if (st.isDirectory()) {
		// /cau-thong-minh → /cau-thong-minh/ để ../viewer/ và model.json (đường dẫn tương đối) trỏ đúng
		if (!path.endsWith('/')) {
			const q = req.url.slice(req.url.indexOf('?') >= 0 ? req.url.indexOf('?') : req.url.length);
			res.writeHead(301, { Location: path + '/' + q });
			return res.end();
		}
		target = join(file, 'index.html');
		try { st = await stat(target); } catch { return send(res, 404, 'Không tìm thấy'); }
	}

	const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
	const headers = {
		'Content-Type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
		'Content-Length': st.size,
		ETag: etag,
		'Last-Modified': st.mtime.toUTCString(),
		// Tên file không có hash → trình duyệt luôn hỏi lại (304 nếu chưa đổi), sửa xong là thấy ngay.
		'Cache-Control': 'no-cache',
		'X-Content-Type-Options': 'nosniff',
	};
	if (req.headers['if-none-match'] === etag) {
		res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
		return res.end();
	}
	res.writeHead(200, headers);
	if (req.method === 'HEAD') return res.end();
	createReadStream(target).on('error', () => res.destroy()).pipe(res);
}).listen(PORT, () => {
	console.log(`Đang phục vụ http://localhost:${PORT}/  (thư mục ${ROOT})`);
});

async function isModelLibrary(port) {
  const base = `http://127.0.0.1:${port}`;
  const options = { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(2000) };
  try {
    const home = await fetch(base + '/', options);
    if (home.status !== 303 || home.headers.get('location') !== '/dang-nhap?next=%2F') return false;
    const catalog = await fetch(base + '/btvn/catalog.json', options);
    return catalog.status === 200 && catalog.headers.get('content-type')?.split(';')[0] === 'application/json';
  } catch {
    return false;
  }
}
