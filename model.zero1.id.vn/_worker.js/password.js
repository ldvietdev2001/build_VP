const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bytes = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100000 }, key, 256);
  return hex(bytes);
}

export async function hashPassword(password) {
  const salt = randomToken();
  return salt + ':' + await derive(password, salt);
}

export async function verifyPassword(password, stored) {
  const [salt, expected] = String(stored).split(':');
  // tài khoản đăng nhập qua Zero1 (password_hash '!') hoặc dữ liệu hỏng: không bao giờ khớp
  if (!salt || !expected || expected.length !== 64) {
    await derive(password, '0'.repeat(64));
    return false;
  }
  const actual = await derive(password, salt);
  let mismatch = actual.length ^ expected.length;
  for (let i = 0; i < actual.length; i++) mismatch |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}
