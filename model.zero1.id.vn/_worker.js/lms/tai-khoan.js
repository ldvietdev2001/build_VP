// Tài khoản phụ huynh: đăng nhập bằng số điện thoại (lưu ở cột accounts.email), mật khẩu do trung tâm cấp.
/** "+84 912 345 678", "912345678" (Excel bỏ số 0 đầu)… → "0912345678"; sai → null. */
export function normalizePhone(raw) {
  let d = String(raw ?? '').replace(/[\s.\-()]/g, '');
  if (d.startsWith('+84')) d = '0' + d.slice(3);
  else if (/^84\d{9}$/.test(d)) d = '0' + d.slice(2);
  else if (/^[1-9]\d{8}$/.test(d)) d = '0' + d;
  return /^0[35789]\d{8}$/.test(d) ? d : null;
}

/** Mật khẩu cấp cho phụ huynh: 10 ký tự dễ đọc (bỏ 0/O, 1/l/I) — đủ dài theo luật mật khẩu của thư viện (10–128). */
export function generatePassword(length = 10) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
  let out = '';
  for (const b of bytes) if (b < 248 && out.length < length) out += abc[b % abc.length];
  return out.length === length ? out : generatePassword(length);
}
