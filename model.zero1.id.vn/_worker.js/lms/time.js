// Giờ Việt Nam (+07:00, không có giờ mùa hè). CSDL lưu giây UTC.
const VN = 7 * 3600;
export const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const THU_DAI = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const p2 = n => String(n).padStart(2, '0');

export function parts(sec) {
  const d = new Date((sec + VN) * 1000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay(), hh: d.getUTCHours(), mi: d.getUTCMinutes() };
}
/** 18:00 */
export const hhmm = sec => { const t = parts(sec); return `${p2(t.hh)}:${p2(t.mi)}`; };
/** T3 24/12 */
export const day = sec => { const t = parts(sec); return `${THU[t.wd]} ${p2(t.d)}/${p2(t.m)}`; };
/** Thứ Ba 24/12/2026 */
export const longDay = sec => { const t = parts(sec); return `${THU_DAI[t.wd]} ${p2(t.d)}/${p2(t.m)}/${t.y}`; };
/** 18:00 T3 24/12 */
export const when = sec => `${hhmm(sec)} ${day(sec)}`;
/** 2026-12-24 (ô nhập ngày) */
export const dateInput = sec => { const t = parts(sec); return `${t.y}-${p2(t.m)}-${p2(t.d)}`; };

/** Ngày "2026-12-24" + giờ "18:00" theo giờ Việt Nam → giây UTC; sai định dạng → null. */
export function fromVn(date, time = '00:00') {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date)), b = /^(\d{1,2}):(\d{2})$/.exec(String(time));
  if (!a || !b) return null;
  const [y, m, d, hh, mi] = [+a[1], +a[2], +a[3], +b[1], +b[2]];
  if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mi > 59) return null;
  const ms = Date.UTC(y, m - 1, d, hh, mi);
  if (new Date(ms).getUTCDate() !== d) return null;   // 31/02 …
  return ms / 1000 - VN;
}

/** Còn bao lâu tới mốc: "còn 2 ngày", "còn 3 giờ", "còn 15 phút". */
export function until(sec, from) {
  const s = sec - from;
  if (s <= 0) return '';
  if (s >= 2 * 86400) return `còn ${Math.floor(s / 86400)} ngày`;
  if (s >= 3600) return `còn ${Math.floor(s / 3600)} giờ`;
  return `còn ${Math.max(1, Math.ceil(s / 60))} phút`;
}

/** "dd/mm/yyyy" hoặc số ngày kiểu Excel → "yyyy-mm-dd"; trống → ''; sai → null. */
export function birthDate(raw) {
  const v = String(raw ?? '').trim();
  if (!v) return '';
  if (/^\d{4,5}(\.0+)?$/.test(v)) {   // ô ngày trong Excel lưu số ngày kể từ 30/12/1899
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(v)) * 86400000);
    return check(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  if (m) return check(+m[3], +m[2], +m[1]);
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return check(+m[1], +m[2], +m[3]);
  return null;
}
function check(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (y < 1990 || y > 2100 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${p2(m)}-${p2(d)}`;
}
/** "2018-05-03" → "03/05/2018" */
export const showDate = iso => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '');
