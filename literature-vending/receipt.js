/*
 * 영수증 그리기: 작품 하나를 감열 프린터 폭(80mm=576점, 58mm=384점)에 맞는
 * 흑백 이미지(canvas)로 만듭니다. 한글 글꼴 문제 없이 어떤 ESC/POS 프린터에서도
 * 똑같이 나오도록 글자를 '그림'으로 인쇄합니다.
 */
window.Receipt = (() => {
  const SERIF = '"Gowun Batang", "Noto Serif KR", "Noto Serif CJK KR", "Nanum Myeongjo", serif';
  const SANS = '"Noto Sans KR", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const CAT_LABEL = { poem: '시', prose: '소설 · 수필', sijo: '옛 노래' };
  const LEN_LABEL = { short: '짧은 글', long: '긴 글' };
  /* 길이: 작품에 len이 있으면 그대로, 없으면 본문 글자 수(공백 제외)로 판정 */
  const LONG_CHARS = 200;
  function lenOf(w) {
    if (w.len === 'short' || w.len === 'long') return w.len;
    return String(w.text || '').replace(/\s/g, '').length >= LONG_CHARS ? 'long' : 'short';
  }

  /* 웹 글꼴은 글자 묶음별로 나뉘어 있어서, 인쇄할 글자를 미리 불러와야
     중간에 다른 글꼴이 섞이지 않습니다. */
  const BASE = '문학자판기 No.0123456789 생각한줄 시소설수필옛노래 짧은긴글 현대어로풀어옮김발췌 ✂-―·「」『』()~';
  function ensureFonts(work, extra = '') {
    if (!document.fonts) return Promise.resolve();
    const chars = BASE + extra + (work ? [work.title, work.author, work.life, work.source, work.intro, work.text,
      work.gloss, work.about, work.think, work.scene, work.note].filter(Boolean).join('') : '');
    const uniq = [...new Set(chars.replace(/\s/g, ''))].join('');
    const loads = [];
    for (const f of ['400 24px "Gowun Batang"', '700 24px "Gowun Batang"', '400 24px "Noto Sans KR"', '700 24px "Noto Sans KR"']) {
      loads.push(document.fonts.load(f, uniq).catch(() => {}));
    }
    return Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 3000))]);
  }

  /* 단어(어절) 단위로 줄을 나누고, 한 어절이 너무 길면 글자 단위로 자릅니다.
     두 번째 줄부터는 indent만큼 들여씁니다. */
  function wrap(ctx, text, maxW, indent) {
    const out = [];
    for (const para of String(text).split('\n')) {
      if (para.trim() === '') { out.push({ t: '', cont: false }); continue; }
      let line = '';
      let cont = false;
      const width = () => maxW - (cont ? indent : 0);
      const push = (t) => { out.push({ t, cont }); cont = true; };
      for (const tok of para.split(/(\s+)/)) {
        if (!tok) continue;
        const test = line + tok;
        if (ctx.measureText(test).width <= width()) { line = test; continue; }
        if (line.trim() !== '') { push(line.trimEnd()); line = tok.trimStart(); }
        else line = test.trimStart();
        while (line && ctx.measureText(line).width > width()) {
          let i = line.length;
          while (i > 1 && ctx.measureText(line.slice(0, i)).width > width()) i--;
          push(line.slice(0, i));
          line = line.slice(i);
        }
      }
      if (line.trim() !== '') push(line.trimEnd());
    }
    return out;
  }

  function fmtDate(d) {
    return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. (${'일월화수목금토'[d.getDay()]})`;
  }

  /**
   * @param work  작품 객체
   * @param o     { dots: 576|384, large: bool, school, footer, serial, date }
   */
  function render(work, o) {
    const W = o.dots || 576;
    const s = (W / 576) * (W < 576 ? 1.18 : 1) * (o.large ? 1.12 : 1);
    const M = Math.round(W * 0.045);
    const inner = W - M * 2;
    const ops = [];
    let y = Math.round(M * 0.8);

    const meas = document.createElement('canvas').getContext('2d');
    const font = (size, weight = 400, fam = SERIF) => `${weight} ${Math.round(size * s)}px ${fam}`;

    function text(str, { size = 24, weight = 400, fam = SERIF, align = 'left', lh = 1.6, indent = 0, after = 0 } = {}) {
      if (!str) return;
      const f = font(size, weight, fam);
      meas.font = f;
      const ind = indent ? Math.round(size * s * indent) : 0;
      const lineH = Math.round(size * s * lh);
      for (const l of wrap(meas, str, inner, ind)) {
        if (l.t === '') { y += Math.round(lineH * 0.6); continue; }
        ops.push({ k: 'text', t: l.t, f, align, x: l.cont ? ind : 0, y });
        y += lineH;
      }
      y += Math.round(after * s);
    }
    const gap = (n) => { y += Math.round(n * s); };
    function rule(dash) { gap(10); ops.push({ k: 'rule', y, dash }); gap(16); }
    function box(fn) {
      const top = y; gap(14); fn(); gap(6);
      ops.push({ k: 'box', y0: top, y1: y });
      gap(8);
    }

    // ── 머리
    text(o.school || '', { size: 22, weight: 700, fam: SANS, align: 'center', lh: 1.4 });
    text('문 학 자 판 기', { size: 34, weight: 700, align: 'center', lh: 1.4 });
    text(`No. ${String(o.serial || 1).padStart(4, '0')}  ·  ${fmtDate(o.date || new Date())}`,
      { size: 17, fam: SANS, align: 'center', lh: 1.4 });
    rule(true);

    // ── 제목
    text(`· ${CAT_LABEL[work.cat] || '문학'} · ${LEN_LABEL[lenOf(work)]} ·`, { size: 18, fam: SANS, align: 'center', lh: 1.5, after: 4 });
    text(work.title, { size: 38, weight: 700, align: 'center', lh: 1.35, after: 4 });
    text(work.author, { size: 24, align: 'center', lh: 1.4 });
    if (work.scene) text(`― ${work.scene} ―`, { size: 19, weight: 700, fam: SANS, align: 'center', lh: 1.5, after: 2 });
    gap(18);

    // ── 본문
    if (work.intro) { text(work.intro, { size: 18, fam: SANS, lh: 1.55, after: 14 }); }
    const note = work.note || (work.cat === 'sijo' ? '현대어로 옮김' : '');
    if (note) text(`(${note})`, { size: 16, fam: SANS, align: 'right', lh: 1.3, after: 6 });
    const isProse = work.cat === 'prose';
    text(work.text, { size: isProse ? 23 : 25, lh: isProse ? 1.7 : 1.75, indent: isProse ? 0 : 1 });
    if (work.gloss) {
      gap(10);
      for (const g of String(work.gloss).split(/\s*\/\s*/)) text(`* ${g}`, { size: 17, fam: SANS, lh: 1.5, indent: 1 });
    }
    gap(6);
    rule(false);

    // ── 작가
    text(`${work.author}${work.life ? ` (${work.life})` : ''}`, { size: 20, weight: 700, fam: SANS, lh: 1.5 });
    text(work.about, { size: 18, fam: SANS, lh: 1.55 });
    if (work.source) text(`「${work.title}」 ${work.source}`, { size: 16, fam: SANS, lh: 1.5 });
    gap(14);

    // ── 생각 한 줄
    if (work.think) {
      box(() => {
        text('생각 한 줄', { size: 18, weight: 700, fam: SANS, align: 'center', lh: 1.5, after: 2 });
        text(work.think, { size: 21, align: 'center', lh: 1.6 });
      });
    }

    // ── 꼬리
    gap(6);
    if (o.footer) text(o.footer, { size: 19, align: 'center', lh: 1.55 });
    text('✂ - - - - - - - - - - - - - - - -', { size: 14, fam: SANS, align: 'center', lh: 1.4 });
    y += M;

    // ── 그리기
    const c = document.createElement('canvas');
    c.width = W; c.height = Math.ceil(y / 8) * 8;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.textBaseline = 'top';
    for (const op of ops) {
      if (op.k === 'text') {
        g.font = op.f;
        g.textAlign = op.align;
        const x = op.align === 'center' ? W / 2 : op.align === 'right' ? W - M : M + op.x;
        g.fillText(op.t, x, op.y);
      } else if (op.k === 'rule') {
        g.lineWidth = Math.max(2, Math.round(2 * s));
        g.setLineDash(op.dash ? [Math.round(8 * s), Math.round(6 * s)] : []);
        g.beginPath(); g.moveTo(M, op.y); g.lineTo(W - M, op.y); g.stroke();
        g.setLineDash([]);
      } else if (op.k === 'box') {
        g.lineWidth = Math.max(2, Math.round(2 * s));
        g.strokeRect(M - 6, op.y0, inner + 12, op.y1 - op.y0);
      }
    }
    return c;
  }

  /* canvas → ESC/POS 래스터 명령(GS v 0). 대부분의 감열 프린터가 지원합니다. */
  function toEscPos(canvas, { cut = true, feed = 4, threshold = 160 } = {}) {
    const w = canvas.width, h = canvas.height, bw = Math.ceil(w / 8);
    const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    const parts = [Uint8Array.of(0x1b, 0x40)]; // ESC @ 초기화
    const CHUNK = 96; // 한 번에 보내는 줄 수(작은 버퍼 프린터 대비)
    for (let y0 = 0; y0 < h; y0 += CHUNK) {
      const rows = Math.min(CHUNK, h - y0);
      const buf = new Uint8Array(8 + bw * rows);
      buf.set([0x1d, 0x76, 0x30, 0x00, bw & 0xff, bw >> 8, rows & 0xff, rows >> 8]);
      for (let r = 0; r < rows; r++) {
        for (let x = 0; x < w; x++) {
          const i = ((y0 + r) * w + x) * 4;
          if (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < threshold) {
            buf[8 + r * bw + (x >> 3)] |= 0x80 >> (x & 7);
          }
        }
      }
      parts.push(buf);
    }
    parts.push(Uint8Array.of(0x1b, 0x64, feed)); // 종이 밀어내기
    if (cut) parts.push(Uint8Array.of(0x1d, 0x56, 0x42, 0x00)); // 자르기(커터 없는 기종은 무시)
    const len = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(len);
    let off = 0;
    for (const p of parts) { out.set(p, off); off += p.length; }
    return out;
  }

  return { render, toEscPos, ensureFonts, lenOf, CAT_LABEL, LEN_LABEL };
})();
