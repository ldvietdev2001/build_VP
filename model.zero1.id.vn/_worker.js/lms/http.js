// Phản hồi, đọc dữ liệu gửi lên và lỗi dùng chung cho mọi trang.
export const now = () => Math.floor(Date.now() / 1000);

// SAMEORIGIN: trang bài tập chỉ được nhúng trong chính app (trang làm bài, trang chấm), không cho web khác nhúng vào khung
export const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' };
const NO_STORE = { ...SECURITY, 'Cache-Control': 'private, no-store' };

const ENTITY = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ENTITY[c]);

export const html = (body, status = 200, headers = {}) =>
  new Response(body, { status, headers: { ...NO_STORE, 'Content-Type': 'text/html; charset=utf-8', ...headers } });
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...NO_STORE, 'Content-Type': 'application/json; charset=utf-8' } });
export const plain = (body, status) => new Response(body, { status, headers: { ...NO_STORE, 'Content-Type': 'text/plain; charset=utf-8' } });
export const redirect = (to, cookie) =>
  new Response(null, { status: 303, headers: { ...NO_STORE, Location: to, ...(cookie ? { 'Set-Cookie': cookie } : {}) } });

/** Lỗi có mã HTTP — router bắt lại và trả trang lỗi (hoặc JSON với /api/). */
export class Fail extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new Fail(status, message); };

async function body(request, max) {
  if (Number(request.headers.get('Content-Length')) > max) fail(413, 'Dữ liệu gửi lên quá lớn.');
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > max) fail(413, 'Dữ liệu gửi lên quá lớn.');
  return bytes;
}
const typeOf = request => (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();

/** Biểu mẫu thường (application/x-www-form-urlencoded). */
export async function readForm(request, max = 65536) {
  if (typeOf(request) !== 'application/x-www-form-urlencoded') fail(415, 'Biểu mẫu không hợp lệ.');
  return new URLSearchParams(new TextDecoder().decode(await body(request, max)));
}

/** Biểu mẫu có file (multipart/form-data). */
export async function readMultipart(request, max) {
  if (typeOf(request) !== 'multipart/form-data') fail(415, 'Biểu mẫu không hợp lệ.');
  const bytes = await body(request, max);
  try {
    return await new Response(bytes, { headers: { 'Content-Type': request.headers.get('Content-Type') } }).formData();
  } catch { return fail(400, 'Không đọc được dữ liệu gửi lên.'); }
}

export const str = (form, name, max = 200) => String(form.get(name) ?? '').trim().slice(0, max);

/** Bỏ dấu tiếng Việt, chữ thường — để so tên / tìm kiếm. */
export const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/\s+/g, ' ').trim();

/** So tên người: giữ dấu ("Lê Ân" khác "Lê An"), chỉ bỏ qua hoa / thường và khoảng trắng thừa. */
export const sameName = (a, b) => {
  const key = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  return key(a) === key(b);
};

export const isId = v => /^[a-f0-9-]{36}$/.test(v);
