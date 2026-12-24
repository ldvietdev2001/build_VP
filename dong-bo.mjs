// Chép phần nội dung DÙNG CHUNG của thư viện 3D sang bản còn lại (docs/robotics-homework.md §2 của repo Zero1):
//   bản bán riêng (repo Model_zero1)  ⇄  bản Zero1 (D:\Lms_zero1\mohinh)
// Chạy từ bản vừa sửa:  node dong-bo.mjs <thư mục đích>            — chỉ chép file mới / đổi
//                       node dong-bo.mjs <thư mục đích> --xoa      — xoá thêm file dùng chung ở đích mà nguồn không còn
// Không đụng phần riêng của từng bên: _worker.js/, tai-khoan.css, _routes.json, 404.html, lms/, bai-co-dinh/, tài khoản (.local/), server, test.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = dirname(fileURLToPath(import.meta.url));
const [dest, ...flags] = process.argv.slice(2);
if (!dest) {
  console.error('Thiếu thư mục đích. VD: node dong-bo.mjs D:\\Lms_zero1\\mohinh');
  process.exit(1);
}
const DEST = resolve(dest);
if (DEST === SRC) throw new Error('Thư mục đích trùng thư mục nguồn');
if (!existsSync(join(DEST, 'model.zero1.id.vn'))) throw new Error(`${DEST} không có model.zero1.id.vn/ — sai thư mục đích?`);
const removeExtra = flags.includes('--xoa');

const ROOT_FILES = ['tach-mo-hinh.mjs', 'homework.mjs', 'tao-xuong-tu-do.mjs', 'luoi.mjs', 'ban-ve.py', 'sa-ban-bai.py', 'sa-ban-ho-so.json', 'dong-bo.mjs'];
const SITE = 'model.zero1.id.vn';
const PRIVATE = new Set(['_worker.js', 'tai-khoan.css', '_routes.json', '404.html', 'lms', 'bai-co-dinh']); // chỉ bản bán riêng (Cloudflare Pages): tài khoản, lớp học, bài cố định

function siteFiles(base) {
  const out = [];
  const walk = (dir) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, d.name);
      if (dir === join(base, SITE) && PRIVATE.has(d.name)) continue;
      if (d.isDirectory()) walk(full);
      else if (d.isFile()) out.push(relative(base, full));
    }
  };
  walk(join(base, SITE));
  return out;
}

const changed = (a, b) => {
  if (!existsSync(b)) return true;
  const x = statSync(a), y = statSync(b);
  return x.size !== y.size || Math.abs(x.mtimeMs - y.mtimeMs) > 1000;
};

const files = [...ROOT_FILES.filter((f) => existsSync(join(SRC, f))), ...siteFiles(SRC)];
let copied = 0;
for (const f of files) {
  if (!changed(join(SRC, f), join(DEST, f))) continue;
  cpSync(join(SRC, f), join(DEST, f), { preserveTimestamps: true });
  copied++;
}
// bản bán riêng (Cloudflare Pages): _worker.js/lessons.js — danh sách bài btvn được mở lưới / model.json công khai — phải khớp
// btvn/catalog.json vừa chép sang, không thì học sinh mở bài mới bị 404 mô hình (máy chủ cục bộ đọc thẳng thư mục nên test không thấy)
const lessonsJs = join(DEST, SITE, '_worker.js', 'lessons.js');
if (existsSync(join(DEST, SITE, '_worker.js')) && existsSync(join(DEST, SITE, 'btvn', 'catalog.json'))) {
  const slugs = JSON.parse(readFileSync(join(DEST, SITE, 'btvn', 'catalog.json'), 'utf8')).map((l) => l.slug);
  const next = 'export const homeworkLessons = new Set(' + JSON.stringify(slugs, null, 2) + ');\n';
  if (!existsSync(lessonsJs) || readFileSync(lessonsJs, 'utf8') !== next) {
    writeFileSync(lessonsJs, next);
    console.log(`Đã cập nhật _worker.js/lessons.js (${slugs.length} bài).`);
  }
}

const have = new Set(files);
const extra = siteFiles(DEST).filter((f) => !have.has(f));
if (removeExtra) for (const f of extra) rmSync(join(DEST, f));
console.log(`Đã chép ${copied} file sang ${DEST}.`);
if (extra.length) console.log(`${removeExtra ? 'Đã xoá' : 'Có'} ${extra.length} file ở đích mà nguồn không còn${removeExtra ? '' : ' (thêm --xoa để xoá)'}:\n  ${extra.slice(0, 20).join('\n  ')}`);
