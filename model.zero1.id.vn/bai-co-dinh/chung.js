// Khung chung của bài cố định: đổi vòng, điểm sao, câu hỏi chọn đáp án, màn kết quả + mã hoàn thành,
// và gửi kết quả lên app (postMessage 'zero1-btvn', activity 'trac-nghiem' — cùng định dạng với bài 3D nên app Zero1 Homework cũng nhận được).
window.BCD = (() => {
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const stage = () => $('#man');
  let t0 = Date.now();

  /** Đánh dấu vòng đang làm trên thanh vòng ở đầu trang. */
  function round(n) {
    document.querySelectorAll('.bcd-steps li').forEach((li, i) => {
      li.classList.toggle('on', i === n);
      li.classList.toggle('xong', i < n);
    });
  }
  function score(points, max) { $('#diem').textContent = points; $('#diem-max').textContent = max; }

  /**
   * Một loạt câu hỏi chọn đáp án. Đúng ngay lần đầu được 1 sao; sai thì ô đó mờ đi, chọn tiếp tới khi đúng.
   * q: { prompt, options: [{html, ok, cls?}], explain, wide? }
   */
  function quiz({ title, lead, questions, onPoint }) {
    return new Promise(resolve => {
      let i = 0, got = 0;
      const ask = () => {
        const q = questions[i];
        let wrong = 0;
        const opts = q.keep ? q.options : shuffle(q.options);
        stage().innerHTML = `<div class="stage"><p class="q-count">${esc(title)} · câu ${i + 1}/${questions.length}</p>
          ${i === 0 && lead ? `<p class="lead">${lead}</p>` : ''}
          <p class="prompt">${q.prompt}</p>
          <div class="choices${q.wide ? ' wide' : ''}">${opts.map((o, k) => `<button type="button" class="choice${o.text ? ' text' : ''}" data-k="${k}">${o.html}</button>`).join('')}</div>
          <div id="fb"></div><div class="bar"><span class="grow"></span><button class="btn primary" id="tiep" hidden>${i + 1 < questions.length ? 'Câu tiếp →' : 'Xong vòng này →'}</button></div></div>`;
        stage().querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => {
          const o = opts[Number(b.dataset.k)];
          if (o.ok) {
            b.classList.add('dung');
            stage().querySelectorAll('.choice').forEach(x => { x.disabled = true; });
            if (!wrong) { got++; onPoint(); }
            $('#fb').innerHTML = `<p class="feedback dung">${wrong ? '✓ Đúng rồi!' : '⭐ Chính xác ngay lần đầu!'} ${q.explain}</p>`;
            $('#tiep').hidden = false;
            $('#tiep').focus();
          } else {
            wrong++;
            b.classList.add('sai');
            b.disabled = true;
            $('#fb').innerHTML = `<p class="feedback sai">Chưa đúng — ${o.why || 'thử lại nhé!'}</p>`;
          }
        }));
        $('#tiep').addEventListener('click', () => { i++; if (i < questions.length) ask(); else resolve(got); });
      };
      ask();
    });
  }

  function code(bai, stars) {   // mã ngắn để thầy cô đối chiếu khi em làm ngoài app: bài · sao · thời gian · kiểm
    const sec = Math.round((Date.now() - t0) / 1000);
    let h = 0;
    for (const ch of bai + '|' + stars + '|' + sec) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return { sec, code: `${bai}-${stars}-${sec.toString(36).toUpperCase()}-${(h % 1296).toString(36).toUpperCase().padStart(2, '0')}` };
  }

  /** Màn kết quả + gửi kết quả cho app (nếu trang đang nằm trong khung của app). parts: [{ten, diem, toiDa}] */
  function finish({ bai, title, badge, parts, onAgain }) {
    round(parts.length);
    const total = parts.reduce((s, p) => s + p.diem, 0), max = parts.reduce((s, p) => s + p.toiDa, 0);
    const { sec, code: ma } = code(bai, total);
    const time = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const ratio = total / max, big = ratio >= .9 ? 3 : ratio >= .65 ? 2 : 1;
    const summary = `Thử thách: ${total}/${max}★ · ${parts.map(p => `${p.ten} ${p.diem}/${p.toiDa}`).join(' · ')} · ${time}`;
    const inFrame = window.parent !== window;
    stage().innerHTML = `<div class="stage cert">
      <svg class="medal" viewBox="0 0 120 120" aria-hidden="true"><path d="M38 4h16l14 30-16 8zM82 4H66L52 34l16 8z" fill="#4C97FF"/><circle cx="60" cy="72" r="40" fill="#FFC61A"/><circle cx="60" cy="72" r="31" fill="#FFE08A"/>
        <path d="m60 50 6.5 13.2 14.5 2.1-10.5 10.2 2.5 14.5L60 83.2l-13 6.8 2.5-14.5L39 65.3l14.5-2.1z" fill="#F2B400"/></svg>
      <h2>${esc(badge)}</h2>
      <p class="sao" aria-label="${big} trên 3 sao">${'★'.repeat(big)}<i>${'★'.repeat(3 - big)}</i></p>
      <p>Em được <b>${total}/${max}</b> sao trong ${time}.</p>
      <table>${parts.map(p => `<tr><td>${esc(p.ten)}</td><td>${p.diem}/${p.toiDa} ★</td></tr>`).join('')}</table>
      <div class="ma"><small>MÃ HOÀN THÀNH${inFrame ? '' : ' — gửi cho thầy cô'}</small><b>${ma}</b></div>
      ${inFrame ? '<p class="gui">✓ Kết quả đã tự gửi cho thầy cô</p>' : ''}
      <div class="bar"><button class="btn" id="lai">↻ Làm lại từ đầu</button></div></div>`;
    $('#lai').addEventListener('click', () => { t0 = Date.now(); onAgain(); });
    try {
      if (inFrame) window.parent.postMessage({ type: 'zero1-btvn', activity: 'trac-nghiem', title, code: ma, summary, stars: total, maxStars: max, seconds: sec }, location.origin);
    } catch { /* khung cha khác nguồn: bỏ qua */ }
  }

  return { $, esc, shuffle, sleep, stage, round, score, quiz, finish, restart: () => { t0 = Date.now(); } };
})();
