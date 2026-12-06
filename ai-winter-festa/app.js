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
    $('#expGrid').innerHTML = EXPERIENCES.map((x) => {
      const got = S.stamps[x.id];
      return `<a class="zone" href="#${x.id}" style="--z:${x.color}">
        <span class="z-name">${esc(x.name)}</span><span class="z-ko">${esc(x.title)}</span>
        <span class="z-sub">${esc(x.sub)}</span>
        <span class="z-meta">${esc(x.time)} · ${got ? '도장 완료 ✓' : '도장 1개'}</span>
        <span class="z-go">시작하기 →</span></a>`;
    }).join('');
  }

  /* ───────── 여권과 이용권 ───────── */
  let clockT;
  function renderPassport() {
    clearInterval(clockT);
    const n = stampCount();
    const stamps = STAMPABLE.map((e) => {
            const got = S.stamps[e.id];
      return `<a class="p-stamp ${got ? 'on' : ''}" href="#${e.id}" style="--z:${e.color}">
        <span class="ring">${got ? 'DONE' : e.name.split(' ')[0]}</span><span class="p-name">${esc(e.title)}</span></a>`;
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
  const bad = (t) => BAD_WORDS.some((b) => String(t).replace(/\s/g, '').includes(b));
  async function copyText(t, okMsg = '복사 완료! 내 AI 앱에 붙여 넣으세요') {
    let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { /* 아래 방법으로 */ }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    toast(ok ? okMsg : '복사가 막혀 있어요. 글자를 길게 눌러 복사해 주세요');
  }
  const sendBox = (text, label = 'AI에게 보낼 말', btn = '복사해서 내 AI에게 보내기', msg = '') =>
    `<div class="pbox"><p class="pbox-l">${esc(label)}</p><p class="pbox-t">${esc(text)}</p><button type="button" class="btn gold wide" data-copy="${esc(text)}" data-msg="${esc(msg)}">${esc(btn)}</button></div>`;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy]');
    if (b) copyText(b.dataset.copy, b.dataset.msg || undefined);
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
  const aha = (id) => `<div class="aha"><p class="aha-t">알고 보니</p><p>${esc(EXPERIENCES.find((x) => x.id === id).lit.text)}</p></div>`;
  const imgBlock = (img, alt, name) => img ? `<img class="save-img" src="${img}" alt="${esc(alt)}"><a class="btn wide" href="${img}" download="${esc(name)}.png">이미지 저장</a><p class="hint">저장이 안 되면 이미지를 길게 눌러 저장하세요.</p>` : '';

  /* ───────── AI 판별 훈련소 ───────── */
  const DT = { order: [], i: 0, score: 0, max: 0, stage: 'look', found: new Set(), miss: 0, right: 0 };
  function detectStart() {
    let order = shuffle([...CASES.keys()]);
    if (CASES[order[0]].fake === false) order.push(order.shift());
    Object.assign(DT, { order, i: 0, score: 0, max: 0, right: 0, stage: 'look' });
    detectCase();
  }
  function detectCase() { DT.stage = 'look'; DT.found = new Set(); DT.miss = 0; detectRender(); }
  function detectRender() {
    const box = $('#detectBox');
    if (DT.i >= DT.order.length) {
      const p = Math.round((DT.score / DT.max) * 100);
      const title = p >= 85 ? '🛡 판별 마스터' : p >= 60 ? '믿음직한 팩트체커' : p >= 35 ? '수습 탐정' : '훈련이 더 필요해요';
      const fam = '요즘 AI로 가족 목소리나 얼굴을 흉내 내는 사기가 있대. 누가 급하게 돈이나 인증번호 얘기하면, 서로 확인할 "가족 암호"를 정하자. 내가 생각한 질문은: ';
      box.innerHTML = `<div class="finale"><p class="fin-big">${p}점</p><p class="fin-small">${title}<br><small>${DT.right} / ${DT.order.length} 사건 판정 성공 · 단서 포함 ${DT.score} / ${DT.max}</small></p></div>
        <h3 class="sub-h">나의 판별 체크리스트</h3><ol class="check-ol">${CHECKLIST.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
        <h3 class="sub-h">오늘의 진짜 미션: 가족 암호 정하기</h3>
        <p>AI 목소리 사기를 막는 가장 확실한 방법은 가족만 아는 확인 질문이에요. 아래 메시지를 가족 단톡방에 보내고, 질문 뒤에 내가 정한 질문을 이어서 써 보세요.</p>
        ${sendBox(fam, '가족에게 보낼 메시지', '복사해서 가족에게 보내기', '복사 완료! 가족 단톡방에 붙여 넣으세요')}
        ${aha('detect')}
        <div class="row"><button type="button" class="btn" id="dtAgain">처음부터 다시</button></div>`;
      $('#dtAgain').onclick = detectStart;
      if (p >= 60) confetti();
      stamp('detect');
      return;
    }
    const c = CASES[DT.order[DT.i]];
    const n = Object.keys(c.clues).length;
    let bottom = '';
    if (DT.stage === 'look') {
      bottom = `<p class="q-label">진짜일까요, 가짜일까요?</p>
        <div class="rf-btns"><button type="button" class="btn big" data-v="real">✅ 진짜</button><button type="button" class="btn big" data-v="fake">🚨 가짜·사기</button></div>`;
    } else {
      const ok = DT.verdict === c.fake;
      const list = Object.entries(c.clues).map(([k, t]) => DT.found.has(k) || DT.stage === 'done' ? `<li class="${DT.found.has(k) ? 'got' : 'shown'}">${esc(t)}</li>` : '').join('');
      bottom = `<div class="verdict ${ok ? 'ok' : 'no'}"><b>${ok ? '판정 성공!' : '앗, 반대예요!'}</b> 이건 ${c.fake ? `<em>가짜</em>예요 (${esc(c.kind)})` : '<em>진짜</em>예요'}</div>
        ${DT.stage === 'hunt' ? `<p class="q-label">${c.fake ? '의심스러운 곳' : '진짜라고 믿을 수 있는 근거'}를 화면에서 찾아 눌러 보세요 <span class="cnt">${DT.found.size} / ${n}</span></p>` : ''}
        <ul class="clue-list">${list}</ul>
        ${DT.stage === 'hunt' ? `<button type="button" class="linkbtn" id="dtShow">못 찾겠어요, 정답 보기</button>` : `
        <div class="act"><p class="act-t">이럴 땐 이렇게</p><p>${esc(c.act)}</p></div>
        <button type="button" class="btn gold wide" id="dtNext">${DT.i + 1 < DT.order.length ? '다음 사건' : '결과 보기'}</button>`}`;
    }
    box.innerHTML = `<p class="rf-step">사건 ${DT.i + 1} / ${DT.order.length} <span>${DT.score}점</span></p>
      <p class="lead">${esc(c.lead)}</p>
      <div class="mock ${DT.stage === 'hunt' ? 'hunting' : ''}">${c.html}</div>${bottom}`;
    $$('.mock .hs', box).forEach((el) => {
      const k = el.dataset.c;
      if (k && (DT.found.has(k))) el.classList.add('found');
      else if (k && DT.stage === 'done') el.classList.add('reveal');
    });
    $$('[data-v]', box).forEach((b) => b.addEventListener('click', () => {
      DT.verdict = b.dataset.v === 'fake';
      DT.max += 2 + n;
      if (DT.verdict === c.fake) { DT.score += 2; DT.right++; toast('판정 성공! +2점'); } else toast('아쉬워요! 단서를 찾아보며 이유를 확인해요');
      DT.stage = 'hunt'; detectRender();
    }));
    const show = $('#dtShow');
    if (show) show.onclick = () => { DT.stage = 'done'; detectRender(); };
    const next = $('#dtNext');
    if (next) next.onclick = () => { DT.i++; detectCase(); window.scrollTo(0, 0); };
  }
  $('#detectBox').addEventListener('click', (e) => {
    if (DT.stage !== 'hunt') return;
    const el = e.target.closest('.mock .hs');
    if (!el) return;
    const c = CASES[DT.order[DT.i]];
    const k = el.dataset.c;
    if (k && c.clues[k]) {
      if (DT.found.has(k)) return;
      DT.found.add(k); DT.score++;
      toast('단서 발견! +1점');
      if (DT.found.size === Object.keys(c.clues).length) { DT.stage = 'done'; confetti(50); }
      detectRender();
    } else {
      DT.miss++;
      el.classList.remove('miss'); void el.offsetWidth; el.classList.add('miss');
      toast('여긴 이상한 점이 없어요');
    }
  });

  /* ───────── 우리 학교 바꾸기 제안 ───────── */
  S.pitch = { stage: 'problem', area: 'meal', problem: '', idea: '', fix: '', title: '', effect: '', me: '', ...(S.pitch || {}) };
  const PT = () => S.pitch;
  function pitchRender() {
    const P = PT(), box = $('#pitchBox');
    const steps = ['problem', 'idea', 'check', 'card'];
    const si = steps.indexOf(P.stage === 'done' ? 'card' : P.stage);
    const bar = `<ol class="steps">${['불편 찾기', 'AI와 아이디어', '반대편 검증', '제안 카드'].map((t, i) => `<li class="${i < si ? 'did' : i === si ? 'now' : ''}">${t}</li>`).join('')}</ol>`;
    if (P.stage === 'problem') {
      box.innerHTML = `${bar}<fieldset><legend>어느 분야인가요?</legend><div class="pick" id="ptAreas"></div></fieldset>
        <label>무엇이 불편한가요? <small class="lbl-s">누가, 언제, 왜 불편한지 구체적으로</small><textarea id="ptProblem" rows="3" maxlength="200" placeholder="${esc(PITCH.ex[P.area])}">${esc(P.problem)}</textarea></label>
        <p class="hint" id="ptCnt"></p>
        <button type="button" class="btn gold wide" id="ptNext1">다음: AI와 아이디어 내기</button>`;
      chipRow($('#ptAreas'), PITCH.areas, (a) => a.id === P.area, (id) => { P.problem = $('#ptProblem').value; P.area = id; save(); pitchRender(); });
      const ta = $('#ptProblem'), cnt = () => { $('#ptCnt').textContent = `${ta.value.trim().length}자 · 20자 이상 써 주세요`; };
      ta.addEventListener('input', cnt); cnt();
      $('#ptNext1').onclick = () => {
        const v = ta.value.trim();
        if (v.length < 20) { toast('조금 더 구체적으로 써 주세요 (20자 이상)'); return; }
        if (bad(v)) { toast('바른 말로 써 주세요'); return; }
        P.problem = v; P.stage = 'idea'; save(); pitchRender();
      };
      return;
    }
    if (P.stage === 'idea') {
      const area = PITCH.areas.find((a) => a.id === P.area).label;
      const q = `우리 고등학교의 ${area} 문제야: "${P.problem}" 학생회가 학교에 제안할 수 있는 해결 아이디어 3가지를 알려 줘. 각각 ① 드는 비용(적음/보통/많음) ② 바로 시작할 수 있는지 ③ 예상되는 반대 의견을 한 줄씩 붙여 줘.`;
      box.innerHTML = `${bar}<p class="q-label">1. AI에게 아이디어를 받아요</p>${sendBox(q)}
        <p class="q-label">2. 그중 하나를 고르거나 섞어서, <u>내 말로</u> 해결책을 써요</p>
        <textarea id="ptIdea" rows="4" maxlength="300" placeholder="예) 급식 순서를 매주 반대로 돌리고, 3분 간격으로 반별 입장 시간을 정해요.">${esc(P.idea)}</textarea>
        <p class="hint">AI 답을 그대로 붙여 넣기보다, 우리 학교 사정에 맞게 고쳐 쓰는 게 좋은 제안이에요.</p>
        <div class="row"><button type="button" class="btn" id="ptBack">이전</button><button type="button" class="btn gold" id="ptNext2">다음: 반대편 검증</button></div>`;
      $('#ptBack').onclick = () => { P.idea = $('#ptIdea').value; P.stage = 'problem'; save(); pitchRender(); };
      $('#ptNext2').onclick = () => {
        const v = $('#ptIdea').value.trim();
        if (v.length < 20) { toast('해결책을 20자 이상 써 주세요'); return; }
        if (bad(v)) { toast('바른 말로 써 주세요'); return; }
        P.idea = v; P.stage = 'check'; save(); pitchRender();
      };
      return;
    }
    if (P.stage === 'check') {
      const q = `너는 이 제안을 처음 듣는 교장 선생님이야. 학생이 이런 제안을 했어. 문제: "${P.problem}" 해결책: "${P.idea}" 이 제안의 약점이나 걱정되는 점 2가지를 솔직하게 말해 주고, 어떻게 보완하면 받아들일 수 있을지도 알려 줘.`;
      box.innerHTML = `${bar}<p class="q-label">1. AI에게 반대편(교장 선생님) 역할을 맡겨요</p>${sendBox(q)}
        <p class="q-label">2. 지적받은 점을 어떻게 보완할지 써요</p>
        <textarea id="ptFix" rows="3" maxlength="200" placeholder="예) 처음 2주는 시범 운영하고, 학생회가 시간을 재서 결과를 공유해요.">${esc(P.fix)}</textarea>
        <p class="hint">좋은 제안은 반대 의견에 대한 답을 미리 준비해 둔 제안이에요.</p>
        <div class="row"><button type="button" class="btn" id="ptBack">이전</button><button type="button" class="btn gold" id="ptNext3">다음: 제안 카드</button></div>`;
      $('#ptBack').onclick = () => { P.fix = $('#ptFix').value; P.stage = 'idea'; save(); pitchRender(); };
      $('#ptNext3').onclick = () => {
        const v = $('#ptFix').value.trim();
        if (v.length < 10) { toast('보완할 점을 10자 이상 써 주세요'); return; }
        if (bad(v)) { toast('바른 말로 써 주세요'); return; }
        P.fix = v; P.stage = 'card'; save(); pitchRender();
      };
      return;
    }
    if (P.stage === 'card') {
      box.innerHTML = `${bar}<label>제안 제목 <input id="ptTitle" maxlength="20" placeholder="예) 급식 줄 없는 점심시간" value="${esc(P.title)}"></label>
        <label>바뀌면 좋아지는 점 <input id="ptEffect" maxlength="50" placeholder="예) 모든 반이 20분 이상 먹을 수 있어요" value="${esc(P.effect)}"></label>
        <label>학생이 함께할 수 있는 일 <input id="ptMe" maxlength="50" placeholder="예) 학생회 도우미가 입장 시간 안내" value="${esc(P.me)}"></label>
        <div class="row"><button type="button" class="btn" id="ptBack">이전</button><button type="button" class="btn gold" id="ptMake">제안 카드 만들기</button></div>`;
      $('#ptBack').onclick = () => { P.stage = 'check'; save(); pitchRender(); };
      $('#ptMake').onclick = () => {
        const t = $('#ptTitle').value.trim(), ef = $('#ptEffect').value.trim(), me = $('#ptMe').value.trim();
        if (!t || ef.length < 5 || me.length < 5) { toast('세 칸을 모두 채워 주세요'); return; }
        if (bad(t + ef + me)) { toast('바른 말로 써 주세요'); return; }
        Object.assign(P, { title: t, effect: ef, me, stage: 'done' }); save(); pitchRender(); confetti(80);
      };
      return;
    }
    const area = PITCH.areas.find((a) => a.id === P.area).label;
    const full = `[제안] ${P.title}\n분야: ${area}\n문제: ${P.problem}\n해결책: ${P.idea}\n보완: ${P.fix}\n기대 효과: ${P.effect}\n학생 참여: ${P.me}`;
    box.innerHTML = `<div id="ptCard"><p class="thinking">제안 카드 만드는 중…</p></div>
      ${F.pitchUrl ? `<p class="q-label">학생회에 제출하기</p><p>아래 버튼으로 제안 내용을 복사한 뒤, 제출 양식에 붙여 넣어 주세요.</p>
        <button type="button" class="btn wide" data-copy="${esc(full)}" data-msg="복사 완료! 제출 양식에 붙여 넣으세요">제안 내용 복사</button>
        <a class="btn gold wide" href="${esc(F.pitchUrl)}" target="_blank" rel="noopener">제출 양식 열기</a>`
      : `<p class="hint">카드 이미지를 저장해서 학생회 제안함이나 담당 선생님께 전해 주세요.</p>
        <button type="button" class="btn wide" data-copy="${esc(full)}" data-msg="제안 내용을 복사했어요">제안 내용 글로 복사</button>`}
      ${aha('pitch')}
      <div class="row"><button type="button" class="btn" id="ptEdit">고쳐 쓰기</button><button type="button" class="btn" id="ptNew">새 제안 쓰기</button></div>`;
    $('#ptEdit').onclick = () => { P.stage = 'card'; save(); pitchRender(); };
    $('#ptNew').onclick = () => { S.pitch = { stage: 'problem', area: 'meal', problem: '', idea: '', fix: '', title: '', effect: '', me: '' }; save(); pitchRender(); };
    pitchCard(P, area).then((img) => { const el = $('#ptCard'); if (el) el.innerHTML = imgBlock(img, `제안 카드: ${P.title}`, `제안-${P.title}`); });
    stamp('pitch');
  }
  async function pitchCard(P, area) {
    try {
      const rows = [['문제', P.problem], ['해결책', P.idea], ['보완', P.fix], ['기대 효과', P.effect], ['학생 참여', P.me]];
      await fontsFor(P.title + area + rows.flat().join('') + '우리 학교 바꾸기 제안' + F.title + F.school);
      const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#0b1426'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(60, 60, W - 120, H - 120, 30); g.fill();
      g.fillStyle = '#ffc857'; g.fillRect(60, 60, W - 120, 16);
      g.fillStyle = '#b8892a'; g.font = '700 28px "Noto Sans KR"'; g.fillText(`우리 학교 바꾸기 제안 · ${area}`, 120, 150);
      g.fillStyle = '#1b2440'; g.font = '400 70px "Black Han Sans"';
      let y = 240; for (const l of wrapLines(g, P.title, W - 240).slice(0, 2)) { g.fillText(l, 120, y); y += 80; }
      y += 10;
      const lim = { '문제': 3, '해결책': 4, '보완': 3, '기대 효과': 2, '학생 참여': 2 };
      for (const [k, v] of rows) {
        g.fillStyle = '#b8892a'; g.font = '900 26px "Noto Sans KR"'; g.fillText(k, 120, y); y += 42;
        g.fillStyle = '#2a2f3d'; g.font = '500 31px "Noto Sans KR"';
        const ls = wrapLines(g, v, W - 240); const shown = ls.slice(0, lim[k]);
        if (ls.length > shown.length) shown[shown.length - 1] = shown[shown.length - 1].slice(0, -1) + '…';
        for (const l of shown) { g.fillText(l, 120, y); y += 44; }
        y += 26;
        if (y > H - 200) break;
      }
      g.fillStyle = '#8a8f9c'; g.font = '700 24px "Noto Sans KR"'; g.fillText(`${F.school} · ${F.title}`, 120, H - 110);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }

  /* ───────── AI 감사카드 ───────── */
  const TH = { to: 'teacher', theme: 'snow', stage: 'write', name: '', m: ['', '', ''], msg: '', from: '' };
  function thanksRender() {
    const box = $('#thanksBox');
    if (TH.stage === 'write') {
      box.innerHTML = `<fieldset><legend>누구에게 전할까요?</legend><div class="pick" id="thTo"></div></fieldset>
        <label>카드에 쓸 호칭 <input id="thName" maxlength="15" placeholder="예) 2반 담임 선생님, 지민이에게" value="${esc(TH.name)}"></label>
        <p class="q-label">내 말로 기억 꺼내기</p>
        <label>고마웠던 그 순간 <textarea id="thM0" rows="2" maxlength="120" placeholder="예) 시험 망쳤을 때 복도에서 '다음이 있잖아' 해 주셨던 날">${esc(TH.m[0])}</textarea></label>
        <label>그때 내 마음 <input id="thM1" maxlength="60" placeholder="예) 혼날 줄 알았는데 울컥했어요" value="${esc(TH.m[1])}"></label>
        <label>앞으로 바라는 것, 하고 싶은 말 <input id="thM2" maxlength="60" placeholder="예) 내년에도 건강하세요" value="${esc(TH.m[2])}"></label>
        <button type="button" class="btn gold wide" id="thNext">다음: AI로 다듬기</button>`;
      chipRow($('#thTo'), THANKS.to, (t) => t.id === TH.to, (id) => { TH.to = id; $$('#thTo .pk').forEach((b) => b.classList.toggle('on', b.dataset.id === id)); });
      $('#thNext').onclick = () => {
        TH.name = $('#thName').value.trim(); TH.m = ['#thM0', '#thM1', '#thM2'].map((s) => $(s).value.trim());
        if (!TH.name) { toast('호칭을 써 주세요'); return; }
        if (TH.m[0].length < 8 || TH.m.some((x) => !x)) { toast('기억 세 칸을 채워 주세요. 첫 칸은 조금 더 자세히!'); return; }
        if (bad(TH.name + TH.m.join(''))) { toast('바른 말로 써 주세요'); return; }
        if (!TH.msg) TH.msg = `${TH.m[0]}. ${TH.m[1]}. ${TH.m[2]}.`.replace(/\.\./g, '.');
        TH.stage = 'polish'; thanksRender();
      };
      return;
    }
    if (TH.stage === 'polish') {
      const who = THANKS.to.find((t) => t.id === TH.to).label;
      const q = `고마운 ${who}께 드릴 감사 카드 문장을 다듬어 줘. 조건: 내 말투를 살릴 것, 과장하거나 없는 내용을 지어내지 말 것, 고등학생다운 자연스러운 말로, 4문장 이내. 내 기억: ① ${TH.m[0]} ② ${TH.m[1]} ③ ${TH.m[2]}`;
      box.innerHTML = `<p class="q-label">1. AI에게 문장 다듬기를 부탁해요</p>${sendBox(q)}
        <p class="hint">이름은 AI에게 보내지 않았어요. 호칭은 카드에만 들어가요.</p>
        <p class="q-label">2. 마음에 드는 문장으로 카드 글을 완성해요</p>
        <textarea id="thMsg" rows="5" maxlength="220">${esc(TH.msg)}</textarea>
        <p class="hint">AI가 내 기억에 없는 말을 지어냈다면 지워 주세요. 내가 실제로 한 말처럼 읽혀야 진심이 전해져요.</p>
        <fieldset><legend>카드 디자인</legend><div class="pick" id="thTheme"></div></fieldset>
        <label>보내는 사람 <input id="thFrom" maxlength="12" placeholder="예) 3학년 2반 ○○ 올림" value="${esc(TH.from || S.nick || '')}"></label>
        <div class="row"><button type="button" class="btn" id="thBack">이전</button><button type="button" class="btn gold" id="thMake">카드 만들기</button></div>`;
      chipRow($('#thTheme'), THANKS.themes, (t) => t.id === TH.theme, (id) => { TH.theme = id; $$('#thTheme .pk').forEach((b) => b.classList.toggle('on', b.dataset.id === id)); });
      $('#thBack').onclick = () => { TH.msg = $('#thMsg').value; TH.stage = 'write'; thanksRender(); };
      $('#thMake').onclick = () => {
        TH.msg = $('#thMsg').value.trim(); TH.from = $('#thFrom').value.trim();
        if (TH.msg.length < 15) { toast('카드 글을 조금 더 써 주세요'); return; }
        if (!TH.from) { toast('보내는 사람을 써 주세요'); return; }
        if (bad(TH.msg + TH.from)) { toast('바른 말로 써 주세요'); return; }
        TH.stage = 'card'; thanksRender();
      };
      return;
    }
    box.innerHTML = `<div id="thCard"><p class="thinking">카드 만드는 중…</p></div>
      <p class="q-label">어떻게 전할까요?</p>
      <div class="pick" id="thHow">${['직접 보여 드리기', '이미지로 보내기', '손글씨로 옮겨 쓰기'].map((h) => `<button type="button" class="pk" data-h="${h}">${h}</button>`).join('')}</div>
      <p class="hint" id="thHowMsg">카드는 전해야 완성이에요. 행사 기간 안에 꼭 전해 보세요!</p>
      ${aha('thanks')}
      <div class="row"><button type="button" class="btn" id="thEdit">고쳐 쓰기</button><button type="button" class="btn" id="thNew">다른 사람에게 쓰기</button></div>`;
    $$('#thHow .pk').forEach((b) => b.addEventListener('click', () => {
      $$('#thHow .pk').forEach((x) => x.classList.toggle('on', x === b));
      $('#thHowMsg').textContent = b.dataset.h === '손글씨로 옮겨 쓰기' ? '손글씨는 AI가 대신할 수 없는 선물이에요. 카드 글을 보고 옮겨 써 보세요.' : `좋아요! "${b.dataset.h}"로 전하기로 약속했어요.`;
      stamp('thanks');
    }));
    $('#thEdit').onclick = () => { TH.stage = 'polish'; thanksRender(); };
    $('#thNew').onclick = () => { Object.assign(TH, { stage: 'write', name: '', m: ['', '', ''], msg: '' }); thanksRender(); };
    thanksCard().then((img) => { const el = $('#thCard'); if (el) el.innerHTML = imgBlock(img, `${TH.name}께 드리는 감사 카드`, `감사카드-${TH.name}`); });
  }
  async function thanksCard() {
    try {
      const th = THANKS.themes.find((t) => t.id === TH.theme);
      await fontsFor(TH.name + TH.msg + TH.from + 'Thank you 고맙습니다' + F.title + F.school);
      const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, th.bg[0]); grd.addColorStop(1, th.bg[1]);
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + (i % 4) / 8})`; g.beginPath(); g.arc((i * 211) % W, (i * 137) % H, 2 + (i % 3), 0, 7); g.fill(); }
      g.fillStyle = th.paper; g.beginPath(); g.roundRect(100, 160, W - 200, H - 320, 30); g.fill();
      g.textAlign = 'center'; g.fillStyle = th.accent; g.font = '400 64px "Black Han Sans"'; g.fillText('THANK YOU', W / 2, 290);
      g.fillStyle = th.ink; g.font = '700 42px "Noto Sans KR"'; g.fillText(`${TH.name}께`, W / 2, 380);
      g.font = '500 36px "Noto Sans KR"';
      const lines = TH.msg.split('\n').flatMap((p) => wrapLines(g, p, W - 320)).slice(0, 13);
      let y = 470 + Math.max(0, (13 - lines.length) * 18);
      for (const l of lines) { g.fillText(l, W / 2, y); y += 56; }
      g.textAlign = 'right'; g.font = '700 34px "Noto Sans KR"'; g.fillText(TH.from, W - 170, H - 230);
      g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '700 24px "Noto Sans KR"'; g.fillText(`${F.school} · ${F.title}`, W / 2, H - 80);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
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
  function route() {
    const r = (location.hash || '#home').slice(1);
    const known = ['home', 'passport', 'detect', 'pitch', 'thanks', 'tree', 'teacher'];
    const view = known.includes(r) ? r : 'home';
    $$('.view').forEach((v) => v.classList.toggle('on', v.id === `v-${view}`));
    clearInterval(clockT);
    if (view === 'home') renderHome();
    if (view === 'passport') renderPassport();
    if (view === 'detect' && (!DT.order.length || DT.i >= DT.order.length)) detectStart();
    if (view === 'pitch') pitchRender();
    if (view === 'thanks') thanksRender();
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
