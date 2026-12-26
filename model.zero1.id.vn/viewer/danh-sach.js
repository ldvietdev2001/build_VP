/* Trang danh sách mô hình: lọc theo năm + tìm theo tên (không dấu cũng được). Không có JS trang vẫn hiện đủ. */
(function () {
	const boDau = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
	const chips = [...document.querySelectorAll('.chip[data-nam]')];
	const search = document.getElementById('tim');
	const cards = [...document.querySelectorAll('.card')];
	cards.forEach(c => { c.dataset.key = boDau(c.dataset.tim || c.textContent); });
	let nam = 'all';

	function apply() {
		const q = boDau(search.value.trim());
		cards.forEach(c => { c.hidden = (nam !== 'all' && c.dataset.nam !== nam) || (q && !c.dataset.key.includes(q)); });
		// ẩn nhóm level / năm không còn thẻ nào
		document.querySelectorAll('.level').forEach(l => { l.hidden = !l.querySelector('.card:not([hidden])'); });
		document.querySelectorAll('.nam').forEach(n => { n.hidden = !n.querySelector('.level:not([hidden])'); });
		document.querySelector('.empty').style.display = cards.some(c => !c.hidden) ? 'none' : 'block';
		chips.forEach(ch => ch.classList.toggle('on', ch.dataset.nam === nam));
		try { history.replaceState(null, '', nam === 'all' ? location.pathname : '#nam-' + nam); } catch (e) { }
	}
	chips.forEach(ch => ch.addEventListener('click', () => { nam = ch.dataset.nam; apply(); }));
	search.addEventListener('input', apply);
	const h = /^#nam-(\d+)$/.exec(location.hash);
	if (h && chips.some(ch => ch.dataset.nam === h[1])) nam = h[1];
	apply();
})();
// 'phien' tương đối: bản bán riêng trả {role:'dev'|'admin'|'teacher', name}; bản Zero1 (trong LMS) trả {role:'zero1'} → bỏ menu tài khoản
fetch('phien').then(r => r.json()).then(user => {
	const account = document.querySelector('.account');
	if (user.role === 'zero1' || !account) { account?.remove(); return; }
	document.getElementById('admin-link').hidden = user.role !== 'admin' && user.role !== 'dev';
	// bản bán riêng: lớp học & chấm bài, kho bài tập, nhật ký (dev) — cùng mục với thanh trên của trang quản trị / lớp học (_worker.js/pages.js)
	const lms = ['dev', 'admin', 'staff', 'teacher'].includes(user.role);
	const quanTri = user.role === 'admin' || user.role === 'dev';
	for (const [id, show] of [['lop-link', lms], ['kho-link', lms], ['nhat-ky-link', user.role === 'dev'], ['admin-menu', quanTri], ['nhat-ky-menu', user.role === 'dev']]) {
		const a = document.getElementById(id);
		if (a) a.hidden = !show;
	}
	const name = String(user.name || 'Tài khoản').trim();
	const words = name.split(/\s+/);
	document.getElementById('ten-tk').textContent = name;
	document.getElementById('vai-tro').textContent = { dev: 'Dev', admin: 'Admin', staff: 'Nhân sự', teacher: 'Giáo viên' }[user.role] || '';
	const avatar = document.getElementById('avatar');
	avatar.textContent = (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
	avatar.className = 'avatar ' + user.role;
	account.hidden = false;
}).catch(() => {});
// Esc đóng menu tài khoản (giống lms/chung.js)
document.addEventListener('keydown', e => {
	if (e.key !== 'Escape') return;
	for (const d of document.querySelectorAll('details.account[open]')) { d.open = false; d.querySelector('summary')?.focus(); }
});
