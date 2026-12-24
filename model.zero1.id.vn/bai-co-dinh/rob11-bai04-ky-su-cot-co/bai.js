// Kỹ sư cột cờ — ROB 1.1 Buổi 4 (Checkpoint sáng tạo 1). Ba vòng:
//  1. Đấu trường linh kiện: nghe công dụng → chọn đúng chi tiết (chốt, cột chống, trục, dầm, dây thun, Motor) — 6 sao
//  2. Cột nào vững hơn: chân đế rộng, thanh chéo tam giác, vật nặng đặt thấp — thổi gió thử — 3 sao
//  3. Lập trình nâng cờ: ghép khối spin / wait để cờ lên tới vạch → giữ 3 giây → hạ về — 3 sao
(() => {
  const { $, esc, shuffle, sleep, stage, round, score, quiz, finish } = BCD;
  const MAX = 12;
  let points = 0;
  const add = () => score(++points, MAX);

  // ---------- hình linh kiện (vẽ giản lược) ----------
  const holes = (xs, y) => xs.map(x => `<circle cx="${x}" cy="${y}" r="4.4" fill="#fff"/>`).join('');
  const PART = {
    chot: { ten: 'Chốt', en: 'Pin', lam: 'chốt dùng để nối hai chi tiết lại với nhau.',
      svg: '<rect x="18" y="27" width="60" height="10" rx="5" fill="#E5484D"/><rect x="44" y="19" width="9" height="26" rx="3" fill="#B92F35"/><rect x="18" y="29" width="6" height="6" rx="2" fill="#F48A8E"/>' },
    cot: { ten: 'Cột chống', en: 'Standoff', lam: 'cột chống nâng một tấm lên cao, tạo khoảng trống giữa hai tầng.',
      svg: '<rect x="37" y="8" width="22" height="48" rx="5" fill="#8E62D9"/><rect x="34" y="6" width="28" height="8" rx="3" fill="#B08CEB"/><rect x="34" y="50" width="28" height="8" rx="3" fill="#6E45BA"/><circle cx="48" cy="10" r="2.6" fill="#fff"/>' },
    truc: { ten: 'Trục', en: 'Axle', lam: 'trục (thân vuông) truyền chuyển động quay từ Motor tới bánh xe, ròng rọc.',
      svg: '<rect x="6" y="28" width="78" height="8" rx="1.5" fill="#8A94A6"/><rect x="6" y="28" width="78" height="3" fill="#A9B1BF"/><rect x="80" y="24" width="12" height="16" rx="1.5" fill="#5E6676"/>' },
    dam: { ten: 'Dầm', en: 'Beam', lam: 'dầm là thanh dài nhiều lỗ — làm khung, thân cột.',
      svg: `<rect x="4" y="22" width="88" height="20" rx="10" fill="#2FA4D7"/>${holes([14, 31, 48, 65, 82], 32)}` },
    thun: { ten: 'Dây thun', en: 'Rubber band', lam: 'dây thun co giãn, tạo lực kéo / giữ chi tiết sát nhau.',
      svg: '<ellipse cx="48" cy="32" rx="36" ry="15" fill="none" stroke="#2BB673" stroke-width="7"/><ellipse cx="48" cy="32" rx="36" ry="15" fill="none" stroke="#7BD9A8" stroke-width="2" stroke-dasharray="4 10"/>' },
    motor: { ten: 'Motor', en: 'Motor', lam: 'Motor tự quay khi Brain ra lệnh — là nguồn chuyển động.',
      svg: '<rect x="22" y="8" width="52" height="48" rx="9" fill="#3B4252"/><rect x="40" y="24" width="16" height="16" rx="2.5" fill="#FFC61A"/><rect x="45" y="29" width="6" height="6" fill="#3B4252"/><path d="M30 20a24 24 0 0 1 10-7" stroke="#FFC61A" stroke-width="3" fill="none" stroke-linecap="round"/>' },
  };
  const partOption = (k, dung) => ({ html: `<svg viewBox="0 0 96 64" aria-hidden="true">${PART[k].svg}</svg><span class="part-name">${PART[k].ten}<small>${PART[k].en}</small></span>`,
    ok: k === dung, why: PART[k].lam });

  const Q1 = [
    ['chot', 'Em cần <b>nối hai thanh dầm</b> lại với nhau thật chắc. Em chọn chi tiết nào?', 'Chốt cắm xuyên qua lỗ tròn của hai chi tiết, giữ chúng dính chặt.'],
    ['cot', 'Em cần <b>nâng một tấm lên cao</b>, tạo khoảng trống giữa hai tầng của chân đế cột cờ.', 'Cột chống giữ hai chi tiết cách nhau một khoảng — làm tầng, làm chân.'],
    ['truc', 'Em cần <b>truyền chuyển động quay</b> từ Motor tới ròng rọc kéo dây cờ.', 'Trục có thân vuông, cắm vào lỗ vuông của Motor — Motor quay thì trục quay theo.'],
    ['dam', 'Em cần một <b>thanh dài nhiều lỗ</b> để làm thân cột cờ.', 'Dầm là thanh dài nhiều lỗ; nối nhiều dầm lại được thân cột cao và chắc.'],
    ['thun', 'Em cần chi tiết <b>co giãn được</b> để căng dây kéo cờ.', 'Dây thun co giãn, tạo lực kéo — dùng để căng dây, giữ chi tiết sát nhau.'],
    ['motor', 'Em cần chi tiết <b>tự quay khi lập trình</b> — "trái tim" kéo lá cờ lên.', 'Motor tạo chuyển động quay khi Brain ra lệnh.'],
  ].map(([dung, prompt, explain]) => ({ prompt, explain, options: Object.keys(PART).map(k => partOption(k, dung)) }));

  // ---------- vòng 2: cột cờ trước gió ----------
  function pole({ de = 96, cheo = false, nang = '' }) {
    const cx = 100, ground = 226, bh = 12, top = 30, bx = cx - de / 2;
    const ys = []; for (let y = top + 14; y < ground - bh - 8; y += 18) ys.push(y);
    const box = (y, side) => `<g><rect x="${side}" y="${y}" width="46" height="30" rx="6" fill="#3B4252"/><rect x="${side + 6}" y="${y + 6}" width="14" height="18" rx="2" fill="#7CD992"/>
      <text x="${side + 33}" y="${y + 20}" font-size="9" font-weight="700" fill="#FFC61A" text-anchor="middle" font-family="sans-serif">PIN</text></g>`;
    return `<svg viewBox="0 0 200 240" aria-hidden="true">
      <line x1="0" y1="${ground}" x2="200" y2="${ground}" stroke="#C9D2DC" stroke-width="3" stroke-linecap="round"/>
      <g class="gio" stroke="#7FB2E5" stroke-width="3.5" stroke-linecap="round" fill="none">
        <path d="M6 70h40m-10-7 10 7-10 7"/><path d="M14 104h34m-10-7 10 7-10 7"/><path d="M4 138h42m-10-7 10 7-10 7"/></g>
      <g class="cot" style="transform-origin:${bx + de}px ${ground}px">
        <rect x="${bx}" y="${ground - bh}" width="${de}" height="${bh}" rx="4" fill="#1F8BC0"/>
        <rect x="${cx - 7}" y="${top}" width="14" height="${ground - bh - top}" rx="4" fill="#2FA4D7"/>
        ${ys.map(y => `<circle cx="${cx}" cy="${y}" r="3.2" fill="#fff"/>`).join('')}
        ${cheo ? `<path d="M${cx - 4} ${ground - 96}L${bx + 7} ${ground - bh}M${cx + 4} ${ground - 96}L${bx + de - 7} ${ground - bh}" stroke="#E5484D" stroke-width="7" stroke-linecap="round"/>` : ''}
        <path d="M${cx + 7} ${top + 4}l54 15-54 15z" fill="#FFC61A" stroke="#E0A800" stroke-width="2" stroke-linejoin="round"/>
        ${nang === 'tren' ? box(top + 40, cx - 53) : nang === 'duoi' ? box(ground - bh - 30, cx - 55) : ''}
      </g></svg>`;
  }
  const Q2 = [
    { prompt: 'Ngoài sân gió thổi mạnh. Cột cờ nào <b>khó đổ</b> hơn?', tot: { de: 136 }, te: { de: 40 },
      explain: 'Chân đế rộng giống như em đứng dang chân — gió đẩy khó ngã hơn.' },
    { prompt: 'Hai cột cùng chân đế. Cột nào <b>cứng, ít lắc</b> hơn khi gió thổi?', tot: { de: 104, cheo: true }, te: { de: 104 },
      explain: 'Hai thanh chéo cùng thân cột tạo thành <b>hình tam giác</b>. Tam giác không bị méo nên cột cứng hơn.' },
    { prompt: 'Brain và pin khá nặng. Đặt ở đâu thì cột <b>vững</b> hơn?', tot: { de: 104, nang: 'duoi' }, te: { de: 104, nang: 'tren' },
      explain: 'Vật nặng đặt thấp sát chân đế thì <b>trọng tâm thấp</b> — cột khó lật. Đặt trên cao thì cột dễ ngã.' },
  ];
  function wind(title) {
    return new Promise(resolve => {
      let i = 0, got = 0;
      const ask = () => {
        const q = Q2[i], left = Math.random() < .5;
        const cards = left ? [['tot', q.tot], ['te', q.te]] : [['te', q.te], ['tot', q.tot]];
        stage().innerHTML = `<div class="stage"><p class="q-count">${title} · câu ${i + 1}/${Q2.length}</p>
          ${i === 0 ? '<p class="lead">Chọn một cột — rồi cùng xem gió thổi thử nhé!</p>' : ''}
          <p class="prompt">${q.prompt}</p>
          <div class="pair">${cards.map(([k, o], n) => `<button type="button" class="pole-card" data-k="${k}">${pole(o)}<b>Cột ${n ? 'B' : 'A'}</b></button>`).join('')}</div>
          <div id="fb"></div><div class="bar"><span class="grow"></span><button class="btn primary" id="tiep" hidden>${i + 1 < Q2.length ? 'Câu tiếp →' : 'Xong vòng này →'}</button></div></div>`;
        stage().querySelectorAll('.pole-card').forEach(b => b.addEventListener('click', async () => {
          const ok = b.dataset.k === 'tot';
          stage().querySelectorAll('.pole-card').forEach(x => { x.disabled = true; x.classList.add('thoi', x.dataset.k === 'tot' ? 'vung' : 'do'); });
          b.classList.add('chon');
          if (ok) { got++; add(); }
          await sleep(1700);
          stage().querySelectorAll('.pole-card').forEach(x => x.classList.add(x.dataset.k === 'tot' ? 'dung' : 'sai'));
          $('#fb').innerHTML = `<p class="feedback ${ok ? 'dung' : 'sai'}">${ok ? '⭐ Đúng rồi! ' : 'Chưa đúng — cột em chọn đã bị gió thổi đổ. '}${q.explain}</p>`;
          $('#tiep').hidden = false;
          $('#tiep').focus();
        }));
        $('#tiep').addEventListener('click', () => { i++; if (i < Q2.length) ask(); else resolve(got); });
      };
      ask();
    });
  }

  // ---------- vòng 3: lập trình nâng cờ ----------
  const GOAL = 3, TOP = 4, UNIT = 44, Y0 = 206;   // cờ cần 3 vòng Motor để tới vạch; quá 4 vòng là kẹt đỉnh cột
  const KHOI = {
    vantoc: { cls: 'motion', vn: 'Đặt tốc độ Motor', html: () => 'set <span class="o">Motor1</span> velocity to <span class="o">50</span> %' },
    len: { cls: 'motion', so: true, vn: 'Quay tiến — kéo cờ lên', html: n => `spin <span class="o">Motor1</span> <span class="o">forward</span> for ${n} <span class="o">turns</span>` },
    cho: { cls: 'control', so: true, vn: 'Chờ', html: n => `wait ${n} seconds` },
    xuong: { cls: 'motion', so: true, vn: 'Quay lùi — hạ cờ xuống', html: n => `spin <span class="o">Motor1</span> <span class="o">reverse</span> for ${n} <span class="o">turns</span>` },
    mai: { cls: 'motion', vn: 'Quay mãi, không tự dừng', html: () => 'spin <span class="o">Motor1</span> <span class="o">forward</span>' },
  };
  const simSvg = () => {
    const ticks = [1, 2, 3, 4].map(h => `<g><line x1="62" x2="72" y1="${Y0 - h * UNIT + 12}" y2="${Y0 - h * UNIT + 12}" stroke="#9AA4B2" stroke-width="2"/>
      <text x="58" y="${Y0 - h * UNIT + 16}" font-size="11" text-anchor="end" fill="#6B7486" font-family="sans-serif">${h} vòng</text></g>`).join('');
    const goalY = Y0 - GOAL * UNIT + 12;
    return `<svg viewBox="0 0 200 250" aria-label="Cột cờ mô phỏng">
      <line x1="0" y1="240" x2="200" y2="240" stroke="#C9D2DC" stroke-width="3"/>
      <rect x="40" y="228" width="120" height="12" rx="4" fill="#1F8BC0"/>
      <rect x="74" y="20" width="12" height="208" rx="4" fill="#2FA4D7"/>
      <line x1="66" x2="170" y1="${goalY}" y2="${goalY}" stroke="#E5484D" stroke-width="2.5" stroke-dasharray="6 5"/>
      <text x="170" y="${goalY - 6}" font-size="11" font-weight="700" text-anchor="end" fill="#C9342A" font-family="sans-serif">VẠCH ĐÍCH</text>
      ${ticks}
      <g id="co" style="transform:translateY(0)"><path d="M86 ${Y0}l52 13-52 13z" fill="#FFC61A" stroke="#E0A800" stroke-width="2" stroke-linejoin="round"/></g>
      <g transform="translate(96 200)"><rect width="34" height="28" rx="6" fill="#3B4252"/><g id="quay" style="transform-box:fill-box;transform-origin:center"><rect x="11" y="8" width="12" height="12" rx="2" fill="#FFC61A"/></g></g>
    </svg>`;
  };
  function lab(title) {
    return new Promise(resolve => {
      let prog = [], runs = 0, running = false, h = 0;
      stage().innerHTML = `<div class="stage"><p class="q-count">${title}</p>
        <p class="prompt">Ghép chương trình để bấm START: cờ <b>lên tới vạch đích</b> → <b>giữ 3 giây</b> → <b>hạ về chỗ cũ</b>.</p>
        <p class="lead">Cờ cần đúng <b>3 vòng Motor</b> để lên tới vạch. Bấm khối ở khay để thêm; bấm vào số trên khối để đổi số.</p>
        <div class="lab"><div class="sim">${simSvg()}<span class="dem-giay" id="giay" hidden></span></div>
          <div class="code"><h3>Chương trình</h3><ol class="prog" id="prog"></ol>
            <h3>Khay khối lệnh</h3><div class="palette" id="khay">${Object.entries(KHOI).map(([k, b]) =>
              `<button type="button" class="k ${b.cls}" data-k="${k}">${b.html('<span class="o">1</span>')}<span class="vn">${b.vn}</span></button>`).join('')}</div></div></div>
        <div id="fb"></div>
        <div class="bar"><button class="btn ghost" id="xoa">Xoá hết</button><button class="btn ghost" id="goiy" hidden>💡 Gợi ý</button><span class="grow"></span>
          <button class="btn primary" id="chay">▶ START</button><button class="btn primary" id="tiep" hidden>Xem kết quả →</button></div></div>`;
      const co = $('#co'), quay = $('#quay');
      const setFlag = v => { co.style.transform = `translateY(${-v * UNIT}px)`; };
      const draw = (active = -1) => {
        $('#prog').innerHTML = `<li><span class="k event">when started</span></li>` + (prog.length ? prog.map((b, i) => `<li>
          <span class="k ${KHOI[b.k].cls}${i === active ? ' chay' : ''}">${KHOI[b.k].html(KHOI[b.k].so ? `<button type="button" class="o" data-i="${i}" aria-label="Đổi số (đang là ${b.n})">${b.n}</button>` : '')}</span>
          <button type="button" class="bo" data-bo="${i}" aria-label="Bỏ khối này">✕</button></li>`).join('')
          : '<li class="trong">Bấm khối ở khay bên dưới để thêm vào đây…</li>');
      };
      draw();
      $('#khay').addEventListener('click', e => {
        const b = e.target.closest('[data-k]');
        if (!b || running || prog.length >= 8) return;
        prog.push({ k: b.dataset.k, n: 1 });
        draw();
      });
      $('#prog').addEventListener('click', e => {
        if (running) return;
        const so = e.target.closest('[data-i]'), bo = e.target.closest('[data-bo]');
        if (so) { const b = prog[Number(so.dataset.i)]; b.n = b.n % 5 + 1; draw(); }
        if (bo) { prog.splice(Number(bo.dataset.bo), 1); draw(); }
      });
      $('#xoa').addEventListener('click', () => { if (!running) { prog = []; draw(); $('#fb').innerHTML = ''; } });
      $('#goiy').addEventListener('click', () => {
        $('#fb').innerHTML = '<p class="feedback goi-y">💡 Thứ tự: <b>nâng</b> (spin … forward for <b>3</b> turns) → <b>chờ</b> (wait <b>3</b> seconds) → <b>hạ</b> (spin … reverse for <b>3</b> turns). Có thể đặt tốc độ trước khi nâng.</p>';
      });
      const move = (from, to) => new Promise(done => {
        const ms = Math.max(250, Math.abs(to - from) * 650), t0 = performance.now();
        const step = t => {
          const k = Math.min(1, (t - t0) / ms), v = from + (to - from) * k;
          setFlag(v);
          quay.style.transform = `rotate(${(to > from ? 1 : -1) * (t - t0) * .6}deg)`;
          if (k < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
      const wait = async s => {
        const el = $('#giay');
        el.hidden = false;
        for (let k = s; k > 0; k--) { el.textContent = `⏱ ${k} giây`; await sleep(700); }
        el.hidden = true;
      };
      $('#chay').addEventListener('click', async () => {
        if (running) return;
        if (!prog.length) { $('#fb').innerHTML = '<p class="feedback sai">Chương trình đang trống — bấm khối ở khay để thêm.</p>'; return; }
        running = true; runs++;
        $('#fb').innerHTML = '';
        $('#chay').disabled = true;
        if (h) { await move(h, 0); h = 0; }
        let max = 0, hold = 0, err = '', downFirst = false;
        for (const [i, b] of prog.entries()) {
          draw(i);
          if (b.k === 'vantoc') await sleep(350);
          else if (b.k === 'len') {
            const to = h + b.n;
            if (to > TOP) { await move(h, TOP); h = TOP; err = 'ket'; break; }
            await move(h, to); h = to;
          } else if (b.k === 'xuong') {
            if (h === 0) downFirst = true;
            const to = h - b.n;
            if (to < 0) { await move(h, 0); h = 0; err = 'roi'; break; }
            await move(h, to); h = to;
          } else if (b.k === 'cho') { await wait(b.n); if (h === GOAL) hold += b.n; }
          else if (b.k === 'mai') { await move(h, TOP); h = TOP; err = 'mai'; break; }
          max = Math.max(max, h);
        }
        draw();
        running = false;
        $('#chay').disabled = false;
        let msg = '';
        if (err === 'mai') msg = 'Khối <b>spin Motor1 forward</b> (không có số vòng) làm Motor quay mãi — cờ kẹt trên đỉnh cột. Dùng khối có <b>for … turns</b>.';
        else if (err === 'ket') msg = 'Motor quay quá nhiều vòng — cờ bị kéo kẹt lên đỉnh cột. Giảm số vòng của khối nâng.';
        else if (downFirst && max === 0) msg = 'Cờ đang ở chân cột nên không hạ thêm được. Phải <b>nâng</b> cờ lên trước (spin … forward), rồi mới hạ.';
        else if (err === 'roi') msg = 'Motor quay lùi nhiều hơn lúc nâng — cờ về chân cột rồi mà Motor vẫn quay, dây bị rối. Số vòng hạ phải bằng số vòng nâng.';
        else if (max < GOAL) msg = max ? `Cờ mới lên ${max} vòng, chưa tới vạch đích — tăng số vòng của khối nâng (cần ${GOAL} vòng).` : 'Cờ chưa đi lên — cần khối <b>spin Motor1 forward for … turns</b>.';
        else if (max > GOAL) msg = `Cờ lên ${max} vòng, vượt quá vạch đích — giảm số vòng của khối nâng xuống ${GOAL}.`;
        else if (hold !== 3) msg = hold ? `Cờ giữ ở vạch đích ${hold} giây — đề bài cần giữ đúng 3 giây.` : 'Cờ lên tới vạch rồi hạ ngay — thêm khối <b>wait … seconds</b> ngay sau khi nâng để giữ cờ 3 giây.';
        else if (h !== 0) msg = `Cờ chưa hạ về chỗ cũ (còn ${h} vòng) — thêm khối <b>spin Motor1 reverse for … turns</b> đủ số vòng.`;
        if (msg) {
          $('#fb').innerHTML = `<p class="feedback sai">Lần chạy ${runs}: ${msg}</p>`;
          if (runs >= 2) $('#goiy').hidden = false;
          return;
        }
        const got = runs === 1 ? 3 : runs <= 3 ? 2 : 1;
        for (let k = 0; k < got; k++) add();
        const tip = prog.some(b => b.k === 'vantoc') ? '' : ' Mẹo: thêm <b>set Motor1 velocity</b> ở đầu để cờ lên đều tốc độ mình muốn.';
        $('#fb').innerHTML = `<p class="feedback dung">🎉 Cờ lên tới vạch, giữ 3 giây rồi hạ về — đúng đề bài sau ${runs} lần chạy! +${got} ★.${tip}</p>`;
        $('#chay').hidden = true; $('#xoa').hidden = true; $('#goiy').hidden = true;
        $('#khay').querySelectorAll('button').forEach(x => { x.disabled = true; });
        running = true;   // khoá chương trình
        $('#tiep').hidden = false;
        $('#tiep').focus();
        $('#tiep').addEventListener('click', () => resolve(got));
      });
    });
  }

  // ---------- trình tự bài ----------
  function intro() {
    round(-1);
    stage().innerHTML = `<div class="stage"><div class="story"><div>
      <h2>Đội kỹ sư cột cờ</h2>
      <p class="lead">Sân trường mới chưa có cột cờ, ngoài sân lại hay có gió. Nhà trường "đặt hàng" các kỹ sư nhí: một cột cờ <b>tự đứng vững</b>,
        dùng <b>Motor</b> kéo cờ lên – giữ – hạ. Qua 3 vòng thử thách để nhận <b>bằng Kỹ sư cột cờ</b>!</p>
      <ol class="rounds"><li><b>1</b><span><b>Đấu trường linh kiện</b> — nghe công dụng, chọn đúng chi tiết.</span></li>
        <li><b>2</b><span><b>Cột nào vững hơn?</b> — chọn cột rồi thổi gió thử.</span></li>
        <li><b>3</b><span><b>Lập trình nâng cờ</b> — ghép khối lệnh cho cờ lên, giữ 3 giây, hạ xuống.</span></li></ol>
      <button class="btn primary" id="batdau">Bắt đầu →</button></div>
      ${pole({ de: 120, cheo: true, nang: 'duoi' })}</div></div>`;
    $('#batdau').addEventListener('click', play);
  }
  async function play() {
    points = 0; score(0, MAX); BCD.restart();
    round(0);
    const r1 = await quiz({ title: 'Vòng 1 · Đấu trường linh kiện', lead: 'Đọc công dụng, chọn chi tiết làm được việc đó. Đúng ngay lần đầu được 1 ★.', questions: shuffle(Q1), onPoint: add });
    round(1);
    const r2 = await wind('Vòng 2 · Cột nào vững hơn?');
    round(2);
    const r3 = await lab('Vòng 3 · Lập trình nâng cờ');
    finish({ bai: '114', title: 'ROB 1.1 · Bài 4 – Kỹ sư cột cờ', badge: 'Bằng Kỹ sư cột cờ', onAgain: play,
      parts: [{ ten: 'Linh kiện', diem: r1, toiDa: 6 }, { ten: 'Cột vững', diem: r2, toiDa: 3 }, { ten: 'Nâng cờ', diem: r3, toiDa: 3 }] });
  }
  score(0, MAX);
  intro();
})();
