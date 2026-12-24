/*
 * Phần khung dùng chung cho mọi trang mô hình (nạp trước lap-rap*.js):
 *   - tải model.json + model.bin (gzip) cùng thư mục với trang
 *   - nút ẩn / hiện bảng hướng dẫn (máy nhớ lựa chọn; ?an-huong-dan để mở sẵn chế độ ẩn)
 *   - nút toàn màn hình (phím F)
 *   - nhãn bước nổi trên mô hình khi ẩn bảng hướng dẫn
 *   - báo lỗi khi tải không được
 * Trang phải mở qua http(s): fetch không chạy với file://.
 */
window.Z1 = (function () {
	const $ = id => document.getElementById(id);

	async function gunzip(buf) {
		const ds = new DecompressionStream('gzip');
		return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer());
	}
	function get(name, kind) {
		// no-cache: luôn hỏi lại máy chủ (trả 304 nếu chưa đổi), để model.json và model.bin không lệch phiên bản nhau
		return fetch(name, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r[kind](); });
	}

	/**
	 * Trả về { MODEL, raw }: MODEL là nội dung model.json, raw là lưới 3D đã giải nén (Uint8Array), geoms[i].off trỏ vào raw.
	 * Thư viện lưới dùng chung (mohinh/luoi.mjs): geoms có h → tải từng lưới ../viewer/luoi/<h>.bin (tên theo nội dung,
	 * trình duyệt giữ lâu — mở bài khác không tải lại chi tiết đã có) rồi ghép lại. Không có h → model.bin như cũ.
	 */
	async function taiMoHinh() {
		const MODEL = await get('model.json', 'json');
		if (!MODEL.geoms || !MODEL.geoms.length || MODEL.geoms[0].h === undefined) {
			return { MODEL, raw: await get('model.bin', 'arrayBuffer').then(gunzip) };
		}
		const goc = new URL('../viewer/luoi/', location.href).href, can = [...new Set(MODEL.geoms.map(g => g.h))];
		const luoi = new Map(await Promise.all(can.map(h => fetch(goc + h + '.bin')
			.then(r => { if (!r.ok) throw new Error('lưới ' + h + ' ' + r.status); return r.arrayBuffer(); })
			.then(gunzip).then(b => [h, b]))));
		let tong = 0;
		MODEL.geoms.forEach(g => { g.off = tong; tong += luoi.get(g.h).length; });
		const raw = new Uint8Array(tong);
		MODEL.geoms.forEach(g => raw.set(luoi.get(g.h), g.off));
		return { MODEL, raw };
	}

	/** Nhãn bước nổi (chỉ hiện khi ẩn bảng hướng dẫn). */
	function nhanBuoc(html) { const l = $('steplabel'); if (l) l.innerHTML = html; }

	/**
	 * Gắn nút ẩn hướng dẫn + toàn màn hình. Gọi một lần khi mô hình đã dựng xong.
	 * onLayout: chạy sau khi khung mô hình đổi cỡ (để căn lại camera).
	 */
	function khung({ onLayout }) {
		const app = $('app'), bPanel = $('bPanel'), bFull = $('bFull');

		// ?anh-bia: chỉ còn mô hình (tach-mo-hinh.mjs dùng để chụp ảnh bìa cho trang danh sách)
		if (/[?&]anh-bia\b/.test(location.search)) {
			app.classList.add('anhbia');
			requestAnimationFrame(onLayout);
			return;
		}

		function setPanel(hide) {
			app.classList.toggle('nopanel', hide);
			bPanel.textContent = hide ? '☰ Hiện hướng dẫn' : '☰ Ẩn hướng dẫn'; bPanel.classList.toggle('on', hide);
			try { localStorage.setItem('z1m-nopanel', hide ? '1' : ''); } catch (e) { }
			requestAnimationFrame(onLayout);
		}
		bPanel.onclick = () => setPanel(!app.classList.contains('nopanel'));
		let hide = /[?&]an-huong-dan\b/.test(location.search);
		try { hide = hide || localStorage.getItem('z1m-nopanel') === '1'; } catch (e) { }
		if (hide) setPanel(true);

		// toàn màn hình (máy tính bảng: che luôn thanh trình duyệt)
		const root = document.documentElement;
		const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
		const fsOk = !!(root.requestFullscreen || root.webkitRequestFullscreen) && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
		function toggle() {
			if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
			else { const p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root); if (p && p.catch) p.catch(() => { }); }
		}
		function update() { const on = !!fsEl(); bFull.textContent = on ? '⤡ Thoát toàn màn hình' : '⛶ Toàn màn hình'; bFull.classList.toggle('on', on); }
		bFull.hidden = !fsOk;
		bFull.onclick = toggle;
		document.addEventListener('fullscreenchange', update); document.addEventListener('webkitfullscreenchange', update);
		addEventListener('keydown', e => { if ((e.key === 'f' || e.key === 'F') && fsOk && !e.ctrlKey && !e.metaKey && !e.altKey) toggle(); });
	}

	function loi(e) {
		const l = $('loading');
		if (l) l.textContent = 'Không tải được mô hình: ' + e.message + (location.protocol === 'file:' ? ' — cần mở qua http(s), không mở thẳng file.' : '');
		console.error(e);
	}

	return { taiMoHinh, nhanBuoc, khung, loi };
})();
