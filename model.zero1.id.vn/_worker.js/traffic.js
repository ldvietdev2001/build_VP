import { avatar, date, escape, layout, pageHead, roleTag, statusBadge } from './pages.js';

// Nhật ký truy cập + khóa IP / tài khoản — chỉ vai trò dev (index.js kiểm tra quyền trước khi gọi vào đây)
export const journalPath = '/quan-tri/nhat-ky';
const ipPath = journalPath + '/ip';
const accountsPath = journalPath + '/tai-khoan';
const since = () => Math.floor(Date.now() / 1000) - 30 * 86400;
const pageSize = 50;

// Qua Cloudflare Tunnel không có tên nhà mạng: Transform Rule gắn header x-ip-asn = to_string(ip.src.asnum) (xem README)
const knownAsn = { 7552: 'Viettel', 24086: 'Viettel', 18403: 'FPT Telecom', 45899: 'VNPT', 7643: 'VNPT', 131429: 'MobiFone', 45903: 'CMC Telecom',
  13335: 'Cloudflare (WARP / Private Relay)', 15169: 'Google', 16509: 'Amazon AWS', 8075: 'Microsoft' };
export function ispFromAsn(value) {
  const asn = /^\d{1,10}$/.test(String(value || '').trim()) ? Number(value) : 0;
  return asn ? (knownAsn[asn] ? knownAsn[asn] + ' · AS' + asn : 'AS' + asn) : '';
}

export async function recordVisit(db, request, response, ip, blocked, accountId = null) {
  if (request.method !== 'GET') return;
  const path = new URL(request.url).pathname;
  if (blocked) {
    if (path === '/phien') return;
    if (!path.endsWith('.html') && /\.[^/]+$/.test(path)) return;
  } else if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/html')) return;
  // Pages: request.cf. Cloudflare Tunnel: Managed Transform "Add visitor location headers" (cf-*)
  // hoặc Transform Rule tự đặt (x-ip-*: ip.src.city / region / lat / lon / asnum) — xem README
  const cf = request.cf;
  const header = (...names) => names.map(n => request.headers.get(n)).find(Boolean) || null;
  const city = cf ? cf.city : header('cf-ipcity', 'x-ip-city');
  const region = cf ? cf.region : header('cf-region', 'x-ip-region');
  const country = cf ? cf.country : header('cf-ipcountry');
  const location = [city, region !== city && region, country === 'XX' ? '' : country].filter(Boolean).join(', ').slice(0, 160);
  const isp = String((cf && cf.asOrganization) || ispFromAsn(header('x-ip-asn'))).trim().slice(0, 160) || null;
  const coordinate = (value, limit) => { const n = Number.parseFloat(value); return Number.isFinite(n) && Math.abs(n) <= limit ? Math.round(n * 1e4) / 1e4 : null; };
  let lat = coordinate(cf ? cf.latitude : header('cf-iplatitude', 'x-ip-lat'), 90);
  let lon = coordinate(cf ? cf.longitude : header('cf-iplongitude', 'x-ip-lon'), 180);
  if (lat === null || lon === null) lat = lon = null;
  await db.prepare('INSERT INTO page_visits(visited_at,ip,location,path,blocked,account_id,isp,lat,lon) VALUES(unixepoch(),?,?,?,?,?,?,?,?)')
    .bind(ip, location, path.slice(0, 512), Number(blocked), accountId, isp, lat, lon).run();
}

// IPv4 dạng chuẩn (không số 0 đứng đầu) hoặc IPv6 (chữ thường, tối đa một '::')
export function normalizeIp(value) {
  const ip = String(value || '').trim().toLowerCase();
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) return ip.split('.').every(n => String(Number(n)) === n && Number(n) <= 255) ? ip : '';
  if (ip.length > 45 || !/^[0-9a-f:]+(?::\d{1,3}(?:\.\d{1,3}){3})?$/.test(ip) || !ip.includes(':')) return '';
  const doubles = ip.split('::').length - 1;
  const groups = ip.split(/::?/).filter(Boolean);
  if (doubles > 1 || groups.some(g => !g.includes('.') && g.length > 4) || groups.length > 8 || (!doubles && groups.length !== 8 && !ip.includes('.'))) return '';
  return ip;
}

