// Trình xem hướng dẫn lắp dạng bản vẽ: ban-ve.json + trang.bin (ảnh webp các trang nối liền) cùng thư mục.
// Trang 0 là bìa, trang i là bước i. Tải trang.bin dần dần — trang nào về tới là xem được ngay.
(async () => {
	const $ = id => document.getElementById(id);
	const main = $('khung'), img = $('trang'), so = $('so'), nhan = $('nhan'), keo = $('keo'), loading = $('loading');
	const bPrev = $('bPrev'), bNext = $('bNext');
	let J, buf = null, nhan_ = 0, cur = 0;
	const urls = [];

	try { J = await (await fetch('ban-ve.json', { cache: 'no-cache' })).json(); }
	catch (e) { loading.textContent = 'Không tải được hướng dẫn (ban-ve.json).'; return; }
	const N = J.trang.length, tong = J.trang.reduce((a, t) => Math.max(a, t[0] + t[1]), 0);
	keo.max = N - 1;

	// ---- tải trang.bin theo dòng ----
	(async () => {
		try {
			const r = await fetch('trang.bin');
			if (!r.ok) throw 0;
			buf = new Uint8Array(tong);
			if (r.body && r.body.getReader) {
				const rd = r.body.getReader();
				for (; ;) {
					const { done, value } = await rd.read();
					if (done) break;
					buf.set(value, nhan_); nhan_ += value.length;
					if (!urls[cur] && coTrang(cur)) hien(cur);
					else if (!urls[cur]) loading.children[1].textContent = Math.round(100 * nhan_ / tong) + '%';
				}
			} else { buf = new Uint8Array(await r.arrayBuffer()); nhan_ = buf.length; }
			nhan_ = tong;
			if (!urls[cur]) hien(cur);
		} catch (e) { loading.children[0].textContent = 'Không tải được ảnh hướng dẫn (trang.bin).'; }
	})();
	const coTrang = i => buf && J.trang[i][0] + J.trang[i][1] <= nhan_;
	function url(i) {
		if (!urls[i]) { const [o, l] = J.trang[i]; urls[i] = URL.createObjectURL(new Blob([buf.subarray(o, o + l)], { type: 'image/webp' })); }
		return urls[i];
	}

	// ---- phóng to / dời ----
	let s = 1, tx = 0, ty = 0, fit = 1;
	const ap = () => { img.style.transform = `translate(${tx}px,${ty}px) scale(${fit * s})`; };
	function vua() {
		const [, , w, h] = J.trang[cur], W = main.clientWidth, H = main.clientHeight;
		fit = Math.min((W - 16) / w, (H - 16) / h);
		img.style.width = w + 'px'; img.style.height = h + 'px';
		s = 1; tx = -w * fit / 2; ty = -h * fit / 2; ap();
	}
	function zoom(k, cx, cy) {   // cx, cy: toạ độ so với tâm khung
		const ns = Math.min(6, Math.max(1, s * k)); k = ns / s; s = ns;
		tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k;
		if (s === 1) { const [, , w, h] = J.trang[cur]; tx = -w * fit / 2; ty = -h * fit / 2; }
		ap();
	}
	const tam = e => { const r = main.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
	main.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, ...tam(e)); }, { passive: false });
	main.addEventListener('dblclick', e => !e.target.closest('.floatbtns') && zoom(s > 1 ? 1 / s : 2.2, ...tam(e)));
	const ptr = new Map(); let d0 = 0, keoX = null, cham = 0;
	main.addEventListener('pointerdown', e => {
		if (e.target.closest('.floatbtns')) return;
		main.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
		if (ptr.size === 1) { keoX = [e.clientX, e.clientY, tx, ty]; }
		if (ptr.size === 2) { const [a, b] = [...ptr.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); }
	});
	main.addEventListener('pointermove', e => {
		if (!ptr.has(e.pointerId)) return;
		ptr.set(e.pointerId, [e.clientX, e.clientY]);
		if (ptr.size === 2) {
			const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
			if (d0) zoom(d / d0, ...tam({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 })); d0 = d; keoX = null;
		} else if (keoX && s > 1) { tx = keoX[2] + e.clientX - keoX[0]; ty = keoX[3] + e.clientY - keoX[1]; ap(); }
	});
	const tha = e => {
		if (ptr.size === 1 && keoX && s === 1) {   // vuốt ngang để chuyển bước
			const dx = e.clientX - keoX[0], dy = e.clientY - keoX[1];
			if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) di(cur + (dx < 0 ? 1 : -1));
			else if (e.pointerType === 'touch' && Math.abs(dx) < 8 && Math.abs(dy) < 8) {   // chạm đúp
				const t = Date.now(); if (t - cham < 320) zoom(2.2, ...tam(e)); cham = t;
			}
		}
		ptr.delete(e.pointerId); if (ptr.size < 2) d0 = 0; keoX = null;
	};
	main.addEventListener('pointerup', tha); main.addEventListener('pointercancel', tha);
	addEventListener('resize', vua);

	// ---- chuyển trang ----
	function hien(i) {
		if (!coTrang(i)) { loading.hidden = false; return; }
		loading.hidden = true; img.src = url(i); vua();
		for (const k of [i + 1, i + 2, i - 1]) if (k >= 0 && k < N && coTrang(k)) url(k);
	}
	function di(i) {
		i = Math.max(0, Math.min(N - 1, i)); cur = i;
		so.innerHTML = i ? `${i}<small> / ${N - 1}</small>` : '';
		nhan.innerHTML = i ? `<b>Bước ${i}</b> / ${N - 1}` : `<b>Bìa</b> · ${N - 1} bước — bấm TIẾP để bắt đầu`;
		keo.value = i;
		bPrev.disabled = i === 0; bNext.disabled = i === N - 1;
		bNext.textContent = i === N - 1 ? 'XONG ✓' : 'TIẾP ▶';
		history.replaceState(null, '', i ? '#buoc-' + i : location.pathname + location.search);
		hien(i);
	}
	bPrev.onclick = () => di(cur - 1); bNext.onclick = () => di(cur + 1);
	keo.oninput = () => di(+keo.value);
	addEventListener('keydown', e => {
		if (e.target === keo) return;
		if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); di(cur + 1); }
		else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); di(cur - 1); }
		else if (e.key === 'Home') di(0); else if (e.key === 'End') di(N - 1);
		else if (e.key === 'f' || e.key === 'F') $('bFull').click();
	});
	$('bFull').onclick = () => {
		const el = document.documentElement;
		if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
	};
	$('bVua').onclick = vua;
	const m = /#buoc-(\d+)/.exec(location.hash);
	di(m ? +m[1] : 0);
})();
