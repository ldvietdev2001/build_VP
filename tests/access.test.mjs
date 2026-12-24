import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { openAccounts } from '../local-db.mjs';
import { startModelServer } from '../model-server.mjs';
import { hashPassword } from '../model.zero1.id.vn/_worker.js/password.js';

test('public homework, private models and independent teacher permissions', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'zero1-model-test-'));
  const previousDb = process.env.MODEL_DB_PATH;
  process.env.MODEL_DB_PATH = join(dir, 'test.sqlite');
  const db = openAccounts();
  const password = 'test-model-password';
  db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,'admin','active')")
    .bind(crypto.randomUUID(), 'Admin', 'admin@example.test', await hashPassword(password)).run();
  const devId = crypto.randomUUID();
  db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES(?,?,?,?,'dev','active')")
    .bind(devId, 'Dev', 'dev@example.test', await hashPassword(password)).run();
  const server = startModelServer(fileURLToPath(new URL('../model.zero1.id.vn/', import.meta.url)), 0, {
    '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css',
  });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
    if (previousDb === undefined) delete process.env.MODEL_DB_PATH;
    else process.env.MODEL_DB_PATH = previousDb;
    await rm(dir, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = (path, cookie = '', method = 'GET') => fetch(base + path, { method, headers: { cookie }, redirect: 'manual' });
  const post = (path, data, cookie = '') => fetch(base + path, {
    method: 'POST', body: new URLSearchParams(data), headers: { origin: base, cookie }, redirect: 'manual',
  });
  const cookie = res => res.headers.get('set-cookie').split(';')[0];
  const login = email => post('/dang-nhap', { email, password });

  assert.equal((await get('/')).status, 303);
  // bài tập (btvn/) gộp vào lớp học: phải đăng nhập — trang thì chuyển sang đăng nhập, tệp thì 401; danh mục /btvn/ → /luyen-them
  const lessons = JSON.parse(readFileSync(new URL('../model.zero1.id.vn/btvn/catalog.json', import.meta.url), 'utf8'));
  assert.ok(lessons.length >= 25);
  assert.equal((await get('/btvn/catalog.json', '', 'HEAD')).status, 401);
  assert.equal((await get('/btvn/' + lessons[0].slug + '/anh-bia.webp', '', 'HEAD')).status, 200);   // ảnh bìa: trang đăng nhập dùng
  assert.equal((await get('/btvn/' + lessons[0].slug + '/')).headers.get('location'), '/dang-nhap?next=' + encodeURIComponent('/btvn/' + lessons[0].slug + '/'));
  const viewer = cookie(await login('dev@example.test'));
  assert.equal((await get('/btvn/', viewer)).headers.get('location'), '/luyen-them');
  for (const { slug } of lessons) {
    const home = '/btvn/' + slug + '/';
    assert.equal((await get('/' + slug + '/model.json', '', 'HEAD')).status, 401);
    assert.equal((await get(home + 'model.json', '', 'HEAD')).status, 401, home);
    for (const file of ['', 'trac-nghiem.html', 'bai-tap.html', 'xuong-sang-tao.html', 'model.json', 'chi-tiet.json']) {
      const r = await get(home + file, viewer, 'HEAD');
      assert.equal(r.status, 200, home + file);
      // trang HTML: no-store (mọi trang đăng nhập); tệp bài tập: no-cache — vẫn dùng lại được bản trong máy nếu chưa đổi
      assert.equal(r.headers.get('cache-control'), file === '' || file.endsWith('.html') ? 'private, no-store' : 'private, no-cache', home + file);
    }
  }
  const slug = lessons[0].slug;
  assert.equal((await get('/' + slug + '/xuong-sang-tao.html?mau=1')).headers.get('location'), '/btvn/' + slug + '/xuong-sang-tao.html?mau=1');
  assert.equal((await get('/btvn/cau-thong-minh/model.json', viewer)).status, 404);
  // thư viện lưới chi tiết dùng chung (luoi.mjs): công khai, cache vĩnh viễn
  const luoi = readdirSync(fileURLToPath(new URL('../model.zero1.id.vn/viewer/luoi/', import.meta.url)))[0];
  for (const p of ['/viewer/luoi/' + luoi, '/btvn/viewer/luoi/' + luoi]) {
    const r = await get(p, '', 'HEAD');
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  }
  assert.equal((await get('/viewer/luoi/ffffffffffffffff.bin', '', 'HEAD')).status, 404);
  assert.equal((await get('/btvn/viewer/three.min.js', '', 'HEAD')).status, 401);
  assert.equal((await get('/btvn/viewer/three.min.js', viewer, 'HEAD')).status, 200);
  // link tai-khoan.css mang băm nội dung — Cloudflare cache .css, thiếu ?v= thì HTML mới đi với CSS cũ
  const { createHash } = await import('node:crypto');
  const cssHash = createHash('sha256').update(readFileSync(new URL('../model.zero1.id.vn/tai-khoan.css', import.meta.url), 'utf8')).digest('hex').slice(0, 8);
  const loginHtml = await (await get('/dang-nhap')).text();
  assert.ok(loginHtml.includes('href="/tai-khoan.css?v=' + cssHash + '"'), loginHtml.match(/tai-khoan\.css[^"]*/)?.[0]);
  // trang danh sách: ?v= của viewer/danh-sach.* khớp nội dung (ganPhienBan trong tach-mo-hinh.mjs)
  const indexHtml = readFileSync(new URL('../model.zero1.id.vn/index.html', import.meta.url), 'utf8');
  for (const f of ['danh-sach.css', 'danh-sach.js']) {
    const v = createHash('sha1').update(readFileSync(new URL('../model.zero1.id.vn/viewer/' + f, import.meta.url))).digest('hex').slice(0, 8);
    assert.ok(indexHtml.includes('viewer/' + f + '?v=' + v), f + ' ?v= cũ');
  }
  // không cho website khác nhúng (clickjacking)
  for (const p of ['/dang-nhap', '/btvn/', '/btvn/' + lessons[0].slug + '/']) assert.equal((await get(p, viewer, 'HEAD')).headers.get('x-frame-options'), 'SAMEORIGIN', p);
  // mọi bài trong catalog đều có trong _worker.js/lessons.js (Cloudflare Pages chỉ cho mở mô hình bài có tên ở đây)
  const { homeworkLessons } = await import('../model.zero1.id.vn/_worker.js/lessons.js');
  assert.deepEqual([...homeworkLessons].sort(), lessons.map((l) => l.slug).sort());
  const email = 'teacher@example.test';
  const person = { name: 'Teacher', email, password };
  assert.equal((await post('/dang-ky', person)).status, 303);
  assert.equal((await login(email)).status, 403);
  let admin = cookie(await login('admin@example.test'));
  const dev = cookie(await login('dev@example.test'));
  const secureBase = base.replace('http:', 'https:');
  const tunnelLogin = origin => fetch(base + '/dang-nhap', {
    method: 'POST', body: new URLSearchParams({ email: 'admin@example.test', password, next: '/quan-tri' }),
    headers: { origin, 'x-forwarded-proto': 'https' }, redirect: 'manual',
  });
  const external = await tunnelLogin(secureBase);
  assert.equal(external.status, 303);
  assert.equal(external.headers.get('location'), '/quan-tri');
  assert.match(external.headers.get('set-cookie'), /; Secure(?:;|$)/);
  assert.equal((await get('/quan-tri', cookie(external))).status, 200);
  assert.equal((await tunnelLogin('https://other.example.test')).status, 403);
  const personId = db.prepare('SELECT id FROM accounts WHERE email=?').bind(email).first().id;
  const manage = '/quan-tri/' + personId;
  assert.match(await (await get('/quan-tri', admin)).text(), /teacher@example.test/);
  assert.equal((await post(manage, { ...person, status: 'active', password: '' }, admin)).status, 303);
  const teacher = cookie(await login(email));
  assert.equal((await get('/quan-tri', teacher)).status, 403);
  assert.equal((await post('/quan-tri/them', person, teacher)).status, 403);
  const journal = '/quan-tri/nhat-ky';
  const visitorIp = '203.0.113.37';
  const visitHeaders = { 'cf-connecting-ip': visitorIp, 'x-forwarded-proto': 'https', 'cf-ipcountry': 'VN', 'cf-ipcity': 'Da Nang', 'cf-iplatitude': '16.0544', 'cf-iplongitude': '108.2022', 'x-ip-asn': '45899' };
  const visit = path => fetch(base + path, { headers: visitHeaders, redirect: 'manual' });
  const viewCount = () => db.prepare('SELECT COUNT(*) AS n FROM page_visits WHERE ip=? AND blocked=0').bind(visitorIp).first().n;
  // trang / tệp công khai (bài tập không còn công khai: dùng trang đăng nhập và tai-khoan.css)
  assert.equal((await visit('/dang-nhap?source=omit-this')).status, 200);
  assert.equal((await visit('/tai-khoan.css')).status, 200);
  assert.equal(viewCount(), 1);
  // nhật ký và khóa truy cập: chỉ dev — admin và giáo viên đều bị từ chối
  for (const who of [teacher, admin]) {
    for (const p of [journal, journal + '/ip', journal + '/tai-khoan']) assert.equal((await get(p, who)).status, 403, p);
    assert.equal((await post(journal + '/khoa', { ip: visitorIp }, who)).status, 403);
    assert.equal((await post(journal + '/khoa-tai-khoan', { id: personId }, who)).status, 403);
  }
  assert.doesNotMatch(await (await get('/quan-tri', admin)).text(), /nhat-ky/);
  assert.match(await (await get('/quan-tri', dev)).text(), /nhat-ky/);
  const log = await (await get(journal, dev)).text();
  assert.match(log, /Da Nang, VN/);
  assert.match(log, /VNPT · AS45899/);
  assert.match(log, /google\.com\/maps\/search\/\?api=1&amp;query=16\.0544,108\.2022/);
  assert.match(log, /203\.0\.113\.37/);
  assert.doesNotMatch(log, /omit-this/);
  for (const p of [journal + '/ip', journal + '/tai-khoan', journal + '/tai-khoan?q=teacher', journal + '?ip=' + visitorIp]) assert.equal((await get(p, dev)).status, 200, p);
  assert.equal((await post(journal + '/khoa', { ip: '127.0.0.1' }, dev)).status, 400);
  for (const ip of ['not-an-ip', '256.1.1.1', '01.2.3.4', '1::2::3']) assert.equal((await post(journal + '/khoa', { ip }, dev)).status, 400, ip);
  // khóa được IP chưa từng xuất hiện trong nhật ký, IPv6 cũng được
  for (const ip of ['198.51.100.9', '2001:db8::7']) {
    assert.equal((await post(journal + '/khoa', { ip, ve: journal + '/ip' }, dev)).headers.get('location'), journal + '/ip');
    assert.match(await (await get(journal + '/ip', dev)).text(), new RegExp(ip.replaceAll('.', '\\.')));
    assert.equal((await post(journal + '/mo-khoa', { ip }, dev)).status, 303);
  }
  // trang quay về chỉ trong khu nhật ký
  assert.equal((await post(journal + '/khoa', { ip: '198.51.100.10', ve: 'https://evil.example/' }, dev)).headers.get('location'), journal);
  assert.equal((await post(journal + '/mo-khoa', { ip: '198.51.100.10' }, dev)).status, 303);
  assert.equal((await post(journal + '/khoa', { ip: visitorIp }, dev)).headers.get('location'), journal);
  assert.equal((await visit('/dang-ky')).status, 403);
  assert.equal((await visit('/tai-khoan.css')).status, 403);
  assert.equal((await visit('/dang-nhap')).status, 403);
  assert.equal((await fetch(base + '/phien', {headers: {...visitHeaders, cookie: teacher}})).status, 403);
  assert.equal((await get('/dang-nhap')).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM page_visits WHERE ip=? AND blocked=1').bind(visitorIp).first().n, 2);
  assert.equal((await post(journal + '/mo-khoa', { ip: visitorIp }, dev)).status, 303);
  assert.equal((await visit('/dang-nhap')).status, 200);
  const library = await get('/', teacher);
  assert.match(library.headers.get('cache-control'), /no-store/);
  assert.doesNotMatch(await library.text(), /href="(?:btvn|xuong-tu-do)\//);
  assert.equal((await get('/' + slug + '/model.json', teacher, 'HEAD')).status, 200);
  // lượt mở trang ghi kèm tài khoản → lọc nhật ký theo tài khoản
  assert.match(await (await get(journal + '?tk=' + personId, dev)).text(), /<td data-label="Trang" class="path">\/<\/td>/);
  // dev khóa tài khoản: đăng xuất ngay, không đăng nhập được, admin không gỡ được
  assert.equal((await post(journal + '/khoa-tai-khoan', { id: devId }, dev)).status, 400);
  assert.equal((await post(journal + '/khoa-tai-khoan', { id: personId, ve: journal + '/tai-khoan' }, dev)).headers.get('location'), journal + '/tai-khoan');
  assert.equal((await get('/phien', teacher)).status, 303);
  const bannedLogin = await login(email);
  assert.equal(bannedLogin.status, 403);
  assert.match(await bannedLogin.text(), /bị khóa/);
  assert.match(await (await get('/quan-tri?loc=banned', admin)).text(), /teacher@example\.test/);
  assert.match(await (await get(manage, admin)).text(), /dev khóa/);
  assert.equal((await post(manage, { ...person, status: 'active', password: '' }, admin)).status, 403);
  assert.equal((await post(manage + '/xoa', {}, admin)).status, 403);
  assert.equal(db.prepare('SELECT banned_at IS NOT NULL AS b FROM accounts WHERE id=?').bind(personId).first().b, 1);
  // dev khóa được cả admin
  const adminId = db.prepare('SELECT id FROM accounts WHERE email=?').bind('admin@example.test').first().id;
  assert.equal((await post(journal + '/khoa-tai-khoan', { id: adminId }, dev)).status, 303);
  assert.equal((await get('/quan-tri', admin)).status, 303);
  assert.equal((await post(journal + '/mo-khoa-tai-khoan', { id: adminId }, dev)).status, 303);
  admin = cookie(await login('admin@example.test'));
  assert.equal((await post(journal + '/mo-khoa-tai-khoan', { id: personId }, dev)).status, 303);
  const teacherAgain = cookie(await login(email));
  assert.equal((await get('/' + slug + '/model.json', teacherAgain, 'HEAD')).status, 200);
  assert.equal((await post(manage, { ...person, status: 'disabled', password: '' }, admin)).status, 303);
  assert.equal((await get('/' + slug + '/model.json', teacher, 'HEAD')).status, 401);
  assert.equal((await login(email)).status, 403);
  assert.equal((await post(manage + '/xoa', {}, admin)).status, 303);
  assert.equal((await login(email)).status, 401);
  assert.equal((await post('/quan-tri/them', { ...person, status: 'active' }, admin)).status, 303);
  const added = cookie(await login(email));
  assert.equal((await post('/dang-xuat', {}, added)).status, 303);
  assert.equal((await get('/phien', added)).status, 303);

  const newPassword = 'new-model-password';
  assert.equal((await get('/doi-mat-khau')).headers.get('location'), '/dang-nhap?next=%2Fdoi-mat-khau');
  assert.deepEqual(await (await get('/phien', dev)).json(), { role: 'dev', name: 'Dev' });
  for (const address of [email, 'admin@example.test']) {
    const first = cookie(await login(address));
    const second = cookie(await login(address));
    const data = { currentPassword: password, password: newPassword, confirmation: newPassword };
    assert.match(await (await get('/doi-mat-khau', first)).text(), /autocomplete="current-password"/);
    assert.equal((await post('/doi-mat-khau', { ...data, currentPassword: 'wrong-password' }, first)).status, 400);
    assert.equal((await post('/doi-mat-khau', { ...data, confirmation: 'mismatch' }, first)).status, 400);
    assert.equal((await post('/doi-mat-khau', { ...data, password: 'short', confirmation: 'short' }, first)).status, 400);
    const changed = await post('/doi-mat-khau', data, first);
    assert.equal(changed.headers.get('location'), '/dang-nhap?changed=1');
    assert.match(changed.headers.get('set-cookie'), /Max-Age=0/);
    for (const stale of [first, second]) assert.equal((await get('/phien', stale)).status, 303);
    assert.equal((await login(address)).status, 401);
    const active = cookie(await post('/dang-nhap', { email: address, password: newPassword }));
    assert.equal((await (await get('/phien', active)).json()).role, address === email ? 'teacher' : 'admin');
  }
});

test('old database gains the dev role without logging anyone out', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'zero1-model-migrate-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'old.sqlite');
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const old = new DatabaseSync(file);
  old.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'teacher')), status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'disabled')), version INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, version INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE page_visits (id INTEGER PRIMARY KEY, visited_at INTEGER NOT NULL, ip TEXT NOT NULL, location TEXT NOT NULL, path TEXT NOT NULL, blocked INTEGER NOT NULL CHECK (blocked IN (0,1)));
    INSERT INTO accounts VALUES ('a1','A','a@example.test','x','admin','active',3);
    INSERT INTO sessions VALUES ('t1','a1',3,9999999999);
    INSERT INTO page_visits(visited_at,ip,location,path,blocked) VALUES (1,'1.2.3.4','','/',0);`);
  old.close();
  const db = openAccounts(file);
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').first().n, 1);
    assert.equal(db.prepare('SELECT version FROM accounts WHERE id=?').bind('a1').first().version, 3);
    db.prepare("INSERT INTO accounts(id,name,email,password_hash,role,status) VALUES('d1','D','d@example.test','x','dev','active')").run();
    assert.equal(db.prepare('SELECT account_id FROM page_visits').first().account_id, null);
    assert.equal(db.prepare('SELECT isp FROM page_visits').first().isp, null);
  } finally { db.close(); }
  openAccounts(file).close();
});

test('visits keep ISP and approximate coordinates from Cloudflare', async () => {
  const { recordVisit, journalPage } = await import('../model.zero1.id.vn/_worker.js/traffic.js');
  const db = openAccounts(':memory:');
  try {
    const visit = async cf => {
      const request = new Request('https://model.zero1.id.vn/btvn/');
      Object.defineProperty(request, 'cf', { value: cf });
      await recordVisit(db, request, new Response('', { headers: { 'Content-Type': 'text/html' } }), '198.51.100.4', false);
    };
    await visit({ city: 'Hanoi', region: 'Hanoi', country: 'VN', asOrganization: 'Viettel <Group>', latitude: '21.02776', longitude: '105.83416' });
    await visit({ city: 'Hue', country: 'VN', latitude: '999', longitude: '1' });
    const rows = db.prepare('SELECT location, isp, lat, lon FROM page_visits ORDER BY id').all().results;
    assert.deepEqual({ ...rows[0] }, { location: 'Hanoi, VN', isp: 'Viettel <Group>', lat: 21.0278, lon: 105.8342 });
    assert.deepEqual({ ...rows[1] }, { location: 'Hue, VN', isp: null, lat: null, lon: null });
    const html = await journalPage(db, { id: 'x', name: 'Dev', role: 'dev' }, '', new URL('https://model.zero1.id.vn/quan-tri/nhat-ky'));
    assert.match(html, /Viettel &lt;Group&gt;/);
    assert.match(html, /query=21\.0278,105\.8342/);
    assert.equal(html.match(/class="map-link"/g).length, 1);
    const { ispFromAsn } = await import('../model.zero1.id.vn/_worker.js/traffic.js');
    assert.equal(ispFromAsn('7552'), 'Viettel · AS7552');
    // header tự đặt bằng Transform Rule (đi qua tunnel, không có request.cf)
    await recordVisit(db, new Request('https://model.zero1.id.vn/', { headers: { 'cf-ipcountry': 'VN', 'x-ip-city': 'Hai Phong', 'x-ip-lat': '20.8449', 'x-ip-lon': '106.6881' } }),
      new Response('', { headers: { 'Content-Type': 'text/html' } }), '203.0.113.9', false);
    assert.deepEqual({ ...db.prepare('SELECT location, lat, lon FROM page_visits ORDER BY id DESC').first() }, { location: 'Hai Phong, VN', lat: 20.8449, lon: 106.6881 });
    assert.equal(ispFromAsn('64512'), 'AS64512');
    for (const bad of ['', 'abc', '1; DROP', null]) assert.equal(ispFromAsn(bad), '');
  } finally { db.close(); }
});
