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

  /* 학번: 학년 1자리 + 반 1자리 + 번호 2자리(예 1307) */
  const SID_RE = /^[1-3][1-9](0[1-9]|[1-4][0-9])$/;
  const sidText = (sid) => `${sid[0]}학년 ${sid[1]}반 ${Number(sid.slice(2))}번`;
  function showGate(on) {
    $('#gate').hidden = !on;
    document.body.classList.toggle('gated', on);
    if (on) setTimeout(() => $('#gateSid').focus(), 50);
  }
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'gateForm') return;
    e.preventDefault();
    const v = $('#gateSid').value.replace(/\D/g, '');
    if (!SID_RE.test(v)) { $('#gateErr').textContent = '학번 4자리를 확인해 주세요. 예) 1학년 3반 7번 → 1307'; return; }
    if (S.owner !== v) Object.assign(S, { stamps: {}, studyDid: [], survey: {}, spage: 0, surveyed: false, reported: null, nick: '' });
    S.sid = v; S.owner = v; save();
    sync();
    $('#gateErr').textContent = '';
    showGate(false);
    toast(`${sidText(v)} 입장 완료! 지도에서 부스를 골라요`);
    route();
  });

  /* 쿠폰 규칙(2026-12-08 교사 결정): 필수 = 감사 엽서 + 선도학교 설문, 선택 = 체험 F.need개 이상.
     도장·설문은 학번으로 서버(/api/me, /api/stamp, /api/survey)에 남아 친구 휴대폰으로 들어와도 이어진다.
     다 되면 서버가 스스로 교환권 명단에 올린다. 이 휴대폰에는 화면을 빨리 그리려고 사본만 둔다. */
  const STAMPABLE = EXPERIENCES.filter((e) => e.kind === 'stamp');
  const CHOICE = STAMPABLE.filter((e) => e.id !== 'thanks');
  const THANKS = EXPERIENCES.find((e) => e.id === 'thanks');
  const SURVEY_X = { id: 'survey', name: 'SURVEY', color: '#2b5aa8', title: '선도학교 설문', sub: '올해 AI 디지털 선도학교 활동을 돌아보는 설문에 답해요. 답은 내년 활동을 정하는 데 써요', time: '7분', lit: { word: '설문' } };
  const choiceN = () => CHOICE.filter((e) => S.stamps[e.id]).length;
  const TOTAL = () => F.need + 2;
  const stampCount = () => (S.stamps.thanks ? 1 : 0) + (S.surveyed ? 1 : 0) + Math.min(choiceN(), F.need);
  const ready = () => !!S.stamps.thanks && !!S.surveyed && choiceN() >= F.need;
  const leftText = () => {
    const l = [];
    if (!S.stamps.thanks) l.push('감사 엽서');
    if (!S.surveyed) l.push('설문');
    if (choiceN() < F.need) l.push(`선택 체험 ${F.need - choiceN()}개`);
    return l.join(' · ');
  };

  function stamp(id) {
    if (S.stamps[id]) return;
    S.stamps[id] = Date.now();
    save();
    toast(ready() ? `도장 쾅! 쿠폰 완성! ${F.handout} 교환권을 나눠 줍니다` : `도장 쾅! 남은 것: ${leftText()}`);
    refreshChrome();
    push([id]);
  }

  /* 서버와 맞추기: 서버의 도장을 받아 오고, 이 휴대폰에만 있는 도장은 올린다 */
  const api = (path, body) => fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}).then((x) => x.json());
  function take(r) {
    if (!r || !r.stamps) return;
    let changed = false;
    for (const [k, at] of Object.entries(r.stamps)) if (!S.stamps[k]) { S.stamps[k] = at; changed = true; }
    if (r.surveyed && !S.surveyed) { S.surveyed = true; changed = true; }
    const rep = r.done ? S.sid : null;
    if (rep !== (S.reported || null)) { S.reported = rep; changed = true; }
    S.synced = Date.now();
    save();
    if (changed) {
      refreshChrome();
      const v = (location.hash || '#home').slice(1);
      if (v === 'home' || v === '') renderHome();
      if (v === 'passport') renderPassport();
    }
  }
  async function push(ids) {
    if (!SID_RE.test(S.sid || '')) return;
    try { take(await api('api/stamp', { sid: S.sid, ids })); } catch (e) { /* 인터넷이 끊기면 다음에 열 때 다시 */ }
  }
  let syncing = false;
  async function sync() {
    if (!SID_RE.test(S.sid || '') || syncing) return;
    syncing = true;
    try {
      const r = await api('api/me?sid=' + S.sid);
      const local = STAMPABLE.map((e) => e.id).filter((k) => S.stamps[k] && !(r.stamps || {})[k]);
      take(r);
      if (local.length) await push(local);
    } catch (e) { /* 다음에 */ }
    syncing = false;
  }
  /* 예전 이름을 부르는 곳을 위해 남김 */
  const report = sync;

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
    $('#passChip').textContent = ready() ? '쿠폰 완성' : `쿠폰 ${n}/${TOTAL()}`;
    $('#passChip').classList.toggle('done', ready());
    $('#homePassSub').textContent = ready()
      ? `쿠폰 완성! ${F.handout}에 교환권을 나눠 줍니다 →`
      : `필수 2가지(감사 엽서·설문) + 선택 체험 ${F.need}개 → WINTER CAFE 쿠폰(${F.cafeMenu})! (${n}/${TOTAL()})`;
    $('#homeStamps').innerHTML = Array.from({ length: TOTAL() }, (_, i) => `<span class="st ${i < n ? 'on' : ''}">${i < n ? 'OK' : ''}</span>`).join('');
  }

  function renderHome() {
    $('#schoolName').textContent = F.school;
    $('#slogan').textContent = F.slogan;
    $$('.desk').forEach((el) => { el.textContent = F.ticketDesk; });
    $('#handoutText').textContent = F.handout;
    $('#period').innerHTML = String(F.period).split(' · ').map(esc).join('<br>');
    $('#needText').textContent = `필수 2가지(감사 엽서·설문)와 선택 체험 ${F.need}개를 마치면 쿠폰을 쓸 수 있어요.`;
    /* 지도 위 이름표: 끝낸 부스는 노랗게 켜지고 도장 표시 */
    /* 지도 5판(2026-12-08): 아래 입구에서 S자 길로 올라가 맨 위 WINTER CAFE가 종착지.
       선택존은 걷는 차례로 번호, 필수존(엽서·설문)은 '필수', 소원트리는 '쉼' */
    const WALK = ['paper', 'webtoon', 'detect', 'comment', 'frame', 'pitch', 'study'];
    const pinOf = (id, x, y, label, mark, got, cls, i, color) =>
      `<a class="pin ${cls} ${got ? 'got' : ''}" href="#${id}" style="left:${x}%;top:${y}%;--d:${i * 0.25}s;--z:${color}"><b>${got ? '✓' : mark}</b>${esc(label)}</a>`;
    $('#pins').innerHTML = EXPERIENCES.filter((x) => x.pin).map((x, i) => {
      const must = x.id === 'thanks';
      return pinOf(x.id, x.pin.x, x.pin.y, x.pin.label, must ? '필수' : x.kind !== 'stamp' ? '쉼' : WALK.indexOf(x.id) + 1, S.stamps[x.id], must ? 'must' : '', i, x.color);
    }).join('') + pinOf('survey', 75, 38.3, '선도학교 설문', '필수', S.surveyed, 'must', 10, SURVEY_X.color)
      + `<a class="pin cafe ${ready() ? 'got' : ''}" href="#passport" style="left:80%;top:28.1%;--d:1.2s"><b>☕</b>WINTER CAFE</a>`;
    /* 지도 아래 부스 목록(지도가 작게 보일 때, 화면 읽기 프로그램용) */
    const card = (x) => {
      const w = WALK.indexOf(x.id);
      const got = x.id === 'survey' ? S.surveyed : S.stamps[x.id];
      return `<a class="zone ${got ? 'got' : ''} ${x.id === 'thanks' || x.id === 'survey' ? 'must' : ''}" href="#${x.id}" style="--z:${x.color}">
        <span class="z-no">${got ? '✓' : w < 0 ? (x.kind === 'stamp' || x.id === 'survey' ? '!' : '쉼') : w + 1}</span>
        <span class="z-body"><span class="z-name">${esc(x.name)}</span><span class="z-ko">${esc(x.title)}</span>
        <span class="z-sub">${esc(x.sub)}</span>
        <span class="z-meta">${esc(x.time)} · ${x.id === 'survey' ? (got ? '설문 완료' : '쿠폰 필수') : x.kind !== 'stamp' ? '도장 없이 자유 참여' : got ? '도장 완료' : x.id === 'thanks' ? '쿠폰 필수' : '도장 1개'}</span></span></a>`;
    };
    const grp = (t, sub, list) => `<h3 class="zone-h">${t}<small>${sub}</small></h3><div class="zones">${list.map(card).join('')}</div>`;
    /* 지도와 같은 차례: 아래에서 위로 걸어 올라가며 선택존 → 필수존 → WINTER CAFE */
    const ex = (ids) => ids.map((id) => EXPERIENCES.find((x) => x.id === id)).filter(Boolean);
    $('#expGrid').innerHTML = `<p class="zone-route">입구에서 길을 따라 올라가요: 선택존에서 체험 ${F.need}개 이상 → 필수존 두 곳 → 맨 위 WINTER CAFE</p>`
      + grp('선택존 ① 콘텐츠', `선택존 전체에서 ${F.need}개 이상 골라서`, ex(['paper', 'webtoon', 'detect']))
      + grp('선택존 ② 탐구', '데이터로 말을 들여다봐요', ex(['comment', 'frame']))
      + grp('소원트리 광장', '도장 없이 쉬어 가요', ex(['tree']))
      + grp('선택존 ③ AI 도구', 'AI로 만들고 공부해요', ex(['pitch', 'study']))
      + grp('필수존', '체험을 마친 뒤 두 곳 모두, 그러면 WINTER CAFE 쿠폰', [THANKS, SURVEY_X]);
  }

  document.addEventListener('click', (e) => {
    const p = e.target.closest('#pins .pin');
    if (!p || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    if (p.dataset.busy) return;
    p.dataset.busy = 1;
    const map = $('#map');
    const go = () => {
      map.style.transformOrigin = `${p.style.left} ${p.style.top}`;
      map.classList.add('zoom');
      setTimeout(() => { location.hash = p.getAttribute('href'); map.classList.remove('zoom'); delete p.dataset.busy; }, 420);
    };
    /* 지도 위 루돌프(reindeer.js)가 있으면 그 부스까지 통통 뛰어간 뒤 넘어간다 */
    if (window.Rudolph) Promise.race([window.Rudolph.runTo(p.getAttribute('href').slice(1)), sleep(5000)]).then(go);   // 그림이 멈춰도 5초면 넘어감
    else go();
  });

  /* ───────── 쿠폰함: 체험 도장을 모으면 WINTER CAFE 쿠폰 ───────── */
  let clockT;
  function renderPassport() {
    clearInterval(clockT);
    const n = stampCount();
    const ok = ready();
    const slot = (e) => {
      const got = e.id === 'survey' ? S.surveyed : S.stamps[e.id];
      return `<a class="cp-slot ${got ? 'on' : ''}" href="#${e.id}" style="--z:${e.color}">
        <span class="cp-ink">${got ? esc(e.lit.word) : ''}</span><span class="cp-name">${esc(e.pin ? e.pin.label : e.title)}</span></a>`;
    };
    const slots = `<p class="cp-zone">필수</p><div class="cp-slots must">${[THANKS, SURVEY_X].map(slot).join('')}</div><p class="cp-zone">선택 · ${F.need}개 이상 (${Math.min(choiceN(), F.need)}/${F.need})</p><div class="cp-slots">${CHOICE.map(slot).join('')}</div>`;
    const coupon = `<div class="coupon ${ok ? 'ready' : ''}">
      <div class="cp-main">
        <p class="cp-top"><span>${esc(F.title)}</span><span>1인 1매</span></p>
        <p class="cp-title">WINTER CAFE<br>쿠폰</p>
        <p class="cp-rule"><b>필수 2가지</b>(감사 엽서·설문)와 <b>선택 체험 ${F.need}개</b>를 마치면 <b>${esc(F.cafeMenu)}</b>로 바꿔 드려요</p>
        ${slots}
        <p class="cp-count">${ok ? '쿠폰 완성!' : `${n}/${TOTAL()} · 남은 것: ${leftText()}`}</p>
      </div>
      <div class="cp-stub">${ok ? `
        <p class="cp-use">쿠폰 완성</p>
        <p class="t-nick" id="tNick"></p>
        <p class="t-help"><b>${esc(F.handout)}</b>에 교환권을 나눠 줍니다.</p>
        <p class="t-sync ${S.reported === S.sid ? 'ok' : ''}">${S.reported === S.sid ? '✓ 교환권 명단에 올라갔어요' : '명단 확인 중… 인터넷이 연결되면 저절로 올라가요'}</p>
        <p class="t-help small">문의: ${esc(F.ticketDesk)}</p>`
        : `<p class="cp-lock">잠김</p><p class="t-help">감사 엽서와 설문, 선택 체험 ${F.need}개를 마치면 이 칸이 열려요.</p>`}
      </div>
    </div>`;
    const got = STAMPABLE.filter((e) => S.stamps[e.id]);
    const dex = `<h3 class="sub-h">알고 보니 AI는 ${got.length}/${STAMPABLE.length}</h3><p class="hint">체험을 끝낼 때마다 AI의 비밀 카드가 하나씩 모여요.</p>
      <div class="dex">${STAMPABLE.map((e) => S.stamps[e.id]
        ? `<div class="dex-card on"><b>${esc(e.lit.word)}</b><p>${esc(e.lit.text)}</p><span>${esc(e.title)}</span></div>`
        : `<a class="dex-card" href="#${e.id}"><b>?</b><p>${esc(e.title)}에서 얻을 수 있어요</p></a>`).join('')}</div>`;
    const nick = ok ? `<form class="nick-form" id="nickForm"><label>쿠폰에 표시할 닉네임 <input id="nickIn" maxlength="10" value="${esc(S.nick)}" placeholder="예) 눈송이"></label><button class="btn">저장</button></form>` : '';
    $('#passportBody').innerHTML = `<div class="exp-head"><h2>나의 쿠폰함</h2><p>${S.sid ? `${esc(S.sid)} · ${sidText(S.sid)} · ` : ''}${n}/${TOTAL()} · 도장은 학번으로 저장돼 다른 휴대폰에서도 이어져요</p></div>${coupon}${nick}${dex}<button type="button" class="linkbtn" id="sidChange">학번이 틀렸나요? 학번 다시 넣기</button>`;
    $('#sidChange').onclick = () => { $('#gateSid').value = S.sid || ''; showGate(true); };
    if (ok) {
      const tick = () => {
        $('#tNick').textContent = (S.sid ? `${S.sid} · ${sidText(S.sid)}` : '') + (S.nick ? ` · ${S.nick}` : '');
      };
      tick();
      report();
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

  /* ───────── 우리 학교를 바꾸는 웹앱 (웹앱 설계 도우미를 학생용으로 줄인 판) ─────────
     인터뷰(질문 하나씩) → 확인 → 설계 팀 → AI로 만들기 → 설계 카드 */
  const D = window.DESIGN;
  const AEMPTY = () => ({ stage: 'interview', qi: 0, a: {}, name: '', built: [], back: false });
  S.app2 = { ...AEMPTY(), ...(S.app2 || {}) };
  const AP = () => S.app2;
  const slotOf = (id) => D.slots.find((s) => s.id === id);
  const valOf = (id) => { const x = AP().a[id]; return x ? x.v : (slotOf(id).multi ? [] : ''); };
  const txtOf = (id) => { const v = valOf(id); return Array.isArray(v) ? v.join(', ') : v; };
  const isNone = (v) => /없음/.test(v);

  /* 설계 팀: 요구사항 카드만 보고 담당마다 자기 몫을 낸다 */
  function teamOut() {
    const core = valOf('core'), data = valOf('data'), priv = valOf('privacy'), users = valOf('users');
    const first = txtOf('first');
    const screens = [`첫 화면: 한가운데에 ${first || core[0]}, 그 아래 ${core[0]} 단추`, ...core.slice(1).map((c) => `${c} 화면`)];
    for (const x of AP().extra || []) screens.push(`${x.t}(${x.how})`);
    if (!isNone(data)) screens.push('내 기록 보기 화면');
    const keep = isNone(data)
      ? ['남길 기록이 없어서 저장하지 않아요. 새로 고침하면 처음부터 시작해요.']
      : [`${josa(data, '을', '를')} 이 휴대폰 안(브라우저 저장소)에 남겨요. 새로 고침해도 그대로예요.`];
    if (users !== '나 혼자') keep.push('여러 사람의 기록을 한곳에 모으려면 나중에 서버가 필요해요. 첫 판은 이 휴대폰 안에서만 돌아가요.');
    const review = [];
    if (priv === '들어가지 않아요(별명만)') review.push('개인정보 없이 별명만 써요.');
    else if (priv === '반·번호 정도') review.push('반·번호만 쓰고, 시제품에는 예시 번호(1반 3번)만 넣어요.');
    else if (priv === '이름까지 필요해요') review.push('이름이 정말 필요한지 한 번 더 생각해요. 시제품에는 가짜 이름(김하늘)만 넣어요.');
    else review.push(`개인정보(${priv})는 꼭 필요한 만큼만, 시제품에는 가짜 정보만 넣어요.`);
    if (core.length >= 3) review.push('기능이 3개예요. 첫 판에서는 1번 기능이 되는지부터 확인해요.');
    review.push('휴대폰 폭에서 옆으로 밀리는 곳이 없고, 단추가 손가락으로 누르기 쉬운지 봐요.');
    const autos = D.slots.filter((s) => AP().a[s.id] && AP().a[s.id].auto).length;
    if (autos) review.push(`「잘 모르겠어요」로 정한 ${autos}칸은 기본값이에요. 만들어 본 뒤 바꿔도 돼요.`);
    return { screens, keep, review, lead: ['화면·기록·점검 담당이 낸 것을 설계서 한 장으로 묶었어요.'] };
  }

  function appPrompt(P) {
    const T = teamOut();
    const core = valOf('core');
    const look = valOf('look');
    const lookRules = (Array.isArray(look) ? look : [look]).map((l) => ({
      '상태에 따라 색이 바뀌어요(초록·노랑·빨강)': '상태를 초록(여유)·노랑(보통)·빨강(붐빔/급함) 세 가지로 나누고, 색과 함께 글자(예: "여유")도 꼭 써 줘. 색맹인 친구도 알 수 있게.',
      '아주 큰 글씨와 숫자': '가장 중요한 숫자·글자는 화면 폭의 1/4쯤 되게 아주 크게(최소 48px), 나머지 글자도 16px 이상.',
      '그림·아이콘으로 한눈에': '기능마다 아이콘(이모지나 간단한 SVG)을 붙여 글을 안 읽어도 알 수 있게.',
      '남은 시간·D-day 표시': '마감까지 남은 시간을 "D-3", "2시간 남음"처럼 크게 보이고, 가까울수록 위에 오게.',
      '깔끔하고 차분한 색': '흰 바탕에 강조색 하나만 쓰고, 그림자·그라데이션은 쓰지 마.',
    }[l] || `${l}`));
    return `너는 고등학생과 함께 웹앱을 만드는 개발 도우미야. 아래 설계서대로 HTML 파일 하나로 돌아가는 첫 판을 만들어 줘.

[설계서]
- 앱 이름: ${P.name}
- 해결할 문제: ${valOf('goal')}
- 쓰는 사람: ${txtOf('users')} / 쓰는 장면: ${txtOf('scene')}
- 꼭 있어야 할 기능: ${core.map((c, i) => `${i + 1}) ${c}`).join(' ')}${(P.extra || []).length ? `
- 더 넣을 기능(AI 추천에서 내가 고른 것): ${P.extra.map((x) => `${x.t} — ${x.how}`).join(' / ')}` : ''}
- 화면: ${T.screens.map((x, i) => `${i + 1}. ${x}`).join(' / ')}
- 남길 기록: ${T.keep.join(' ')}
- 개인정보: ${txtOf('privacy')}

[첫 화면 — 가장 중요]
- 앱을 열자마자, 스크롤하지 않아도 화면 한가운데에 "${txtOf('first')}"이(가) 크게 보여야 해. 메뉴나 설명보다 먼저.
- 그 바로 아래에 "${core[0]}" 단추를 엄지로 누르기 쉬운 크기(높이 56px 이상)로.
- 처음 쓰는 사람도 3초 안에 무엇을 하는 앱인지 알 수 있게, 맨 위에 앱 이름과 한 줄 설명.

[꼭 들어갈 모양]
${lookRules.map((r) => `- ${r}`).join('\n')}
- 휴대폰 세로 화면(폭 375px) 기준. 옆으로 밀리는 곳이 없게.
- 색은 CSS 변수(:root에 --main 등)로 정해서 나중에 한 곳만 바꾸면 되게.

[만드는 방법]
1. 이해한 내용을 세 줄로 요약한 뒤 바로 만들어. 질문 때문에 시작을 미루지 마.
2. HTML·CSS·자바스크립트를 파일 하나에 담고, 서버 없이 돌아가게 해 줘.
3. 예시 데이터를 미리 넣어 바로 눌러 볼 수 있게 해 줘. 진짜 이름·학번·연락처는 넣지 마.
4. 남길 기록은 localStorage에 저장해서 새로 고침해도 남게.
5. 미리보기(캔버스, 아티팩트)가 되면 바로 보여 줘.
6. 더 넣을 기능은 꼭 있어야 할 기능이 되는 것을 확인한 뒤에 하나씩 더해. 알림은 앱을 열어 두었을 때 화면 알림, 또는 .ics 파일로 휴대폰 달력에 넣는 방법으로(서버 없이 되는 방법).
7. 다 만들면 "이렇게 고쳐 볼 수 있어요"를 세 가지만 제안해 줘. 내가 말하면 한 번에 하나씩 고쳐 줘.

[다 만든 뒤 점검해서 알려 줘]
- 첫 화면을 열자마자 "${txtOf('first')}"이(가) 보이는가?
${T.review.map((r) => `- ${r}`).join('\n')}`;
  }

  /* AI 기능 추천: 축제 Worker의 /api/suggest. 안 되면 data.js의 낱말 추천 */
  async function loadSuggest(P) {
    const design = { name: P.name, goal: valOf('goal'), users: txtOf('users'), scene: txtOf('scene'), core: valOf('core'), first: txtOf('first'), look: txtOf('look'), data: txtOf('data') };
    let items = null, ai = false;
    try {
      const r = await fetch('api/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sid: S.sid, design }) }).then((x) => x.json());
      if (r && Array.isArray(r.items) && r.items.length) { items = r.items; ai = true; }
    } catch (e) {}
    if (!items) {
      const hay = [design.goal, design.core.join(' '), design.first, design.name].join(' ');
      items = (D.suggest.find((g) => g.k.test(hay)) || D.suggest[D.suggest.length - 1]).items;
    }
    P.sug = { items, ai };
    save();
  }
  const exLinks = () => `<div class="ex-apps">${D.examples.map((x) => `<a class="ex-app" href="${x.url}" target="_blank" rel="noopener"><b>${esc(x.name)}</b><span>${esc(x.note)}</span><em>예시 앱 열기 ↗</em></a>`).join("")}</div>`;
  const specCard = (P) => `<div class="spec"><p class="spec-t">요구사항 카드 <small>${D.slots.filter((s) => P.a[s.id]).length}/${D.slots.length}칸</small></p><ul>${D.slots.map((s, i) => {
    const x = P.a[s.id], now = P.stage === 'interview' && i === P.qi;
    return `<li class="${x ? 'fill' : ''}${now ? ' now' : ''}"><span class="tk">${x ? '✓' : now ? '?' : ''}</span><div><b>${esc(s.label)}</b><p>${x ? esc(txtOf(s.id)) : now ? '지금 묻는 중' : '아직 비어 있어요'}${x && x.auto ? ' <em class="badge">기본값</em>' : ''}</p></div></li>`;
  }).join('')}</ul></div>`;
  const iv = (img, who, q) => `<div class="iv"><img src="${img}" alt="" width="56" height="56"><div><p class="iv-n">${who}</p><p class="iv-q">${q}</p></div></div>`;

  function pitchRender() {
    const P = AP(), box = $('#pitchBox');
    const steps = ['interview', 'confirm', 'idea', 'team', 'build', 'done'];
    const si = steps.indexOf(P.stage);
    const bar = `<ol class="steps six">${['인터뷰', '확인', 'AI 추천', '설계 팀', '만들기', '설계 카드'].map((t, i) => `<li class="${i < si ? 'did' : i === si ? 'now' : ''}">${t}</li>`).join('')}</ol>`;
    const nav = (back, nextLabel) => `<div class="row">${back ? '<button type="button" class="btn" id="apBack">이전</button>' : ''}<button type="button" class="btn gold" id="apNext">${nextLabel}</button></div>`;
    const go = (st) => { P.stage = st; save(); pitchRender(); window.scrollTo(0, 0); };

    if (P.stage === 'interview') {
      const s = D.slots[P.qi], cur = P.a[s.id];
      const last = P.qi === D.slots.length - 1;
      const head = iv('img/av_edu.webp', `질문 ${P.qi + 1}/${D.slots.length} · ${s.label}`, esc(s.ask));
      let body;
      if (s.id === 'goal') {
        body = `<div class="pick col" id="ivEx">${D.goalEx.map((t, i) => `<button type="button" class="pk" data-i="${i}">예) ${esc(t)}</button>`).join('')}</div>
          <label>내 말로 쓰기 <small class="lbl-s">${esc(s.tip)} 예시를 눌러 고쳐 써도 돼요.</small><textarea id="ivOwn" rows="3" maxlength="200">${esc(cur ? cur.v : '')}</textarea></label>`;
      } else {
        const v = cur ? cur.v : (s.multi ? [] : '');
        const on = (o) => (s.multi ? v.includes(o) : v === o);
        const own = s.multi ? v.filter((x) => !s.options.includes(x)).join(', ') : (v && !s.options.includes(v) ? v : '');
        body = `${s.multi ? `<p class="hint">${v.length}/${s.multi}개 골랐어요</p>` : ''}
          <div class="pick col" id="ivOpts">${s.options.map((o) => `<button type="button" class="pk ${on(o) ? 'on' : ''}" data-o="${esc(o)}">${s.multi ? (on(o) ? '☑ ' : '☐ ') : ''}${esc(o)}</button>`).join('')}</div>
          <button type="button" class="pk unsure ${cur && cur.auto ? 'on' : ''}" id="ivUnsure">잘 모르겠어요</button>
          ${cur && cur.auto ? `<p class="why"><b>기본값</b> ${esc(txtOf(s.id))}<br>${esc(s.why)}</p>` : ''}
          <label>직접 쓰기 <small class="lbl-s">${s.multi ? '보기에 없는 기능이 있으면 하나 써요' : '보기에 없으면 써요'}</small><input id="ivOwn" maxlength="40" value="${esc(own)}"></label>`;
      }
      box.innerHTML = `${bar}${head}${body}${nav(P.qi > 0, last ? '다음: 확인하기' : '다음 질문')}${specCard(P)}`;
      const setA = (val, auto = false) => { P.a[s.id] = { v: val, auto }; save(); pitchRender(); };
      if (s.id === 'goal') {
        $('#ivEx').onclick = (e) => { const b = e.target.closest('.pk'); if (b) { const t = $('#ivOwn'); t.value = D.goalEx[b.dataset.i]; t.focus(); } };
      } else {
        $('#ivOpts').onclick = (e) => {
          const b = e.target.closest('.pk'); if (!b) return;
          const o = b.dataset.o;
          if (!s.multi) return setA(o);
          const list = (cur && !cur.auto ? cur.v : []).filter((x) => x !== o);
          if (list.length === (cur && !cur.auto ? cur.v : []).length) {
            if (list.length >= s.multi) { toast(`${s.multi}개까지 고를 수 있어요`); return; }
            list.push(o);
          }
          if (list.length) setA(list); else { delete P.a[s.id]; save(); pitchRender(); }
        };
        $('#ivUnsure').onclick = () => setA(s.multi ? [...s.def] : s.def, true);
      }
      if (P.qi > 0) $('#apBack').onclick = () => { P.qi--; save(); pitchRender(); };
      $('#apNext').onclick = () => {
        const own = $('#ivOwn').value.trim();
        if (bad(own)) { toast('바른 말로 써 주세요'); return; }
        if (s.id === 'goal') {
          if (own.length < 10) { toast('조금 더 구체적으로 써 주세요 (10자 이상)'); return; }
          P.a.goal = { v: own, auto: false };
        } else if (own) {
          if (s.multi) {
            const base = (cur && !cur.auto ? cur.v : []).filter((x) => s.options.includes(x));
            if (base.length >= s.multi) { toast(`${s.multi}개까지예요. 보기 하나를 빼고 써 주세요`); return; }
            P.a[s.id] = { v: [...base, own], auto: false };
          } else P.a[s.id] = { v: own, auto: false };
        } else if (s.multi && cur && !cur.auto) {
          P.a[s.id] = { v: cur.v.filter((x) => s.options.includes(x)), auto: false };
          if (!P.a[s.id].v.length) delete P.a[s.id];
        }
        if (!P.a[s.id]) { toast('보기를 고르거나, 잘 모르겠어요를 누르거나, 직접 써 주세요'); return; }
        save();
        if (P.back || last) { P.back = false; go('confirm'); } else { P.qi++; save(); pitchRender(); window.scrollTo(0, 0); }
      };
      return;
    }
    if (P.stage === 'confirm') {
      box.innerHTML = `${bar}${iv('img/av_edu.webp', '확인', '내가 정한 것을 정리했어요. 고칠 곳은 눌러서 바꿔요.')}
        <ul class="fixes">${D.slots.map((s, i) => `<li><button type="button" class="fix" data-i="${i}"><b>${esc(s.label)}</b><span>${esc(txtOf(s.id)) || '아직 비어 있어요'}${P.a[s.id] && P.a[s.id].auto ? ' <em class="badge">기본값</em>' : ''}</span><em>고치기</em></button></li>`).join('')}</ul>
        <label>앱 이름 짓기 <input id="apName" maxlength="16" placeholder="예) 급식 줄 신호등" value="${esc(P.name)}"></label>
        ${nav(true, '다음: 설계 팀 회의')}`;
      $('.fixes').onclick = (e) => { const b = e.target.closest('.fix'); if (b) { P.name = $('#apName').value; P.qi = Number(b.dataset.i); P.back = true; P.sug = null; P.extra = []; go('interview'); } };
      $('#apBack').onclick = () => { P.name = $('#apName').value; P.qi = D.slots.length - 1; go('interview'); };
      $('#apNext').onclick = () => {
        const v = $('#apName').value.trim();
        if (v.length < 2) { toast('앱 이름을 지어 주세요'); return; }
        if (bad(v)) { toast('바른 말로 써 주세요'); return; }
        P.name = v; go('idea');
      };
      return;
    }
    if (P.stage === 'idea') {
      const ex = P.extra || (P.extra = []);
      const has = (t) => ex.some((x) => x.t === t);
      const list = P.sug && P.sug.items;
      box.innerHTML = `${bar}${iv('img/av_edu.webp', 'AI 추천', list ? (P.sug.ai ? 'AI가 내 설계서를 읽고 이 앱을 더 쓰고 싶게 만들 기능을 추천했어요. 마음에 드는 것을 2개까지 골라요.' : '이런 앱에 자주 넣는 기능이에요. 마음에 드는 것을 2개까지 골라요.') : '내 설계서를 AI에게 보여 주고, 더 넣으면 좋을 기능을 추천받아요.')}
        ${list ? `<div class="sug">${list.map((x, i) => `<button type="button" class="sug-i ${has(x.t) ? 'on' : ''}" data-i="${i}"><b>${has(x.t) ? '☑' : '☐'} ${esc(x.t)}</b><span>${esc(x.why)}</span><small>${esc(x.how)}</small></button>`).join('')}</div>
          <p class="hint">${ex.length}/2개 골랐어요. 고른 기능은 설계서와 지시문에 '더 넣을 기능'으로 들어가요. 안 골라도 돼요.</p>` : '<p class="thinking" id="sugWait">AI가 설계서를 읽는 중…</p>'}
        ${nav(true, ex.length ? '다음: 설계 팀 회의' : '추천 없이 다음으로')}`;
      $('#apBack').onclick = () => go('confirm');
      $('#apNext').onclick = () => go('team');
      const sg = $('.sug');
      if (sg) sg.onclick = (e) => {
        const b = e.target.closest('.sug-i'); if (!b) return;
        const x = list[Number(b.dataset.i)];
        if (has(x.t)) P.extra = ex.filter((y) => y.t !== x.t);
        else if (ex.length >= 2) { toast('2개까지 고를 수 있어요'); return; }
        else P.extra = [...ex, x];
        save(); pitchRender();
      };
      if (!list) loadSuggest(P).then(() => { if (AP() === P && P.stage === 'idea') pitchRender(); });
      return;
    }
    if (P.stage === 'team') {
      P.extra = P.extra || [];
      const T = teamOut();
      const rows = [['screens', T.screens], ['data', T.keep], ['review', T.review], ['lead', T.lead]];
      box.innerHTML = `${bar}<p class="q-label">설계 팀이 요구사항 카드를 나눠 맡았어요</p>
        <div class="team">${rows.map(([id, out], i) => { const r = D.team[id]; return `<div class="role" style="--d:${i * 0.45}s"><img src="${r.img}" alt="" width="52" height="52"><div><p class="role-n"><b>${r.name}</b> <small>${r.job}</small></p><ul>${out.map((o) => `<li>${esc(o)}</li>`).join('')}</ul></div></div>`; }).join('')}</div>
        <p class="hint">설계 팀은 대화 전체가 아니라 요구사항 카드만 보고 일해요. 이 체험에서는 정해진 규칙으로 정리하고, 선생님들이 쓰는 웹앱 설계 도우미에서는 담당마다 AI가 맡아요.</p>
        ${nav(true, '다음: AI로 만들기')}`;
      $('#apBack').onclick = () => go('idea');
      $('#apNext').onclick = () => go('build');
      return;
    }
    if (P.stage === 'build') {
      const checks = ['AI가 앱 화면을 만들어 줬다', '기능 1이 눌러 보면 작동한다', '하나를 더 고쳐 봤다'];
      box.innerHTML = `${bar}<p class="q-label">1. 이 지시문을 내 AI에게 보내요</p>${sendBox(appPrompt(P), '바로 쓰는 지시문 (설계서 포함)')}
        <p class="hint">코드를 화면으로 보여 주는 AI(미리보기, 캔버스 기능이 있는 앱)에서 하면 바로 써 볼 수 있어요. 안 되면 설계 카드만 만들어도 괜찮아요.</p>
        <p class="q-label">이런 첫 판이 나와요 (예시 앱)</p>${exLinks()}
        <p class="q-label">2. 마음에 안 드는 점은 딱 하나씩 고쳐요</p>
        ${sendBox('[고치고 싶은 점 하나]만 고쳐 줘. 다른 부분은 그대로 둬.', '고칠 때 쓰는 말', '복사하기', '복사 완료! [ ] 부분을 바꿔서 보내세요')}
        <p class="q-label">3. 해 본 것에 체크해요</p>
        <div class="pick col" id="apChk">${checks.map((c, i) => `<button type="button" class="pk ${P.built.includes(i) ? 'on' : ''}" data-i="${i}">${P.built.includes(i) ? '☑' : '☐'} ${c}</button>`).join('')}</div>
        ${nav(true, '설계 카드 만들기')}`;
      $('#apChk').onclick = (e) => { const b = e.target.closest('.pk'); if (!b) return; const i = Number(b.dataset.i); P.built = P.built.includes(i) ? P.built.filter((x) => x !== i) : [...P.built, i]; save(); pitchRender(); };
      $('#apBack').onclick = () => go('team');
      $('#apNext').onclick = () => { go('done'); confetti(90); };
      return;
    }
    box.innerHTML = `<div id="apCard"><p class="thinking">설계 카드 만드는 중…</p></div>
      <p class="hint">카드 이미지를 저장해서 친구들과 나눠 보세요. 만든 앱 화면을 함께 보여 주면 더 좋아요.</p>
      <p class="q-label">내 설계서 지시문 전체</p>${sendBox(appPrompt(P), "집에서 다시 만들 때 이 지시문을 그대로 보내요")}
      <p class="q-label">예시 앱 보기</p>${exLinks()}
      ${F.appDesignUrl ? `<a class="btn wide" href="${esc(F.appDesignUrl)}" target="_blank" rel="noopener">더 제대로 만들어 보고 싶다면: 웹앱 설계 도우미</a>` : ''}
      ${aha('pitch')}
      <div class="row"><button type="button" class="btn" id="apEdit">고쳐 쓰기</button><button type="button" class="btn" id="apNew">새 앱 설계하기</button></div>`;
    $('#apEdit').onclick = () => go('confirm');
    $('#apNew').onclick = () => { S.app2 = AEMPTY(); save(); pitchRender(); window.scrollTo(0, 0); };
    appCard(P).then((img) => { const el = $('#apCard'); if (el) el.innerHTML = imgBlock(img, `웹앱 설계 카드: ${P.name}`, `웹앱설계-${P.name}`); });
    stamp('pitch');
  }
  async function appCard(P) {
    try {
      const T = teamOut();
      const rows = [['해결할 문제', valOf('goal')], ['첫 화면 한가운데', txtOf('first')], ['꼭 있어야 할 기능', valOf('core').map((x, i) => `${i + 1}) ${x}`).join('  ')], ['꼭 들어갈 모양', txtOf('look')], ...((P.extra || []).length ? [['더 넣을 기능(AI 추천)', P.extra.map((x) => x.t).join(', ')]] : [])];
      await fontsFor(P.name + rows.flat().join('') + '우리 학교를 바꾸는 웹앱 설계 카드 직접 만들어 봤어요 APP' + F.title + F.school);
      const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#0b1426'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(60, 60, W - 120, H - 120, 30); g.fill();
      g.fillStyle = '#1b2440'; g.beginPath(); g.roundRect(W - 250, 130, 110, 190, 20); g.fill();
      g.fillStyle = '#ffc857'; g.beginPath(); g.roundRect(W - 238, 152, 86, 140, 8); g.fill();
      g.fillStyle = '#1b2440'; g.font = '400 30px "Black Han Sans"'; g.textAlign = 'center'; g.fillText('APP', W - 195, 232); g.textAlign = 'left';
      g.fillStyle = '#b8892a'; g.font = '700 28px "Noto Sans KR"'; g.fillText('우리 학교를 바꾸는 웹앱 설계 카드', 120, 150);
      g.fillStyle = '#1b2440'; g.font = '400 72px "Black Han Sans"';
      let y = 250; for (const l of wrapLines(g, P.name, W - 420).slice(0, 2)) { g.fillText(l, 120, y); y += 82; }
      if (P.built.length) { g.fillStyle = '#1f8a7a'; g.font = '900 28px "Noto Sans KR"'; g.fillText('직접 만들어 봤어요!', 120, y); }
      y = Math.max(y + 70, 400);
      for (const [k, v] of rows) {
        g.fillStyle = '#b8892a'; g.font = '900 26px "Noto Sans KR"'; g.fillText(k, 120, y); y += 42;
        g.fillStyle = '#2a2f3d'; g.font = '500 30px "Noto Sans KR"';
        const ls = wrapLines(g, v, W - 240), shown = ls.slice(0, 3);
        if (ls.length > 3) shown[2] = shown[2].slice(0, -1) + '…';
        for (const l of shown) { g.fillText(l, 120, y); y += 42; }
        y += 26;
      }
      g.fillStyle = '#8a8f9c'; g.font = '700 24px "Noto Sans KR"'; g.fillText(`${F.school} · ${F.title}`, 120, H - 110);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }

  /* ───────── 기출 자기주도 앱 체험판 (사이트 안의 창으로) ─────────
     체험판이 창 안에서 한 일을 알려 오면(postMessage) 체크와 도장을 저절로 한다. 기록 내용은 오지 않는다. */
  /* 2026-12-08 교사 결정: 채점만으로는 도장 없음. 한 세트를 모두 맞히거나, 틀린 문항은 까닭을 적고 끝까지 간 것(체험판이 'set-done'을 알림)일 때만 도장. 학생이 직접 체크하는 단추는 없앰 */
  const STUDY_ITEMS = ['한 세트를 채점했다', '틀린 문제를 다시 풀어 맞혔다', '모아 보기에서 내가 약한 유형을 확인했다', '세트를 끝까지 마쳤다 (모두 맞히거나, 틀린 문항은 까닭까지 적기) → 도장'];
  const studyDid = () => (S.studyDid = S.studyDid || []);
  function paintStudy() {
    const did = studyDid(), el = $('#stChk');
    if (!el) return;
    el.innerHTML = STUDY_ITEMS.map((c, i) => `<p class="pk ${did.includes(i) ? 'on' : ''}">${did.includes(i) ? '☑' : '☐'} ${c}</p>`).join('');
    if (S.stamps.study && !$('#stAha')) $('#stEnd').innerHTML = `<div id="stAha">${aha('study')}</div>`;
  }
  function markStudy(i) {
    const did = studyDid();
    if (!did.includes(i)) { did.push(i); save(); }
    if (i === 3) stamp('study');
    paintStudy();
  }
  function studyBig(on) {
    const w = $('#stWrap');
    if (!w) return;
    w.classList.toggle('big', on);
    document.body.classList.toggle('noscroll', on);
    $('#stBig').textContent = on ? '작게 보기' : '크게 보기';
  }
  function studyRender() {
    const box = $('#studyBox');
    if ($('#stFrame')) { paintStudy(); return; }   // 창을 다시 만들면 체험판이 처음부터 다시 열리므로 그대로 둔다
    box.innerHTML = `<ol class="rules-ol">
        <li>아래 창에서 <b>체험 시작</b>을 누르고 기출 문제를 풀어요. 화면이 좁으면 <b>크게 보기</b>를 눌러요.</li>
        <li>틀린 문제는 AI 힌트로 <b>스스로</b> 다시 풀어 봐요. 정답부터 물어보지 않기!</li>
        <li>채점만 해서는 도장이 안 찍혀요. 한 세트를 <b>모두 맞히거나</b>, 틀린 문항은 <b>왜 틀렸는지 적고 끝까지</b> 풀면 도장이 저절로 찍혀요.</li>
      </ol>
      ${F.studyUrl ? `<div class="frame-wrap" id="stWrap"><div class="frame-bar"><span>기출 자기주도 앱 체험판</span><button type="button" class="btn" id="stBig">크게 보기</button></div>
        <iframe id="stFrame" src="${esc(F.studyUrl)}" title="기출 자기주도 앱 체험판"></iframe></div>
        <a class="linkbtn" href="${esc(F.studyUrl)}" target="_blank" rel="noopener">창이 안 보이면 새 탭에서 열기</a><p class="hint">새 탭에서 하면 도장이 찍히지 않아요. 이 창 안에서 해 주세요.</p>` : '<p class="warn bad">체험판 주소가 아직 설정되지 않았어요. 선생님께 알려 주세요.</p>'}
      <p class="q-label">오늘 해 본 것</p>
      <div class="pick col" id="stChk"></div>
      <p class="hint">창 안에서 하면 저절로 체크돼요.</p>
      <div id="stEnd"></div>`;
    paintStudy();
    if ($('#stBig')) $('#stBig').onclick = () => studyBig(!$('#stWrap').classList.contains('big'));
  }
  window.addEventListener('message', (e) => {
    if (!F.studyUrl) return;
    let origin; try { origin = new URL(F.studyUrl).origin; } catch (err) { return; }
    if (e.origin !== origin || !e.data || e.data.from !== 'gichul-demo') return;
    const i = { graded: 0, 'retry-right': 1, collect: 2, 'set-done': 3 }[e.data.ev];
    if (i != null) markStudy(i);
  });
  window.addEventListener('hashchange', () => studyBig(false));

  /* ───────── 종이에서 튀어나와 (내 그림 발판 게임, 사이트 안의 창으로) ─────────
     게임은 그림을 세 칸 모두 올려야 시작되고, 한 판이 끝나면(골인·게임 끝) {from:'paper-pop', ev:'done'}을 알려 온다 → 도장. */
  function paperBig(on) {
    const w = $('#ppWrap');
    if (!w) return;
    w.classList.toggle('big', on);
    document.body.classList.toggle('noscroll', on);
    $('#ppBig').textContent = on ? '작게 보기' : '크게 보기';
  }
  function paintPaper() {
    const el = $('#ppEnd');
    if (el) el.innerHTML = S.stamps.paper ? `<p class="hint"><b>한 판을 끝내 도장을 받았어요!</b> 다시 해도 괜찮아요.</p>${aha('paper')}` : '<p class="hint">한 판을 끝내면(골인이든 게임 끝이든) 도장이 저절로 찍혀요.</p>';
  }
  function paperRender() {
    const box = $('#paperBox');
    if ($('#ppFrame')) { paintPaper(); return; }   // 창을 다시 만들면 게임이 처음부터 열리므로 그대로 둔다
    box.innerHTML = `<ol class="rules-ol">
        <li>부스의 그림 카드에 <b>주인공, 적, 모을 것</b>을 굵은 펜으로 테두리를 닫아 그려요.</li>
        <li>아래 창에서 <b>그림 넣고 시작</b> → 칸마다 <b>사진 찍기</b>. 세 칸 모두 내 그림이어야 출발할 수 있어요.</li>
        <li>◀ ▶로 달리고 <b>점프</b>로 뛰어요. 적은 위에서 밟고, 오른쪽 끝 깃발까지! 화면이 좁으면 <b>크게 보기</b>.</li>
      </ol>
      ${F.paperUrl ? `<div class="frame-wrap" id="ppWrap"><div class="frame-bar"><span>종이에서 튀어나와!</span><button type="button" class="btn" id="ppBig">크게 보기</button></div>
        <iframe id="ppFrame" src="${esc(F.paperUrl)}" title="종이에서 튀어나와" allow="camera; fullscreen"></iframe></div>
        <p class="hint"><a href="${esc(F.paperUrl)}" target="_blank" rel="noopener">창이 안 보이면 새 탭에서 열기</a> (새 탭에서 하면 도장이 찍히지 않으니 부스 선생님께 보여 주세요)</p>` : '<p class="warn bad">게임 주소가 아직 설정되지 않았어요. 선생님께 알려 주세요.</p>'}
      <div id="ppEnd"></div>`;
    if ($('#ppBig')) $('#ppBig').onclick = () => paperBig(!$('#ppWrap').classList.contains('big'));
    paintPaper();
  }
  window.addEventListener('message', (e) => {
    if (!F.paperUrl || !e.data || e.data.from !== 'paper-pop' || e.data.ev !== 'done') return;
    let origin; try { origin = new URL(F.paperUrl).origin; } catch (err) { return; }
    if (e.origin !== origin) return;
    stamp('paper');   // 크게 보기는 그대로 두어 결과 화면·명예의 전당을 볼 수 있게(도장 알림은 창 위에 뜸)
    paintPaper();
  });
  window.addEventListener('hashchange', () => paperBig(false));

  /* ───────── 콘텐츠존: 이춘풍전 웹툰 (이 사이트 안 webtoon/n.html, 같은 출처라 창 안 스크롤을 직접 본다) ───────── */
  function webtoonBig(on) {
    const w = $('#wtWrap');
    if (!w) return;
    w.classList.toggle('big', on);
    document.body.classList.toggle('noscroll', on);
    $('#wtBig').textContent = on ? '작게 보기' : '크게 보기';
  }
  function paintWebtoon() {
    const el = $('#wtEnd');
    if (el) el.innerHTML = S.stamps.webtoon ? `<p class="hint"><b>한 화를 끝까지 읽어 도장을 받았어요!</b> 다음 화도 이어서 읽어 보세요.</p>${aha('webtoon')}` : '<p class="hint">웹툰 한 화를 <b>끝까지</b> 내려 읽으면 도장이 찍혀요. 몇 화부터 읽어도 괜찮아요.</p>';
  }
  function webtoonOpen(n) {
    const f = $('#wtFrame');
    f.src = `webtoon/${n}.html`;
    $$('#wtEps .pk').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === n));
    $('#wtTitle').textContent = `${n}화 · ${(F.webtoon.find((e) => e.n === n) || {}).t || ''}`;
    f.onload = () => {
      let d; try { d = f.contentDocument; } catch (e) { return; }
      if (!d) return;
      const check = () => {
        const se = d.scrollingElement || d.documentElement;
        if (se.scrollHeight > 1200 && se.scrollTop + f.clientHeight >= se.scrollHeight - 160) {
          if (!S.stamps.webtoon) { stamp('webtoon'); paintWebtoon(); }
        }
      };
      f.contentWindow.addEventListener('scroll', check, { passive: true });
    };
  }
  function webtoonRender() {
    const box = $('#webtoonBox');
    if ($('#wtFrame')) { paintWebtoon(); return; }
    box.innerHTML = `<div class="wt-tabs" role="tablist"><button type="button" role="tab" class="wt-tab on" data-tab="wt" aria-selected="true">고전 웹툰</button><button type="button" role="tab" class="wt-tab" data-tab="rpg" aria-selected="false">고전 RPG 게임</button></div>
      <div id="wtPane"><h3 class="sub-h">고전 웹툰 · 「이춘풍전」</h3>
      <p class="hint">집안 재산을 다 날린 한량 이춘풍과, 남편을 구하려 비장이 되어 평양으로 가는 아내 이야기예요. 화를 골라 위에서 아래로 내려 읽고, <b>밑줄 친 옛말</b>을 누르면 뜻이 떠요.</p>
      <div class="pk-row" id="wtEps">${F.webtoon.map((e) => `<button type="button" class="pk" data-n="${e.n}">${e.n}화 · ${esc(e.t)}</button>`).join('')}</div>
      <div class="frame-wrap" id="wtWrap"><div class="frame-bar"><span id="wtTitle"></span><button type="button" class="btn" id="wtBig">크게 보기</button></div>
        <iframe id="wtFrame" title="고전 웹툰 이춘풍전"></iframe></div>
      <div id="wtEnd"></div></div>
      <div id="rpgPane" hidden><h3 class="sub-h">고전 RPG 게임</h3>
      <p class="hint">인물이 되어 작품 속을 걸으며 원문을 끝까지 읽는 게임이에요. 새 탭에서 열려요.</p>
      <div class="rpg-list">${(F.rpg || []).map((g) => `<a class="rpg" href="${esc(g.u)}" target="_blank" rel="noopener"><img src="${esc(g.u)}art/cover.jpg" alt="" loading="lazy"><span><b>${esc(g.t)}</b><small>고전 소설 「${esc(g.w)}」</small></span></a>`).join('')}</div>
      <div class="dt-quiz" id="rpgQuiz"></div></div>`;
    rpgQuizRender();
    box.querySelector('.wt-tabs').onclick = (e) => { const b = e.target.closest('.wt-tab'); if (!b) return; const r = b.dataset.tab === 'rpg'; $('#wtPane').hidden = r; $('#rpgPane').hidden = !r; box.querySelectorAll('.wt-tab').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); }); };
    $('#wtEps').onclick = (e) => { const b = e.target.closest('.pk'); if (b) webtoonOpen(Number(b.dataset.n)); };
    $('#wtBig').onclick = () => webtoonBig(!$('#wtWrap').classList.contains('big'));
    webtoonOpen(1);
    paintWebtoon();
  }

  /* ───────── 고전 RPG 확인 문제(2026-12-08 교사 결정): 게임은 다른 사이트라 축제 사이트가 진행을 알 수 없으므로,
     고른 게임·편의 1장을 끝까지 해야 맞힐 수 있는 두 문항을 다 맞히면 '쉽게 고전 익히기' 도장. 문항과 답은 각 게임의 교사용 안내(장별 내용과 문제)를 따름 */
  const RPG_Q = {
    '이춘풍전': [{ p: '두 편 모두', qs: [
      { q: '1장에서 춘풍이 아내에게 써 준 글은 무엇인가요?', opts: ['혼인을 청하는 혼서', '다시는 그러지 않겠다는 약속을 적은 수기', '장사를 맡기는 계약서', '호조에서 보낸 공문'], ans: 1 },
      { q: '춘풍이 평양으로 떠나려고 마련한 돈은?', opts: ['아내가 삯바느질로 모은 돈', '추월에게 꾼 돈', '호조(나라 관청)에서 빌린 돈', '처가에서 받은 돈'], ans: 2 }] }],
    '최척전': [{ p: '두 편 모두', qs: [
      { q: '옥영이 답장에서 바란 것은?', opts: ['중매를 두어 예에 따라 혼인하는 것', '몰래 만나 함께 떠나는 것', '과거에 급제한 뒤 찾아오는 것', '피리를 불어 마음을 전하는 것'], ans: 0 },
      { q: '옥영이 최척을 고른 까닭은?', opts: ['집안이 넉넉해서', '피리를 잘 불어서', '성실하게 배우는 모습을 보아서', '벼슬이 높아서'], ans: 2 }] }],
    '옥단춘전': [
      { p: '이혈룡 편', qs: [
        { q: '어린 혈룡과 진희가 글방에서 약속한 것은?', opts: ['함께 과거를 보러 가기로', '먼저 귀하게 된 사람이 다른 사람을 돕기로', '평양에서 다시 만나기로', '서로의 집안끼리 혼인하기로'], ans: 1 },
        { q: '혈룡이 노자를 마련하려고 저자의 쌀가게에 가져간 것은?', opts: ['아내가 자른 머리', '집안의 족보', '진희의 편지', '은가락지'], ans: 0 }] },
      { p: '옥단춘 편', qs: [
        { q: '연광정에서 끌려가는 사람을 두고 들은 말은?', opts: ['평양 장사꾼의 아들이다', '감사의 원수 집안 사람이다', '서울 이 정승의 아들이고, 감사의 옛 친구다', '과거에 떨어진 선비다'], ans: 2 },
        { q: '옥단춘이 그 사람을 살리려고 한 일은?', opts: ['감사에게 직접 빌었다', '사공을 매수했다', '군사를 불러 막았다', '집에 숨겨 주었다'], ans: 1 }] }],
    '장풍운전': [
      { p: '장풍운 편', qs: [
        { q: '어머니가 떠나는 풍운에게 준 것은?', opts: ['죽절 반쪽', '진주 투심 반쪽', '송금단 저고리', '작은 칼'], ans: 0 },
        { q: '도사의 말대로라면 풍운은 언제 부모를 다시 만날까요?', opts: ['열 살이 되기 전에', '스무 살 무렵, 과거에 급제한 뒤에', '전쟁이 끝나자마자', '혼인한 날에'], ans: 1 }] },
      { p: '경패 편', qs: [
        { q: '경패가 다시 만날 날의 증표로 풍운에게 준 것은?', opts: ['송금단 저고리', '죽절 반쪽', '진주로 만든 투심의 절반', '아버지의 유서'], ans: 2 },
        { q: '경패는 풍운의 여비를 어떻게 마련했나요?', opts: ['반지와 금비녀를 팔아서', '아버지에게 받아서', '삯바느질을 해서', '호씨에게 빌려서'], ans: 0 }] }],
    '금방울전': [
      { p: '금방울 편', qs: [
        { q: '아궁이 속에 던져진 금방울은 어떻게 되었나요?', opts: ['녹아서 작아졌다', '깨져서 둘로 나뉘었다', '빛이 더 생생해지고 향내가 났다', '연기와 함께 사라졌다'], ans: 2 },
        { q: '겨울밤 방이 덥게 되는 일과 이어지는 보배는?', opts: ['붉은 부채', '오색 명주', '검은 기', '보검'], ans: 1 }] },
      { p: '장해룡 편', qs: [
        { q: '피란길에 버려진 해룡을 업어다 기른 사람은?', opts: ['무손', '변 씨', '장삼', '소룡'], ans: 2 },
        { q: '해룡이 태어나기 전, 장공 부인의 몸으로 피한 이는?', opts: ['용자', '용녀', '요괴', '선관'], ans: 0 }] }]
  };
  let rq = { w: '', p: 0, pick: [null, null], lock: 0 };
  function rpgQuizRender() {
    const box = $('#rpgQuiz');
    if (!box) return;
    if (S.stamps.webtoon) { box.innerHTML = '<p class="hint"><b>쉽게 고전 익히기 도장을 받았어요!</b> 다른 게임도 더 해 봐요.</p>'; return; }
    const works = (F.rpg || []).filter((g) => RPG_Q[g.w]);
    const sets = rq.w ? RPG_Q[rq.w] : null, set = sets ? sets[rq.p] : null;
    box.innerHTML = `<h3 class="sub-h">게임을 하고 왔다면, 확인 문제</h3>
      <p class="hint">게임 하나를 골라 <b>1장을 끝까지</b> 하고 돌아와요. 그 장의 내용을 묻는 두 문제를 모두 맞히면 도장이 찍혀요.</p>
      <p class="dt-qt">어떤 게임을 했나요?</p>
      <div class="pk-row">${works.map((g) => `<button type="button" class="pk ${rq.w === g.w ? 'on' : ''}" data-w="${esc(g.w)}">${esc(g.t)}</button>`).join('')}</div>
      ${sets && sets.length > 1 ? `<p class="dt-qt">어느 편으로 했나요?</p><div class="pk-row">${sets.map((x, i) => `<button type="button" class="pk ${rq.p === i ? 'on' : ''}" data-p="${i}">${esc(x.p)}</button>`).join('')}</div>` : ''}
      ${set ? set.qs.map((d, i) => `<div class="dt-q"><p class="dt-qt">${i + 1}. ${esc(d.q)}</p>
        <div class="pk-col">${d.opts.map((o, j) => `<button type="button" class="pk ${rq.pick[i] === j ? 'on' : ''}" data-q="${i}" data-j="${j}">${esc(o)}</button>`).join('')}</div></div>`).join('')
        + '<p><button type="button" class="btn pri" id="rqCheck">확인</button></p><p class="dt-msg" id="rqMsg" role="status"></p>' : ''}`;
    box.onclick = (e) => {
      const b = e.target.closest('.pk');
      if (b && b.dataset.w) { rq = { w: b.dataset.w, p: 0, pick: [null, null], lock: rq.lock }; rpgQuizRender(); return; }
      if (b && b.dataset.p) { rq.p = Number(b.dataset.p); rq.pick = [null, null]; rpgQuizRender(); return; }
      if (b && b.dataset.q) { rq.pick[Number(b.dataset.q)] = Number(b.dataset.j); rpgQuizRender(); return; }
      if (!e.target.closest('#rqCheck') || !set) return;
      const msg = $('#rqMsg');
      if (Date.now() < rq.lock) { msg.textContent = '조금만 기다렸다가 다시 확인해요. 그사이 게임 속 그 대목을 한 번 더 살펴봐요.'; return; }
      if (rq.pick.some((x) => x == null)) { msg.textContent = '두 문제 모두 골라 주세요.'; return; }
      if (set.qs.every((d, i) => rq.pick[i] === d.ans)) { stamp('webtoon'); rpgQuizRender(); return; }
      rq.lock = Date.now() + 20000;
      msg.textContent = '아직 아니에요. 게임의 1장으로 돌아가 그 대목을 다시 읽어 봐요. (20초 뒤 다시)';
    };
  }

  /* ───────── 선도학교 설문(쿠폰 필수, 2026-12-08). 문항은 감사 엽서 공방과 같은 card/survey.js, 답은 같은 survey 표(관리 화면 '설문·통계'에서 봄) ───────── */
  let SV = null;
  async function surveyRender() {
    const box = $('#surveyBody');
    if (S.surveyed) { box.innerHTML = '<div class="panel"><p class="hint"><b>설문을 냈어요. 고마워요!</b> 쿠폰함에서 남은 것을 확인해요.</p><p><a class="btn pri" href="#passport">쿠폰함 보기</a></p></div>'; return; }
    if (!SV) {
      box.innerHTML = '<p class="hint">설문을 불러오는 중…</p>';
      try { SV = await import('./card/survey.js?v=9'); } catch (e) { box.innerHTML = '<p class="warn bad">설문을 불러오지 못했어요. 인터넷을 확인하고 다시 들어와 주세요.</p>'; return; }
    }
    S.survey = S.survey || {};
    const { SURVEY, SCALE, missing, shown } = SV;
    const pg = Math.min(S.spage || 0, SURVEY.length - 1), sec = SURVEY[pg];
    const vis = (s) => s.items.filter((it) => shown(it, S.survey));
    const base = SURVEY.slice(0, pg).reduce((a, s) => a + vis(s).length, 0);
    const q = (it) => {
      const v = S.survey[it.k];
      let b = '';
      if (it.type === 'scale') b = `<div class="sv-scale" data-k="${it.k}">${SCALE.map((t, i) => `<button type="button" class="${v === i + 1 ? 'on' : ''}" data-v="${i + 1}"><b>${i + 1}</b>${t}</button>`).join('')}</div>`;
      if (it.type === 'multi' || it.type === 'one') b = `<div class="sv-opts" data-k="${it.k}"${it.type === 'multi' ? ' data-multi="1"' : ''}>${it.opts.map((o) => `<button type="button" class="sv-opt ${it.type === 'multi' ? 'multi' : ''} ${(it.type === 'multi' ? (v || []).includes(o) : v === o) ? 'on' : ''}" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
      if (it.type === 'text') b = `<textarea class="sv-text" data-k="${it.k}" maxlength="400" placeholder="${esc(it.ph || '')}">${esc(v || '')}</textarea>`;
      return `<fieldset class="sv-q${shown(it, S.survey) ? '' : ' hide'}" data-q="${it.k}"><legend><em></em>${esc(it.t)}</legend>${b}</fieldset>`;
    };
    box.innerHTML = `<div class="panel sv">
      <p class="sv-head">${pg + 1}/${SURVEY.length} · ${esc(sec.sec)}</p>
      <div class="sv-pages">${SURVEY.map((_, i) => `<span class="${i < pg ? 'done' : i === pg ? 'on' : ''}"></span>`).join('')}</div>
      ${sec.items.filter((it) => it.type !== 'pickq').map(q).join('')}
      <p class="dt-msg" id="svMsg" role="status"></p>
      <p class="sv-row">${pg ? '<button type="button" class="btn" id="svBack">앞 쪽으로</button>' : ''}<button type="button" class="btn pri" id="svNext">${pg < SURVEY.length - 1 ? '다음 쪽' : '설문 내기'}</button></p></div>`;
    const relayout = () => { let n = base; sec.items.forEach((it) => { const f = box.querySelector(`[data-q="${it.k}"]`); if (!f) return; const on = shown(it, S.survey); f.classList.toggle('hide', !on); if (on) f.querySelector('em').textContent = ++n + '. ';
      if (it.from) { const got = S.survey[it.from] || []; f.querySelectorAll('button').forEach((x) => { x.hidden = !got.includes(x.dataset.o); }); if (S.survey[it.k] && !got.includes(S.survey[it.k])) { S.survey[it.k] = ''; f.querySelectorAll('button').forEach((x) => x.classList.remove('on')); } } }); };   // from: 앞 문항에서 고른 보기만 보임
    relayout();
    box.querySelectorAll('.sv-scale').forEach((sc) => sc.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.survey[sc.dataset.k] = +b.dataset.v; save(); sc.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); });
    box.querySelectorAll('.sv-opts').forEach((op) => op.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; const k = op.dataset.k, o = b.dataset.o;
      if (op.dataset.multi) {
        const a = new Set(S.survey[k] || []);
        const nn = (sec.items.find((it) => it.k === k) || {}).none;
        if (a.has(o)) a.delete(o); else { a.add(o); if (nn && o === nn) [...a].forEach((x) => x !== o && a.delete(x)); else if (nn) a.delete(nn); }
        S.survey[k] = [...a]; op.querySelectorAll('button').forEach((x) => x.classList.toggle('on', a.has(x.dataset.o)));
      } else { S.survey[k] = o; op.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }
      save(); relayout();
    });
    box.querySelectorAll('.sv-text').forEach((t) => t.oninput = () => { S.survey[t.dataset.k] = t.value; save(); });
    if ($('#svBack')) $('#svBack').onclick = () => { S.spage = pg - 1; save(); surveyRender(); window.scrollTo(0, 0); };
    $('#svNext').onclick = async () => {
      const m = missing(S.survey, false, false, sec.items);
      const left = m && sec.items.find((it) => m.startsWith(it.t));
      if (left) { $('#svMsg').textContent = '아직 답하지 않은 문항이 있어요: ' + left.t; box.querySelector(`[data-q="${left.k}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      if (pg < SURVEY.length - 1) { S.spage = pg + 1; save(); surveyRender(); window.scrollTo(0, 0); return; }
      const btn = $('#svNext'); btn.disabled = true; $('#svMsg').textContent = '내는 중…';
      try {
        const r = await api('api/survey', { sid: S.sid, data: S.survey });
        if (r.error) { $('#svMsg').textContent = r.error; btn.disabled = false; return; }
        S.surveyed = true; save(); take(r);
        toast(ready() ? `설문 완료! 쿠폰 완성! ${F.handout} 교환권을 나눠 줍니다` : `설문 완료! 남은 것: ${leftText()}`);
        location.hash = '#passport';
      } catch (e) { $('#svMsg').textContent = '인터넷이 끊겼어요. 잠시 뒤 다시 눌러 주세요(답은 이 휴대폰에 남아 있어요).'; btn.disabled = false; }
    };
  }

  /* ───────── 콘텐츠존: 젖은 발자국 (게임은 새 탭의 원래 사이트에서. 무거워서 창 안에 넣지 않음)
     수사를 끝까지 하고 돌아와 범인과 그 근거를 둘 다 맞히면 도장. 범인·근거는 게임 대본(_작업원본/철산괴담/게임/src/story.js)과 같다. */
  const DETECT_Q = [
    { q: '연이를 해친 범인은 누구일까요?', opts: ['송 객주(연이 아버지)', '오씨(새어머니)', '마 서방(장부 담당 차인)', '돌쇠(객주집 머슴)'], ans: 2 },
    { q: '그 사람을 범인으로 가리키는 단서로 알맞은 것은?', opts: ['우물가 판자 틈에서 은비녀가 나왔다', '은자 주머니의 네모진 상인 매듭이 그 사람만 묶는 장부 끈 매듭과 같다', '장터 주막에서 "딸이 돈을 훔쳐 달아났다"는 말을 떠들었다', '삼 년 전 장터 큰손에게 삼백 냥 빚을 졌다'], ans: 1 }
  ];
  let dtPick = [null, null], dtLock = 0;
  function detectRender() {
    const box = $('#detectBox');
    const done = S.stamps.detect;
    box.innerHTML = `<ol class="rules-ol">
        <li>아래 단추로 게임을 <b>새 탭</b>에서 열고 <b>처음부터</b>를 눌러요. 소리가 나니 이어폰이 있으면 좋아요.</li>
        <li>사람들의 말을 듣고 <b>듣기 판정</b>(겉으로 한 말 → 하려는 것 → 근거)을 하며 단서를 모아요. 앞 장을 건너뛰고 싶으면 <b>장 고르기</b>.</li>
        <li>범인을 알아냈으면 이 화면으로 돌아와 <b>범인과 그 근거</b>를 골라요. 둘 다 맞아야 도장이 찍혀요.</li>
      </ol>
      ${F.detectUrl ? `<p><a class="btn pri" href="${esc(F.detectUrl)}" target="_blank" rel="noopener">추리게임 열기 (새 탭) ↗</a></p>` : '<p class="warn bad">게임 주소가 아직 설정되지 않았어요.</p>'}
      <div class="dt-quiz">${done ? `<p class="hint"><b>범인과 근거를 모두 맞혀 도장을 받았어요!</b></p>${aha('detect')}` : DETECT_Q.map((d, i) => `<div class="dt-q"><p class="dt-qt">${i + 1}. ${esc(d.q)}</p>
        <div class="pk-col">${d.opts.map((o, j) => `<button type="button" class="pk ${dtPick[i] === j ? 'on' : ''}" data-q="${i}" data-j="${j}">${esc(o)}</button>`).join('')}</div></div>`).join('')
        + '<p><button type="button" class="btn pri" id="dtCheck">수사 결과 확인</button></p><p class="dt-msg" id="dtMsg" role="status"></p>'}</div>`;
    if (done) return;
    box.querySelector('.dt-quiz').onclick = (e) => {
      const b = e.target.closest('.pk');
      if (b) { dtPick[Number(b.dataset.q)] = Number(b.dataset.j); detectRender(); return; }
      if (!e.target.closest('#dtCheck')) return;
      const msg = $('#dtMsg');
      if (Date.now() < dtLock) { msg.textContent = `조금만 기다렸다가 다시 확인해요. 그사이 게임에서 단서를 한 번 더 살펴봐요.`; return; }
      if (dtPick.some((x) => x == null)) { msg.textContent = '두 문제 모두 골라 주세요.'; return; }
      const ok = DETECT_Q.map((d, i) => dtPick[i] === d.ans);
      if (ok[0] && ok[1]) { stamp('detect'); detectRender(); return; }
      dtLock = Date.now() + 20000;
      msg.textContent = !ok[0] ? '아직 범인이 아니에요. 미움받는 사람이나 소문난 사람이 아니라, 증거가 가리키는 사람을 찾아요. (20초 뒤 다시)'
        : '범인은 맞았어요! 그런데 그 단서는 그 사람을 가리키지 않아요. 누구의 손이 무엇을 묶었는지 떠올려 봐요. (20초 뒤 다시)';
    };
  }

  /* ───────── 감사 엽서 (마음을 그리는 AI 공방으로 연결) ───────── */
  /* 감사 엽서: 이 사이트 안 /card/(카드방 코드, 기록은 이 사이트 D1)를 창으로 연다.
     그 앱은 우리 사이트에 알려 주지 않으므로 도장은 학생이 어떻게 전했는지 눌러 받는다. */
  function thanksBig(on) {
    const w = $('#thWrap');
    if (!w) return;
    w.classList.toggle('big', on);
    document.body.classList.toggle('noscroll', on);
    $('#thBig').textContent = on ? '작게 보기' : '크게 보기';
  }
  window.addEventListener('hashchange', () => thanksBig(false));
  /* 카드방 서버에 학번으로 묻는다: 우체통에 넣은 카드가 있으면 도장(학생이 누르기만 해서는 찍히지 않음) */
  let thanksPaint = () => {};
  async function thanksCheck(byHand) {
    if (S.stamps.thanks || !S.sid || !F.thanksUrl) return;
    const msg = $('#thMsg');
    try {
      const r = await fetch(new URL(`api/festa?sid=${encodeURIComponent(S.sid)}`, F.thanksUrl), { cache: 'no-store' }).then((x) => x.json());
      if (r.done) { stamp('thanks'); if (msg) delete msg.dataset.keep; }
      else if (byHand && msg) { msg.dataset.keep = 1; msg.textContent = `학번 ${S.sid}으로 우체통에 넣은 카드가 아직 없어요. 카드방에서 같은 학번으로 넣었는지 확인해 주세요.`; }
    } catch (e) {
      if (byHand && msg) { msg.dataset.keep = 1; msg.textContent = '카드방에 연결하지 못했어요. 잠시 뒤에 다시 눌러 주세요.'; }
    }
    thanksPaint();
  }
  window.addEventListener('message', (e) => {
    if (!F.thanksUrl || e.origin !== new URL(F.thanksUrl).origin || !e.data || e.data.from !== 'maeum') return;
    if (e.data.sid && e.data.sid !== S.sid) toast(`카드방 학번(${e.data.sid})이 페스타 학번(${S.sid})과 달라요`);
    setTimeout(() => thanksCheck(false), 600);
  });
  function thanksRender() {
    const box = $('#thanksBox');
    const paint = () => {
      const done = S.stamps.thanks;
      $('#thHow').innerHTML = done ? '' : '<button type="button" class="btn gold wide" id="thCheck">우체통에 넣었어요 · 도장 받기</button>';
      if (!$('#thMsg').dataset.keep) $('#thMsg').textContent = done ? `도장을 받았어요. 카드는 받는 사람에게 닿아야 완성이에요!` : `카드방이 학번 ${S.sid || ''}으로 넣은 카드를 확인하면 도장이 찍혀요.`;
      $('#thAha').innerHTML = done ? aha('thanks') : '';
      if ($('#thCheck')) $('#thCheck').onclick = () => thanksCheck(true);
    };
    thanksPaint = paint;
    if ($('#thFrame')) { paint(); thanksCheck(false); return; }   // 창을 다시 만들면 카드방이 처음부터 열리므로 그대로 둔다
    box.innerHTML = `<ol class="rules-ol">
        <li>아래 창에서 <b>학번</b>을 넣고 카드방에 들어가요. 화면이 좁으면 <b>크게 보기</b>를 눌러요.</li>
        <li>고마운 사람을 고르고, AI가 묻는 말에 답하며 그 순간을 떠올려요. 앞면 그림은 AI와 같이, 편지는 <b>내 말로 직접</b> 써요.</li>
        <li><b>우체통에 넣으면</b> 선생님께는 선생님 우편함으로, 친구에게는 친구 우체통으로 바로 가요. 원하면 인쇄해서 줄 수도 있어요.</li>
        <li>카드방이 <b>내 학번</b>으로 우체통에 넣은 카드를 확인하면 쿠폰에 도장이 찍혀요. 창 안에서 넣으면 저절로, 따로 넣었으면 아래 단추를 눌러요.</li>
      </ol>
      ${F.thanksUrl ? `<div class="frame-wrap" id="thWrap"><div class="frame-bar"><span>마음으로 전하는 카드방</span><button type="button" class="btn" id="thBig">크게 보기</button></div>
        <iframe id="thFrame" src="${esc(F.thanksUrl)}" title="마음으로 전하는 카드방" allow="web-share; clipboard-write"></iframe></div>
        <p class="hint"><a href="${esc(F.thanksUrl)}" target="_blank" rel="noopener">창이 안 보이면 새 탭에서 열기</a></p>` : '<p class="warn bad">카드방 주소가 아직 설정되지 않았어요. 선생님께 알려 주세요.</p>'}
      <div id="thHow" style="margin-top:14px"></div>
      <p class="hint" id="thMsg"></p>
      <div id="thAha"></div>`;
    if ($('#thBig')) $('#thBig').onclick = () => thanksBig(!$('#thWrap').classList.contains('big'));
    paint(); thanksCheck(false);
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
  /* 2026-12-08 교사 의견 '테두리가 있어 곤란': 장식은 선 없이 빛과 그림자로만(색마다 둥근 그라데이션 gO-색) */
  function ornSVG(shape, hex, x, y, i, mine) {
    const id = 'gO' + hex.replace('#', '');
    const sh = '<ellipse cx="1.5" cy="9" rx="7" ry="2.2" fill="#0d3b22" opacity=".25"/>';
    const shapes = {
      ball: `${sh}<path d="M0 -15 V-9" stroke="#e9d9a6" stroke-width="1.2" opacity=".8"/><rect x="-3" y="-11" width="6" height="3.5" rx="1" fill="#e8c66a"/><circle r="8.5" fill="url(#${id})"/><ellipse cx="-3" cy="-3.5" rx="2.6" ry="1.8" fill="#fff" opacity=".75"/>`,
      star: `${sh}<polygon points="0,-11 3.1,-3.4 10.4,-3.3 4.7,1.4 6.6,8.8 0,4.6 -6.6,8.8 -4.7,1.4 -10.4,-3.3 -3.1,-3.4" fill="url(#${id})" stroke="url(#${id})" stroke-width="2.2" stroke-linejoin="round"/><circle cx="-2" cy="-3" r="1.6" fill="#fff" opacity=".8"/>`,
      gift: `${sh}<rect x="-8" y="-7" width="16" height="14" rx="3" fill="url(#${id})"/><rect x="-1.6" y="-7" width="3.2" height="14" fill="#fff" opacity=".8"/><path d="M0 -7 c-6 -6 -9 0 0 0 c6 -6 9 0 0 0" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>`,
      flake: `<g stroke="url(#${id})" stroke-width="3" stroke-linecap="round"><line x1="0" y1="-9" x2="0" y2="9"/><line x1="-8" y1="-4.5" x2="8" y2="4.5"/><line x1="-8" y1="4.5" x2="8" y2="-4.5"/></g><circle r="3" fill="#fff"/>`
    };
    return `<g class="orn${mine ? ' mine' : ''}" data-i="${i}" transform="translate(${x} ${y})" tabindex="0" role="button" aria-label="소원 보기">${mine ? '<circle r="16" fill="url(#gGlow)"/>' : ''}${shapes[shape] || shapes.ball}</g>`;
  }
  const ornDefs = () => `<defs>${ORN_COLORS.map((c) => `<radialGradient id="gO${c.hex.slice(1)}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".28" stop-color="${c.hex}"/><stop offset="1" stop-color="${c.hex}" stop-opacity="1"/><stop offset="1" stop-color="#000"/></radialGradient>`).join('')}
    <radialGradient id="gGlow"><stop offset="0" stop-color="#fff3b0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>`;
  let allWishes = [];
  function drawTree(highlightLast) {
    /* 장식 자리: 그림(img/tree.jpg, 400×600 기준) 속 나무 원뿔 안쪽. 꼭대기 (200, 80), 잎 아래 끝 y≈430 */
    const slots = [];
    for (let r = 0; r < 11; r++) {
      const y = 118 + r * 29;
      const half = (y - 80) * 0.46;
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
    /* 2026-12-08: 선으로 그린 트리 대신 Codex로 그린 입체 트리 그림(_작업원본/AI윈터페스타/트리/jobs_tree.sh tree1) 위에 장식을 단다 */
    $('#treeSvg').innerHTML = `${ornDefs()}
      <image href="img/tree.jpg?v=1" x="0" y="0" width="400" height="600" preserveAspectRatio="xMidYMid slice"/>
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
    // 소원트리는 2026-12-08 교사 결정으로 도장(쿠폰) 대상에서 뺌: 너무 간단함
  });

  /* ───────── 선생님 ───────── */
  function renderTeacher() {
    $('#cafeNote').textContent = `간식은 ${F.cafeLimit}개 준비 기준이에요. 참여 학생이 더 많을 수 있으니, 선착순 기준 등을 미리 정해 두세요.`;
    $('#doneForm').onsubmit = async (e) => {
      e.preventDefault();
      const out = $('#doneList');
      out.innerHTML = '<p class="hint">불러오는 중…</p>';
      try {
        const res = await fetch('api/done', { headers: { 'x-admin': $('#donePw').value } });
        if (res.status === 401) { out.innerHTML = '<p class="warn bad">비밀번호가 맞지 않아요.</p>'; return; }
        const rows = (await res.json()).rows || [];
        const DAY = ['일', '월', '화', '수', '목', '금', '토'];
        const kday = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
        const label = (d, plus) => { const x = new Date(Date.parse(d) + plus * 864e5); return `${x.getUTCMonth() + 1}. ${x.getUTCDate()}.(${DAY[x.getUTCDay()]})`; };
        const by = {};
        rows.forEach((r) => { (by[kday(r.first_at)] ||= []).push(r); });
        const days = Object.keys(by).sort();
        out.innerHTML = days.length ? days.map((d) => {
          const list = by[d].sort((a, b) => a.sid.localeCompare(b.sid));
          return `<div class="done-day"><h4>${label(d, 0)} 완성 → <b>${label(d, 1)} 오후 배부</b> · ${list.length}명</h4>
            <table><tr><th>학번</th><th>학년·반·번호</th><th>선택 체험</th><th>받음</th></tr>${list.map((r) => `<tr><td>${esc(r.sid)}</td><td>${esc(sidText(r.sid))}</td><td>${r.n}</td><td>□</td></tr>`).join('')}</table></div>`;
        }).join('') + '<p><button type="button" class="btn" id="doneCsv">CSV 내려받기</button> <button type="button" class="btn" onclick="print()">인쇄</button></p>'
          : '<p class="hint">아직 도장을 다 모은 학생이 없어요.</p>';
        if ($('#doneCsv')) $('#doneCsv').onclick = () => {
          const csv = '\ufeff완성한 날,배부할 날,학번,학년·반·번호,선택 체험 수\n' + days.flatMap((d) => by[d].map((r) => [label(d, 0), label(d, 1) + ' 오후', r.sid, sidText(r.sid), r.n].join(','))).join('\n');
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = '교환권_명단.csv'; a.click();
        };
      } catch (err) { out.innerHTML = '<p class="warn bad">불러오지 못했어요. 인터넷을 확인해 주세요.</p>'; }
    };
  }

  /* ───────── 분석기 부스: 댓글 렌즈·프레임 렌즈 (이 사이트 lens/ 안, 같은 출처) ─────────
     렌즈는 '탐구 완료'까지 가면 {type:'booth-complete', booth:'comment-lens'|'frame-lens'}를 알려 온다 → 도장.
     완료까지 가려면 예측·발견·가설을 쓰고, AI 반박을 받아 결론을 고치고, 탐구 방향 칸까지 채워야 한다(렌즈가 칸마다 검사). */
  const LENS = {
    comment: { file: 'comment', name: '댓글 렌즈', rules: [
      '<b>댓글이 많은</b> 영상을 하나 골라요(댓글이 적으면 분석할 거리가 없어요). 사람이 몰려 댓글을 못 불러오면 <b>목록에 있는 예시 영상</b>으로 탐구해요.',
      '결과를 보기 전에 댓글창 분위기와 많이 나올 낱말을 <b>먼저 예측</b>해요.',
      '많이 나온 말 → 많이 쓴 말과 공감받은 말 → 함께 나온 말을 보고 <b>내 가설</b>을 세워요.',
      '가설을 <b>내 휴대폰 AI</b>에게 반박받아 결론을 고치고, 탐구 방향까지 정하면 끝!'] },
    frame: { file: 'frame', name: '프레임 렌즈', rules: [
      '사건을 하나 골라요. 실제 빅카인즈 기사로 만든 <b>강릉 가뭄 (2025)</b>이 있어요. 내가 궁금한 사건은 빅카인즈에서 직접 받아 올려도 돼요.',
      '제목을 먼저 뜯어 보고, 견줄 <b>언론사 두 곳</b>을 골라요.',
      '보도량과 자주 쓴 말을 견주어 두 언론사의 <b>틀(프레임)</b>을 가설로 세워요.',
      '가설을 <b>내 휴대폰 AI</b>에게 반박받아 다듬고, 탐구 방향까지 정하면 끝!'] }
  };
  function lensBig(id, on) {
    const w = $('#lnWrap-' + id);
    if (!w) return;
    w.classList.toggle('big', on);
    document.body.classList.toggle('noscroll', on);
    $('#lnBig-' + id).textContent = on ? '작게 보기' : '크게 보기';
  }
  function paintLens(id) {
    const el = $('#lnEnd-' + id);
    if (el) el.innerHTML = S.stamps[id] ? `<p class="hint"><b>탐구를 끝까지 마쳐 도장을 받았어요!</b> 다른 ${id === 'comment' ? '영상' : '사건'}으로 더 해 봐도 좋아요.</p>${aha(id)}` : '<p class="hint">창 안에서 마지막 ‘탐구 완료’ 화면까지 가면 도장이 저절로 찍혀요. 쓴 내용은 이 휴대폰에 남아 이어서 할 수 있어요.</p>';
  }
  function lensRender(id) {
    const L = LENS[id], box = $('#' + id + 'Box');
    if ($('#lnFrame-' + id)) { paintLens(id); return; }   // 창을 다시 만들면 처음부터 열리므로 그대로 둔다
    const src = `lens/${L.file}.html?v=7&sid=${encodeURIComponent(S.sid || '')}`;
    box.innerHTML = `<ol class="rules-ol">${L.rules.map((r) => `<li>${r}</li>`).join('')}</ol>
      <div class="frame-wrap" id="lnWrap-${id}"><div class="frame-bar"><span>${L.name}</span><button type="button" class="btn" id="lnBig-${id}">크게 보기</button></div>
        <iframe class="lnFrame" id="lnFrame-${id}" src="${src}" title="${L.name}"></iframe></div>
      <div id="lnEnd-${id}"></div>`;
    $('#lnBig-' + id).onclick = () => lensBig(id, !$('#lnWrap-' + id).classList.contains('big'));
    paintLens(id);
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'booth-complete') return;
    const id = { 'comment-lens': 'comment', 'frame-lens': 'frame' }[e.data.booth];
    if (!id) return;
    stamp(id);
    paintLens(id);
  });
  window.addEventListener('hashchange', () => { lensBig('comment', false); lensBig('frame', false); });

  /* ───────── 이동 ───────── */
  function route() {
    const r = (location.hash || '#home').slice(1);
    const known = ['home', 'passport', 'pitch', 'study', 'thanks', 'tree', 'paper', 'webtoon', 'detect', 'comment', 'frame', 'survey', 'teacher'];
    const view = known.includes(r) ? r : 'home';
    $$('.view').forEach((v) => v.classList.toggle('on', v.id === `v-${view}`));
    clearInterval(clockT);
    if (view === 'home') renderHome();
    if (view === 'passport') renderPassport();
    if (view === 'study') studyRender();
    if (view === 'paper') paperRender();
    if (view === 'webtoon') webtoonRender();
    if (view === 'detect') detectRender();
    if (view === 'comment' || view === 'frame') lensRender(view);
    if (view === 'survey') surveyRender();
    if (view === 'pitch') pitchRender();
    if (view === 'thanks') thanksRender();
    if (view === 'tree') { renderOrnPickers(); drawTree(false); }
    if (view === 'teacher') renderTeacher();
    showGate(view !== 'teacher' && !SID_RE.test(S.sid || ''));
    refreshChrome();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  if (S.sid && !S.owner) { S.owner = S.sid; save(); }
  route();
  sync();
  /* 다른 휴대폰에서 받은 도장이 보이게: 화면으로 돌아올 때 다시 맞춘다(화면을 새로 고치지는 않음) */
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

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
