import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function openAccounts(filename = process.env.MODEL_DB_PATH || fileURLToPath(new URL('./.local/accounts.sqlite', import.meta.url))) {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  // CSDL tạo trước khi có vai trò dev: nâng cấp một lần (migrations/0001-vai-tro-dev.sql) rồi mới áp dụng accounts.sql
  const accounts = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='accounts'").get();
  if (accounts && !accounts.sql.includes("'dev'")) {
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(new URL('./migrations/0001-vai-tro-dev.sql', import.meta.url), 'utf8'));
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  // CSDL tạo trước khi có lớp học: role chưa cho 'staff' / 'parent' → dựng lại bảng accounts (migrations/0003-lop-hoc.sql) trước khi accounts.sql tạo bảng lớp
  const roles = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='accounts'").get();
  if (roles && !roles.sql.includes("'parent'")) {
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(new URL('./migrations/0003-lop-hoc.sql', import.meta.url), 'utf8'));
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const visitColumns = db.prepare("SELECT name FROM pragma_table_info('page_visits')").all().map(c => c.name);
  if (visitColumns.length && !visitColumns.includes('isp')) db.exec(readFileSync(new URL('./migrations/0002-nha-mang-ban-do.sql', import.meta.url), 'utf8'));
  // CSDL tạo trước khi có rời lớp: thêm enrollments.left_at (migrations/0004-roi-lop-xoa-han.sql)
  const enrollColumns = db.prepare("SELECT name FROM pragma_table_info('enrollments')").all().map(c => c.name);
  if (enrollColumns.length && !enrollColumns.includes('left_at')) db.exec(readFileSync(new URL('./migrations/0004-roi-lop-xoa-han.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('./accounts.sql', import.meta.url), 'utf8'));
  return {
    close: () => db.close(),
    prepare(sql) {
      const stmt = db.prepare(sql);
      function bound(args) {
        return {
          bind: (...params) => bound(params.map(v => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v))),
          first: () => stmt.get(...args) ?? null,
          all: () => ({ results: stmt.all(...args) }),
          run: () => ({ meta: { changes: Number(stmt.run(...args).changes) } }),
        };
      }
      return bound([]);
    },
    // D1 batch: mọi lệnh thành công hoặc không lệnh nào (lớp học: tạo lớp + 14 buổi, thêm học sinh + phụ huynh)
    batch(list) {
      db.exec('BEGIN');
      try {
        const out = list.map(statement => statement.run());
        db.exec('COMMIT');
        return out;
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
  };
}
