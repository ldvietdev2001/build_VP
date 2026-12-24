// Robot đưa thư — ROB 1.1 Buổi 9 (Checkpoint sáng tạo 2). Ba vòng:
//  1. Đấu trường khối lệnh: khối nào hỏi CÓ VẬT, khối nào hỏi MÀU, drive forward / until object, LED Bumper, if … else — 6 sao
//  2. Lập trình robot đưa thư: chọn khối cho 4 ô trống rồi chạy 2 lượt — trạm đổi chỗ, đổi màu (đếm cứng mm sẽ trượt) — 3 sao
//  3. Bác sĩ sửa lỗi: tình huống hỏng → lỗi Cơ khí, Cảm biến hay Chương trình — 4 sao
(() => {
  const { $, esc, shuffle, sleep, stage, round, score, quiz, finish } = BCD;
  const MAX = 13;
  let points = 0;
  const add = () => score(++points, MAX);

  const k = (cls, html) => `<span class="k ${cls}">${html}</span>`;
  const hex = html => `<span class="k sense hexagon">${html}</span>`;
  const o = s => `<span class="o">${s}</span>`;
  const blk = (html, ok, why) => ({ html, ok, why });
  const txt = (html, ok, why) => ({ html, ok, why, text: true });

  // ---------- vòng 1 ----------
  const Q1 = [
    { prompt: 'Robot cần <b>tự dừng khi tới gần trạm thư</b>. Hỏi Mắt bằng khối nào?', explain: '<b>eye found an object?</b> hỏi phía trước CÓ VẬT hay không — dùng để dừng.',
      options: [blk(hex('eye found an object?'), true), blk(hex(`eye detects ${o('red')} ?`), false, 'khối này hỏi MÀU, không hỏi có vật.'), blk(hex('bumper pressed?'), false, 'khối này hỏi nút LED Bumper có bị nhấn không.')] },
    { prompt: 'Muốn biết <b>trạm thư màu đỏ hay xanh</b>, hỏi khối nào?', explain: '<b>eye detects red?</b> hỏi MÀU — dùng để phân loại trạm.',
      options: [blk(hex(`eye detects ${o('red')} ?`), true), blk(hex('eye found an object?'), false, 'khối này chỉ hỏi có vật, trạm màu gì cũng trả lời "có".'), blk(hex('bumper pressed?'), false, 'khối này hỏi nút LED Bumper.')] },
    { prompt: 'Khối nào làm robot <b>chạy mãi, không tự dừng</b>?', explain: '<b>drive forward</b> chạy mãi; <b>until object</b> tự dừng khi Mắt thấy vật; <b>for 200 mm</b> dừng sau đúng 200 mm.',
      options: [blk(k('motion', `drive ${o('forward')}`), true), blk(k('motion', `drive ${o('forward')} until ${o('object')}`), false, 'khối này tự dừng khi Mắt thấy vật.'), blk(k('motion', `drive ${o('forward')} for ${o('200')} mm`), false, 'khối này dừng sau 200 mm.')] },
    { prompt: '<b>LED Bumper</b> làm được những gì?', explain: 'LED Bumper vừa là <b>đèn</b> (đỏ / xanh lá / tắt), vừa là <b>nút bấm</b> — VEXcode GO hỏi nút bằng <b>wait until</b> hoặc <b>if</b>.', wide: true,
      options: [txt('Vừa là <b>đèn</b> (đỏ / xanh lá / tắt), vừa là <b>nút bấm</b>', true), txt('Chỉ là đèn', false, 'LED Bumper còn bấm được như một nút.'), txt('Chỉ là nút bấm', false, 'LED Bumper còn sáng đèn đỏ / xanh lá.')] },
    { prompt: 'Muốn robot <b>đợi em nhấn nút</b> rồi mới chạy, dùng khối nào?', explain: '<b>wait until &lt;bumper pressed?&gt;</b> đứng chờ tới khi nút được nhấn.',
      options: [blk(k('control', `wait until ${hex('bumper pressed?')}`), true), blk(k('control', `wait ${o('1')} seconds`), false, 'khối này chỉ chờ 1 giây rồi chạy luôn.'), blk(k('look', `set bumper to ${o('green')}`), false, 'khối này chỉ bật đèn xanh.')] },
    { prompt: 'Trạm đỏ đi một đường, trạm xanh đi đường khác. Dùng khối nào?', explain: '<b>if … else</b>: điều kiện đúng làm nhánh trên, sai làm nhánh dưới.',
      options: [blk(k('control', `if ${hex('…')} then … else …`), true), blk(k('control', `repeat ${o('10')}`), false, 'repeat lặp lại cùng việc, không chọn đường.'), blk(k('control', 'forever'), false, 'forever lặp mãi, không chọn đường.')] },
  ];

  // ---------- vòng 2: sa bàn ----------
  const PX = 0.5;                  // 1 px = 2 mm
  const X0 = 150, Y0 = 400, HALF = 26, FRONT0 = Y0 - HALF, SEE = 20, FOR_MM = 500;
  const COLOR = { do: '#E5484D', xanh: '#2BB673', tat: '#9AA4B2' };
  const NAME = { do: 'đỏ', xanh: 'xanh lá', tat: 'tắt' };
  const mapSvg = () => `<svg viewBox="0 0 300 440" aria-label="Sa bàn robot đưa thư">
    <rect width="300" height="440" fill="#EAF6E4"/>
    <rect x="110" width="80" height="440" fill="#D7DCE3"/><path d="M150 0V440" stroke="#fff" stroke-width="3" stroke-dasharray="14 12"/>
    <g id="ben" opacity="0"><rect id="ben-trai" x="6" width="92" height="76" rx="10" fill="#C8EED8" stroke="#2BB673" stroke-width="3"/>
      <text id="ben-trai-t" x="52" font-size="12" font-weight="800" text-anchor="middle" fill="#13834A" font-family="sans-serif">BẾN XANH</text>
      <rect id="ben-phai" x="202" width="92" height="76" rx="10" fill="#FAD4D1" stroke="#E5484D" stroke-width="3"/>
      <text id="ben-phai-t" x="248" font-size="12" font-weight="800" text-anchor="middle" fill="#B42318" font-family="sans-serif">BẾN ĐỎ</text></g>
    <g id="tram"><rect id="tram-than" x="124" y="60" width="52" height="30" rx="6" fill="#E5484D"/>
      <rect id="tram-thu" x="138" y="67" width="24" height="16" rx="2" fill="#fff"/><path id="tram-v" d="M138 67l12 9 12-9" stroke="#9AA4B2" stroke-width="2" fill="none"/></g>
    <rect x="118" y="404" width="64" height="30" rx="6" fill="none" stroke="#9AA4B2" stroke-width="2" stroke-dasharray="5 4"/>
    <text x="150" y="424" font-size="10" font-weight="700" text-anchor="middle" fill="#6B7486" font-family="sans-serif">XUẤT PHÁT</text>
    <g id="xe" transform="translate(${X0} ${Y0})">
      <path id="tia" d="M-14 -26L-30 -64H30L14 -26Z" fill="#4CBFE6" opacity="0"/>
      <rect x="-27" y="-20" width="8" height="16" rx="2" fill="#1B2230"/><rect x="19" y="-20" width="8" height="16" rx="2" fill="#1B2230"/>
      <rect x="-27" y="6" width="8" height="16" rx="2" fill="#1B2230"/><rect x="19" y="6" width="8" height="16" rx="2" fill="#1B2230"/>
      <rect x="-20" y="-26" width="40" height="52" rx="8" fill="#3B4252"/>
      <rect x="-9" y="-30" width="18" height="8" rx="3" fill="#4CBFE6"/>
      <circle id="led" cx="0" cy="6" r="8" fill="${COLOR.tat}" stroke="#fff" stroke-width="2.5"/>
      <rect x="-12" y="-14" width="24" height="8" rx="2" fill="#FFC61A"/>
    </g>
    <text id="ram" class="ram" x="150" text-anchor="middle" opacity="0">RẦM!</text>
  </svg>`;
  const SLOT = {
    A: { label: 'cách chạy tới trạm', opts: [['mai', 'drive forward'], ['mm', `drive forward for ${FOR_MM} mm`], ['vat', 'drive forward until object']], ok: 'vat' },
    B: { label: 'điều kiện của if', opts: [['vat', 'eye found an object?'], ['do', 'eye detects red?'], ['nut', 'bumper pressed?']], ok: 'do' },
    C: { label: 'đèn nhánh if', opts: [['do', 'red'], ['xanh', 'green'], ['tat', 'off']], ok: 'do' },
    D: { label: 'đèn nhánh else', opts: [['do', 'red'], ['xanh', 'green'], ['tat', 'off']], ok: 'xanh' },
  };
  const select = id => `<select id="s${id}" class="trong" aria-label="Chọn ${SLOT[id].label}"><option value="">— chọn —</option>${SLOT[id].opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select>`;

  function lab(title) {
    return new Promise(resolve => {
      let runs = 0, running = false;
      stage().innerHTML = `<div class="stage"><p class="q-count">${title}</p>
        <p class="prompt">Robot chạy tới trạm thư, <b>tự dừng</b>, nhìn <b>màu trạm</b>, bật đèn đúng màu rồi rẽ vào bến cùng màu: <b>trạm đỏ → bến đỏ bên phải</b>, <b>trạm xanh → bến xanh bên trái</b>.</p>
        <p class="lead">Chọn khối cho 4 ô trống. Mỗi lần START robot chạy <b>2 lượt</b> — trạm đổi chỗ và đổi màu, nên phải thật sự dùng cảm biến.</p>
        <div class="lab"><div class="map">${mapSvg()}<span class="luot" id="luot">Sa bàn</span></div>
          <div><div class="ct">
            ${k('event', 'when started')}
            ${k('motion', `set drive velocity to ${o('40')} %`)}
            ${k('look', `set bumper to ${o('off')}`)}
            ${k('motion', select('A'))}
            ${k('control', `if <span class="sense-o">${select('B')}</span> then`)}
            <div class="nhanh">${k('look', `set bumper to ${select('C')}`)}${k('motion', `turn ${o('right')} for ${o('90')} degrees`)}${k('motion', `drive ${o('forward')} for ${o('200')} mm`)}</div>
            ${k('control', 'else')}
            <div class="nhanh">${k('look', `set bumper to ${select('D')}`)}${k('motion', `turn ${o('left')} for ${o('90')} degrees`)}${k('motion', `drive ${o('forward')} for ${o('200')} mm`)}</div>
            <span class="k control cuoi"></span>
          </div></div></div>
        <div id="fb"></div>
        <div class="bar"><button class="btn ghost" id="goiy" hidden>💡 Gợi ý</button><span class="grow"></span>
          <button class="btn primary" id="chay">▶ START</button><button class="btn primary" id="tiep" hidden>Sang vòng 3 →</button></div></div>`;
      const sel = id => $('#s' + id);
      for (const id of Object.keys(SLOT)) sel(id).addEventListener('change', () => sel(id).classList.toggle('trong', !sel(id).value));
      const xe = $('#xe'), tram = $('#tram'), led = $('#led'), tia = $('#tia');
      const pos = { x: X0, y: Y0, a: 0 };
      const put = () => xe.setAttribute('transform', `translate(${pos.x} ${pos.y}) rotate(${pos.a})`);
      const tween = (ms, f) => new Promise(done => {
        const t0 = performance.now();
        const step = t => { const p = Math.min(1, (t - t0) / ms); f(p); if (p < 1) requestAnimationFrame(step); else done(); };
        requestAnimationFrame(step);
      });
      const driveY = (to, eye) => { const from = pos.y; tia.setAttribute('opacity', eye ? .35 : 0); return tween(Math.abs(to - from) * 6, p => { pos.y = from + (to - from) * p; put(); }).then(() => tia.setAttribute('opacity', 0)); };
      const turn = deg => { const from = pos.a; return tween(500, p => { pos.a = from + deg * p; put(); }); };
      const side = dx => { const from = pos.x; return tween(Math.abs(dx) * 6, p => { pos.x = from + dx * p; put(); }); };
      function setup(t) {
        pos.x = X0; pos.y = Y0; pos.a = 0; put();
        led.setAttribute('fill', COLOR.tat);
        tram.classList.remove('do-tram');
        $('#ram').setAttribute('opacity', 0);
        const y = t.yS - 30;   // trạm: đáy tại yS
        $('#tram-than').setAttribute('y', y); $('#tram-than').setAttribute('fill', COLOR[t.color]);
        $('#tram-thu').setAttribute('y', y + 7); $('#tram-v').setAttribute('d', `M138 ${y + 7}l12 9 12-9`);
        const cy = t.yS + SEE + HALF - 38;   // bến ngang chỗ robot dừng đúng
        for (const s of ['trai', 'phai']) { $('#ben-' + s).setAttribute('y', cy); $('#ben-' + s + '-t').setAttribute('y', cy + 42); }
        $('#ben').setAttribute('opacity', 1);
      }
      async function crash(t) {
        tram.classList.add('do-tram');
        const r = $('#ram'); r.setAttribute('y', t.yS - 40); r.setAttribute('opacity', 1);
        await sleep(900);
      }
      async function trial(t, n) {
        setup(t);
        $('#luot').textContent = `Lượt ${n}: trạm ${NAME[t.color]}`;
        await sleep(500);
        const A = sel('A').value, B = sel('B').value;
        const reasons = [];
        let near = true;
        if (A === 'mai') { await driveY(t.yS + HALF, false); await crash(t); return { ok: false, reasons: ['<b>drive forward</b> chạy mãi, không tự dừng — robot đâm đổ trạm thư.'] }; }
        if (A === 'mm') {
          const front = FRONT0 - FOR_MM * PX;
          if (front <= t.yS) { await driveY(t.yS + HALF, false); await crash(t); return { ok: false, reasons: [`đếm cứng ${FOR_MM} mm — trạm lượt này <b>gần hơn</b> nên robot đâm vào trạm.`] }; }
          await driveY(front + HALF, false);
          near = front - t.yS <= SEE + 1;
          if (!near) reasons.push(`đếm cứng ${FOR_MM} mm — trạm lượt này <b>xa hơn</b>, robot dừng giữa đường, Mắt không thấy trạm.`);
        }
        if (A === 'vat') await driveY(t.yS + SEE + HALF, true);
        const cond = B === 'vat' ? near : B === 'do' ? near && t.color === 'do' : false;
        const color = cond ? sel('C').value : sel('D').value;
        await sleep(250);
        led.setAttribute('fill', COLOR[color]);
        await sleep(450);
        await turn(cond ? 90 : -90);
        await side(cond ? 100 : -100);
        const want = t.color === 'do' ? 'phai' : 'trai', went = cond ? 'phai' : 'trai';
        if (went !== want) reasons.push(`robot rẽ vào <b>bến ${went === 'phai' ? 'đỏ (bên phải)' : 'xanh (bên trái)'}</b> — trạm ${NAME[t.color]} phải về bến ${want === 'phai' ? 'đỏ bên phải' : 'xanh bên trái'}.`);
        if (color !== t.color) reasons.push(`đèn LED Bumper <b>${NAME[color]}</b> — trạm ${NAME[t.color]} cần đèn ${NAME[t.color]}.`);
        await sleep(500);
        return { ok: !reasons.length, reasons };
      }
      $('#goiy').addEventListener('click', () => {
        $('#fb').innerHTML = `<p class="feedback goi-y">💡 Dừng nhờ <b>Mắt thấy vật</b> (until object), không đếm mm. Trong if hỏi <b>MÀU</b> (eye detects red?) chứ không hỏi có vật.
          Trạm đỏ đi nhánh if → đèn đỏ, rẽ phải; còn lại đi nhánh else → đèn xanh, rẽ trái.</p>`;
      });
      $('#chay').addEventListener('click', async () => {
        if (running) return;
        const empty = Object.keys(SLOT).filter(id => !sel(id).value);
        if (empty.length) { $('#fb').innerHTML = `<p class="feedback sai">Còn ${empty.length} ô chưa chọn khối (ô viền đỏ).</p>`; return; }
        running = true; runs++;
        $('#chay').disabled = true;
        document.querySelectorAll('.ct select').forEach(s => { s.disabled = true; });
        $('#fb').innerHTML = '';
        // một trạm gần, một trạm xa; một đỏ, một xanh — đổi ngẫu nhiên mỗi lần chạy
        const near = 150 + Math.round(Math.random() * 30), far = 44 + Math.round(Math.random() * 30);
        const colors = shuffle(['do', 'xanh']);
        const trials = shuffle([near, far]).map((yS, i) => ({ yS, color: colors[i] }));
        const out = [];
        for (const [i, t] of trials.entries()) out.push(await trial(t, i + 1));
        document.querySelectorAll('.ct select').forEach(s => { s.disabled = false; });
        $('#chay').disabled = false;
        running = false;
        const ok = out.every(r => r.ok);
        const extra = sel('B').value === 'vat' ? '<p class="feedback goi-y"><b>eye found an object?</b> chỉ hỏi CÓ VẬT. Trạm xanh cũng là "vật" nên robot luôn đi nhánh if. Muốn phân biệt màu, hỏi <b>eye detects red?</b></p>'
          : sel('B').value === 'nut' ? '<p class="feedback goi-y">Không ai nhấn LED Bumper nên <b>bumper pressed?</b> luôn sai — robot luôn đi nhánh else.</p>' : '';
        const list = `<ul class="luot-kq">${out.map((r, i) => `<li class="${r.ok ? 'dung' : 'sai'}"><b>Lượt ${i + 1} (trạm ${NAME[trials[i].color]}):</b> ${r.ok ? '✓ dừng đúng chỗ, đèn đúng màu, vào đúng bến.' : r.reasons.join(' ')}</li>`).join('')}</ul>`;
        if (!ok) {
          $('#fb').innerHTML = `<p class="feedback sai">Lần chạy ${runs}: robot chưa đưa thư đúng cả 2 lượt.</p>${list}${extra}`;
          if (runs >= 2) $('#goiy').hidden = false;
          return;
        }
        const got = runs === 1 ? 3 : runs <= 3 ? 2 : 1;
        for (let n = 0; n < got; n++) add();
        $('#fb').innerHTML = `<p class="feedback dung">🎉 Robot tự dừng, nhìn đúng màu và vào đúng bến cả 2 lượt — sau ${runs} lần chạy! +${got} ★. Đây chính là chu trình <b>Move → Detect → React</b>.</p>${list}`;
        $('#chay').hidden = true; $('#goiy').hidden = true;
        document.querySelectorAll('.ct select').forEach(s => { s.disabled = true; });
        $('#tiep').hidden = false;
        $('#tiep').focus();
        $('#tiep').addEventListener('click', () => resolve(got));
      });
    });
  }

  // ---------- vòng 3: bác sĩ sửa lỗi ----------
  const LOAI = [['co-khi', '🔧', 'Cơ khí', 'lắp ráp: chốt, trục, bánh, khung'], ['cam-bien', '👁️', 'Cảm biến', 'Mắt, LED Bumper: vị trí, ánh sáng'], ['chuong-trinh', '💻', 'Chương trình', 'khối lệnh, thứ tự, điều kiện']];
  const CASES = [
    { dung: 'co-khi', prompt: 'Xe chạy <b>lệch hẳn sang một bên</b>, bánh xe bên trái lắc lư.', explain: 'Bánh lỏng chốt / trục là lỗi lắp ráp. Kiểm tra chốt và trục của bánh xe.' },
    { dung: 'cam-bien', prompt: 'Mắt gắn <b>quá cao</b>, nhìn qua đầu trạm thư — xe chạy tới đâm vào trạm.', explain: 'Cảm biến đặt sai vị trí. Hạ giá Mắt xuống ngang tầm trạm (khoảng 40 mm).' },
    { dung: 'chuong-trinh', prompt: 'Trạm <b>màu xanh</b> mà xe vẫn bật đèn đỏ, rẽ phải. Trong khối if đang hỏi <b>eye found an object?</b>', explain: 'Hỏi nhầm khối: phải hỏi MÀU (eye detects red?) — sửa chương trình.' },
    { dung: 'cam-bien', prompt: 'Phòng tối, Mắt đọc trạm đỏ thành <b>không thấy màu</b> — lần nào xe cũng đi nhánh else.', explain: 'Ánh sáng ảnh hưởng tới Mắt. Đưa trạm ra chỗ sáng, mở Monitor xem Mắt đọc được màu gì.' },
  ].map(c => ({ prompt: c.prompt, explain: c.explain, keep: true, wide: true,
    options: LOAI.map(([key, ico, ten, mo]) => ({ text: true, ok: key === c.dung, why: `lỗi này không nằm ở ${ten.toLowerCase()} (${mo}).`,
      html: `<span class="ico">${ico}</span><b>${ten}</b><small>${mo}</small>` })) }));

  // ---------- trình tự bài ----------
  function intro() {
    round(-1);
    stage().innerHTML = `<div class="stage"><div class="story"><div>
      <h2>Bưu điện nhí cần robot đưa thư</h2>
      <p class="lead">Robot chạy dọc con đường tới trạm thư, <b>tự dừng nhờ cảm biến</b>, nhìn màu trạm bằng <b>Mắt (Eye Sensor)</b>, bật <b>đèn LED Bumper</b> đúng màu
        rồi rẽ vào bến cùng màu. Trạm đổi chỗ, đổi màu mỗi lượt — robot phải tự nhìn, tự quyết!</p>
      <ol class="rounds"><li><b>1</b><span><b>Đấu trường khối lệnh</b> — khối nào hỏi CÓ VẬT, khối nào hỏi MÀU?</span></li>
        <li><b>2</b><span><b>Lập trình robot đưa thư</b> — chọn khối, chạy thử 2 lượt.</span></li>
        <li><b>3</b><span><b>Bác sĩ sửa lỗi</b> — lỗi Cơ khí, Cảm biến hay Chương trình?</span></li></ol>
      <button class="btn primary" id="batdau">Bắt đầu →</button></div>
      <div class="map">${mapSvg()}</div></div></div>`;
    $('#batdau').addEventListener('click', play);
  }
  async function play() {
    points = 0; score(0, MAX); BCD.restart();
    round(0);
    const r1 = await quiz({ title: 'Vòng 1 · Đấu trường khối lệnh', lead: 'Câu quan trọng nhất: khối nào hỏi <b>CÓ VẬT</b>, khối nào hỏi <b>MÀU</b>. Đúng ngay lần đầu được 1 ★.', questions: Q1, onPoint: add });
    round(1);
    const r2 = await lab('Vòng 2 · Lập trình robot đưa thư');
    round(2);
    const r3 = await quiz({ title: 'Vòng 3 · Bác sĩ sửa lỗi', lead: 'Đọc tình huống, đoán lỗi nằm ở đâu. Đúng ngay lần đầu được 1 ★.', questions: shuffle(CASES), onPoint: add });
    finish({ bai: '119', title: 'ROB 1.1 · Bài 9 – Robot đưa thư', badge: 'Bằng Kỹ sư đưa thư', onAgain: play,
      parts: [{ ten: 'Khối lệnh', diem: r1, toiDa: 6 }, { ten: 'Đưa thư', diem: r2, toiDa: 3 }, { ten: 'Sửa lỗi', diem: r3, toiDa: 4 }] });
  }
  score(0, MAX);
  intro();
})();
