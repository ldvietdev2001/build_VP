// Lớp học & bài tập về nhà: lớp chỉ để giao / chấm BTVN, nhân sự nhận học sinh (thêm tay hoặc nhập Excel), phụ huynh cho con làm bài.
// ../index.js đã kiểm tra đường dẫn, Origin (POST), phiên đăng nhập rồi mới gọi handleLms(); module này tự đọc thân yêu cầu
// (form / multipart lớn hơn giới hạn 8 KB của trang tài khoản). Binding: MODEL_DB (D1), MODEL_FILES (R2 — file bài nộp), ASSETS.
import { Fail, html, json, plain } from './http.js';
import { errorPage, refreshAssets } from './layout.js';
import * as classes from './classes.js';
import * as students from './students.js';
import * as homework from './homework.js';
import * as grading from './grading.js';

const ID = '([a-f0-9-]{36})', SLUG = '([a-z0-9-]{1,80})';
const STAFF = ['dev', 'admin', 'staff', 'teacher'], MANAGERS = ['dev', 'admin', 'staff'], PARENT = ['parent'];
const ANY = [...STAFF, ...PARENT];

// [phương thức, đường dẫn, hàm xử lý, vai trò được vào]
const ROUTES = [
  ['GET', '/lop', classes.list, STAFF],
  ['GET POST', '/lop/them', classes.create, MANAGERS],
  ['GET', `/lop/${ID}`, classes.show, STAFF],
  ['GET POST', `/lop/${ID}/sua`, classes.edit, MANAGERS],
  ['GET POST', `/lop/${ID}/buoi/(\\d{1,2})/sua`, classes.editMeeting, STAFF],
  ['GET', `/lop/${ID}/buoi/(\\d{1,2})`, grading.meeting, STAFF],
  ['GET POST', `/lop/${ID}/buoi/(\\d{1,2})/hs/${ID}`, grading.grade, STAFF],
  ['GET', `/lop/${ID}/hoc-sinh`, students.tab, STAFF],
  ['GET', `/lop/${ID}/hoc-sinh/${ID}`, homework.studentPractice, STAFF],
  ['POST', `/lop/${ID}/hoc-sinh/them`, students.add, MANAGERS],
  ['GET POST', `/lop/${ID}/hoc-sinh/${ID}/sua`, students.edit, MANAGERS],
  ['POST', `/lop/${ID}/hoc-sinh/${ID}/xoa`, students.remove, MANAGERS],
  ['POST', `/lop/${ID}/hoc-sinh/${ID}/xoa-han`, students.purge, ['dev', 'admin']],
  ['POST', `/lop/${ID}/phu-huynh/${ID}/mat-khau`, students.resetParent, MANAGERS],
  ['GET POST', `/lop/${ID}/nhap`, students.importFile, MANAGERS],
  ['POST', `/lop/${ID}/nhap/xac-nhan`, students.importConfirm, MANAGERS],
  ['GET', '/mau-nhap-hoc-sinh.xlsx', students.template, MANAGERS],
  ['GET', '/con', homework.children, PARENT],
  ['GET', `/con/${ID}`, homework.child, PARENT],
  ['GET', '/luyen-them', homework.library, ANY],
  ['GET', `/con/${ID}/luyen-them`, homework.practiceList, PARENT],
  ['GET', `/con/${ID}/luyen-them/${SLUG}`, homework.practiceFree, PARENT],
  ['POST', `/api/luyen/${ID}/${SLUG}`, homework.submitFree, PARENT],
  ['GET', `/tep/luyen/${ID}/${SLUG}/${ID}`, homework.fileFree, ANY],
  ['GET', `/lam/${ID}/${ID}`, homework.practice, PARENT],
  ['POST', `/api/nop/${ID}/${ID}`, homework.submit, PARENT],
  ['GET', `/tep/${ID}/${ID}/${ID}`, homework.file, ANY],
].map(([methods, path, handler, roles]) => ({ methods: methods.split(' '), re: new RegExp(`^${path.replace(/\./g, '\\.')}$`), handler, roles }));

/** Đường dẫn thuộc phần lớp học (kể cả khi sai phương thức / sai vai trò — để báo lỗi đúng kiểu). */
export const isLmsPath = path => path === '/lop' || path.startsWith('/lop/') || path === '/con' || path.startsWith('/con/') || path.startsWith('/lam/')
  || path.startsWith('/api/nop/') || path.startsWith('/api/luyen/') || path.startsWith('/tep/') || path === '/mau-nhap-hoc-sinh.xlsx' || path === '/luyen-them';

async function route(request, env, url, user) {
  const method = request.method === 'HEAD' ? 'GET' : request.method;
  await refreshAssets(env, request);
  const c = { request, url, env, db: env.MODEL_DB, user };
  for (const r of ROUTES) {
    const m = r.re.exec(url.pathname);
    if (!m) continue;
    if (!r.methods.includes(method)) return plain('Phương thức không hợp lệ', 405);
    if (!r.roles.includes(user.role)) throw new Fail(user.role === 'parent' ? 404 : 403, user.role === 'parent' ? 'Không tìm thấy trang.' : 'Bạn không có quyền vào trang này.');
    return r.handler(c, ...m.slice(1));
  }
  throw new Fail(404, 'Không tìm thấy trang.');
}

export async function handleLms(request, env, url, user) {
  try {
    return await route(request, env, url, user);
  } catch (error) {
    if (!(error instanceof Fail)) throw error;
    if (url.pathname.startsWith('/api/')) return json({ loi: error.message }, error.status);
    return html(errorPage(user, error.status, error.message), error.status);
  }
}
