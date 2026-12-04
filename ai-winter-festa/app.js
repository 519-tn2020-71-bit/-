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

  /* ───────── AI 호출: 주소가 없으면 시연 모드 ───────── */
  async function ai(task, input, demo) {
    if (F.aiEndpoint) {
      try {
        const r = await fetch(F.aiEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, input }) });
        if (r.ok) { const j = await r.json(); if (j && j.result) return j.result; }
      } catch (e) { /* 시연 모드로 */ }
    }
    await sleep(700 + Math.random() * 600);
    return demo();
  }
  const thinking = (el, text = 'AI가 생각하는 중') => { el.innerHTML = `<p class="thinking">${esc(text)}<span>.</span><span>.</span><span>.</span></p>`; };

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
    $('#passportBody').innerHTML = `<div class="exp-head"><h2>나의 페스타 여권</h2><p>도장 ${n}개 · 이용권 조건 ${F.need}개</p></div>${ticket}<div class="p-grid">${stamps}</div>`;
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

  /* ───────── 방탈출 ───────── */
  const E = { started: false, clues: new Set(), chips: new Set(['star']), t0: 0, done: false, timer: null };
  const CLUE_TEXT = {
    foot: '발자국 → 음악실 앞에서 끊김',
    note: '미미의 쪽지: 비밀번호 = 별을 가져간 시각(24시간제)',
    robot: 'SNOW-7의 기억: 오후 9시 41분…?',
    clock: '트리 옆 벽시계: 오후 9시 14분에 멈춤'
  };
  const ORDER = ['clock', 'music', 'foot', 'time', 'verify', 'cat', 'hint', 'hello', 'star'];

  function bubble(who, text) {
    const p = document.createElement('p');
    p.className = `msg ${who}`;
    p.textContent = text;
    $('#chat').appendChild(p);
    $('#chat').scrollTop = $('#chat').scrollHeight;
    return p;
  }
  function renderClues() {
    $('#clueList').innerHTML = Object.keys(CLUE_TEXT).map((k) => `<li class="${E.clues.has(k) ? 'on' : ''}">${E.clues.has(k) ? esc(CLUE_TEXT[k]) : '???'}</li>`).join('');
    $('#chips').innerHTML = [...E.chips].map((k) => `<button type="button" class="chipbtn" data-q="${esc(ESCAPE.chips[k])}">${esc(ESCAPE.chips[k])}</button>`).join('')
      + '<button type="button" class="chipbtn ghost" data-q="힌트 줘">힌트 줘</button>';
  }
  function hintText() {
    if (!E.clues.has('foot')) return '트리 주변에 남은 흔적을 물어보세요. 예를 들면 "발자국이 있었어?"처럼요.';
    if (!E.clues.has('note')) return '발자국이 끊긴 곳에 무엇이 있는지 물어보세요.';
    if (!E.clues.has('robot')) return '쪽지에 나온 \'시각\'을 저에게 물어보세요.';
    if (!E.clues.has('clock')) return '제 대답이 정말 맞는지 물어보거나, 트리 옆의 다른 증거를 찾아보세요.';
    return '단서가 모두 모였어요! 믿을 만한 증거로 24시간제 네 자리를 만들어 보세요.';
  }
  async function askRobot(q) {
    if (!q.trim() || E.done) return;
    bubble('me', q);
    const n = q.toLowerCase();
    const intent = ORDER.map((id) => ESCAPE.intents.find((i) => i.id === id)).find((i) => i.kw.some((k) => n.includes(k)));
    const typing = bubble('bot typing', '…');
    await sleep(550);
    typing.remove();
    if (!intent) { bubble('bot', pickOne(ESCAPE.fallback)); return; }
    bubble('bot', intent.id === 'hint' ? hintText() : intent.say);
    if (intent.clue) E.clues.add(intent.clue);
    E.chips.delete(intent.id);
    (intent.unlock || []).forEach((u) => { if (!E.clues.has(u)) E.chips.add(u); });
    if (intent.id === 'time') E.chips.delete('time');
    renderClues();
  }
  function enterEscape() {
    if (!E.started) {
      E.started = true; E.t0 = Date.now();
      $('#chat').innerHTML = '';
      bubble('bot', ESCAPE.intro);
      renderClues();
    }
    clearInterval(E.timer);
    if (!E.done) {
      E.timer = setInterval(() => {
        const s = Math.floor((Date.now() - E.t0) / 1000);
        $('#escTimer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      }, 500);
    }
  }
  $('#chips').addEventListener('click', (e) => { const b = e.target.closest('.chipbtn'); if (b) askRobot(b.dataset.q); });
  $('#askForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#askInput').value; $('#askInput').value = ''; askRobot(v); });
  $('#lockForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#lockInput').value.trim();
    const m = $('#lockMsg');
    if (!/^\d{4}$/.test(v)) { m.textContent = '숫자 네 자리를 넣어 주세요.'; return; }
    if (v === ESCAPE.trap) { m.textContent = '삐빅! 틀렸어요. 혹시 SNOW-7의 말만 그대로 믿었나요? AI의 대답도 다른 증거로 확인해 봐야 해요.'; $('#lockForm').classList.add('shake'); setTimeout(() => $('#lockForm').classList.remove('shake'), 500); return; }
    if (v !== ESCAPE.password) { m.textContent = '삐빅! 틀렸어요. 단서를 더 모아 볼까요?'; $('#lockForm').classList.add('shake'); setTimeout(() => $('#lockForm').classList.remove('shake'), 500); return; }
    E.done = true;
    clearInterval(E.timer);
    m.textContent = '';
    bubble('bot', '철컥! 보관함이 열렸어요. 별을 되찾았어요! 미미는 반성의 의미로 축제 내내 트리를 지키기로 했대요.');
    $('#escapeDone').innerHTML = `<div class="panel lesson"><p class="big">탈출 성공! <span>${esc($('#escTimer').textContent)}</span></p>
      <p><b>오늘의 AI 상식: AI도 틀릴 수 있어요.</b> SNOW-7은 "9시 41분"이라고 자신 있게 말했지만 틀린 정보였죠. 실제 AI도 사실이 아닌 내용을 그럴듯하게 말할 때가 있어요. 이것을 <b>환각(할루시네이션)</b>이라고 해요.</p>
      <p>중요한 정보는 <b>다른 근거와 비교해서 확인</b>하는 습관, 그게 AI를 잘 쓰는 사람의 비밀이에요.</p>
      <a class="btn gold" href="#passport">여권 보기</a></div>`;
    stamp('escape');
  });

  /* ───────── 캐릭터 제작소 ───────── */
  const C = { traits: ['bright'], color: 'mint', item: 'beanie' };
  function chipRow(el, items, isOn, onClick) {
    el.innerHTML = items.map((it) => `<button type="button" class="pk ${isOn(it) ? 'on' : ''}" data-id="${esc(it.id)}"${it.hex ? ` style="--c:${it.hex}"` : ''}>${it.hex ? '<i></i>' : ''}${esc(it.label)}</button>`).join('');
    el.onclick = (e) => { const b = e.target.closest('.pk'); if (b) onClick(b.dataset.id); };
  }
  function renderCharPickers() {
    chipRow($('#charTraits'), CHAR.traits, (t) => C.traits.includes(t.id), (id) => {
      if (C.traits.includes(id)) { if (C.traits.length > 1) C.traits = C.traits.filter((x) => x !== id); }
      else C.traits = [...C.traits, id].slice(-2);
      renderCharPickers();
    });
    chipRow($('#charColors'), CHAR.colors, (c) => c.id === C.color, (id) => { C.color = id; renderCharPickers(); });
    chipRow($('#charItems'), CHAR.items, (i) => i.id === C.item, (id) => { C.item = id; renderCharPickers(); });
    const t = CHAR.traits.find((x) => x.id === C.traits[0]);
    const t2 = CHAR.traits.find((x) => x.id === C.traits[1]);
    const col = CHAR.colors.find((x) => x.id === C.color);
    $('#charStage').innerHTML = charSVG({ shape: t.shape, eyes: (t2 || t).eyes, color: col.hex, item: C.item });
    const like = $('#charForm').like.value.trim();
    $('#charPrompt').textContent = `${CHAR.items.find((x) => x.id === C.item).label}를 쓴 ${col.label}색 겨울 요정 캐릭터, ${C.traits.map((id) => CHAR.traits.find((x) => x.id === id).label).join(' · ')} 성격${like ? `, ${josa(like, '을', '를')} 좋아함` : ''}, 둥글고 귀여운 스티커 스타일, 밝은 배경`;
  }
  function charSVG({ shape, eyes, color, item }) {
    const line = '#1c2540';
    const sw = 'stroke="' + line + '" stroke-width="4" stroke-linejoin="round"';
    const bodies = {
      round: { d: `<circle cx="120" cy="138" r="70" fill="${color}" ${sw}/>`, top: 68 },
      egg: { d: `<ellipse cx="120" cy="134" rx="58" ry="78" fill="${color}" ${sw}/>`, top: 56 },
      bean: { d: `<path d="M58 140 C48 86 100 58 140 66 C192 76 202 150 172 186 C142 220 70 204 58 140Z" fill="${color}" ${sw}/>`, top: 64 },
      cloud: { d: `<path d="M62 168 C36 160 40 118 66 116 C62 84 100 70 118 88 C130 64 172 70 172 102 C200 100 208 140 186 154 C196 182 160 200 140 186 C126 204 92 202 84 184 C72 188 62 180 62 168Z" fill="${color}" ${sw}/>`, top: 76 }
    };
    const b = bodies[shape] || bodies.round;
    const ey = 128;
    const eyeSets = {
      dot: `<circle cx="100" cy="${ey}" r="7" fill="${line}"/><circle cx="140" cy="${ey}" r="7" fill="${line}"/><circle cx="102" cy="${ey - 2}" r="2.2" fill="#fff"/><circle cx="142" cy="${ey - 2}" r="2.2" fill="#fff"/>`,
      sparkle: `<circle cx="100" cy="${ey}" r="10" fill="${line}"/><circle cx="140" cy="${ey}" r="10" fill="${line}"/><circle cx="103" cy="${ey - 4}" r="3.5" fill="#fff"/><circle cx="143" cy="${ey - 4}" r="3.5" fill="#fff"/><circle cx="97" cy="${ey + 4}" r="1.6" fill="#fff"/><circle cx="137" cy="${ey + 4}" r="1.6" fill="#fff"/>`,
      swirl: `<path d="M100 ${ey} m-8 0 a8 8 0 1 1 8 8 a5 5 0 1 1 -4 -6" fill="none" stroke="${line}" stroke-width="3.5" stroke-linecap="round"/><path d="M140 ${ey} m-8 0 a8 8 0 1 1 8 8 a5 5 0 1 1 -4 -6" fill="none" stroke="${line}" stroke-width="3.5" stroke-linecap="round"/>`,
      smile: `<path d="M91 ${ey + 3} q9 -12 18 0" fill="none" stroke="${line}" stroke-width="4" stroke-linecap="round"/><path d="M131 ${ey + 3} q9 -12 18 0" fill="none" stroke="${line}" stroke-width="4" stroke-linecap="round"/>`,
      sleepy: `<path d="M91 ${ey - 1} q9 8 18 0" fill="none" stroke="${line}" stroke-width="4" stroke-linecap="round"/><path d="M131 ${ey - 1} q9 8 18 0" fill="none" stroke="${line}" stroke-width="4" stroke-linecap="round"/><text x="168" y="${ey - 30}" font-size="18" font-weight="700" fill="${line}">z</text>`
    };
    const face = `${eyeSets[eyes] || eyeSets.dot}
      <ellipse cx="88" cy="${ey + 20}" rx="9" ry="5.5" fill="#ff8fa8" opacity=".75"/><ellipse cx="152" cy="${ey + 20}" rx="9" ry="5.5" fill="#ff8fa8" opacity=".75"/>
      <path d="M112 ${ey + 16} q8 8 16 0" fill="none" stroke="${line}" stroke-width="3.5" stroke-linecap="round"/>`;
    const t = b.top;
    const items = {
      beanie: `<path d="M74 ${t + 22} C74 ${t - 26} 166 ${t - 26} 166 ${t + 22}Z" fill="#ff6b81" ${sw}/><rect x="68" y="${t + 12}" width="104" height="18" rx="9" fill="#ffd0da" ${sw}/><circle cx="120" cy="${t - 18}" r="11" fill="#fff" ${sw}/>`,
      santa: `<path d="M76 ${t + 18} C88 ${t - 30} 150 ${t - 44} 186 ${t - 6} L170 ${t + 6} C160 ${t - 10} 150 ${t - 12} 150 ${t + 18}Z" fill="#e2394f" ${sw}/><rect x="70" y="${t + 10}" width="100" height="18" rx="9" fill="#fff" ${sw}/><circle cx="186" cy="${t}" r="10" fill="#fff" ${sw}/>`,
      muffs: `<path d="M66 ${t + 58} C60 ${t - 18} 180 ${t - 18} 174 ${t + 58}" fill="none" stroke="${line}" stroke-width="7" stroke-linecap="round"/><circle cx="62" cy="${t + 60}" r="17" fill="#fff4f7" ${sw}/><circle cx="178" cy="${t + 60}" r="17" fill="#fff4f7" ${sw}/>`,
      scarf: `<path d="M64 170 C96 186 144 186 176 170 L178 188 C144 204 96 204 62 188Z" fill="#ff6b81" ${sw}/><path d="M146 186 L152 226 L172 222 L164 182Z" fill="#ff6b81" ${sw}/><path d="M80 178 v14 M100 182 v15 M120 183 v15 M140 182 v15" stroke="#ffd0da" stroke-width="4"/>`
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" class="char-svg">
      <ellipse cx="120" cy="222" rx="70" ry="10" fill="#000" opacity=".18"/>
      <ellipse cx="96" cy="208" rx="16" ry="10" fill="${color}" ${sw}/><ellipse cx="144" cy="208" rx="16" ry="10" fill="${color}" ${sw}/>
      <ellipse cx="52" cy="150" rx="12" ry="18" fill="${color}" ${sw} transform="rotate(25 52 150)"/><ellipse cx="188" cy="150" rx="12" ry="18" fill="${color}" ${sw} transform="rotate(-25 188 150)"/>
      ${b.d}
      <ellipse cx="96" cy="${b.top + 30}" rx="16" ry="8" fill="#fff" opacity=".35"/>
      ${face}
      ${items[item] || ''}
    </svg>`;
  }
  $('#charForm').like.addEventListener('input', renderCharPickers);
  $('#charForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#charForm').elements.namedItem('name').value.trim() || '이름 없는 요정';
    const like = $('#charForm').like.value.trim() || '따뜻한 코코아';
    const t = CHAR.traits.find((x) => x.id === C.traits[0]);
    const t2 = CHAR.traits.find((x) => x.id === C.traits[1]);
    const col = CHAR.colors.find((x) => x.id === C.color);
    const out = $('#charOut');
    thinking(out, 'AI가 캐릭터 프로필을 쓰는 중');
    const prof = await ai('character', { name, traits: C.traits, color: col.label, item: C.item, like }, () => ({
      kind: `${col.label}빛 ${CHAR.kinds[hash(name + col.id) % CHAR.kinds.length]}`,
      skill: t.skill,
      line: (t2 || t).line,
      story: `${josa(like, '을', '를')} 정말 좋아해서, 겨울만 되면 ${josa(like, '을', '를')} 찾아 학교 곳곳을 돌아다녀요. ${t.label} 성격 덕분에 친구가 많아요.`
    }));
    const svg = $('#charStage').innerHTML;
    const img = await cardImage(name, prof, svg, col.hex);
    out.innerHTML = `<div class="char-card"><p class="cc-kind">${esc(prof.kind)}</p><p class="cc-name">${esc(name)}</p>
      <dl><dt>특기</dt><dd>${esc(prof.skill)}</dd><dt>말버릇</dt><dd>"${esc(prof.line)}"</dd><dt>이야기</dt><dd>${esc(prof.story)}</dd></dl></div>
      ${img ? `<img class="save-img" src="${img}" alt="${esc(name)} 캐릭터 카드"><a class="btn wide" href="${img}" download="${esc(name)}-캐릭터카드.png">카드 이미지 저장</a><p class="hint">저장이 안 되면 이미지를 길게 눌러 저장하세요.</p>` : ''}`;
    stamp('character');
  });

  function loadImg(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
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
  async function cardImage(name, prof, svg, color) {
    try {
      await fontsFor(name + prof.kind + prof.skill + prof.line + '특기말버릇AI WINTER FESTA 캐릭터 카드');
      const c = document.createElement('canvas'); c.width = 720; c.height = 960;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, 960); grd.addColorStop(0, '#13234a'); grd.addColorStop(1, '#0b1426');
      g.fillStyle = grd; g.fillRect(0, 0, 720, 960);
      g.fillStyle = color; g.globalAlpha = 0.25; g.beginPath(); g.arc(360, 330, 260, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + (i % 5) / 8})`; g.beginPath(); g.arc((i * 137) % 720, (i * 89) % 960, 1 + (i % 3), 0, 7); g.fill(); }
      const im = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      g.drawImage(im, 130, 90, 460, 460);
      g.textAlign = 'center'; g.fillStyle = '#ffc857'; g.font = '700 28px "Noto Sans KR"'; g.fillText(prof.kind, 360, 610);
      g.fillStyle = '#fff'; g.font = '400 72px "Black Han Sans"'; g.fillText(name, 360, 690);
      g.font = '500 28px "Noto Sans KR"'; g.fillStyle = '#dbe6ff';
      let y = 760;
      for (const l of wrapLines(g, `특기 · ${prof.skill}`, 600)) { g.fillText(l, 360, y); y += 40; }
      for (const l of wrapLines(g, `"${prof.line}"`, 600)) { g.fillText(l, 360, y); y += 40; }
      g.fillStyle = '#7fe3c9'; g.font = '700 22px "Noto Sans KR"'; g.fillText(`${F.title} · 캐릭터 제작소`, 360, 920);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }

  /* ───────── MY WRAPPED ───────── */
  let wrapTheme = WRAPPED.themes[0].id;
  function renderWrapThemes() {
    chipRow($('#wrapThemes'), WRAPPED.themes.map((t) => ({ id: t.id, label: t.label, hex: t.b })), (t) => t.id === wrapTheme, (id) => { wrapTheme = id; renderWrapThemes(); });
  }
  $('#wrapForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData($('#wrapForm')).entries());
    for (const k in f) f[k] = String(f[k]).trim();
    if (!S.nick) { S.nick = f.nick; save(); }
    const out = $('#wrapOut');
    thinking(out, 'AI가 올해의 칭호를 고르는 중');
    const r = await ai('wrapped', f, () => ({
      title: WRAPPED.titles[hash(f.word + f.proud + f.moment) % WRAPPED.titles.length],
      line: `${josa(f.word, '으로', '로')} 기억될 2026년. ${f.moment}의 순간을 지나 ${f.proud}까지 해낸 당신, 2027년엔 더 멀리 갈 거예요.`
    }));
    const img = await wrappedImage(f, r, WRAPPED.themes.find((t) => t.id === wrapTheme));
    out.innerHTML = `${img ? `<img class="save-img" src="${img}" alt="2026 MY WRAPPED 카드"><a class="btn wide" href="${img}" download="2026-my-wrapped.png">카드 이미지 저장</a><p class="hint">저장이 안 되면 이미지를 길게 눌러 저장하세요.</p>` : ''}
      <div class="prompt-box"><p class="pb-t">AI가 칭호를 붙인 방법</p><p class="pb-text">입력한 다섯 가지에서 공통된 분위기를 찾아 한 단어로 요약했어요. AI는 '요약'과 '이름 붙이기'를 아주 잘해요. 하지만 나를 가장 잘 아는 건 나예요. 칭호가 마음에 안 들면 다시 만들어 봐도 돼요!</p></div>`;
    stamp('wrapped');
  });
  async function wrappedImage(f, r, th) {
    try {
      await fontsFor(Object.values(f).join('') + r.title + r.line + '2026 MY WRAPPED올해의 칭호단어기억에 남는 순간잘한 일가장 많이 들은 노래2027년의 나에게');
      const W = 1080, H = 1350;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, th.a); grd.addColorStop(1, th.b);
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.fillStyle = th.c; g.globalAlpha = 0.18; g.beginPath(); g.arc(W - 120, 180, 320, 0, 7); g.fill(); g.globalAlpha = 1;
      for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + (i % 4) / 8})`; g.beginPath(); g.arc((i * 211) % W, (i * 131) % H, 1.5 + (i % 3), 0, 7); g.fill(); }
      const L = 90;
      g.fillStyle = th.c; g.font = '900 34px "Noto Sans KR"'; g.fillText('2026 MY WRAPPED', L, 130);
      g.fillStyle = '#fff'; g.font = '700 40px "Noto Sans KR"'; g.fillText(`${f.nick}의 2026년`, L, 200);
      g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '500 30px "Noto Sans KR"'; g.fillText('올해의 칭호', L, 300);
      g.fillStyle = '#fff'; g.font = '400 96px "Black Han Sans"';
      let y = 400; for (const l of wrapLines(g, r.title, W - 2 * L)) { g.fillText(l, L, y); y += 104; }
      const rows = [['올해의 단어', f.word], ['기억에 남는 순간', f.moment], ['내가 잘한 일', f.proud], ['가장 많이 들은 노래', f.song], ['2027년의 나에게', f.note]].filter((x) => x[1]);
      y += 20;
      for (const [k, v] of rows) {
        g.fillStyle = th.c; g.font = '700 28px "Noto Sans KR"'; g.fillText(k, L, y); y += 50;
        g.fillStyle = '#fff'; g.font = '700 42px "Noto Sans KR"';
        for (const l of wrapLines(g, v, W - 2 * L)) { g.fillText(l, L, y); y += 54; }
        y += 20;
      }
      // 한 줄 평: 꼬리말 위 남은 공간에 들어가는 만큼만
      const footY = H - 56;
      g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '500 30px "Noto Sans KR"';
      const room = Math.floor((footY - 40 - y) / 44) + 1;
      for (const l of wrapLines(g, r.line, W - 2 * L).slice(0, Math.max(0, Math.min(3, room)))) { g.fillText(l, L, y); y += 44; }
      g.fillStyle = th.c; g.font = '700 26px "Noto Sans KR"'; g.fillText(`${F.school} · ${F.title}`, L, footY);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }

  /* ───────── 행운 메시지 ───────── */
  let fortCat = FORTUNE.cats[0].id;
  function renderFortCats() { chipRow($('#fortCats'), FORTUNE.cats, (c) => c.id === fortCat, (id) => { fortCat = id; renderFortCats(); }); }
  $('#fortForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const goal = $('#fortForm').goal.value.trim();
    const names = [...FORTUNE.cards].sort(() => Math.random() - 0.5).slice(0, 3);
    $('#fortOut').innerHTML = `<p class="center">마음이 가는 카드를 한 장 골라 주세요</p><div class="cards">${names.map((n, i) => `<button class="fcard" data-n="${esc(n)}" style="--d:${i * 0.12}s"><span class="q">?</span></button>`).join('')}</div>`;
    $$('.fcard').forEach((b) => b.addEventListener('click', async () => {
      if ($('.fcard.flip')) return;
      b.classList.add('flip');
      $$('.fcard').forEach((x) => { if (x !== b) x.classList.add('dim'); });
      const r = await ai('fortune', { goal, cat: fortCat, card: b.dataset.n }, () => ({
        msg: pickOne(FORTUNE.msgs[fortCat]), item: pickOne(FORTUNE.items), act: pickOne(FORTUNE.acts[fortCat])
      }));
      b.innerHTML = `<span class="front"><b>${esc(b.dataset.n)}</b>의 카드</span>`;
      const box = document.createElement('div');
      box.className = 'panel fortune-res';
      box.innerHTML = `<p class="fr-goal">"${esc(goal)}"를 위한 행운 카드</p>
        <p class="fr-msg">${esc(r.msg)}</p>
        <dl><dt>행운의 아이템</dt><dd>${esc(r.item)}</dd><dt>이번 주 작은 실천</dt><dd>${esc(r.act)}</dd></dl>
        <p class="hint">큰 목표는 이렇게 '이번 주에 할 수 있는 작은 행동'으로 쪼갤 때 이룰 가능성이 높아져요. 그리고 이 카드는 재미로 보는 응원이에요. AI는 미래를 알지 못해요!</p>`;
      $('#fortOut').appendChild(box);
      stamp('fortune');
    }));
  });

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
    const known = ['home', 'passport', 'escape', 'character', 'wrapped', 'fortune', 'tree', 'teacher'];
    const view = ZONE_IDS.includes(r) ? 'zone' : known.includes(r) ? r : 'home';
    $$('.view').forEach((v) => v.classList.toggle('on', v.id === `v-${view}`));
    clearInterval(clockT);
    if (view !== 'escape') clearInterval(E.timer);
    if (view === 'home') renderHome();
    if (view === 'zone') renderZone(r);
    if (view === 'passport') renderPassport();
    if (view === 'escape') enterEscape();
    if (view === 'character') renderCharPickers();
    if (view === 'wrapped') { renderWrapThemes(); if (S.nick && !$('#wrapForm').nick.value) $('#wrapForm').nick.value = S.nick; }
    if (view === 'fortune') renderFortCats();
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