// trang quay về sau khi khóa / mở khóa: chỉ các trang nhật ký
export function backPath(value) {
  const path = String(value || '');
  return path.length < 600 && /^\/quan-tri\/nhat-ky(?:\/ip|\/tai-khoan)?(?:\?[\w%=&.:+-]*)?$/.test(path) ? path : journalPath;
}

export // vị trí + nhà mạng + link Google Maps (tọa độ ước tính của IP, không phải vị trí thật của người dùng)
const mapLink = (lat, lon) => lat === null || lat === undefined || lon === null || lon === undefined ? ''
  : `<a class="map-link" href="https://www.google.com/maps/search/?api=1&amp;query=${lat},${lon}" target="_blank" rel="noopener noreferrer" title="Vị trí ước tính theo IP — sai số có thể hàng chục km">Bản đồ<span aria-hidden="true">↗</span></a>`;
const place = row => `<small>${escape(row.location || 'Chưa rõ vị trí')}${row.isp ? ` · <span class="isp">${escape(row.isp)}</span>` : ''}</small>${mapLink(row.lat, row.lon)}`;

export const likeTerm = q => '%' + q.replace(/[\\%_]/g, c => '\\' + c) + '%';
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${escape(value)}">`;
const postButton = (operation, fields, label, back, extra = '') =>
  `<form method="post" action="${journalPath}/${operation}"${extra}>${Object.entries(fields).map(([k, v]) => hidden(k, v)).join('')}${hidden('ve', back)}<button class="small ${operation.startsWith('mo-') ? 'ghost-dark' : 'outline-danger'}">${label}</button></form>`;
const banIpButton = (ip, back) => postButton('khoa', { ip }, 'Khóa IP', back);
const banAccountButton = (row, back) => postButton('khoa-tai-khoan', { id: row.id }, 'Khóa tài khoản', back,
  ` onsubmit="return confirm('Khóa tài khoản này? Mọi phiên đăng nhập của tài khoản sẽ bị đăng xuất.')"`);

// khung chung 3 tab: đầu trang + dải số liệu + thẻ nội dung (thanh tab bên trái, ô tìm / lọc bên phải)
function shell(user, active, title, tool, content, hint, counts) {
  const tab = (key, href, label, n) => `<a class="seg" href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}${n === undefined ? '' : `<b>${n}</b>`}</a>`;
  return layout(title, `${pageHead('Dev · 30 ngày gần nhất', 'Nhật ký &amp; khóa truy cập', 'Ai đã mở trang nào, từ đâu — và chặn IP hoặc tài khoản khi cần.')}
    <dl class="stats">
      <div><dt>Lượt mở trang</dt><dd>${counts.views}</dd></div>
      <div><dt>IP khác nhau</dt><dd>${counts.ips}</dd></div>
      <div class="stat-warn"><dt>Lượt bị chặn</dt><dd>${counts.denied}</dd></div>
      <div class="stat-danger"><dt>Đang khóa</dt><dd>${counts.blockedIps}<small>IP</small> ${counts.bannedAccounts}<small>tài khoản</small></dd></div>
    </dl>
    <section class="surface">
      <div class="surface-bar"><nav class="segmented" aria-label="Nhật ký">${tab('visits', journalPath, 'Lượt truy cập')}${tab('ip', ipPath, 'Khóa IP', counts.blockedIps)}${tab('accounts', accountsPath, 'Khóa tài khoản', counts.bannedAccounts)}</nav>${tool}</div>
      ${content}</section>
    <p class="footnote">${hint}</p>`, user, 'journal');
}

