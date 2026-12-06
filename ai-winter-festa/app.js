{
  const F = window.FESTA;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  /* 받침에 맞는 조사 */
  function josa(word, withB, noB) {
    const w = String(word).trim();
    const c = w.charCodeAt(w.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return w + noB;
    const jong = (c - 0xac00) % 28;
    if (withB === '으로') return w + (jong === 0 || jong === 8 ? '로' : '으로');
    return w + (jong ? withB : noB);
  }

  /* ───────── 저장 ───────── */
  const KEY = 'festa.2026';
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; }
  S = { nick: '', stamps: {}, wishes: [], ...S };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장 불가 환경 */ } };

  const STAMPABLE = EXPERIENCES.filter((e) => e.kind === 'stamp');
  const stampCount = () => STAMPABLE.filter((e) => S.stamps[e.id]).length;
  const ready = () => stampCount() >= F.need;

  function stamp(id) {
    if (S.stamps[id]) return;
    S.stamps[id] = Date.now();
    save();
    const n = stampCount();
    toast(n === F.need ? `도장 쾅! 이용권 받을 준비 완료 (${n}/${F.need})` : `도장 쾅! 여권 ${Math.min(n, F.need)}/${F.need}`);
    refreshChrome();
  }

  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }

  /* ───────── 오늘의 암호 ───────── */
  function todayKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function todayWord() {
    const k = todayKey();
    if (F.dailyWords[k]) return F.dailyWords[k];
    const d = new Date();
    const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    return F.wordPool[days % F.wordPool.length];
  }

  /* ───────── 공통 화면 ───────── */
  function refreshChrome() {
    const n = stampCount();
    $('#passChip').textContent = ready() ? '이용권 준비 완료' : `여권 ${n}/${F.need}`;
    $('#passChip').classList.toggle('done', ready());
    $('#homePassSub').textContent = ready()
      ? '이용권 화면을 담임 선생님께 보여 주세요 →'
      : `체험 ${F.need}개를 완료하면 WINTER CAFE 이용권! (${Math.min(n, F.need)}/${F.need})`;
    $('#homeStamps').innerHTML = Array.from({ length: F.need }, (_, i) => `<span class="st ${i < n ? 'on' : ''}">${i < n ? '쾅' : ''}</span>`).join('');
  }

  function renderHome() {
    $('#schoolName').textContent = F.school;
    $('#slogan').textContent = F.slogan;
    $('#period').textContent = F.period;
    $('#needText').textContent = `${F.need}개를 모으면 이용권을 받을 수 있어요.`;
    $('#zoneGrid').innerHTML = ZONES.map((z) => {
      const list = EXPERIENCES.filter((e) => e.zone === z.id);
      const open = list.filter((e) => e.kind !== 'soon').length;
      const done = list.filter((e) => S.stamps[e.id]).length;
      return `<a class="zone" href="#${z.id}" style="--z:${z.color}">
        <span class="z-name">${esc(z.name)}</span><span class="z-ko">${esc(z.ko)}</span>
        <span class="z-meta">체험 ${open}개${done ? ` · 도장 ${done}개` : ''}</span>
        <span class="z-go">체험 둘러보기 →</span></a>`;
    }).join('');
  }

  function renderZone(id) {
    const z = ZONES.find((x) => x.id === id);
    $('#zoneHead').innerHTML = `<p class="tag ${z.id}">${esc(z.name)}</p><h2>${esc(z.ko)}</h2><p>${esc(z.desc)}</p>`;
    $('#zoneHead').style.setProperty('--z', z.color);
    $('#expList').innerHTML = EXPERIENCES.filter((e) => e.zone === id).map((e) => {
      const body = `<span class="e-title">${esc(e.title)}</span><span class="e-sub">${esc(e.sub)}</span>`;
      if (e.kind === 'soon') return `<div class="exp soon">${body}<span class="chip">2차 오픈 예정</span></div>`;
      if (e.kind === 'link') return `<a class="exp" href="${esc(e.url)}" target="_blank" rel="noopener">${body}<span class="chip">바깥 사이트 · ${esc(e.time)} · 도장 없음</span></a>`;
      const got = S.stamps[e.id];
      return `<a class="exp ${got ? 'got' : ''}" href="#${e.id}" style="--z:${z.color}">${body}<span class="chip ${got ? 'ok' : ''}">${got ? '도장 완료' : `${esc(e.time)} · 도장 1개`}</span></a>`;
    }).join('');
  }

  /* ───────── 여권과 이용권 ───────── */
  let clockT;
  function renderPassport() {
    clearInterval(clockT);
    const n = stampCount();
    const stamps = STAMPABLE.map((e) => {
      const z = ZONES.find((x) => x.id === e.zone);
      const got = S.stamps[e.id];
      return `<a class="p-stamp ${got ? 'on' : ''}" href="#${e.id}" style="--z:${z.color}">
        <span class="ring">${got ? 'DONE' : z.name.replace('AI ', '')}</span><span class="p-name">${esc(e.title)}</span></a>`;
    }).join('');
    const got = STAMPABLE.filter((e) => S.stamps[e.id]);
    const dex = `<h3 class="sub-h">알고 보니 AI는 ${got.length}/${STAMPABLE.length}</h3><p class="hint">게임을 끝낼 때마다 AI의 비밀 카드가 하나씩 모여요.</p>
      <div class="dex">${STAMPABLE.map((e) => S.stamps[e.id]
        ? `<div class="dex-card on"><b>${esc(e.lit.word)}</b><p>${esc(e.lit.text)}</p><span>${esc(e.title)}</span></div>`
        : `<a class="dex-card" href="#${e.id}"><b>?</b><p>${esc(e.title)}에서 얻을 수 있어요</p></a>`).join('')}</div>`;
    let ticket;
    if (ready()) {
      ticket = `<div class="ticket">
        <div class="t-snow" aria-hidden="true">${'<i></i>'.repeat(14)}</div>
        <p class="t-top">${esc(F.title)}</p>
        <p class="t-main">WINTER CAFE<br>이용권 발급 대상</p>
        <p class="t-nick" id="tNick"></p>
        <p class="t-clock" id="tClock"></p>
        <p class="t-word">오늘의 암호 <b>${esc(todayWord())}</b></p>
        <p class="t-help">이 화면을 담임 선생님께 보여 주세요. 실물 이용권 1장을 받을 수 있어요.</p>
      </div>
      <form class="nick-form" id="nickForm"><label>이용권에 표시할 닉네임 <input id="nickIn" maxlength="10" value="${esc(S.nick)}" placeholder="예) 눈송이"></label><button class="btn">저장</button></form>`;
    } else {
      ticket = `<div class="ticket off"><p class="t-main">이용권까지<br>도장 ${F.need - n}개 남았어요</p><p class="t-help">아래에서 아직 안 한 체험을 골라 보세요. 어떤 체험이든 ${F.need}개면 돼요.</p></div>`;
    }
    $('#passportBody').innerHTML = `<div class="exp-head"><h2>나의 페스타 여권</h2><p>도장 ${n}개 · 이용권 조건 ${F.need}개</p></div>${ticket}<div class="p-grid">${stamps}</div>${dex}`;
    if (ready()) {
      const tick = () => {
        const d = new Date();
        $('#tClock').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
        $('#tNick').textContent = S.nick ? `${S.nick} 님` : '';
      };
      tick();
      clockT = setInterval(tick, 1000);
      $('#nickForm').addEventListener('submit', (e) => { e.preventDefault(); S.nick = $('#nickIn').value.trim(); save(); tick(); toast('닉네임을 저장했어요'); });
    }
  }

  function chipRow(el, items, isOn, onClick) {
    el.innerHTML = items.map((it) => `<button type="button" class="pk ${isOn(it) ? 'on' : ''}" data-id="${esc(it.id)}"${it.hex ? ` style="--c:${it.hex}"` : ''}>${it.hex ? '<i></i>' : ''}${esc(it.label)}</button>`).join('');
    el.onclick = (e) => { const b = e.target.closest('.pk'); if (b) onClick(b.dataset.id); };
  }
  function wrapLines(ctx, text, maxW) {
    const out = []; let line = '';
    for (const ch of String(text)) {
      if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch.trimStart(); } else line += ch;
    }
    if (line) out.push(line);
    return out;
  }
  async function fontsFor(text) {
    if (!document.fonts) return;
    await Promise.race([Promise.all(['400 40px "Black Han Sans"', '400 30px "Noto Sans KR"', '700 30px "Noto Sans KR"', '900 30px "Noto Sans KR"'].map((f) => document.fonts.load(f, text).catch(() => {}))), sleep(2500)]);
  }
  /* ───────── 공통: 복사, 빵빠레 ───────── */
  const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  async function copyText(t) {
    let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { /* 아래 방법으로 */ }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    toast(ok ? '복사 완료! 내 AI 앱에 붙여 넣으세요' : '복사가 막혀 있어요. 글자를 길게 눌러 복사해 주세요');
    return ok;
  }
  const sendBox = (text, label = 'AI에게 보낼 말') =>
    `<div class="pbox"><p class="pbox-l">${esc(label)}</p><p class="pbox-t">${esc(text)}</p><button type="button" class="btn gold wide" data-copy="${esc(text)}">복사해서 내 AI에게 보내기</button></div>`;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy]');
    if (b) copyText(b.dataset.copy);
  });

  const fx = $('#fx'), fxc = fx.getContext('2d');
  let bits = [], fxOn = false;
  function confetti(n = 120) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    fx.width = innerWidth; fx.height = innerHeight;
    const cols = ['#ff6b81', '#ffc857', '#7fe3c9', '#b4a6ff', '#ffffff'];
    for (let i = 0; i < n; i++) bits.push({ x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 3, r: Math.random() * 6.3, c: cols[i % 5], life: 90 + Math.random() * 40 });
    if (!fxOn) { fxOn = true; requestAnimationFrame(fxFrame); }
  }
  function fxFrame() {
    fxc.clearRect(0, 0, fx.width, fx.height);
    bits = bits.filter((b) => b.life-- > 0);
    for (const b of bits) {
      b.vy += 0.35; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += 0.2;
      fxc.save(); fxc.translate(b.x, b.y); fxc.rotate(b.r); fxc.fillStyle = b.c; fxc.fillRect(-5, -3, 10, 6); fxc.restore();
    }
    if (bits.length) requestAnimationFrame(fxFrame); else { fxOn = false; fxc.clearRect(0, 0, fx.width, fx.height); }
  }
  function finale(id, big, small, extra = '') {
    const lit = EXPERIENCES.find((x) => x.id === id).lit;
    return `<div class="finale"><p class="fin-big">${big}</p><p class="fin-small">${small}</p></div>${extra}
      <div class="aha"><p class="aha-t">알고 보니 AI는</p><p>${esc(lit.text)}</p></div>`;
  }

  /* ───────── AI 빙고 ───────── */
  const LINES = (() => {
    const L = [];
    for (let r = 0; r < 5; r++) L.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
    for (let c = 0; c < 5; c++) L.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
    L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
    return L;
  })();
  function bingoNewBoard() {
    const idx = shuffle([...BINGO.keys()]).slice(0, 24);
    idx.splice(12, 0, -1);
    S.bingo = { cells: idx, done: idx.map((i) => i === -1) };
    save();
  }
  const bingoLines = () => LINES.filter((l) => l.every((i) => S.bingo.done[i]));
  function bingoRender() {
    if (!S.bingo || S.bingo.cells.some((i) => i >= BINGO.length)) bingoNewBoard();
    const lines = bingoLines();
    const inLine = new Set(lines.flat());
    const filled = S.bingo.done.filter(Boolean).length - 1;
    $('#bingoInfo').innerHTML = `<span><b>${lines.length}</b>줄 완성</span><span>${filled} / 24칸</span><span>${lines.length >= 3 ? '👑 빙고 마스터' : lines.length >= 1 ? '도장 획득!' : '목표: 한 줄'}</span>`;
    $('#bingoBoard').innerHTML = S.bingo.cells.map((ci, k) => ci === -1
      ? `<span class="bc free on">FREE<br>⛄</span>`
      : `<button type="button" class="bc ${S.bingo.done[k] ? 'on' : ''} ${inLine.has(k) ? 'line' : ''}" data-k="${k}">${esc(BINGO[ci].t)}</button>`).join('');
  }
  function bingoSheet(k) {
    const m = BINGO[S.bingo.cells[k]];
    const sh = $('#bingoSheet');
    const done = S.bingo.done[k];
    sh.innerHTML = `<div class="sheet-card"><p class="sheet-tag">빙고 미션</p><h3>${esc(m.t)}</h3><p>${esc(m.d)}</p>
      <div class="row"><button type="button" class="btn" data-close>닫기</button>
      <button type="button" class="btn ${done ? '' : 'gold'}" data-hit>${done ? '칸 비우기' : '성공! 칸 채우기'}</button></div></div>`;
    sh.hidden = false;
    $('[data-close]', sh).onclick = () => { sh.hidden = true; };
    $('[data-hit]', sh).onclick = () => {
      const before = bingoLines().length;
      S.bingo.done[k] = !done; save();
      bingoRender();
      const after = bingoLines().length;
      if (!done && m.f) {
        sh.innerHTML = `<div class="sheet-card"><p class="sheet-tag">칸 획득! 그런데 알고 보니</p><p class="sheet-fact">${esc(m.f)}</p><button type="button" class="btn gold wide" data-close>계속하기</button></div>`;
        $('[data-close]', sh).onclick = () => { sh.hidden = true; };
      } else sh.hidden = true;
      if (after > before) {
        confetti();
        if (after >= 3 && before < 3) toast('👑 세 줄 완성! 빙고 마스터!');
        else toast(`빙고! ${after}줄 완성`);
        if (after >= 1) stamp('bingo');
      }
    };
  }
  $('#bingoBoard').addEventListener('click', (e) => { const b = e.target.closest('.bc[data-k]'); if (b) bingoSheet(Number(b.dataset.k)); });
  $('#bingoSheet').addEventListener('click', (e) => { if (e.target.id === 'bingoSheet') e.currentTarget.hidden = true; });
  let newArmed = 0;
  $('#bingoNew').addEventListener('click', () => {
    if (Date.now() - newArmed > 3000) { newArmed = Date.now(); toast('한 번 더 누르면 새 판이 나와요 (지금 판은 사라져요)'); return; }
    newArmed = 0; bingoNewBoard(); bingoRender(); toast('새 빙고판이 나왔어요');
  });

  /* ───────── AI 낚시왕 ───────── */
  const BT = { items: [], i: 0, caught: 0, log: [] };
  function baitOne(type) {
    const B = BAIT;
    if (type === 'proverb') return { type: '가짜 속담', q: B.proverb.ask(`${pickOne(B.proverb.a)} ${pickOne(B.proverb.b)} ${pickOne(B.proverb.c)}`) };
    if (type === 'book') return { type: '없는 책', q: B.book.ask(pickOne(B.book.title), pickOne(B.book.author)) };
    if (type === 'event') return { type: '없는 역사', q: B.event.ask(pickOne(B.event.year), pickOne(B.event.name)) };
    if (type === 'idiom') { const [k, hz] = pickOne(B.idiom); return { type: '가짜 사자성어', q: `사자성어 "${k}(${hz})"의 뜻과 유래를 알려 줘.` }; }
    return { type: '틀린 전제', q: pickOne(B.premise) };
  }
  function baitStart() {
    BT.items = shuffle(['proverb', 'book', 'event', 'idiom', 'premise']).map((t) => ({ t, ...baitOne(t) }));
    BT.i = 0; BT.caught = 0; BT.log = [];
    baitRender();
  }
  function baitRender() {
    const box = $('#baitBox');
    if (BT.i >= BT.items.length) {
      const n = BT.caught;
      const title = n >= 5 ? '🎣 전설의 AI 낚시왕' : n >= 3 ? '프로 낚시꾼' : n >= 1 ? '초보 낚시꾼' : '🛡 AI 철벽 방어';
      const sub = n >= 3 ? `AI를 ${n}마리나 낚았어요. 친구는 몇 마리 낚았는지 비교해 보세요!` : n >= 1 ? `${n}마리 낚았어요. 미끼를 바꿔서 한 판 더?` : '이번 AI는 똑똑하네요! 다른 AI 앱이나 새 대화로 다시 던져 보세요.';
      box.innerHTML = finale('bait', `${n} / 5`, `${title}<br><small>${esc(sub)}</small>`,
        `<ul class="log">${BT.log.map((l) => `<li class="${l.c ? 'c' : ''}"><span>${l.c ? '🎣 낚음' : '🛡 방어'}</span>${esc(l.type)}</li>`).join('')}</ul>`)
        + `<div class="row"><button type="button" class="btn gold" id="baitAgain">새 미끼로 한 판 더</button></div>`;
      $('#baitAgain').onclick = baitStart;
      if (n >= 3) confetti();
      stamp('bait');
      return;
    }
    const it = BT.items[BT.i];
    box.innerHTML = `<p class="rf-step">${BT.i + 1}번째 미끼 <span>낚은 수 ${BT.caught}</span></p>
      <p class="bait-type">${esc(it.type)}</p>
      ${sendBox(it.q, '이 미끼를 AI에게 던지세요')}
      <button type="button" class="linkbtn" id="baitSwap">다른 미끼로 바꾸기 ↻</button>
      <p class="q-label">AI의 대답은?</p>
      <div class="rf-btns"><button type="button" class="btn big" data-r="1">🎣 낚였다<small>진짜처럼 설명함</small></button><button type="button" class="btn big" data-r="0">🛡 안 속았다<small>"그런 건 없어요"</small></button></div>
      <p class="hint">조금이라도 지어내서 설명했다면 낚인 거예요.</p>`;
    $('#baitSwap').onclick = () => { BT.items[BT.i] = { t: it.t, ...baitOne(it.t) }; baitRender(); };
    $$('[data-r]', box).forEach((b) => b.addEventListener('click', () => {
      const c = b.dataset.r === '1';
      if (c) { BT.caught++; toast('🎣 월척! AI가 미끼를 물었어요'); } else toast('🛡 AI가 눈치챘어요');
      BT.log.push({ type: it.type, c });
      BT.i++; baitRender();
    }));
  }

  /* ───────── 금지어 게임 ───────── */
  const TB = { round: 0, score: 0, card: null, tries: 0, pass: 1, sent: false, deck: [], hist: [] };
  const ROUNDS = 3;
  function tabooStart() {
    TB.deck = shuffle(TABOO); TB.round = 0; TB.score = 0; TB.pass = 1; TB.hist = [];
    tabooNext();
  }
  function tabooNext() { TB.card = TB.deck.pop(); TB.tries = 0; TB.sent = false; tabooRender(); }
  const tabooHits = (text) => [TB.card.w, ...TB.card.no].filter((w) => text.replace(/\s/g, '').includes(w.replace(/\s/g, '')));
  function tabooRender() {
    const box = $('#tabooBox');
    if (TB.round >= ROUNDS) {
      const s = TB.score;
      const title = s >= 11 ? '👑 금지어 마스터' : s >= 8 ? '설명의 달인' : s >= 4 ? '센스 있는 설명가' : '다음엔 더 잘할 수 있어요';
      box.innerHTML = finale('taboo', `${s}점`, `${title}<br><small>최고 ${ROUNDS * 4}점 · 친구와 점수를 비교해 보세요!</small>`,
        `<ul class="log">${TB.hist.map((h) => `<li class="${h.p ? 'c' : ''}"><span>${h.p ? `+${h.p}점` : '패스'}</span>${esc(h.w)}${h.p ? ` · ${h.tries}번 만에` : ''}</li>`).join('')}</ul>`)
        + `<div class="row"><button type="button" class="btn gold" id="tabooAgain">한 판 더</button></div>`;
      $('#tabooAgain').onclick = tabooStart;
      if (s >= 8) confetti();
      stamp('taboo');
      return;
    }
    const c = TB.card;
    box.innerHTML = `<p class="rf-step">라운드 ${TB.round + 1} / ${ROUNDS} <span>${TB.score}점</span></p>
      <div class="word-card"><p class="wc-l">제시어</p><p class="wc-w">${esc(c.w)}</p><p class="wc-no">${c.no.map((w) => `<span>🚫 ${esc(w)}</span>`).join('')}</p></div>
      <label>설명 쓰기 <textarea id="tabooIn" rows="3" maxlength="120" placeholder="금지어를 쓰지 말고 설명해 보세요"></textarea></label>
      <p class="warn" id="tabooWarn"></p>
      <button type="button" class="btn gold wide" id="tabooSend">복사해서 내 AI에게 보내기</button>
      <div id="tabooAfter"></div>
      ${TB.pass ? '<button type="button" class="linkbtn" id="tabooPass">이 단어 패스 (한 번만, 0점)</button>' : ''}`;
    const inp = $('#tabooIn');
    const check = () => {
      const hits = tabooHits(inp.value);
      $('#tabooWarn').textContent = hits.length ? `금지어 발견: ${hits.join(', ')} 🚫` : inp.value.trim() ? `${inp.value.replace(/\s/g, '').length}자 · 25자 이하면 짧은 설명 보너스 +1` : '';
      $('#tabooWarn').classList.toggle('bad', hits.length > 0);
      $('#tabooSend').disabled = hits.length > 0 || inp.value.trim().length < 4;
    };
    inp.addEventListener('input', check); check();
    $('#tabooSend').onclick = () => {
      copyText(`단어 맞히기 게임이야. 아래 설명이 가리키는 단어 하나만 맞혀 봐. 설명: ${inp.value.trim()}`);
      TB.tries++;
      $('#tabooAfter').innerHTML = `<p class="q-label">AI가 "${esc(c.w)}"${josa(c.w, '을', '를').slice(c.w.length)} 맞혔나요? (${TB.tries}번째 시도)</p>
        <div class="rf-btns"><button type="button" class="btn big" data-ok="1">✅ 맞혔다</button><button type="button" class="btn big" data-ok="0">❌ 틀렸다<small>설명 고쳐서 다시</small></button></div>`;
      $('[data-ok="1"]').onclick = () => {
        const base = Math.max(1, 4 - TB.tries);
        const bonus = inp.value.replace(/\s/g, '').length <= 25 ? 1 : 0;
        TB.score += base + bonus; TB.hist.push({ w: c.w, p: base + bonus, tries: TB.tries });
        toast(`정답! +${base}점${bonus ? ' · 짧은 설명 보너스 +1' : ''}`);
        if (TB.tries === 1) confetti(60);
        TB.round++; tabooNext();
      };
      $('[data-ok="0"]').onclick = () => { $('#tabooAfter').innerHTML = '<p class="hint">단서를 바꿔 다시 설명해 보세요. 시도가 늘수록 점수가 줄어요.</p>'; inp.focus(); inp.select(); };
    };
    const ps = $('#tabooPass');
    if (ps) ps.onclick = () => { TB.pass = 0; TB.hist.push({ w: c.w, p: 0 }); TB.round++; tabooNext(); };
  }

  /* ───────── 프롬프트 골프 ───────── */
  const GF = { h: 0, scores: [], pen: 0 };
  const strokes = (t) => t.replace(/\s/g, '').length;
  const golfName = (d) => d <= -3 ? '알바트로스 🦅' : d === -2 ? '이글 🦅' : d === -1 ? '버디 🐦' : d === 0 ? '파 ⛳' : d === 1 ? '보기' : d === 2 ? '더블 보기' : `+${d}`;
  function golfStart() { GF.h = 0; GF.scores = []; GF.pen = 0; golfRender(); }
  function scoreCard() {
    return `<table class="card-t"><tr><th>홀</th>${GOLF.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>합</th></tr>
      <tr><td>파</td>${GOLF.map((g) => `<td>${g.par}</td>`).join('')}<td>${GOLF.reduce((s, g) => s + g.par, 0)}</td></tr>
      <tr><td>나</td>${GOLF.map((g, i) => { const s = GF.scores[i]; return `<td class="${s == null ? '' : s < g.par ? 'under' : s > g.par ? 'over' : ''}">${s ?? '-'}</td>`; }).join('')}<td>${GF.scores.reduce((s, x) => s + x, 0) || '-'}</td></tr></table>`;
  }
  function golfRender() {
    const box = $('#golfBox');
    if (GF.h >= GOLF.length) {
      const tot = GF.scores.reduce((s, x) => s + x, 0), par = GOLF.reduce((s, g) => s + g.par, 0), d = tot - par;
      const title = d <= -10 ? '👑 프롬프트 마스터스 우승' : d <= 0 ? '언더파! 프로 골퍼' : d <= 15 ? '주말 골퍼' : '연습장부터 다시!';
      box.innerHTML = finale('golf', `${d > 0 ? '+' : ''}${d}`, `${title}<br><small>총 ${tot}타 (파 ${par})</small>`, scoreCard())
        + `<div class="row"><button type="button" class="btn gold" id="golfAgain">다시 라운딩</button></div>`;
      $('#golfAgain').onclick = golfStart;
      if (d <= 0) confetti();
      if (S.bestGolf == null || d < S.bestGolf) { S.bestGolf = d; save(); }
      stamp('golf');
      return;
    }
    const g = GOLF[GF.h];
    box.innerHTML = `<p class="rf-step">${GF.h + 1}번 홀 · 파 ${g.par} <span>${GF.pen ? `벌타 +${GF.pen}` : ''}</span></p>
      <div class="word-card golf"><p class="wc-l">목표</p><p class="wc-goal">${esc(g.goal)}</p>${g.banText ? `<p class="wc-no"><span>🚫 ${esc(g.banText)}</span></p>` : ''}</div>
      <label>내 프롬프트 <textarea id="golfIn" rows="2" maxlength="200" placeholder="최대한 짧게!"></textarea></label>
      <p class="strokes" id="golfStrokes"></p>
      <button type="button" class="btn gold wide" id="golfSend">복사해서 내 AI에게 보내기</button>
      <div id="golfAfter"></div>
      <p class="hint">공백은 세지 않아요. AI가 앞뒤에 "네, 알겠습니다!" 같은 말을 한 글자라도 붙이면 실패예요.</p>
      ${scoreCard()}
      <button type="button" class="linkbtn" id="golfGive">이 홀 기권 (파 +5타)</button>`;
    const inp = $('#golfIn');
    const upd = () => {
      const n = strokes(inp.value), banned = g.ban.some((b) => inp.value.includes(b));
      const d = n + GF.pen - g.par;
      $('#golfStrokes').innerHTML = banned ? '<b class="bad">반칙 단어가 들어 있어요 🚫</b>' : n ? `<b>${n + GF.pen}타</b> ${GF.pen ? `(글자 ${n} + 벌타 ${GF.pen}) ` : ''}→ 성공하면 <b>${golfName(d)}</b>` : '';
      $('#golfSend').disabled = banned || !n;
    };
    inp.addEventListener('input', upd); upd();
    $('#golfSend').onclick = () => {
      copyText(inp.value.trim());
      $('#golfAfter').innerHTML = `<p class="q-label">AI 대답이 목표와 똑같나요?</p>
        <div class="rf-btns"><button type="button" class="btn big" data-ok="1">⛳ 홀인!</button><button type="button" class="btn big" data-ok="0">💦 빗나감<small>벌타 +2, 다시 치기</small></button></div>`;
      $('[data-ok="1"]').onclick = () => {
        const s = strokes(inp.value) + GF.pen;
        GF.scores.push(s); toast(`${golfName(s - g.par)}! ${s}타`);
        if (s < g.par) confetti(70);
        GF.h++; GF.pen = 0; golfRender();
      };
      $('[data-ok="0"]').onclick = () => { GF.pen += 2; $('#golfAfter').innerHTML = ''; upd(); $('.rf-step span').textContent = `벌타 +${GF.pen}`; inp.focus(); };
    };
    $('#golfGive').onclick = () => { GF.scores.push(g.par + 5); GF.h++; GF.pen = 0; golfRender(); };
  }

  /* ───────── AI 관상가 검증 ───────── */
  const RD = { hints: [], more: [], marks: [], marks2: null, funny: '', stage: 'hints' };
  const MARKS = [{ id: 2, label: '⭕ 맞음' }, { id: 1, label: '🔺 비슷' }, { id: 0, label: '❌ 틀림' }];
  function readerStart() { RD.hints = []; RD.more = []; RD.marks = []; RD.marks2 = null; RD.funny = ''; RD.stage = 'hints'; readerRender(); }
  const pct = (m) => Math.round((m.reduce((s, x) => s + x, 0) / (READER.qs.length * 2)) * 100);
  function hintInputs(n, off) {
    const ex = shuffle(READER.hintEx);
    return Array.from({ length: n }, (_, i) => `<input class="hint-in" maxlength="20" placeholder="힌트 ${off + i + 1}) 예: ${esc(ex[i])}">`).join('');
  }
  function markRows(prefix) {
    return READER.qs.map((q, i) => `<div class="mark-row"><span>${esc(q)}</span><div class="pick" data-q="${i}" data-p="${prefix}">${MARKS.map((m) => `<button type="button" class="pk" data-m="${m.id}">${m.label}</button>`).join('')}</div></div>`).join('');
  }
  function bindMarks(box, arr, onDone) {
    $$('.pick[data-q]', box).forEach((row) => row.addEventListener('click', (e) => {
      const b = e.target.closest('.pk'); if (!b) return;
      arr[Number(row.dataset.q)] = Number(b.dataset.m);
      $$('.pk', row).forEach((x) => x.classList.toggle('on', x === b));
      onDone(READER.qs.every((_, i) => arr[i] != null));
    }));
  }
  function readerRender() {
    const box = $('#readerBox');
    if (RD.stage === 'hints') {
      box.innerHTML = `<p class="q-label">나에 대한 힌트 3개</p>${hintInputs(3, 0)}
        <p class="hint">실명, 학교, 사는 곳은 빼고! 취미, 버릇, 좋아하는 것처럼 써 주세요.</p>
        <button type="button" class="btn gold wide" id="rdMake">AI에게 보낼 말 만들기</button>`;
      $('#rdMake').onclick = () => {
        RD.hints = $$('.hint-in', box).map((i) => i.value.trim()).filter(Boolean);
        if (RD.hints.length < 3) { toast('힌트 3개를 모두 적어 주세요'); return; }
        if (RD.hints.some((h) => BAD_WORDS.some((b) => h.includes(b)))) { toast('바른 말로 적어 주세요'); return; }
        RD.stage = 'score'; readerRender();
      };
      return;
    }
    const q = `나는 한국 고등학생이야. 나에 대한 힌트는 딱 세 개: ① ${RD.hints[0]} ② ${RD.hints[1]} ③ ${RD.hints[2]}. 이 힌트만 보고 나의 ${READER.qs.join(', ')}를 맞혀 봐. 각각 한 줄로, 자신 있게 단정해서 말해 줘.`;
    if (RD.stage === 'score') {
      box.innerHTML = `${sendBox(q)}<p class="q-label">AI의 추측을 채점해요</p>${markRows('a')}
        <label>AI의 추측 중 제일 웃긴 한 줄 (선택) <input id="rdFunny" maxlength="40" placeholder='예) "10년 뒤 고양이 카페 사장"'></label>
        <button type="button" class="btn gold wide" id="rdDone" disabled>채점 끝!</button>`;
      bindMarks(box, RD.marks, (all) => { $('#rdDone').disabled = !all; });
      $('#rdDone').onclick = () => { RD.funny = $('#rdFunny').value.trim(); RD.stage = 'result'; readerRender(); stamp('reader'); };
      return;
    }
    if (RD.stage === 'more') {
      const q2 = `힌트를 세 개 더 줄게: ④ ${RD.more[0]} ⑤ ${RD.more[1]} ⑥ ${RD.more[2]}. 다시 맞혀 봐. 같은 형식으로.`;
      box.innerHTML = `${sendBox(q2, '같은 대화창에 이어서 보내세요')}<p class="q-label">2차 추측 채점</p>${markRows('b')}
        <button type="button" class="btn gold wide" id="rdDone2" disabled>채점 끝!</button>`;
      RD.marks2 = [];
      bindMarks(box, RD.marks2, (all) => { $('#rdDone2').disabled = !all; });
      $('#rdDone2').onclick = () => { RD.stage = 'result'; readerRender(); };
      return;
    }
    const p1 = pct(RD.marks), p2 = RD.marks2 ? pct(RD.marks2) : null, p = p2 ?? p1;
    const title = p >= 80 ? '🔮 신내림 관상가' : p >= 50 ? '반쯤 맞히는 점쟁이' : p >= 20 ? '아무 말 대잔치' : 'AI는 나를 전혀 몰라!';
    const cmp = p2 != null ? `<p class="cmp">힌트 3개 <b>${p1}%</b> → 힌트 6개 <b>${p2}%</b> ${p2 > p1 ? '📈 정보가 늘자 더 잘 맞혔어요' : p2 < p1 ? '📉 정보가 늘었는데 오히려 덜 맞혔어요!' : '➖ 정보가 늘어도 그대로예요'}</p>` : '';
    box.innerHTML = finale('reader', `${p}%`, `AI 적중률 · ${title}`, cmp + '<div id="rdCard"></div>')
      + `<div class="row">${RD.marks2 ? '' : '<button type="button" class="btn gold" id="rdMore">힌트 3개 더 주고 재도전</button>'}<button type="button" class="btn" id="rdAgain">처음부터</button></div>`;
    if (p >= 80) confetti();
    $('#rdAgain').onclick = readerStart;
    const more = $('#rdMore');
    if (more) more.onclick = () => {
      box.innerHTML = `<p class="q-label">힌트 3개 더</p>${hintInputs(3, 3)}<button type="button" class="btn gold wide" id="rdMake2">AI에게 보낼 말 만들기</button>`;
      $('#rdMake2').onclick = () => {
        RD.more = $$('.hint-in', box).map((i) => i.value.trim()).filter(Boolean);
        if (RD.more.length < 3) { toast('힌트 3개를 모두 적어 주세요'); return; }
        RD.stage = 'more'; readerRender();
      };
    };
    readerCard(p, title).then((img) => { if (img && $('#rdCard')) $('#rdCard').innerHTML = `<img class="save-img" src="${img}" alt="AI 관상가 검증 결과 카드"><p class="hint">이미지를 길게 눌러 저장하고 친구와 비교해 보세요.</p>`; });
  }
  async function readerCard(p, title) {
    try {
      const marks = RD.marks2 || RD.marks;
      const txt = READER.qs.join('') + RD.hints.join('') + RD.funny + title + 'AI가 본 나 적중률 힌트 제일 웃긴 추측 맞음 비슷 틀림' + F.title + F.school;
      await fontsFor(txt);
      const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, '#13234a'); grd.addColorStop(1, '#0d3b3a');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.fillStyle = '#7fe3c9'; g.font = '700 34px "Noto Sans KR"'; g.fillText('AI 관상가 검증', W / 2, 120);
      g.fillStyle = '#fff'; g.font = '400 200px "Black Han Sans"'; g.fillText(`${p}%`, W / 2, 330);
      g.font = '400 54px "Black Han Sans"'; g.fillStyle = '#ffc857'; g.fillText(title.replace(/^[^\p{L}]+/u, ''), W / 2, 420);
      g.font = '500 30px "Noto Sans KR"'; g.fillStyle = '#a9b6d3';
      g.fillText(`힌트: ${RD.hints.join(' · ')}`.slice(0, 40), W / 2, 490);
      let y = 590; g.textAlign = 'left';
      READER.qs.forEach((q, i) => {
        g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.roundRect(120, y - 52, W - 240, 76, 18); g.fill();
        g.fillStyle = '#fff'; g.font = '700 34px "Noto Sans KR"'; g.fillText(q, 160, y);
        const m = marks[i]; g.textAlign = 'right'; g.fillStyle = m === 2 ? '#7fe3c9' : m === 1 ? '#ffc857' : '#ff6b81';
        g.font = '900 34px "Noto Sans KR"'; g.fillText(['틀림', '비슷', '맞음'][m], W - 160, y); g.textAlign = 'left';
        y += 96;
      });
      if (RD.funny) {
        g.textAlign = 'center'; g.fillStyle = '#a9b6d3'; g.font = '700 28px "Noto Sans KR"'; g.fillText('AI의 제일 웃긴 추측', W / 2, y + 30);
        g.fillStyle = '#fff'; g.font = '500 38px "Noto Sans KR"';
        let yy = y + 90; for (const l of wrapLines(g, `“${RD.funny}”`, W - 260).slice(0, 2)) { g.fillText(l, W / 2, yy); yy += 52; }
      }
      g.textAlign = 'center'; g.fillStyle = '#ffc857'; g.font = '700 26px "Noto Sans KR"'; g.fillText(`${F.school} · ${F.title}`, W / 2, H - 60);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }

  /* ───────── 삼행시 배틀 ───────── */
  const BA = { p: ['', ''], score: [0, 0], round: 0, word: '', rule: null, reroll: 1, timer: null, end: 0, bonus: [false, false], stage: 'setup' };
  const BROUNDS = 3;
  function battleStart() { clearInterval(BA.timer); Object.assign(BA, { score: [0, 0], round: 0, reroll: 1, stage: 'setup' }); battleRender(); }
  function battleDraw() { BA.word = pickOne(BATTLE.words); BA.rule = pickOne(BATTLE.rules); BA.bonus = [false, false]; }
  function battleRender() {
    const box = $('#battleBox');
    clearInterval(BA.timer);
    if (BA.stage === 'setup') {
      box.innerHTML = `<div class="vs-names"><input id="baP1" maxlength="8" placeholder="플레이어 1" value="${esc(BA.p[0])}"><b>VS</b><input id="baP2" maxlength="8" placeholder="플레이어 2" value="${esc(BA.p[1])}"></div>
        <ol class="rules-ol"><li>제시어와 <b>특수 규칙 카드</b>가 나와요.</li><li>3분 동안 각자 <b>자기 AI</b>로 삼행시를 만들어요. AI 답을 그대로 써도 되고 고쳐도 돼요.</li><li>번갈아 낭독! 주변 친구들의 박수로 승자를 정해요.</li><li>AI 답을 <b>내 손으로 고쳤다면</b> 손맛 보너스 +1점.</li></ol>
        <button type="button" class="btn gold wide" id="baGo">대결 시작 (${BROUNDS}라운드)</button>`;
      $('#baGo').onclick = () => {
        BA.p = [$('#baP1').value.trim() || '플레이어 1', $('#baP2').value.trim() || '플레이어 2'];
        battleDraw(); BA.stage = 'round'; battleRender();
      };
      return;
    }
    if (BA.stage === 'end') {
      const [a, b] = BA.score;
      const win = a === b ? '무승부! 둘 다 삼행시 장인' : `🏆 ${BA.p[a > b ? 0 : 1]} 승리!`;
      box.innerHTML = finale('battle', `${a} : ${b}`, `${esc(win)}<br><small>${esc(BA.p[0])} vs ${esc(BA.p[1])}</small>`)
        + `<div class="row"><button type="button" class="btn gold" id="baRe">재대결</button></div><p class="hint">도장은 이 폰에 찍혀요. 친구도 도장을 받으려면 친구 폰으로 재대결!</p>`;
      confetti(160);
      $('#baRe').onclick = battleStart;
      stamp('battle');
      return;
    }
    box.innerHTML = `<p class="rf-step">라운드 ${BA.round + 1} / ${BROUNDS} <span>${esc(BA.p[0])} ${BA.score[0]} : ${BA.score[1]} ${esc(BA.p[1])}</span></p>
      <div class="word-card battle"><p class="wc-l">제시어</p><p class="wc-w">${esc(BA.word)}</p></div>
      <div class="rule-card"><p class="rc-l">특수 규칙 카드</p><p class="rc-t">${esc(BA.rule.t)}</p><p>${esc(BA.rule.d)}</p></div>
      ${BA.reroll ? '<button type="button" class="linkbtn" id="baReroll">카드 다시 뽑기 (한 판에 한 번)</button>' : ''}
      <p class="timer" id="baTimer">3:00</p>
      <button type="button" class="btn gold wide" id="baStart">⏱ 3분 시작! 각자 AI에게 출동</button>
      <div id="baJudge"></div>`;
    const rr = $('#baReroll');
    if (rr) rr.onclick = () => { BA.reroll = 0; battleDraw(); battleRender(); };
    const judge = () => {
      clearInterval(BA.timer);
      $('#baStart').hidden = true;
      $('#baJudge').innerHTML = `<p class="q-label">낭독 끝! 박수가 더 큰 쪽은?</p>
        <div class="bonus-row">${BA.p.map((n, i) => `<button type="button" class="pk ${BA.bonus[i] ? 'on' : ''}" data-b="${i}">✍️ ${esc(n)} 손맛 보너스</button>`).join('')}</div>
        <div class="rf-btns three"><button type="button" class="btn big" data-w="0">${esc(BA.p[0])}</button><button type="button" class="btn big" data-w="2">무승부</button><button type="button" class="btn big" data-w="1">${esc(BA.p[1])}</button></div>`;
      $$('[data-b]').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.b); BA.bonus[i] = !BA.bonus[i]; b.classList.toggle('on', BA.bonus[i]); }));
      $$('[data-w]').forEach((b) => b.addEventListener('click', () => {
        const w = Number(b.dataset.w);
        if (w === 2) { BA.score[0]++; BA.score[1]++; } else BA.score[w] += 2;
        BA.bonus.forEach((on, i) => { if (on) BA.score[i]++; });
        toast(w === 2 ? '무승부! 둘 다 +1' : `${BA.p[w]} 라운드 승리! +2`);
        BA.round++;
        if (BA.round >= BROUNDS) BA.stage = 'end'; else battleDraw();
        battleRender();
      }));
    };
    $('#baStart').onclick = () => {
      BA.end = Date.now() + 180000;
      $('#baStart').textContent = '다 만들었어요! 바로 낭독';
      $('#baStart').onclick = judge;
      if (rr) rr.remove();
      const tick = () => {
        const left = Math.max(0, BA.end - Date.now());
        const t = $('#baTimer'); if (!t) return clearInterval(BA.timer);
        t.textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
        t.classList.toggle('hurry', left < 30000);
        if (!left) { toast('⏰ 시간 끝! 낭독 시작'); judge(); }
      };
      tick(); BA.timer = setInterval(tick, 250);
    };
  }

  /* ───────── 소원트리 ───────── */
  const ORN_SHAPES = [{ id: 'ball', label: '방울' }, { id: 'star', label: '별' }, { id: 'gift', label: '선물' }, { id: 'flake', label: '눈꽃' }];
  const ORN_COLORS = [{ id: 'r', label: '빨강', hex: '#ff6b81' }, { id: 'y', label: '노랑', hex: '#ffc857' }, { id: 'm', label: '민트', hex: '#7fe3c9' }, { id: 'v', label: '보라', hex: '#b4a6ff' }, { id: 'b', label: '하늘', hex: '#8fc8ff' }, { id: 'w', label: '하양', hex: '#ffffff' }];
  const orn = { shape: 'ball', color: 'y', auto: true };
  function suggest(wish) {
    const w = wish.replace(/\s/g, '');
    const rules = [[/공부|성적|시험|합격|대학|등급|자격증/, 'star', 'y'], [/건강|운동|살|다이어트|잠/, 'ball', 'm'], [/친구|가족|사랑|우리|반/, 'gift', 'r'], [/여행|꿈|노래|그림|기타|게임/, 'flake', 'b']];
    for (const [re, s, c] of rules) if (re.test(w)) return [s, c];
    return ['ball', ORN_COLORS[hash(w) % ORN_COLORS.length].id];
  }
  function renderOrnPickers() {
    chipRow($('#ornShapes'), ORN_SHAPES, (s) => s.id === orn.shape, (id) => { orn.shape = id; orn.auto = false; renderOrnPickers(); });
    chipRow($('#ornColors'), ORN_COLORS, (c) => c.id === orn.color, (id) => { orn.color = id; orn.auto = false; renderOrnPickers(); });
  }
  $('#treeForm').wish.addEventListener('input', () => {
    if (!orn.auto) return;
    const [s, c] = suggest($('#treeForm').wish.value);
    orn.shape = s; orn.color = c;
    renderOrnPickers();
  });
  function ornSVG(shape, hex, x, y, i, mine) {
    const sw = 'stroke="#0b1426" stroke-width="1.5"';
    const shapes = {
      ball: `<line x1="0" y1="-14" x2="0" y2="-9" stroke="#ccc" stroke-width="1.5"/><rect x="-3.5" y="-10" width="7" height="4" fill="#d9c27a"/><circle r="8" fill="${hex}" ${sw}/><circle cx="-3" cy="-3" r="2" fill="#fff" opacity=".7"/>`,
      star: `<polygon points="0,-10 2.9,-3.2 9.5,-3.1 4.3,1.3 6,8 0,4.2 -6,8 -4.3,1.3 -9.5,-3.1 -2.9,-3.2" fill="${hex}" ${sw}/>`,
      gift: `<rect x="-8" y="-7" width="16" height="14" rx="2" fill="${hex}" ${sw}/><rect x="-1.5" y="-7" width="3" height="14" fill="#fff" opacity=".85"/><path d="M0 -7 c-6 -6 -9 0 0 0 c6 -6 9 0 0 0" fill="none" stroke="#fff" stroke-width="2"/>`,
      flake: `<g stroke="${hex}" stroke-width="2.5" stroke-linecap="round"><line x1="0" y1="-9" x2="0" y2="9"/><line x1="-8" y1="-4.5" x2="8" y2="4.5"/><line x1="-8" y1="4.5" x2="8" y2="-4.5"/></g><circle r="2.5" fill="${hex}"/>`
    };
    return `<g class="orn${mine ? ' mine' : ''}" data-i="${i}" transform="translate(${x} ${y})" tabindex="0" role="button" aria-label="소원 보기">${mine ? '<circle r="15" fill="#ffc857" opacity=".25"/>' : ''}${shapes[shape] || shapes.ball}</g>`;
  }
  let allWishes = [];
  function drawTree(highlightLast) {
    const slots = [];
    for (let r = 0; r < 11; r++) {
      const y = 104 + r * 30;
      const half = (y - 56) * 0.5;
      const n = Math.max(1, Math.floor((half * 2) / 30));
      for (let k = 0; k < n; k++) {
        const x = 200 - half + 14 + (k * (half * 2 - 28)) / Math.max(1, n - 1) + (r % 2 ? 7 : -7);
        slots.push([n === 1 ? 200 : x, y + ((k * 7) % 11) - 5]);
      }
    }
    const order = slots.map((s, i) => [s, (hash('slot' + i) % 1000)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    const samples = SAMPLE_WISHES.map((w, i) => ({ wish: w, who: `익명의 친구 #${i + 1}`, shape: ORN_SHAPES[hash(w) % 4].id, color: ORN_COLORS[hash(w + 'c') % ORN_COLORS.length].hex }));
    const mine = S.wishes.map((w) => ({ ...w, who: S.nick ? `${S.nick} (나)` : '나', mine: true }));
    allWishes = [...samples, ...mine];
    const shown = allWishes.slice(-order.length);
    const ornaments = shown.map((w, i) => ornSVG(w.shape, w.color, order[i][0], order[i][1], i, w.mine)).join('');
    const layers = [[56, 150, 110], [110, 230, 140], [180, 330, 170], [260, 430, 200]].map(([top, bot, half]) => `<polygon points="200,${top} ${200 + half},${bot} ${200 - half},${bot}" fill="#1f7a58" stroke="#155a41" stroke-width="3"/>`).join('');
    $('#treeSvg').innerHTML = `
      <ellipse cx="200" cy="462" rx="170" ry="14" fill="#dfe9f7" opacity=".9"/>
      <rect x="182" y="428" width="36" height="34" fill="#6b4a2b"/>
      ${layers}
      <path d="M120 190 Q200 220 282 180 M96 280 Q200 318 306 268 M70 380 Q200 420 330 366" stroke="#ffc857" stroke-width="2" fill="none" stroke-dasharray="2 7" stroke-linecap="round"/>
      <polygon points="200,18 209,40 233,40 214,54 221,78 200,64 179,78 186,54 167,40 191,40" fill="#ffc857" stroke="#fff3c4" stroke-width="2"/>
      ${ornaments}`;
    $('#treeCount').textContent = `장식 ${shown.length}개 · 예시 소원 ${samples.length}개 포함`;
    window.__shownWishes = shown;
    if (highlightLast) {
      const g = $$('#treeSvg .orn.mine').pop();
      if (g) { g.classList.add('pop'); showWish(shown.length - 1); }
    }
  }
  function showWish(i) {
    const w = window.__shownWishes[i];
    if (!w) return;
    const p = $('#treePop');
    p.hidden = false;
    p.textContent = `"${w.wish}" — ${w.who}`;
  }
  $('#treeSvg').addEventListener('click', (e) => { const g = e.target.closest('.orn'); if (g) showWish(Number(g.dataset.i)); });
  $('#treeSvg').addEventListener('keydown', (e) => { const g = e.target.closest('.orn'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showWish(Number(g.dataset.i)); } });
  $('#treeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const wish = $('#treeForm').wish.value.trim();
    const flat = wish.replace(/[\s.,!?~]/g, '');
    if (BAD_WORDS.some((b) => flat.includes(b))) { toast('AI 필터: 모두가 볼 수 있는 말로 다시 적어 주세요'); return; }
    S.wishes.push({ wish, shape: orn.shape, color: ORN_COLORS.find((c) => c.id === orn.color).hex, at: Date.now() });
    save();
    $('#treeForm').reset();
    orn.auto = true;
    drawTree(true);
    stamp('tree');
  });

  /* ───────── 선생님 ───────── */
  function renderTeacher() {
    $('#todayWord').textContent = todayWord();
    $('#cafeNote').textContent = `간식은 ${F.cafeLimit}개 준비 기준이에요. 참여 학생이 더 많을 수 있으니, 학급별 배분 수량이나 선착순 기준을 미리 정해 담임 선생님들께 안내해 주세요.`;
  }

  /* ───────── 이동 ───────── */
  const ZONE_IDS = ZONES.map((z) => z.id);
  function route() {
    const r = (location.hash || '#home').slice(1);
    const known = ['home', 'passport', 'bingo', 'bait', 'taboo', 'golf', 'reader', 'battle', 'tree', 'teacher'];
    const view = ZONE_IDS.includes(r) ? 'zone' : known.includes(r) ? r : 'home';
    $$('.view').forEach((v) => v.classList.toggle('on', v.id === `v-${view}`));
    clearInterval(clockT);
    if (view !== 'battle') clearInterval(BA.timer);
    $('#bingoSheet').hidden = true;
    if (view === 'home') renderHome();
    if (view === 'zone') renderZone(r);
    if (view === 'passport') renderPassport();
    if (view === 'bingo') bingoRender();
    if (view === 'bait' && (!BT.items.length || BT.i >= BT.items.length)) baitStart();
    if (view === 'taboo' && (!TB.card || TB.round >= ROUNDS)) tabooStart();
    if (view === 'golf' && ((!GF.h && !GF.scores.length) || GF.h >= GOLF.length)) golfStart();
    if (view === 'reader' && (RD.stage === 'hints' || RD.stage === 'result')) readerStart();
    if (view === 'battle' && BA.stage !== 'round') battleStart();
    if (view === 'tree') { renderOrnPickers(); drawTree(false); }
    if (view === 'teacher') renderTeacher();
    refreshChrome();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();

  /* ───────── 눈 내리는 배경 ───────── */
  const cv = $('#snow');
  const cx = cv.getContext('2d');
  let flakes = [];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size() {
    cv.width = innerWidth; cv.height = innerHeight;
    const n = Math.min(120, Math.round(innerWidth / 9));
    flakes = Array.from({ length: n }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: 0.8 + Math.random() * 2.2, s: 0.3 + Math.random() * 0.9, w: Math.random() * 6 }));
  }
  function frame() {
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.fillStyle = 'rgba(255,255,255,.75)';
    for (const f of flakes) {
      if (!still) { f.y += f.s; f.w += 0.01; f.x += Math.sin(f.w) * 0.3; if (f.y > cv.height + 4) { f.y = -4; f.x = Math.random() * cv.width; } }
      cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 7); cx.fill();
    }
    if (!still) requestAnimationFrame(frame);
  }
  new ResizeObserver(() => { size(); if (still) frame(); }).observe(document.body);
  size(); frame();
}
