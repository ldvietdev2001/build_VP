/*
 * Bộ dựng hướng dẫn lắp 3D — bản riêng cho Cầu thông minh (có khớp nâng cầu, dây kéo, dây cáp minh hoạ).
 * Mô hình khác dùng lap-rap.js. Cần three.min.js + orbit-controls.js + khung.js nạp trước.
 *   model.json  — bước lắp, chặng, tên chi tiết, khớp nâng, dây kéo, dây cáp minh hoạ, lời giới thiệu (meta)
 *   model.bin   — lưới 3D (gzip): với mỗi hình khối: vị trí float32 × 3, màu uint8 × 3, chỉ số uint32
 */
(async function () {
	const canvas = document.getElementById('c');
	const { MODEL, raw } = await Z1.taiMoHinh();
	const META = MODEL.meta || {};

	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
	renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	const scene = new THREE.Scene(); scene.background = new THREE.Color(0xffffff);
	const camera = new THREE.PerspectiveCamera(32, 1, 1, 5000); camera.up.set(0, 0, 1);
	const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = .12;
	scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c4d6, 1.6));
	const d1 = new THREE.DirectionalLight(0xffffff, 1.6); d1.position.set(200, -300, 400); scene.add(d1);
	const d2 = new THREE.DirectionalLight(0xffffff, .6); d2.position.set(-300, 200, 150); scene.add(d2);
	// mặt đất
	const grid = new THREE.GridHelper(600, 47, 0xd7e3f4, 0xeef3fa); grid.rotation.x = Math.PI / 2; grid.position.set(40, -20, -0.2); scene.add(grid);

	// ---- giải nén lưới ----
	const s2l = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
	const LUT = new Float32Array(256).map((_, i) => s2l(i));
	const geoms = MODEL.geoms.map(g => {
		const o = g.off, pos = new Float32Array(raw.buffer.slice(o, o + g.nv * 12));
		const c8 = new Uint8Array(raw.buffer.slice(o + g.nv * 12, o + g.nv * 12 + g.nv * 3));
		const io = o + g.nv * 12 + g.nc, idx = new Uint32Array(raw.buffer.slice(io, io + g.ni * 4));
		const cl = new Float32Array(g.nv * 3); for (let i = 0; i < cl.length; i++) cl[i] = LUT[c8[i]];
		const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
		geo.computeVertexNormals(); geo.computeBoundingBox();
		return { geo, edges: new THREE.EdgesGeometry(geo, 35) };
	});

	// ---- ảnh chi tiết dựng từ chính lưới 3D (đúng màu CAD) ----
	const THUMB = {};
	(function () {
		const cv = document.createElement('canvas'); cv.width = 240; cv.height = 196;
		const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, alpha: false }); r.outputColorSpace = THREE.SRGBColorSpace;
		const sc = new THREE.Scene(); sc.background = new THREE.Color(0xffffff);
		sc.add(new THREE.HemisphereLight(0xffffff, 0xb8c4d6, 1.7)); const dl = new THREE.DirectionalLight(0xffffff, 1.5); dl.position.set(2, -3, 4); sc.add(dl);
		const cam = new THREE.PerspectiveCamera(28, 240 / 196, .1, 5000); cam.up.set(0, 0, 1);
		const shot = (obj) => {
			sc.add(obj); const b = new THREE.Box3().setFromObject(obj), c = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2;
			const d = R / Math.sin(14 * Math.PI / 180) * 1.05; cam.position.copy(c).add(new THREE.Vector3(1, -1.3, .9).normalize().multiplyScalar(d)); cam.lookAt(c); cam.updateProjectionMatrix();
			r.render(sc, cam); sc.remove(obj); return cv.toDataURL('image/png');
		};
		const seen = new Set();
		MODEL.steps.forEach(ph => ph.items.forEach(it => {
			if (seen.has(it.pn)) return; seen.add(it.pn);
			if (it.box) { const m = new THREE.Mesh(new THREE.BoxGeometry(60, 40, 12), new THREE.MeshStandardMaterial({ color: 0xe9dcc0 })); THUMB[it.pn] = shot(m); return; }
			if (it.rope) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-60, 0, 0], [-30, 10, 4], [0, -6, 0], [30, 8, -3], [60, 0, 2]].map(p => new THREE.Vector3(...p))), 60, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0x24282a })); THUMB[it.pn] = shot(m); return; }
			const g = geoms[it.g]; const grp = new THREE.Group();
			grp.add(new THREE.Mesh(g.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 })));
			grp.add(new THREE.LineSegments(g.edges, new THREE.LineBasicMaterial({ color: 0x3a3f47, transparent: true, opacity: .5 })));
			THUMB[it.pn] = shot(grp);
		}));
		r.dispose();
	})();

	// ---- dựng các bước ----
	const PHASES = MODEL.phases, HINGE = MODEL.hinge || [0, 0], ROPES = MODEL.ropes || [], CABLES = MODEL.cables || {};
	const pivot = new THREE.Group(); pivot.position.set(HINGE[0], 0, HINGE[1]); scene.add(pivot);
	const SUBS = MODEL.steps.map(s => ({ phase: s.phase, title: s.title, hints: s.hints, fly: s.fly, objs: [], ropes: [], cables: [], items: s.items }));
	const N = SUBS.length;
	const EDGE_C = 0x3a3f47;
	function mkGroup(geo, edges, mat) { const grp = new THREE.Group(); grp.add(new THREE.Mesh(geo, mat)); const e = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: EDGE_C, transparent: true, opacity: .55 })); grp.add(e); return [grp, e.material]; }
	SUBS.forEach((S, k) => S.items.forEach(it => {
		if (it.rope) { S.ropes.push(it.side < 0 ? 0 : 1); return; }
		let grp, em, mat;
		if (it.box) {
			const [lo, hi] = it.box; const g = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
			mat = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: .9, transparent: true });
			[grp, em] = mkGroup(g, new THREE.EdgesGeometry(g), mat);
			grp.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
		} else {
			const g = geoms[it.g];
			mat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: .55, metalness: .05, transparent: true, opacity: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
			[grp, em] = mkGroup(g.geo, g.edges, mat);
			const m = it.m, M = new THREE.Matrix4().set(m[0], m[1], m[2], it.o[0], m[3], m[4], m[5], it.o[1], m[6], m[7], m[8], it.o[2], 0, 0, 0, 1);
			if (it.deck) M.premultiply(new THREE.Matrix4().makeTranslation(-HINGE[0], 0, -HINGE[1]));
			M.decompose(grp.position, grp.quaternion, grp.scale);
		}
		grp.userData = { home: grp.position.clone(), pn: it.pn, mat, edge: em, sub: k };
		(it.deck ? pivot : scene).add(grp); S.objs.push(grp);
	}));

	// ---- dây kéo (phần nâng / hạ, nếu mô hình có) ----
	const ropeMat = new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: .8, transparent: true });
	const ropeMeshes = ROPES.map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat.clone()); m.visible = false; scene.add(m); return m; });
	const ropeOwner = []; SUBS.forEach((s, k) => s.ropes.forEach(r => ropeOwner[r] = k));
	const LIFT = META.lift || null;
	let lift = 0, liftTarget = 0; const LIFT_MAX = LIFT ? LIFT.maxDeg : 0;
	function deckPoint(p) {
		const r = lift * Math.PI / 180, dx = p[0] - HINGE[0], dz = p[2] - HINGE[1];
		return new THREE.Vector3(HINGE[0] + dx * Math.cos(r) - dz * Math.sin(r), p[1], HINGE[1] + dx * Math.sin(r) + dz * Math.cos(r));
	}
	function updateRopes() {
		ROPES.forEach((RP, i) => {
			const c = RP.pulley, R = RP.r, b = deckPoint(RP.deck);
			const dx = b.x - c[0], dz = b.z - c[2], d = Math.hypot(dx, dz), base = Math.atan2(dz, dx), al = Math.acos(Math.min(1, R / d));
			const ang = base + al;
			const a = new THREE.Vector3(c[0] + R * Math.cos(ang), c[1], c[2] + R * Math.sin(ang));
			ropeMeshes[i].geometry.dispose(); ropeMeshes[i].geometry = new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 1.0, 8, false);
		});
	}

	// ---- dây cáp minh hoạ (bước có fly = tên cáp) ----
	const cableMeshes = {};
	Object.entries(CABLES).forEach(([key, c]) => {
		const k = SUBS.findIndex(s => s.fly === key); if (k < 0) return;
		const curve = new THREE.CatmullRomCurve3(c.pts.map(p => new THREE.Vector3(...p)));
		const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 1.3, 8, false), new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: .7, transparent: true }));
		m.userData = { sub: k, pn: c.pn }; m.visible = false; scene.add(m); cableMeshes[key] = m; SUBS[k].cables.push(m);
	});
	const TEST = SUBS.findIndex(s => s.fly === 'test');
	const ROPE_DONE = ropeOwner.length ? Math.max(...ropeOwner.filter(x => x !== undefined)) : -1;

	// ---- camera ----
	const box = new THREE.Box3(); SUBS.forEach(s => s.objs.forEach(o => box.expandByObject(o)));
	const C0 = box.getCenter(new THREE.Vector3()); const R = box.getSize(new THREE.Vector3()).length() / 2;
	const VIEWDIR = new THREE.Vector3(1, -1.25, .85).normalize();
	let camAnim = null;
	function fitDist(r = R) { const fov = camera.fov * Math.PI / 180; const asp = Math.min(camera.aspect, 1.6); return r / Math.sin(Math.min(fov, fov * asp) / 2) * 0.92; }
	function goView(target, dist, instant = false) {
		const to = { t: target.clone(), p: target.clone().add(VIEWDIR.clone().multiplyScalar(dist)) };
		if (instant) { controls.target.copy(to.t); camera.position.copy(to.p); return; }
		camAnim = { t0: performance.now(), dur: 650, ft: controls.target.clone(), fp: camera.position.clone(), tt: to.t, tp: to.p };
	}
	function stepView() {
		if (cur < 0 || cur === TEST) { goView(C0, fitDist()); return; }
		const S = SUBS[cur]; const b = new THREE.Box3();
		S.objs.forEach(o => { const p = o.position.clone(); o.position.copy(o.userData.home); b.expandByObject(o); o.position.copy(p); });
		S.cables.forEach(m => b.expandByObject(m));
		S.ropes.forEach(r => { b.expandByPoint(new THREE.Vector3(...ROPES[r].pulley)).expandByPoint(new THREE.Vector3(...ROPES[r].deck)); });
		if (b.isEmpty()) { goView(C0, fitDist()); return; }
		const c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
		const d = Math.min(fitDist(), Math.max(fitDist() * .42, fitDist(r) * 2.6));
		const w = 1 - d / fitDist();                       // càng gần càng lệch tâm về chi tiết
		goView(C0.clone().lerp(c, Math.min(1, .45 + w)), d);
	}

	// ---- trạng thái & giao diện ----
	let cur = -1, fade = false, flyStart = 0, flashPn = null;
	const $ = id => document.getElementById(id);
	const panel = $('panel');
	const ease = t => 1 - Math.pow(1 - t, 3);
	function esc(s) { return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
	function count(pns) { const m = new Map(); pns.forEach(pn => m.set(pn, (m.get(pn) || 0) + 1)); return [...m]; }
	function partsHTML(pns) { return count(pns).map(([pn, q]) => `<div class="pt" data-pn="${pn}"><img src="${THUMB[pn]}" alt=""><span class="q">×${q}</span><span class="n">${esc(MODEL.names[pn] || pn)}</span></div>`).join(''); }
	function subParts(S) { return [...S.objs.map(o => o.userData.pn), ...S.ropes.map(() => META.ropePn)]; }
	function renderPanel() {
		if (cur < 0) {
			const all = SUBS.flatMap(subParts);
			panel.innerHTML = `<div class="stepno">TỔNG QUAN</div><div class="steptitle">${esc(META.overviewTitle || document.title)}</div>
    <div class="intro">${META.introHtml || ''}
    <p><b>${N} bước</b> chia thành ${PHASES.length} chặng. Bấm <b>BẮT ĐẦU LẮP ▶</b> (hoặc phím →).${LIFT && LIFT.hintHtml ? ' ' + LIFT.hintHtml : ''}</p></div>
    <div class="need"><h4>TOÀN BỘ CHI TIẾT</h4>${partsHTML(all)}</div>
    ${META.noteHtml ? `<div class="warnbox">${META.noteHtml}</div>` : ''}`;
		} else {
			const S = SUBS[cur]; const ps = subParts(S);
			const isWire = typeof S.fly === 'string';
			panel.innerHTML = `<div class="phase">CHẶNG ${S.phase + 1} · ${esc(PHASES[S.phase])}</div>
    <div class="stepno">BƯỚC ${cur + 1} <small>/ ${N}</small></div><div class="steptitle">${esc(S.title)}</div>
    ${ps.length ? `<div class="need"><h4>CHI TIẾT CẦN</h4>${partsHTML(ps)}</div>` : ''}
    ${isWire && S.fly !== 'test' && CABLES[S.fly] ? `<div class="need"><h4>THIẾT BỊ</h4>${partsHTML([CABLES[S.fly].pn])}</div>` : ''}
    <ul class="tips">${S.hints.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    ${isWire && S.fly !== 'test' ? '<p class="note">Đường dây trên hình chỉ là minh hoạ.</p>' : ''}
    ${ps.length ? '<p class="note">Rê chuột / chạm vào chi tiết trong danh sách để thấy nó nhấp nháy trên mô hình.</p>' : ''}`;
		}
		panel.querySelectorAll('.pt').forEach(el => {
			el.addEventListener('mouseenter', () => flashPn = el.dataset.pn);
			el.addEventListener('mouseleave', () => flashPn = null);
			el.addEventListener('click', () => { flashPn = el.dataset.pn; setTimeout(() => flashPn = null, 1400); });
		});
		panel.scrollTop = 0;
	}
	function shown(k) { return cur < 0 || k <= cur; }
	function setStep(i) {
		cur = Math.max(-1, Math.min(N - 1, i));
		SUBS.forEach((s, k) => s.objs.forEach(o => {
			const u = o.userData; o.visible = shown(k); u.isNew = k === cur; u.old = cur >= 0 && k < cur;
			u.mat.emissive.setRGB(0, 0, 0);
			u.edge.color.set(u.isNew ? 0xFF8232 : 0x3a3f47);
			o.position.copy(u.home);
		}));
		ropeMeshes.forEach((m, r) => { m.visible = shown(ropeOwner[r]); });
		Object.values(cableMeshes).forEach(m => { m.visible = shown(m.userData.sub); m.material.color.set(m.userData.sub === cur ? 0xFF8232 : 0x2b2f36); });
		if (LIFT) {
			const canLift = cur < 0 || cur >= ROPE_DONE;
			$('bLift').disabled = !canLift;
			if (!canLift) { liftTarget = 0; lift = 0; pivot.rotation.y = 0; updateRopes(); }
		}
		applyFade(); updateLiftBtn(); stepView();
		flyStart = performance.now();
		renderPanel(); renderNav();
		Z1.nhanBuoc(cur < 0 ? '<b>TỔNG QUAN</b>' : `<b>BƯỚC ${cur + 1}</b>/${N} · ${esc(SUBS[cur].title)}`);
		$('bPrev').disabled = cur < 0;
		$('bNext').textContent = cur < 0 ? 'BẮT ĐẦU LẮP ▶' : (cur === N - 1 ? 'XONG ✓' : 'TIẾP ▶');
		try { history.replaceState(null, '', cur < 0 ? location.pathname + location.search : '#buoc-' + (cur + 1)); } catch (e) { }
	}
	function applyFade() {
		SUBS.forEach(s => s.objs.forEach(o => {
			const u = o.userData; const f = fade && u.old;
			u.mat.opacity = f ? .3 : 1; u.mat.depthWrite = !f; u.edge.opacity = f ? .18 : (u.isNew ? 1 : .55);
		}));
		ropeMeshes.forEach((m, r) => { const f = fade && ropeOwner[r] < cur; m.material.opacity = f ? .3 : 1; });
		Object.values(cableMeshes).forEach(m => { const f = fade && m.userData.sub < cur; m.material.opacity = f ? .3 : 1; });
		$('bFade').classList.toggle('on', fade);
	}
	function updateLiftBtn() {
		const b = $('bLift');
		if (!LIFT) { b.hidden = true; return; }
		b.textContent = liftTarget > 0 ? LIFT.down : LIFT.up; b.classList.toggle('on', liftTarget > 0);
	}
	function renderNav() {
		const d = $('dots'); d.innerHTML = '';
		const ov = document.createElement('button'); ov.className = 'chip' + (cur < 0 ? ' cur' : ''); ov.textContent = '★'; ov.title = 'Tổng quan'; ov.onclick = () => setStep(-1); d.appendChild(ov);
		PHASES.forEach((p, pi) => {
			const ks = SUBS.map((s, k) => s.phase === pi ? k : -1).filter(k => k >= 0);
			const b = document.createElement('button'); const curPh = cur >= 0 && SUBS[cur].phase === pi;
			b.className = 'chip' + (curPh ? ' cur' : (cur > Math.max(...ks) ? ' done' : ''));
			b.textContent = (pi + 1) + '. ' + p; b.title = ks.length + ' bước';
			b.onclick = () => setStep(ks[0]); d.appendChild(b);
		});
		$('prog').style.width = ((cur + 1) / N * 100) + '%';
		const cn = d.querySelector('.cur'); if (cn) cn.scrollIntoView({ block: 'nearest', inline: 'center' });
	}

	$('bPrev').onclick = () => { if (cur > -1) setStep(cur - 1); };
	$('bNext').onclick = () => { if (cur < N - 1) setStep(cur + 1); else setStep(-1); };
	$('bReplay').onclick = () => { flyStart = performance.now(); };
	$('bFade').onclick = () => { fade = !fade; applyFade(); };
	$('bLift').onclick = () => { liftTarget = liftTarget > 0 ? 0 : LIFT_MAX; updateLiftBtn(); };
	$('bView').onclick = () => stepView();
	addEventListener('keydown', e => {
		if (e.key === 'ArrowRight') $('bNext').click();
		if (e.key === 'ArrowLeft') $('bPrev').click();
	});

	function resize() { const r = canvas.parentElement.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
	new ResizeObserver(resize).observe(canvas.parentElement); resize();
	goView(C0, fitDist(), true);
	updateRopes();
	const h = /^#buoc-(\d+)$/.exec(location.hash || ''); setStep(h ? (+h[1] - 1) : -1);
	Z1.khung({ onLayout: () => { resize(); stepView(); } });   // khung đổi cỡ → căn lại góc nhìn
	$('loading').remove();

	function tick(now) {
		if (cur >= 0) {
			const S = SUBS[cur]; const fly = Array.isArray(S.fly) ? new THREE.Vector3(...S.fly) : null;
			const e = ease(Math.min(1, Math.max(0, (now - flyStart) / 800)));
			S.objs.forEach(o => {
				const u = o.userData;
				if (fly) { o.position.copy(u.home).addScaledVector(fly, 1 - e); } u.mat.opacity = Math.min(1, .12 + e);
			});
			S.ropes.forEach(r => ropeMeshes[r].material.opacity = Math.min(1, .1 + e));
			S.cables.forEach(m => m.material.opacity = Math.min(1, .1 + e));
			if (typeof S.fly === 'string' && CABLES[S.fly]) { const pn = CABLES[S.fly].pn; if (!flashPn && now - flyStart < 2600) pulse(pn, now); }
		}
		SUBS.forEach(s => s.objs.forEach(o => { const u = o.userData; if (!(u.pulsing)) u.mat.emissive.setRGB(0, 0, 0); u.pulsing = false; }));
		if (flashPn) pulse(flashPn, now);
		if (Math.abs(lift - liftTarget) > .05) { lift += (liftTarget - lift) * .06; pivot.rotation.y = -lift * Math.PI / 180; updateRopes(); }
		if (camAnim) {
			const t = Math.min(1, (now - camAnim.t0) / camAnim.dur), e = ease(t);
			controls.target.lerpVectors(camAnim.ft, camAnim.tt, e); camera.position.lerpVectors(camAnim.fp, camAnim.tp, e); if (t >= 1) camAnim = null;
		}
		controls.update(); renderer.render(scene, camera); requestAnimationFrame(tick);
	}
	function pulse(pn, now) {
		const ph = (Math.sin(now / 120) + 1) / 2;
		SUBS.forEach(s => s.objs.forEach(o => { const u = o.userData; if (u.pn === pn && o.visible) { u.mat.emissive.setRGB(ph, .45 * ph, .1 * ph); u.pulsing = true; } }));
	}
	requestAnimationFrame(tick);
})().catch(Z1.loi);