async function summary(db) {
  return db.prepare(`SELECT
      (SELECT COUNT(*) FROM page_visits WHERE visited_at>=?1 AND blocked=0) AS views,
      (SELECT COUNT(*) FROM page_visits WHERE visited_at>=?1 AND blocked=1) AS denied,
      (SELECT COUNT(DISTINCT ip) FROM page_visits WHERE visited_at>=?1) AS ips,
      (SELECT COUNT(*) FROM blocked_ips) AS blockedIps,
      (SELECT COUNT(*) FROM accounts WHERE banned_at IS NOT NULL) AS bannedAccounts`).bind(since()).first();
}

export async function journalPage(db, user, currentIp, url) {
  const cutoff = since();
  const before = Number(url.searchParams.get('truoc'));
  const cursor = Number.isSafeInteger(before) && before > 0 ? before : Number.MAX_SAFE_INTEGER;
  const ip = normalizeIp(url.searchParams.get('ip'));
  const account = /^[a-f0-9-]{36}$/.test(url.searchParams.get('tk') || '') ? url.searchParams.get('tk') : '';
  const [counts, visits, blocks, who] = await Promise.all([
    summary(db),
    db.prepare(`SELECT v.id, v.visited_at, v.ip, v.location, v.isp, v.lat, v.lon, v.path, v.blocked, v.account_id, a.id AS aid, a.name, a.email, a.role, a.banned_at
      FROM page_visits v LEFT JOIN accounts a ON a.id=v.account_id
      WHERE v.visited_at>=? AND v.id<? AND (?='' OR v.ip=?) AND (?='' OR v.account_id=?) ORDER BY v.id DESC LIMIT ?`)
      .bind(cutoff, cursor, ip, ip, account, account, pageSize + 1).all(),
    db.prepare('SELECT ip FROM blocked_ips').all(),
    account ? db.prepare('SELECT name, email FROM accounts WHERE id=?').bind(account).first() : null,
  ]);
  const locked = new Set(blocks.results.map(row => row.ip));
  const filters = { ...(ip ? { ip } : {}), ...(account ? { tk: account } : {}) };
  const here = journalPath + (Object.keys(filters).length || cursor !== Number.MAX_SAFE_INTEGER
    ? '?' + new URLSearchParams({ ...filters, ...(cursor !== Number.MAX_SAFE_INTEGER ? { truoc: cursor } : {}) }) : '');
  const filterLink = extra => journalPath + '?' + new URLSearchParams({ ...filters, ...extra });
  const rows = visits.results.slice(0, pageSize);
  const items = rows.map(row => {
    const accountCell = row.account_id
      ? (row.aid ? `<span class="person">${avatar(row)}<a href="${escape(filterLink({ tk: row.aid }))}">${escape(row.name)}</a>${roleTag(row.role)}</span>${row.banned_at ? '<span class="status banned">Bị khóa</span>' : ''}`
        : '<span class="muted">Tài khoản đã xóa</span>')
      : '<span class="muted">Khách</span>';
    const actions = [
      row.ip && row.ip !== currentIp && !locked.has(row.ip) ? banIpButton(row.ip, here) : '',
      row.aid && row.aid !== user.id && !row.banned_at ? banAccountButton(row, here) : '',
    ].join('');
    return `<tr${row.blocked ? ' class="denied"' : ''}><td data-label="Giờ" class="time">${date.format(row.visited_at * 1000)}</td>
      <td data-label="Trang" class="path">${escape(row.path)}</td>
      <td data-label="IP"><span class="ip-line">${row.ip ? `<a class="mono" href="${escape(filterLink({ ip: row.ip }))}">${escape(row.ip)}</a>` : '<span class="muted">Chưa rõ</span>'}${locked.has(row.ip) ? '<span class="status banned">Đang khóa</span>' : ''}</span>${place(row)}</td>
      <td data-label="Tài khoản">${accountCell}</td>
      <td data-label="Kết quả">${row.blocked ? '<span class="status banned">Bị chặn</span>' : '<span class="status active">Đã mở</span>'}</td>
      <td class="act"><div class="actions">${actions}</div></td></tr>`;
  }).join('');
  const chips = [
    ip ? `<a class="filter-chip" href="${escape(journalPath + (account ? '?tk=' + account : ''))}" aria-label="Bỏ lọc IP"><span>IP</span><b class="mono">${escape(ip)}</b><i aria-hidden="true">×</i></a>` : '',
    account ? `<a class="filter-chip" href="${escape(journalPath + (ip ? '?ip=' + encodeURIComponent(ip) : ''))}" aria-label="Bỏ lọc tài khoản"><span>Tài khoản</span><b>${escape(who?.name || 'đã xóa')}</b><i aria-hidden="true">×</i></a>` : '',
  ].join('');
  const tool = `<form class="search" method="get" action="${journalPath}" role="search">${account ? hidden('tk', account) : ''}
      <input type="search" name="ip" value="${escape(ip)}" placeholder="Lọc theo IP" maxlength="45" aria-label="Lọc theo IP"></form>`;
  const nav = `<nav class="pager">${cursor !== Number.MAX_SAFE_INTEGER ? `<a href="${escape(filterLink({}))}">← Mới nhất</a>` : '<span></span>'}
    ${visits.results.length > pageSize ? `<a href="${escape(filterLink({ truoc: rows.at(-1).id }))}">Cũ hơn →</a>` : ''}</nav>`;
  return shell(user, 'visits', 'Nhật ký truy cập', tool, (chips ? `<div class="filters">Đang lọc ${chips}</div>` : '') + (items
    ? `<div class="table-wrap"><table class="log"><thead><tr><th>Giờ</th><th>Trang</th><th>IP · vị trí · nhà mạng</th><th>Tài khoản</th><th>Kết quả</th><th><span class="sr">Thao tác</span></th></tr></thead><tbody>${items}</tbody></table></div>${nav}`
    : '<p class="empty">Chưa có lượt truy cập khớp bộ lọc.</p>'),
    'Giờ Việt Nam. Vị trí ước tính theo IP. Bấm IP hoặc tên để lọc. Khóa IP áp dụng cho mọi người dùng chung địa chỉ đó.', counts);
}

