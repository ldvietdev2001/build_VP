// Thư viện lưới chi tiết dùng chung (GĐ17, docs/robotics-homework.md §10 của repo Zero1).
// Mỗi lưới (vị trí nv*12 + màu nc + chỉ số ni*4 — đúng một đoạn của model.bin cũ) thành một file
//   model.zero1.id.vn/viewer/luoi/<16 ký tự sha1 của byte thô>.bin  (gzip)
// model.json: mỗi phần tử geoms có thêm h (băm), bỏ off; bài không còn model.bin. viewer/khung.js ghép lại khi tải.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const doDai = (g) => g.nv * 12 + g.nc + g.ni * 4;
export const bam = (buf) => createHash('sha1').update(buf).digest('hex').slice(0, 16);

/** Thư mục chứa mô hình 3D (có model.json + lưới): các bài ở gốc thư viện và btvn/xuong-tu-do. */
export function thuMucMoHinh(site) {
  const ds = readdirSync(site, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'viewer' && d.name !== 'btvn' && existsSync(join(site, d.name, 'model.json')))
    .map((d) => join(site, d.name));
  const xuong = join(site, 'btvn', 'xuong-tu-do');
  if (existsSync(join(xuong, 'model.json'))) ds.push(xuong);
  return ds.filter((d) => {
    const m = JSON.parse(readFileSync(join(d, 'model.json'), 'utf8'));
    return Array.isArray(m.geoms) && m.geoms.length;
  });
}

/** Đọc mô hình ở cả hai định dạng: { MODEL (geoms có off), raw } — như Z1.taiMoHinh() trên trình duyệt. */
export function docMoHinh(site, dir) {
  const MODEL = JSON.parse(readFileSync(join(dir, 'model.json'), 'utf8'));
  if (MODEL.geoms[0]?.h === undefined) return { MODEL, raw: gunzipSync(readFileSync(join(dir, 'model.bin'))) };
  const phan = MODEL.geoms.map((g) => gunzipSync(readFileSync(join(site, 'viewer', 'luoi', g.h + '.bin'))));
  let off = 0;
  MODEL.geoms.forEach((g, i) => {
    g.off = off;
    off += phan[i].length;
  });
  return { MODEL, raw: Buffer.concat(phan) };
}

/**
 * Tách model.bin của mọi mô hình thành viewer/luoi/<băm>.bin, thêm h vào model.json, xoá model.bin;
 * rồi xoá lưới không còn mô hình nào dùng. Chạy lại bao nhiêu lần cũng được.
 */
export function gomLuoi(site, { log = console.log } = {}) {
  const kho = join(site, 'viewer', 'luoi');
  mkdirSync(kho, { recursive: true });
  const dung = new Set();
  let tach = 0, moi = 0;
  for (const dir of thuMucMoHinh(site)) {
    const { MODEL, raw } = docMoHinh(site, dir);
    const coBin = existsSync(join(dir, 'model.bin'));
    MODEL.geoms = MODEL.geoms.map((g) => {
      const doan = raw.subarray(g.off, g.off + doDai(g));
      if (doan.length !== doDai(g)) throw new Error(`${dir}: lưới vượt quá model.bin`);
      const h = bam(doan);
      dung.add(h);
      const tep = join(kho, h + '.bin');
      if (!existsSync(tep)) {
        writeFileSync(tep, gzipSync(doan, { level: 9 }));
        moi++;
      }
      const { off: _off, ...con } = g;
      return { ...con, h };
    });
    if (coBin) {
      writeFileSync(join(dir, 'model.json'), JSON.stringify(MODEL));
      rmSync(join(dir, 'model.bin'));
      tach++;
    }
  }
  let xoa = 0;
  for (const f of readdirSync(kho)) {
    if (f.endsWith('.bin') && !dung.has(f.slice(0, -4))) {
      rmSync(join(kho, f));
      xoa++;
    }
  }
  log(`  ✓ thư viện lưới: ${dung.size} lưới (${moi} mới, ${xoa} xoá) · tách ${tach} model.bin`);
  return { luoi: dung.size, moi, xoa, tach };
}

// chạy riêng: node mohinh/luoi.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) gomLuoi(fileURLToPath(new URL('./model.zero1.id.vn/', import.meta.url)));
