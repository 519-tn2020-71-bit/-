// 마음 카드 그리기(2026-12-02). 학생 미리보기·선생님 우편함·'그림으로 저장'이 모두 이 코드로 같은 카드를 그린다.
//  - 안쪽 글은 손글씨 글꼴로, 학생이 바꾼 줄은 그대로, 글이 많으면 글씨를 줄이고 그래도 넘치면 두 장으로 나눈다.
//  - 카드 한 면은 3:4(1200×1600 캔버스). 화면에서는 CSS로 줄여 보이고, 저장할 때는 같은 그림을 이어 붙인다.
(function () {
  const W = 1200, H = 1600;                       // 한 면
  const BOX = { x: 120, y: 170, w: 960, h: 1250 }; // 글 칸(종이 둘레·우표·아래 출처 줄을 뺀 곳)
  const LH = 1.5;                                  // 줄 간격(글씨 크기의 배수)
  const FONT = '"Nanum Pen Script", cursive';
  const RED = '#E0352B', INK = '#232326', SUB = '#6b6b70', PAPER = '#fffdf8';
  const one = document.createElement('canvas').getContext('2d');

  // ---------- 글 나누기 ----------
  // "To. …\n\n본문\n\nFrom. …" → [{t, k:'to'|'body'|'from'}] 줄(문단) 목록. 빈 줄도 그대로 둔다.
  function parse(body) {
    const L = String(body || '').replace(/\r/g, '').split('\n');
    const out = [];
    let i0 = 0, i1 = L.length;
    if (/^To\./.test(L[0] || '')) { out.push({ t: L[0], k: 'to' }); i0 = 1; }
    let from = null;
    if (/^From\./.test(L[L.length - 1] || '')) { from = L[L.length - 1]; i1 = L.length - 1; }
    const mid = L.slice(i0, i1);
    while (mid.length && !mid[0].trim()) mid.shift();
    while (mid.length && !mid[mid.length - 1].trim()) mid.pop();
    if (out.length) out.push({ t: '', k: 'body' });
    mid.forEach(t => out.push({ t, k: 'body' }));
    if (from) { out.push({ t: '', k: 'body' }); out.push({ t: from, k: 'from' }); }
    return out;
  }
  // 한 문단을 칸 너비에 맞게 줄로 나눈다. 낱말(띄어쓰기) 단위로 넘기고, 한 낱말이 칸보다 길면 글자 단위로 자른다.
  function wrap(text, size, maxW) {
    one.font = `${size}px ${FONT}`;
    if (!text.trim()) return [''];
    const lines = [], words = text.split(/(\s+)/);
    let cur = '';
    for (const w of words) {
      if (!w) continue;
      if (one.measureText(cur + w).width <= maxW) { cur += w; continue; }
      if (cur.trim()) { lines.push(cur.trimEnd()); cur = ''; }
      if (/^\s+$/.test(w)) continue;
      if (one.measureText(w).width <= maxW) { cur = w; continue; }
      for (const ch of w) { if (one.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch; }
    }
    lines.push(cur.trimEnd());
    return lines;
  }
  function lay(paras, size) {
    const rows = [];
    for (const p of paras) wrap(p.t, size, BOX.w).forEach(t => rows.push({ t, k: p.k }));
    return rows;
  }
  const perPage = size => Math.floor(BOX.h / (size * LH));
  // 글씨 크기와 쪽을 정한다. 휴대폰 화면에서 카드 폭이 300px 남짓이라 글씨는 64(화면에서 약 16px) 아래로는 한 장에 우겨 넣지 않는다.
  // 한 장에 들어가면 한 장(글씨 96→58), 아니면 두 장(다시 64부터 줄임). 둘째 장에 한두 줄만 넘어가는 일을 줄이려고 한 장은 58까지 본다.
  function layout(body) {
    const paras = parse(body);
    for (let s = 96; s >= 58; s -= 2) { const r = lay(paras, s); if (r.length <= perPage(s)) return { size: s, pages: [r] }; }
    for (let s = 64; s >= 26; s -= 2) {
      const r = lay(paras, s), n = perPage(s);
      if (r.length <= n * 2 || s === 26) {
        // 첫 장을 채우고 넘긴다. 끝 몇 줄 안에 빈 줄(문단 사이)이 있으면 거기서 넘겨 문단이 덜 끊기게
        let cut = n;
        for (let k = n; k > n - 4 && k > 0; k--) if (!r[k - 1].t) { cut = k; break; }
        if (r.length - cut > n) cut = n;
        const a = r.slice(0, cut), b = r.slice(cut);
        while (b.length && !b[0].t) b.shift();
        return { size: s, pages: b.length ? [a, b.slice(0, n)] : [a] };
      }
    }
  }

  // ---------- 그리기 ----------
  function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // 안쪽 한 면
  function drawInside(g, L, p, meta) {
    g.save();
    g.fillStyle = meta.paper || PAPER; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(224,53,43,.28)'; g.lineWidth = 4; round(g, 44, 44, W - 88, H - 88, 14); g.stroke();
    const lh = L.size * LH, rows = L.pages[p], n = perPage(L.size);
    // 공책처럼 줄을 긋는다(글자 아랫줄)
    g.strokeStyle = 'rgba(29,29,31,.09)'; g.lineWidth = 2;
    for (let i = 0; i < n; i++) { const y = BOX.y + (i + 1) * lh - lh * .18; g.beginPath(); g.moveTo(BOX.x, y); g.lineTo(BOX.x + BOX.w, y); g.stroke(); }
    if (meta.stamp && meta.stamp.complete && meta.stamp.naturalWidth) { g.save(); g.translate(W - 210, 150); g.rotate(.09); g.drawImage(meta.stamp, -80, -80, 160, 160 * meta.stamp.naturalHeight / meta.stamp.naturalWidth); g.restore(); }
    g.font = `${L.size}px ${FONT}`; g.textBaseline = 'alphabetic';
    rows.forEach((r, i) => {
      const y = BOX.y + (i + 1) * lh - lh * .3;
      g.fillStyle = r.k === 'to' ? RED : INK;
      if (r.k === 'from') { g.textAlign = 'right'; g.fillText(r.t, BOX.x + BOX.w, y); } else { g.textAlign = 'left'; g.fillText(r.t, BOX.x, y); }
    });
    g.textAlign = 'center'; g.fillStyle = SUB; g.font = '30px Pretendard, sans-serif';
    if (meta.credit) g.fillText(meta.credit, W / 2, H - 96);
    if (L.pages.length > 1) { g.textAlign = 'right'; g.fillText(`${p + 1} / ${L.pages.length}`, W - 110, H - 96); }
    g.restore();
  }
  // 앞면: 흰 테두리 안에 그림
  function drawFront(g, img) {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const m = 54, fw = W - m * 2, fh = H - m * 2;
    if (img && img.naturalWidth) {
      const s = Math.max(fw / img.naturalWidth, fh / img.naturalHeight);
      g.save(); round(g, m, m, fw, fh, 8); g.clip();
      g.drawImage(img, m + (fw - img.naturalWidth * s) / 2, m + (fh - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s); g.restore();
    } else {
      g.fillStyle = '#f1ede6'; round(g, m, m, fw, fh, 8); g.fill();
      g.fillStyle = SUB; g.font = '44px Pretendard, sans-serif'; g.textAlign = 'center'; g.fillText('앞면 그림은 다음 단계에서 골라요', W / 2, H / 2);
    }
  }
  const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  async function ready(body) { try { await document.fonts.load(`40px ${FONT}`, String(body || '') + 'To.From.'); await document.fonts.ready; } catch (e) {} }

  // 카드 한 벌(앞면 캔버스 + 안쪽 캔버스들)을 만든다
  async function build(o) {
    await ready(o.body);
    const [img, stamp] = await Promise.all([loadImg(o.front), loadImg(o.stamp || stampFor(o.body))]);
    const L = layout(o.body), meta = { stamp, credit: o.credit, paper: o.paper };
    const mk = f => { const c = document.createElement('canvas'); c.width = W; c.height = H; f(c.getContext('2d')); return c; };
    return { L, front: mk(g => drawFront(g, img)), pages: L.pages.map((_, p) => mk(g => drawInside(g, L, p, meta))), text: String(o.body || '') };
  }

  // ---------- 화면에 놓기: 누르면 뒤집히고, 두 장이면 안쪽을 넘긴다 ----------
  const CSS = `.cf{width:100%;aspect-ratio:3/4;perspective:1800px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.cf-in{position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform .8s cubic-bezier(.3,.1,.2,1)}
.cf.flip .cf-in{transform:rotateY(180deg)}
.cf-f{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:10px;overflow:hidden;box-shadow:0 2px 0 #e9e3da,0 30px 50px -18px rgba(29,29,31,.45);background:#fff}
.cf-b{transform:rotateY(180deg)}
.cf-f canvas{width:100%;height:100%;display:block}
.cf-b canvas{position:absolute;inset:0;transition:transform .45s cubic-bezier(.3,.1,.2,1),opacity .45s}
.cf-b canvas.off{opacity:0;transform:translateX(-30%) rotate(-3deg);pointer-events:none}
.cf-b canvas.next{opacity:0;transform:translateX(30%) rotate(3deg)}
.cf-bar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px}
.cf-bar button{border:0;border-radius:999px;padding:10px 16px;font:inherit;font-size:.9rem;font-weight:800;cursor:pointer;background:#fff;color:var(--ink,#1d1d1f);box-shadow:0 1px 0 #e9e3da,0 6px 14px -8px rgba(29,29,31,.4)}
.cf-bar button.main{background:var(--red,#E0352B);color:#fff}
.cf-bar button[hidden]{display:none}
.cf-ov{position:fixed;inset:0;z-index:60;background:radial-gradient(circle at 50% 35%,#fffdf9,#efe9e1);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:56px 16px 24px;box-sizing:border-box;overflow:auto}
.cf-ov .cf-w{width:min(84vw,calc((100vh - 230px)*.75),440px)}
.cf-ov .cf-x{position:absolute;right:12px;top:10px;border:0;background:#fff;border-radius:999px;width:44px;height:44px;font-size:1.3rem;cursor:pointer;color:var(--ink,#1d1d1f);box-shadow:0 1px 0 #e9e3da,0 6px 14px -8px rgba(29,29,31,.4)}
.cf-ov .cf-h{position:absolute;left:0;right:0;top:20px;margin:0;padding:0 64px;text-align:center;font-size:.9rem;color:var(--ink-2,#6b6b70)}
@media (prefers-reduced-motion:reduce){.cf-in,.cf-b canvas{transition:none}}`;
  function css() { if (document.getElementById('cf-css')) return; const s = document.createElement('style'); s.id = 'cf-css'; s.textContent = CSS; document.head.appendChild(s); }

  // el: 카드를 넣을 칸, bar: 단추를 넣을 칸(없으면 카드 아래에 만든다)
  async function mount(el, o, bar) {
    css();
    const K = await build(o);
    el.innerHTML = `<div class="cf" role="img" aria-label="${o.label || '마음 카드'}"><div class="cf-in"><div class="cf-f"></div><div class="cf-f cf-b"></div></div></div>`;
    const cf = el.querySelector('.cf'), fF = el.querySelector('.cf-f'), fB = el.querySelector('.cf-b');
    fF.appendChild(K.front);
    K.pages.forEach((c, i) => { if (i) c.className = 'next'; fB.appendChild(c); });
    // 화면 읽기 프로그램용 글
    const sr = document.createElement('p'); sr.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)'; sr.textContent = K.text; el.appendChild(sr);
    if (!bar) { bar = document.createElement('div'); el.appendChild(bar); }
    bar.classList.add('cf-bar');
    bar.innerHTML = `<button class="main" data-cf="flip">뒤집어 읽기 ↻</button><button data-cf="prev" hidden>← 첫째 장</button><button data-cf="next" hidden>둘째 장 →</button>${(o.buttons || []).map((b, i) => `<button data-cfx="${i}">${b[0]}</button>`).join('')}`;
    let page = 0;
    const st = () => {
      const f = cf.classList.contains('flip'), two = K.pages.length > 1;
      bar.querySelector('[data-cf=flip]').textContent = f ? '앞면 보기 ↻' : (two ? '뒤집어 읽기 ↻ (안쪽 2장)' : '뒤집어 읽기 ↻');
      bar.querySelector('[data-cf=prev]').hidden = !(f && two && page === 1);
      bar.querySelector('[data-cf=next]').hidden = !(f && two && page === 0);
    };
    const turn = p => { if (p === page) return; K.pages.forEach((c, i) => c.className = i === p ? '' : (i < p ? 'off' : 'next')); page = p; st(); };
    const flip = () => { cf.classList.toggle('flip'); st(); };
    cf.onclick = () => { if (cf.classList.contains('flip') && K.pages.length > 1) { if (page === 0) return turn(1); turn(0); return flip(); } flip(); };
    bar.onclick = e => {
      const b = e.target.closest('[data-cf]'), x = e.target.closest('[data-cfx]');
      if (b) { const a = b.dataset.cf; if (a === 'flip') flip(); if (a === 'next') turn(1); if (a === 'prev') turn(0); }
      if (x) o.buttons[+x.dataset.cfx][1](x);
    };
    st();
    return { flip, turn, pages: K.pages.length, kit: K };
  }

  // ---------- 그림으로 저장: 앞면과 안쪽을 나란히 붙인 한 장 ----------
  async function saveImage(o, name) {
    const K = o.kit || await build(o);
    const n = 1 + K.pages.length, s = .62, cw = W * s, ch = H * s, gap = 60, pad = 80;
    const c = document.createElement('canvas'); c.width = pad * 2 + n * cw + (n - 1) * gap; c.height = pad * 2 + ch;
    const g = c.getContext('2d');
    const bg = g.createRadialGradient(c.width / 2, c.height * .35, 50, c.width / 2, c.height / 2, c.width * .7);
    bg.addColorStop(0, '#fffdf9'); bg.addColorStop(1, '#efe9e1'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    [K.front, ...K.pages].forEach((cv, i) => {
      const x = pad + i * (cw + gap), y = pad;
      g.save(); g.shadowColor = 'rgba(29,29,31,.28)'; g.shadowBlur = 40; g.shadowOffsetY = 18; g.fillStyle = '#fff'; round(g, x, y, cw, ch, 10); g.fill(); g.restore();
      g.save(); round(g, x, y, cw, ch, 10); g.clip(); g.drawImage(cv, x, y, cw, ch); g.restore();
    });
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], name || '마음카드.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: '마음으로 전하는 카드' }); return { shared: true }; } catch (e) { if (e.name === 'AbortError') return { shared: true }; }
    }
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
    return { url };
  }

  // 화면 전체에 카드를 띄워 보기(학생이 쓰는 중에 미리 보기)
  async function overlay(o) {
    css();
    const v = document.createElement('div'); v.className = 'cf-ov'; v.setAttribute('role', 'dialog');
    v.innerHTML = `<button class="cf-x" aria-label="닫기">✕</button><p class="cf-h">${o.hint || '카드를 누르면 뒤집혀요'}</p><div class="cf-w"></div><div></div>`;
    document.body.appendChild(v); document.body.style.overflow = 'hidden';
    const key = e => { if (e.key === 'Escape') close(); };
    const close = () => { v.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', key); };
    document.addEventListener('keydown', key);
    v.querySelector('.cf-x').onclick = close;
    const c = await mount(v.querySelector('.cf-w'), o, v.lastElementChild);
    if (o.flip) c.flip();
    return { close };
  }
  // 우표는 글 내용으로 정한다 → 학생 미리보기와 선생님이 받는 카드의 우표가 같다
  const stampFor = body => { let h = 0; for (const ch of String(body || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0; return 'art/stamp' + (h % 4 + 1) + '.png'; };

  window.CardFace = { layout, build, mount, overlay, saveImage, parse, stampFor };
})();