export async function ipPage(db, user, currentIp) {
  const [counts, blocks] = await Promise.all([
    summary(db),
    db.prepare(`SELECT b.ip, b.blocked_at, a.name AS by_name, last.location, last.isp, last.lat, last.lon,
        (SELECT COUNT(*) FROM page_visits v WHERE v.ip=b.ip AND v.blocked=1 AND v.visited_at>=?) AS denied
      FROM blocked_ips b LEFT JOIN accounts a ON a.id=b.admin_id
      LEFT JOIN page_visits last ON last.id=(SELECT MAX(id) FROM page_visits WHERE ip=b.ip)
      ORDER BY b.blocked_at DESC, b.ip`).bind(since()).all(),
  ]);
  const list = blocks.results.map(row => `<li class="row"><span class="ip-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><path d="M5 15 15 5"/></svg></span><div class="who-cell"><strong class="mono">${escape(row.ip)}</strong>
      ${row.location || row.isp ? place(row) : ''}<small>Khóa lúc ${date.format(row.blocked_at * 1000)}${row.by_name ? ' · bởi ' + escape(row.by_name) : ''} · ${row.denied} lượt bị chặn</small></div>
      <div class="actions"><a class="small-link" href="${escape(journalPath + '?ip=' + encodeURIComponent(row.ip))}">Xem nhật ký</a>${postButton('mo-khoa', { ip: row.ip }, 'Mở khóa', ipPath)}</div></li>`).join('');
  const form = `<form class="ban-form" method="post" action="${journalPath}/khoa">${hidden('ve', ipPath)}
      <label>Khóa một IP mới<span class="ban-input"><input class="mono" name="ip" required maxlength="45" placeholder="IPv4 hoặc IPv6, vd. 203.0.113.7"><button class="danger">Khóa IP</button></span></label></form>`;
  return shell(user, 'ip', 'Khóa IP', '', form + (list ? `<ul class="rows">${list}</ul>` : '<p class="empty">Chưa có IP bị khóa.</p>'),
    `Khóa được mọi IP, kể cả IP chưa xuất hiện trong nhật ký — trừ IP bạn đang dùng (<span class="mono">${escape(currentIp || 'chưa rõ')}</span>).`, counts);
}

