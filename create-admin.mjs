import { randomBytes } from 'node:crypto';
import { hashPassword } from './model.zero1.id.vn/_worker.js/password.js';
const args = process.argv.slice(2);
// --dev: tạo tài khoản dev (quản lý giáo viên như admin + xem nhật ký, khóa IP / tài khoản)
const role = args.includes('--dev') ? 'dev' : 'admin';
const email = args.find(arg => !arg.startsWith('--'))?.trim().toLowerCase();
if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Dùng: node create-admin.mjs email [--dev] [--sql]');
  process.exit(1);
}
const password = process.env.MODEL_ADMIN_PASSWORD || randomBytes(18).toString('base64url');
if (password.length < 10 || password.length > 128) throw new Error('Mật khẩu phải dài từ 10 đến 128 ký tự.');
const values = [crypto.randomUUID(), role === 'dev' ? 'Nhà phát triển' : 'Quản trị viên', email, await hashPassword(password), role];
const sql = "INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,?,'active')";
if (args.includes('--sql')) {
  let i = 0;
  console.log(sql.replace(/\?/g, () => "'" + values[i++].replaceAll("'", "''") + "'") + ';');
} else {
  const { openAccounts } = await import('./local-db.mjs');
  const db = openAccounts();
  try { db.prepare(sql).bind(...values).run(); } finally { db.close(); }
  console.error('Đã tạo ' + role + ':', email);
}
if (!process.env.MODEL_ADMIN_PASSWORD) console.error('Mật khẩu ' + role + ' (chỉ hiển thị lần này):', password);