export async function accountsPage(db, user, url) {
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 100);
  const [counts, accounts] = await Promise.all([
    summary(db),
    db.prepare(`SELECT a.id, a.name, a.email, a.role, a.status, a.banned_at, b.name AS by_name,
        (SELECT MAX(visited_at) FROM page_visits v WHERE v.account_id=a.id) AS last_seen
      FROM accounts a LEFT JOIN accounts b ON b.id=a.banned_by
      WHERE (?1='' OR a.name LIKE ?2 ESCAPE '\\' OR a.email LIKE ?2 ESCAPE '\\')
      ORDER BY a.banned_at IS NULL, CASE a.role WHEN 'dev' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, a.name, a.email LIMIT 300`)
      .bind(q, likeTerm(q)).all(),
  ]);
  const back = accountsPath + (q ? '?' + new URLSearchParams({ q }) : '');
  const list = accounts.results.map(row => `<li class="row">${avatar(row)}<div class="who-cell"><strong>${escape(row.name)} ${roleTag(row.role)}</strong>
      <small>${escape(row.email)} · ${row.last_seen ? 'mở trang gần nhất ' + date.format(row.last_seen * 1000) : 'chưa có lượt trong 30 ngày'}</small>
      ${row.banned_at ? `<small class="danger-text">Khóa lúc ${date.format(row.banned_at * 1000)}${row.by_name ? ' · bởi ' + escape(row.by_name) : ''}</small>` : ''}</div>
      ${statusBadge(row)}<div class="actions"><a class="small-link" href="${escape(journalPath + '?tk=' + row.id)}">Nhật ký</a>
      ${row.id === user.id ? '<span class="you">Bạn</span>' : row.banned_at ? postButton('mo-khoa-tai-khoan', { id: row.id }, 'Mở khóa', back) : banAccountButton(row, back)}</div></li>`).join('');
  const tool = `<form class="search" method="get" action="${accountsPath}" role="search"><input type="search" name="q" value="${escape(q)}" placeholder="Tìm tên hoặc email" maxlength="100" aria-label="Tìm tài khoản"></form>`;
  return shell(user, 'accounts', 'Khóa tài khoản', tool, list ? `<ul class="rows">${list}</ul>` : '<p class="empty">Không có tài khoản khớp.</p>',
    'Khóa tài khoản đăng xuất ngay mọi phiên và chặn đăng nhập. Admin không mở khóa, sửa hay xóa được tài khoản bị khóa.', counts);
}

export async function setBlocked(db, value, currentIp, devId, block) {
  const ip = normalizeIp(value);
  if (!ip) return 'IP không hợp lệ.';
  if (block && ip === currentIp) return 'Bạn đang dùng IP này.';
  if (block) await db.prepare('INSERT OR IGNORE INTO blocked_ips(ip,blocked_at,admin_id) VALUES(?,unixepoch(),?)').bind(ip, devId).run();
  else await db.prepare('DELETE FROM blocked_ips WHERE ip=?').bind(ip).run();
  return '';
}

export async function setBanned(db, id, devId, ban) {
  if (!/^[a-f0-9-]{36}$/.test(String(id || ''))) return 'Tài khoản không hợp lệ.';
  if (id === devId) return 'Không thể tự khóa tài khoản của mình.';
  const result = ban
    // tăng version: phiên đang mở hết hiệu lực ngay
    ? await db.prepare('UPDATE accounts SET banned_at=unixepoch(), banned_by=?, version=version+1 WHERE id=? AND banned_at IS NULL').bind(devId, id).run()
    : await db.prepare('UPDATE accounts SET banned_at=NULL, banned_by=NULL WHERE id=? AND banned_at IS NOT NULL').bind(id).run();
  if (ban && result.meta.changes) await db.prepare('DELETE FROM sessions WHERE account_id=?').bind(id).run();
  return result.meta.changes ? '' : 'Không tìm thấy tài khoản hoặc tài khoản đã ở trạng thái này.';
}

