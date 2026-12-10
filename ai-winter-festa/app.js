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
  const SID_RE = /^([1-3][1-9](0[1-9]|[1-4][0-9])|T\d{3})$/;   // 2026-12-09 선생님은 T+명단 번호 세 자리
  const isTid = (sid) => /^T\d{3}$/.test(sid || '');
  const isT = () => isTid(S.sid);
  const sidText = (sid) => isTid(sid) ? ((sid === S.sid && S.tname) ? S.tname + ' 선생님' : '선생님') : `${sid[0]}학년 ${sid[1]}반 ${Number(sid.slice(2))}번`;
  /* 선생님 규칙(2026-12-09 교사 결정): 필수 감사 엽서 1개 + 선택 체험 3개, 설문 없음 */
  const NEED = () => (isT() ? 3 : F.need);
  const SVOK = () => isT() || !!S.surveyed;
  const MUSTN = () => (isT() ? 1 : 2);
  const MUSTTXT = () => (isT() ? '필수 감사 엽서' : '필수 2가지(감사 엽서·설문)');
  /* 학번마다 이 휴대폰의 진행을 따로 둔다(2026-12-08: 친구 휴대폰을 빌려 쓰고 로그아웃하면 각자 진행으로) */
  const UKEY = (sid) => KEY + '.u.' + sid;
  function stash() { if (SID_RE.test(S.sid || '')) try { localStorage.setItem(UKEY(S.sid), JSON.stringify({ ...S, tok: '' })); } catch (e) { /* 저장 불가 */ } }
  /* 서버가 토큰이 안 맞는다고 하면(관리 화면에서 PIN을 바꿈 등) 다시 로그인 */
  function relogin() { if (!S.tok) return; S.tok = ''; save(); gateReset(); $('#gateSid').value = isT() ? '' : (S.sid || ''); toast('로그인이 풀렸어요. 학번과 PIN을 다시 넣어 주세요'); showGate(true); }
  function useSid(v) {
    stash();
    let n = null;
    try { n = JSON.parse(localStorage.getItem(UKEY(v)) || 'null'); } catch (e) { n = null; }
    S = { nick: '', stamps: {}, wishes: [], ...(n || {}) };
    S.sid = v; S.owner = v;
    /* 2026-12-09: 사람이 바뀌면 앞사람 학번으로 열린 창(감사 엽서·렌즈)을 닫아 새 학번으로 다시 열게 */
    document.querySelectorAll("#thFrame, .lnFrame").forEach((f) => { const w = f.closest(".frame-wrap"); (w || f).remove(); });
  }
  function logout() {
    if (!confirm(`${S.sid ? sidText(S.sid) + '에서 ' : ''}로그아웃할까요?\n도장과 설문은 ${isT() ? '선생님 이름' : '학번'}으로 저장돼 있어서, 다시 들어오면 그대로 이어져요.`)) return;
    stash();
    S = { nick: '', stamps: {}, wishes: [] };
    save();
    refreshChrome();
    $('#gateSid').value = ''; gateReset();
    location.hash = '#home';
    showGate(true);
    toast('로그아웃했어요. 다음 사람이 학번을 넣으면 돼요');
  }
  function showGate(on) {
    $('#gate').hidden = !on;
    document.body.classList.toggle('gated', on);
    if (on) setTimeout(() => $('#gateSid').focus(), 50);
  }
  /* 선생님 참여(2026-12-09): 이름 + 선생님 PIN. 서버가 감사 엽서 선생님 명단에서 찾아 T+번호를 준다 */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#gateTeach, #gateBack'); if (!b) return;
    const t = b.id === 'gateTeach'; $('#gateForm').hidden = t; $('#tGateForm').hidden = !t; $('#tGateErr').textContent = '';
    setTimeout(() => (t ? $('#tGateName') : $('#gateSid')).focus(), 50);
  });
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'tGateForm') return;
    e.preventDefault();
    const name = $('#tGateName').value.trim(), pin = $('#tGatePin').value.trim(), pick = $('#tGateForm').dataset.pick || '';
    if (!name || !pin) { $('#tGateErr').textContent = '이름과 PIN을 모두 넣어 주세요.'; return; }
    $('#tGateErr').textContent = '확인하는 중…';
    let r; try { r = await fetch('api/tlogin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, pin, pick }) }).then((x) => x.json()); } catch (err) { r = { error: '인터넷 연결을 확인해 주세요.' }; }
    if (r.choose) { $('#tGateErr').innerHTML = '같은 이름이 여럿이에요. 골라 주세요: ' + r.choose.map((c) => `<button type="button" class="linkbtn" data-tpick="${esc(c.sid)}">${esc(c.name)}${c.info ? ' (' + esc(c.info) + ')' : ''}</button>`).join(' '); return; }
    if (!r.sid) { $('#tGateErr').textContent = r.error || '확인하지 못했어요.'; return; }
    delete $('#tGateForm').dataset.pick;
    if (S.sid !== r.sid || S.owner !== r.sid) useSid(r.sid);
    S.tname = r.name; S.tok = r.token || ''; save(); sync();
    $('#tGatePin').value = ''; $('#tGateErr').textContent = ''; $('#tGateForm').hidden = true; $('#gateForm').hidden = false;
    showGate(false); refreshChrome();
    toast(`${r.name} 선생님, 어서 오세요! 감사 엽서 1개와 체험 3개를 모아 보세요`);
    route();
  });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-tpick]'); if (!b) return; $('#tGateForm').dataset.pick = b.dataset.tpick; $('#tGateForm').requestSubmit(); });
  /* 2026-12-09 학번 + PIN(교사 요청): 처음에는 학생이 PIN 4자리를 정하고, 다음부터는 PIN을 넣어야 들어온다(감사 엽서 우체통 PIN과 같음) */
  const gateStage = () => $('#gateForm').dataset.stage || '';
  function gateReset() { $('#gateForm').dataset.stage = ''; $('#gatePinBox').hidden = true; $('#gatePin2Wrap').hidden = true; $('#gateAgreeBox').hidden = true; $('#gateAgree').checked = false; $('#gatePin').value = ''; $('#gatePin2').value = ''; $('#gateGo').textContent = '다음'; }
  document.addEventListener('input', (e) => { if (e.target.id === 'gateSid' && gateStage()) { gateReset(); $('#gateErr').textContent = ''; } });
  const postJ = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((x) => x.json()).catch(() => ({ error: '인터넷 연결을 확인해 주세요.' }));
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'gateForm') return;
    e.preventDefault();
    const v = $('#gateSid').value.replace(/\D/g, ''), err = (t) => { $('#gateErr').textContent = t; };
    if (!/^[1-3][1-9](0[1-9]|[1-4][0-9])$/.test(v)) return err('학번 4자리를 확인해 주세요. 예) 1학년 3반 7번 → 1307');
    if (!gateStage()) {
      err('확인하는 중…');
      const r = await postJ('api/login', { sid: v, check: 1 });
      if (!r.need) return err(r.error || '확인하지 못했어요.');
      const first = r.need === 'set';
      $('#gateForm').dataset.stage = r.need; $('#gatePinBox').hidden = false; $('#gatePin2Wrap').hidden = !first; $('#gateAgreeBox').hidden = !first; $('#gateAgree').checked = false;
      $('#gatePinLab').textContent = first ? '처음이에요! 앞으로 쓸 PIN 숫자 4자리를 정해요' : 'PIN 4자리';
      $('#gatePinHint').textContent = first ? `다음부터 이 PIN을 넣어야 들어올 수 있어요. 친구에게 알려 주지 말고, 잊으면 ${F.ticketDesk}에서 초기화해 줘요. 감사 엽서 우체통도 같은 PIN이에요.` : `처음에 정한 PIN을 넣어요. 잊었으면 ${F.ticketDesk}에 말해 초기화받아요.`;
      $('#gateGo').textContent = first ? 'PIN 정하고 입장하기' : '입장하기';
      err(''); setTimeout(() => $('#gatePin').focus(), 30); return;
    }
    const pin = $('#gatePin').value.trim(), set = gateStage() === 'set';
    if (!/^\d{4}$/.test(pin)) return err('PIN은 숫자 4자리예요.');
    if (set && pin !== $('#gatePin2').value.trim()) return err('두 번 넣은 PIN이 서로 달라요. 다시 확인해 주세요.');
    if (set && !$('#gateAgree').checked) return err('개인정보 수집·이용에 동의해야 참여할 수 있어요. 동의 칸을 눌러 주세요.');
    err('확인하는 중…');
    const r = await postJ('api/login', { sid: v, pin, set: set ? 1 : 0, agree: set ? 1 : 0 });
    if (r.need) { gateReset(); return err('그사이 이 학번의 PIN이 정해졌어요. [다음]을 눌러 PIN을 넣어 주세요.'); }
    if (!r.token) { $('#gatePin').value = ''; return err(r.error || '확인하지 못했어요.'); }
    if (!r.agreed) { err(''); return askAgree({ sid: v, tok: r.token, set }); }   // 이미 등록했지만 아직 동의 전: 팝업
    enterDone(v, r.token, set);
  });
  function enterDone(v, tok, set) {
    if (S.sid !== v || S.owner !== v) useSid(v);
    S.tok = tok;
    save(); gateReset();
    sync();
    $('#gateErr').textContent = '';
    showGate(false);
    toast(set ? `PIN을 정했어요. ${sidText(v)} 입장 완료!` : `${sidText(v)} 입장 완료! 지도에서 부스를 골라요`);
    route();
  }
  /* 2026-12-10 개인정보 수집·이용 동의 팝업. 동의는 학번마다 서버에 남는다(휴대폰마다가 아님).
     AG = { sid, tok, set, loaded }: loaded는 이미 열려 있던 화면(로그인된 상태)에서 띄운 것 */
  let AG = null;
  function askAgree(p) {
    if (AG && AG.sid === p.sid && !$('#agreeModal').hidden) return;
    AG = p;
    $('#agWho').textContent = `${sidText(p.sid)}으로 참여하려면 아래 내용을 확인하고 동의해 주세요.`;
    $('#agCheck').checked = false; $('#agErr').textContent = '';
    $('#agreeModal').hidden = false; document.body.classList.add('gated');
  }
  function closeAgree() { AG = null; $('#agreeModal').hidden = true; if ($('#gate').hidden) document.body.classList.remove('gated'); }
  document.addEventListener('click', async (e) => {
    if (!AG) return;
    if (e.target.id === 'agYes') {
      if (!$('#agCheck').checked) { $('#agErr').textContent = '동의 칸을 눌러 주세요.'; return; }
      const p = AG;
      $('#agErr').textContent = '저장하는 중…';
      const j = await fetch('api/agree', { method: 'POST', headers: { 'content-type': 'application/json', 'x-t': p.tok }, body: JSON.stringify({ sid: p.sid, agree: 1 }) }).then((x) => x.json()).catch(() => ({ error: '인터넷 연결을 확인해 주세요.' }));
      if (AG !== p) return;
      if (!j.ok) { if (j.relogin) { closeAgree(); if (p.loaded) relogin(); else { gateReset(); $('#gateErr').textContent = j.error; } return; } $('#agErr').textContent = j.error || '저장하지 못했어요. 다시 눌러 주세요.'; return; }
      closeAgree();
      if (p.loaded) { if (S.sid === p.sid) { toast('동의했어요. 이어서 참여해요'); sync(); } }
      else enterDone(p.sid, p.tok, p.set);
    } else if (e.target.id === 'agNo') {
      const p = AG;
      closeAgree();
      const msg = '동의하지 않아 입장하지 않았어요. 동의하지 않으면 앱에 참여 기록을 남길 수 없어요.';
      if (p.loaded && S.sid === p.sid) {
        stash();
        S = { nick: '', stamps: {}, wishes: [] };
        save(); refreshChrome();
        $('#gateSid').value = ''; gateReset();
        location.hash = '#home';
        showGate(true);
      } else gateReset();
      $('#gateErr').textContent = msg;
    }
  });

  /* 쿠폰 규칙(2026-12-08 교사 결정): 필수 = 감사 엽서 + 선도학교 설문, 선택 = 체험 NEED()개 이상.
     도장·설문은 학번으로 서버(/api/me, /api/stamp, /api/survey)에 남아 친구 휴대폰으로 들어와도 이어진다.
     다 되면 서버가 스스로 교환권 명단에 올린다. 이 휴대폰에는 화면을 빨리 그리려고 사본만 둔다. */
  const STAMPABLE = EXPERIENCES.filter((e) => e.kind === 'stamp');
  const CHOICE = STAMPABLE.filter((e) => e.id !== 'thanks');
  const THANKS = EXPERIENCES.find((e) => e.id === 'thanks');
  const SURVEY_X = { id: 'survey', name: 'SURVEY', color: '#2b5aa8', title: '선도학교 설문', sub: '올해 AI 디지털 선도학교 활동을 돌아보는 설문에 답해요. 답은 내년 활동을 정하는 데 써요', time: '7분', lit: { word: '설문' } };
  const choiceN = () => CHOICE.filter((e) => S.stamps[e.id]).length;
  const TOTAL = () => NEED() + MUSTN();
  const stampCount = () => (S.stamps.thanks ? 1 : 0) + (!isT() && S.surveyed ? 1 : 0) + Math.min(choiceN(), NEED());
  const ready = () => !!S.stamps.thanks && SVOK() && choiceN() >= NEED();
  const leftText = () => {
    const l = [];
    if (!S.stamps.thanks) l.push('감사 엽서');
    if (!SVOK()) l.push('설문');
    if (choiceN() < NEED()) l.push(`선택 체험 ${NEED() - choiceN()}개`);
    return l.join(' · ');
  };


  /* 도장 쾅쾅(2026-12-08 교사 요청): 미래교육부 둥근 확인도장(img/stamp_ok.png)이 내려와 두 번 찍힌다. 눌러도 닫힘 */
  let slamAudio;
  function thump(t) {
    try {
      slamAudio = slamAudio || new (window.AudioContext || window.webkitAudioContext)();
      const c = slamAudio, o = c.createOscillator(), g = c.createGain(), at = c.currentTime + t;
      o.type = 'sine'; o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.16);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.9, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      o.connect(g).connect(c.destination); o.start(at); o.stop(at + 0.25);
    } catch (e) { /* 소리가 안 되면 넘어감 */ }
  }
  function stampSlam(name, done) {
    const old = $('.slam'); if (old) old.remove();
    const d = document.createElement('div');
    d.className = 'slam' + (matchMedia('(prefers-reduced-motion: reduce)').matches ? ' calm' : '');
    d.setAttribute('role', 'status');
    d.innerHTML = `<div class="slam-card"><p class="slam-name">${esc(name)}</p><img class="slam-ink" src="img/stamp_ok.png" alt=""><img class="slam-hand" src="img/stamp_ok.png" alt="확인 도장"><p class="slam-done">${done ? '쿠폰 완성!' : '도장 획득!'}</p></div>${done ? '' : slamLeft()}`;
    document.body.appendChild(d);
    thump(0.42); thump(0.98);
    if (navigator.vibrate) navigator.vibrate([0, 420, 50, 500, 70]);
    const close = () => { d.classList.add('out'); setTimeout(() => d.remove(), 300); };
    d.onclick = close;
    setTimeout(close, done ? 2400 : 3600);
  }
  /* 2026-12-08 교사 의견: 선택 체험만 여러 개 하면 도장이 많아 다 한 줄 안다 → 도장 받을 때마다 남은 것을 함께 보여 준다 */
  function slamLeft() {
    const mustLeft = [!S.stamps.thanks && '감사 엽서', !SVOK() && '선도학교 설문'].filter(Boolean);
    if (choiceN() >= NEED() && mustLeft.length) return `<p class="slam-left must"><b>아직 쿠폰 미완성!</b>선택 체험은 충분해요. 이제 <b>필수: ${esc(mustLeft.join(' · '))}</b>를 해야 쿠폰이 완성돼요.</p>`;
    return `<p class="slam-left"><b>아직 쿠폰 미완성</b>남은 것: ${esc(leftText())}</p>`;
  }
  window.__festaSlam = (n, d) => stampSlam(n, d);   // 시험용
  const stampName = (id) => { const e = EXPERIENCES.find((x) => x.id === id) || (id === 'survey' ? SURVEY_X : null); return e ? (e.pin ? e.pin.label : e.title) : ''; };

  function stamp(id) {
    if (S.stamps[id]) return;
    S.stamps[id] = Date.now();
    save();
    stampSlam(stampName(id), ready());
    toast(ready() ? `도장 쾅! 쿠폰 완성! ${F.handout} 교환권을 나눠 줍니다` : `도장 쾅! 남은 것: ${leftText()}`);
    refreshChrome();
    push([id]);
  }

  /* 서버와 맞추기: 서버의 도장을 받아 오고, 이 휴대폰에만 있는 도장은 올린다 */
  const api = (path, body) => fetch(path, { ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), headers: { 'content-type': 'application/json', 'x-t': S.tok || '' } })
    .then(async (x) => { const j = await x.json().catch(() => ({})); if (x.status === 401 && j.relogin) relogin(); else if (j.needAgree && S.tok && SID_RE.test(S.sid || '')) askAgree({ sid: S.sid, tok: S.tok, loaded: true }); return j; });
  function take(r) {
    if (!r || !r.stamps) return;
    let changed = false;
    for (const [k, at] of Object.entries(r.stamps)) if (!S.stamps[k]) { S.stamps[k] = at; changed = true; }
    if (r.surveyed && !S.surveyed) { S.surveyed = true; changed = true; }
    /* 감사 엽서가 선생님께 반려되면 서버가 도장을 거두므로 이 휴대폰에서도 지운다(2026-12-08) */
    if (r.rejected && !r.stamps.thanks) { if (S.stamps.thanks) { delete S.stamps.thanks; changed = true; } if (S.thanksRej !== r.rejected.note) { S.thanksRej = r.rejected.note; changed = true; } }
    else if (r.stamps.thanks && S.thanksRej != null) { delete S.thanksRej; changed = true; }
    if (!!r.exchanged !== !!S.exchanged) { S.exchanged = !!r.exchanged; changed = true; }
    const rep = r.done ? S.sid : null;
    if (rep !== (S.reported || null)) { S.reported = rep; changed = true; }
    S.synced = Date.now();
    save();
    if (changed) {
      refreshChrome();
      const v = (location.hash || '#home').slice(1);
      if (v === 'home' || v === '') renderHome();
      if (v === 'passport') renderPassport();
      if (v === 'thanks') thanksPaint();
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
      if (r.needAgree || r.relogin) { syncing = false; return; }   // 동의 전에는 이 휴대폰의 도장도 올리지 않음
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
    const who = $('#whoChip');
    if (who) { const ok = SID_RE.test(S.sid || ''); who.hidden = !ok; who.innerHTML = ok ? `<b>${esc(isT() ? (S.tname || '선생님') : S.sid)}</b> 로그아웃` : ''; who.onclick = logout; }
    const n = stampCount();
    const onlyMust = !ready() && choiceN() >= NEED();
    $('#passChip').textContent = ready() ? '쿠폰 완성' : onlyMust ? `필수 남음 ${n}/${TOTAL()}` : `쿠폰 ${n}/${TOTAL()}`;
    $('#passChip').classList.toggle('must', onlyMust);
    $('#passChip').classList.toggle('done', ready());
    $('#homePassSub').textContent = ready()
      ? `쿠폰 완성! ${F.handout}에 교환권을 나눠 줍니다 →`
      : onlyMust ? `아직 쿠폰 미완성! 선택 체험은 충분해요. 필수(${leftText()})를 마쳐야 쿠폰이 완성돼요. (${n}/${TOTAL()}) →`
      : `${MUSTTXT()} + 선택 체험 ${NEED()}개 → WINTER CAFE 쿠폰(${F.cafeMenu})! (${n}/${TOTAL()}) 남은 것: ${leftText()}`;
    /* 칸마다 무엇인지 적는다: 필수 둘(엽서·설문)은 빨간 테, 선택은 NEED()칸 */
    const cells = [['엽서', !!S.stamps.thanks, 1], ...(isT() ? [] : [['설문', !!S.surveyed, 1]]), ...Array.from({ length: NEED() }, (_, i) => ['선택', i < choiceN(), 0])];
    $('#homeStamps').innerHTML = cells.map(([t, on, m]) => `<span class="st ${on ? 'on' : ''} ${m ? 'must' : ''}">${on ? 'OK' : t}</span>`).join('');
  }

  function renderHome() {
    $('#schoolName').textContent = F.school;
    $('#slogan').textContent = F.slogan;
    $$('.desk').forEach((el) => { el.textContent = F.ticketDesk; });
    $('#handoutText').textContent = F.handout;
    $('#period').innerHTML = String(F.period).split(' · ').map(esc).join('<br>');
    $('#needText').textContent = `${MUSTTXT()}와 선택 체험 ${NEED()}개를 마치면 쿠폰을 쓸 수 있어요.`;
    /* 지도 위 이름표: 끝낸 부스는 노랗게 켜지고 도장 표시 */
    /* 지도 5판(2026-12-08): 아래 입구에서 S자 길로 올라가 맨 위 WINTER CAFE가 종착지.
       선택존은 걷는 차례로 번호, 필수존(엽서·설문)은 '필수', 소원트리는 '쉼' */
    const WALK = ['paper', 'webtoon', 'detect', 'comment', 'frame', 'pitch', 'study'];
    const pinOf = (id, x, y, label, mark, got, cls, i, color) =>
      `<a class="pin ${cls} ${got ? 'got' : ''}" href="#${id}" style="left:${x}%;top:${y}%;--d:${i * 0.25}s;--z:${color}"><b>${got ? '✓' : mark}</b>${esc(label)}</a>`;
    $('#pins').innerHTML = EXPERIENCES.filter((x) => x.pin).map((x, i) => {
      const must = x.id === 'thanks';
      return pinOf(x.id, x.pin.x, x.pin.y, x.pin.label, must ? '필수' : x.kind !== 'stamp' ? '쉼' : WALK.indexOf(x.id) + 1, S.stamps[x.id], must ? 'must' : '', i, x.color);
    }).join('') + (isT() ? '' : pinOf('survey', 75, 38.3, '선도학교 설문', '필수', S.surveyed, 'must', 10, SURVEY_X.color))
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
    $('#expGrid').innerHTML = `<p class="zone-route">입구에서 길을 따라 올라가요: 선택존에서 체험 ${NEED()}개 이상 → 필수존 두 곳 → 맨 위 WINTER CAFE</p>`
      + grp('선택존 ① 콘텐츠', `선택존 전체에서 ${NEED()}개 이상 골라서`, ex(['paper', 'webtoon', 'detect']))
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
        <span class="cp-ink" style="--r:${(hash(e.id) % 30) - 18}deg">${got ? '<img src="img/stamp_ok.png" alt="확인 도장">' : ''}</span><span class="cp-name">${esc(e.pin ? e.pin.label : e.title)}</span></a>`;
    };
    const slots = `<p class="cp-zone">필수</p><div class="cp-slots must">${(isT() ? [THANKS] : [THANKS, SURVEY_X]).map(slot).join('')}</div><p class="cp-zone">선택 · ${NEED()}개 이상 (${Math.min(choiceN(), NEED())}/${NEED()})</p><div class="cp-slots">${CHOICE.map(slot).join('')}</div>`;
    /* 2026-12-08 쿠폰 다시 그림: 남색 머리띠 + 필수/선택 진행 + 확인도장 칸 + 발행 낙관, 교환하면 사용 완료 도장 */
    const mustN = (S.stamps.thanks ? 1 : 0) + (!isT() && S.surveyed ? 1 : 0), chN = Math.min(choiceN(), NEED()), MN = MUSTN();
    const coupon = `<div class="coupon v2 ${ok ? 'ready' : ''} ${S.exchanged ? 'used' : ''}">
      <div class="cp-main">
        <div class="cp-head"><p class="cp-top"><span>${esc(F.title)}</span><span>${esc(F.school)}</span></p>
          <p class="cp-title">WINTER CAFE</p><p class="cp-kind">간식 교환 쿠폰 · 1인 1매</p></div>
        <div class="cp-prog" aria-label="필수 ${mustN}/${MN}, 선택 ${chN}/${NEED()}"><span class="must ${mustN === MN ? 'ok' : ''}">필수 <b>${mustN}/${MN}</b></span><span class="ch ${chN >= NEED() ? 'ok' : ''}">선택 <b>${chN}/${NEED()}</b></span></div>
        ${chN >= NEED() && mustN < MN ? '<p class="cp-need"><b>아직 쿠폰 미완성!</b> 선택 체험은 다 했어요. 하지만 <b>' + MUSTTXT() + '</b>를 마쳐야 쿠폰이 완성돼요. 선택 체험을 더 해도 필수를 대신하지 않아요.</p>' : ''}
        <p class="cp-rule"><b>${MUSTTXT()}</b>와 <b>선택 체험 ${NEED()}개</b>를 마치면 <b>${esc(F.cafeMenu)}</b>로 바꿔 줍니다</p>
        ${slots}
        <p class="cp-count">${ok ? '쿠폰 완성!' : `${n}/${TOTAL()} · 남은 것: ${leftText()}`}</p>
      </div>
      <div class="cp-stub">${ok ? `
        ${S.exchanged ? '<img class="cp-used" src="img/stamp_used.png" alt="WINTER CAFE 사용 완료 도장">' : ''}
        <p class="cp-use">${S.exchanged ? '사용 완료' : '쿠폰 완성'}</p>
        <p class="t-nick" id="tNick"></p>
        <p class="t-help"><b>${esc(F.handout)}</b>에 교환권을 나눠 줍니다.</p>
        <p class="t-sync ${S.reported === S.sid ? 'ok' : ''}">${S.reported === S.sid ? '✓ 교환권 명단에 올라갔어요' : '명단 확인 중… 인터넷이 연결되면 저절로 올라가요'}</p>
        <p class="t-help small">문의: ${esc(F.ticketDesk)}</p>
        <p class="cp-issuer"><img src="img/seal_name.png" alt="미래교육부 한예지 낙관"><span>발행 · 미래교육부</span></p>`
        : `<p class="cp-lock">잠김</p><p class="t-help">${isT() ? '감사 엽서와' : '감사 엽서와 설문,'} 선택 체험 ${NEED()}개를 마치면 이 칸이 열려요.</p><p class="cp-issuer dim"><img src="img/seal_name.png" alt=""><span>발행 · 미래교육부</span></p>`}
      </div>
    </div>`;
    const got = STAMPABLE.filter((e) => S.stamps[e.id]);
    const dex = `<h3 class="sub-h">알고 보니 AI는 ${got.length}/${STAMPABLE.length}</h3><p class="hint">체험을 끝낼 때마다 AI의 비밀 카드가 하나씩 모여요.</p>
      <div class="dex">${STAMPABLE.map((e) => S.stamps[e.id]
        ? `<div class="dex-card on"><b>${esc(e.lit.word)}</b><p>${esc(e.lit.text)}</p><span>${esc(e.title)}</span></div>`
        : `<a class="dex-card" href="#${e.id}"><b>?</b><p>${esc(e.title)}에서 얻을 수 있어요</p></a>`).join('')}</div>`;
    const nick = ok ? `<form class="nick-form" id="nickForm"><label>쿠폰에 표시할 닉네임 <input id="nickIn" maxlength="10" value="${esc(S.nick)}" placeholder="예) 눈송이"></label><button class="btn">저장</button></form>` : '';
    $('#passportBody').innerHTML = `<div class="exp-head"><h2>나의 쿠폰함</h2><p>${S.sid ? `${isT() ? '' : esc(S.sid) + ' · '}${sidText(S.sid)} · ` : ''}${n}/${TOTAL()} · 도장은 학번으로 저장돼 다른 휴대폰에서도 이어져요</p></div>${coupon}${nick}${dex}<button type="button" class="linkbtn" id="sidChange">내 학번이 아닌가요? 로그아웃하고 다시 넣기</button>`;
    $('#sidChange').onclick = logout;
    if (ok) {
      const tick = () => {
        $('#tNick').textContent = (S.sid ? (isT() ? '' : S.sid + ' · ') + sidText(S.sid) : '') + (S.nick ? ` · ${S.nick}` : '');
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
  const AP = () => S.app2 || (S.app2 = AEMPTY());   // 학번을 바꾸면 S가 새로 만들어져 app2가 없을 수 있다(2026-12-09)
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

  /* AI가 추천한 추가 질문에 학생이 답한 것 → 지시문의 [더 구체적인 조건] */
  const moreLines = (P) => {
    const l = (P.qs || []).map((x, i) => [x.q, ((P.qa || {})[i] || '').trim()]).filter(([, v]) => v);
    return l.length ? `\n\n[더 구체적인 조건 — AI의 추가 질문에 내가 답한 것]\n${l.map(([q, v]) => `- ${q} → ${v}`).join('\n')}` : '';
  };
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
- 개인정보: ${txtOf('privacy')}${moreLines(P)}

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

  /* AI가 안 되면 어떤 앱에나 맞는 추가 질문 셋 */
  const defaultQs = () => [
      { q: `'${valOf('core')[0] || '첫 기능'}'은(는) 누가 값을 넣나요?`, why: '넣는 사람에 따라 화면과 단추가 달라져요', opts: ['쓰는 사람 누구나', '정해진 한 사람(반장 등)', '처음부터 정해 둔 값'] },
      { q: '처음 열었을 때 어떤 예시가 들어 있으면 좋을까요?', why: '예시가 있어야 바로 눌러 볼 수 있어요', opts: ['오늘 하루 예시', '일주일치 예시', '빈 화면에서 시작'] },
      { q: '기록이 쌓이면 어떻게 보여 줄까요?', why: '쌓인 기록을 보는 방법이 앱의 쓸모를 정해요', opts: ['최근 것부터 목록', '날짜별 달력', '그래프로 한눈에'] }
    ];
  /* AI 기능 추천: 축제 Worker의 /api/suggest. 안 되면 data.js의 낱말 추천 */
  async function loadSuggest(P) {
    const design = { name: P.name, goal: valOf('goal'), users: txtOf('users'), scene: txtOf('scene'), core: valOf('core'), first: txtOf('first'), look: txtOf('look'), data: txtOf('data') };
    let items = null, ai = false, qs = null;
    try {
      const r = await fetch('api/suggest', { method: 'POST', headers: { 'content-type': 'application/json', 'x-t': S.tok || '' }, body: JSON.stringify({ sid: S.sid, design }) }).then((x) => x.json());
      if (r && Array.isArray(r.items) && r.items.length) { items = r.items; ai = true; if (Array.isArray(r.qs) && r.qs.length) qs = r.qs; }
    } catch (e) {}
    if (!qs) qs = defaultQs();

    P.qs = qs; P.qa = P.qa || {};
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
    const bar = `<ol class="steps six">${['인터뷰', '확인', 'AI 추천·질문', '설계 팀', '만들기', '설계 카드'].map((t, i) => `<li class="${i < si ? 'did' : i === si ? 'now' : ''}">${t}</li>`).join('')}</ol>`;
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
      $('.fixes').onclick = (e) => { const b = e.target.closest('.fix'); if (b) { P.name = $('#apName').value; P.qi = Number(b.dataset.i); P.back = true; P.sug = null; P.extra = []; P.qs = null; P.qa = {}; go('interview'); } };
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
      if (list && !P.qs) { P.qs = defaultQs(); P.qa = {}; }
      box.innerHTML = `${bar}${iv('img/av_edu.webp', 'AI 추천', list ? (P.sug.ai ? 'AI가 내 설계서를 읽고 이 앱을 더 쓰고 싶게 만들 기능을 추천했어요. 마음에 드는 것을 2개까지 골라요.' : '이런 앱에 자주 넣는 기능이에요. 마음에 드는 것을 2개까지 골라요.') : '내 설계서를 AI에게 보여 주고, 더 넣으면 좋을 기능을 추천받아요.')}
        ${list ? `<div class="sug">${list.map((x, i) => `<button type="button" class="sug-i ${has(x.t) ? 'on' : ''}" data-i="${i}"><b>${has(x.t) ? '☑' : '☐'} ${esc(x.t)}</b><span>${esc(x.why)}</span><small>${esc(x.how)}</small></button>`).join('')}</div>
          <p class="hint">${ex.length}/2개 골랐어요. 고른 기능은 설계서와 지시문에 '더 넣을 기능'으로 들어가요. 안 골라도 돼요.</p>
          ${(P.qs || []).length ? `<p class="q-label">${P.sug.ai ? 'AI' : '설계 도우미'}의 추가 질문 <small>답할수록 지시문이 구체적이 되어 AI가 내 생각에 더 가까운 앱을 만들어요</small></p>
          <div class="moreq">${P.qs.map((x, i) => { const v = (P.qa || {})[i] || ''; return `<div class="mq"><p class="mq-q">Q${i + 1}. ${esc(x.q)}</p>${x.why ? `<p class="mq-w">${esc(x.why)}</p>` : ''}<div class="pick">${x.opts.map((o) => `<button type="button" class="pk ${v === o ? 'on' : ''}" data-q="${i}" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div><input class="mq-own" data-q="${i}" maxlength="40" placeholder="직접 쓰기" value="${x.opts.includes(v) ? '' : esc(v)}" aria-label="Q${i + 1} 직접 쓰기"></div>`; }).join('')}</div>
          <p class="hint">${Object.values(P.qa || {}).filter((v) => String(v).trim()).length}/${P.qs.length}개 답했어요. 답은 지시문의 [더 구체적인 조건]에 들어가요.</p>` : ''}` : '<p class="thinking" id="sugWait">AI가 설계서를 읽는 중…</p>'}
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
      const mq = $('.moreq');
      if (mq) {
        mq.onclick = (e) => { const b = e.target.closest('.pk'); if (!b) return; P.qa = P.qa || {}; const i = b.dataset.q; P.qa[i] = P.qa[i] === b.dataset.o ? '' : b.dataset.o; save(); const y = scrollY; pitchRender(); scrollTo(0, y); };
        mq.onchange = (e) => { const t = e.target.closest('.mq-own'); if (!t) return; if (bad(t.value)) { toast('바른 말로 써 주세요'); t.value = ''; return; } P.qa = P.qa || {}; P.qa[t.dataset.q] = t.value.trim(); save(); const y = scrollY; pitchRender(); scrollTo(0, y); };
      }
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
    const ep = F.webtoon.find((e) => e.n === n) || {};
    $('#wtTitle').textContent = `${ep.lab || n + '화'} · ${ep.t || ''}`;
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
      <div class="pk-row" id="wtEps">${F.webtoon.map((e) => `<button type="button" class="pk" data-n="${e.n}">${e.lab ? esc(e.lab) : e.n + "화"} · ${esc(e.t)}</button>`).join('')}</div>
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
    /* 2026-12-08 교사 결정: 문제 묶음(게임·편)마다 한 번만. 틀리면 그 묶음은 다시 못 풀어 하나씩 찍어 보지 못하게 한다 */
    const failed = S.rpgFail || (S.rpgFail = []);
    const key = (w, p) => w + '|' + p;
    const sets = rq.w ? RPG_Q[rq.w] : null, set = sets ? sets[rq.p] : null;
    const closed = set && failed.includes(key(rq.w, rq.p));
    const allClosed = works.every((g) => RPG_Q[g.w].every((_, i) => failed.includes(key(g.w, i))));
    box.innerHTML = `<h3 class="sub-h">게임을 하고 왔다면, 확인 문제</h3>
      <p class="hint">게임 하나를 골라 <b>1장을 끝까지</b> 하고 돌아와요. 그 장의 내용을 묻는 두 문제를 모두 맞히면 도장이 찍혀요. <b>게임마다 한 번만</b> 풀 수 있으니, 게임을 끝까지 하고 와서 신중하게 골라요.</p>
      ${allClosed ? '<p class="warn bad">모든 게임의 확인 문제를 이미 풀었어요. 위의 <b>웹툰</b> 탭에서 한 화를 끝까지 읽으면 도장을 받을 수 있어요.</p>' : ''}
      <p class="dt-qt">어떤 게임을 했나요?</p>
      <div class="pk-row">${works.map((g) => `<button type="button" class="pk ${rq.w === g.w ? 'on' : ''}" data-w="${esc(g.w)}">${esc(g.t)}${RPG_Q[g.w].every((_, i) => failed.includes(key(g.w, i))) ? ' · 풀었음' : ''}</button>`).join('')}</div>
      ${sets && sets.length > 1 ? `<p class="dt-qt">어느 편으로 했나요?</p><div class="pk-row">${sets.map((x, i) => `<button type="button" class="pk ${rq.p === i ? 'on' : ''}" data-p="${i}">${esc(x.p)}${failed.includes(key(rq.w, i)) ? ' · 풀었음' : ''}</button>`).join('')}</div>` : ''}
      ${closed ? '<p class="warn bad">이 게임(편)의 확인 문제는 이미 풀었어요. 한 번만 풀 수 있어요. 다른 게임을 끝까지 하고 와서 도전하거나, 웹툰 탭으로 도장을 받을 수 있어요.</p>' : set ? set.qs.map((d, i) => `<div class="dt-q"><p class="dt-qt">${i + 1}. ${esc(d.q)}</p>
        <div class="pk-col">${d.opts.map((o, j) => `<button type="button" class="pk ${rq.pick[i] === j ? 'on' : ''}" data-q="${i}" data-j="${j}">${esc(o)}</button>`).join('')}</div></div>`).join('')
        + '<p><button type="button" class="btn pri" id="rqCheck">확인</button></p><p class="dt-msg" id="rqMsg" role="status"></p>' : ''}`;
    box.onclick = (e) => {
      const b = e.target.closest('.pk');
      if (b && b.dataset.w) { rq = { w: b.dataset.w, p: 0, pick: [null, null], lock: rq.lock }; rpgQuizRender(); return; }
      if (b && b.dataset.p) { rq.p = Number(b.dataset.p); rq.pick = [null, null]; rpgQuizRender(); return; }
      if (b && b.dataset.q) { rq.pick[Number(b.dataset.q)] = Number(b.dataset.j); rpgQuizRender(); return; }
      if (!e.target.closest('#rqCheck') || !set || closed) return;
      const msg = $('#rqMsg');
      if (rq.pick.some((x) => x == null)) { msg.textContent = '두 문제 모두 골라 주세요.'; return; }
      if (!confirm('한 번만 낼 수 있어요. 이대로 낼까요?')) return;
      if (set.qs.every((d, i) => rq.pick[i] === d.ans)) { stamp('webtoon'); rpgQuizRender(); return; }
      failed.push(key(rq.w, rq.p)); save();
      rq.pick = [null, null]; rpgQuizRender();
      toast('아쉽게도 틀렸어요. 이 게임의 확인 문제는 다시 풀 수 없어요');
    };
  }

  /* ───────── 선도학교 설문(쿠폰 필수, 2026-12-08). 문항은 감사 엽서 공방과 같은 card/survey.js, 답은 같은 survey 표(관리 화면 '설문·통계'에서 봄) ───────── */
  let SV = null;
  async function surveyRender() {
    const box = $('#surveyBody');
    if (S.surveyed) { box.innerHTML = '<div class="panel"><p class="hint"><b>설문을 냈어요. 고마워요!</b> 쿠폰함에서 남은 것을 확인해요.</p><p><a class="btn pri" href="#passport">쿠폰함 보기</a></p></div>'; return; }
    if (!SV) {
      box.innerHTML = '<p class="hint">설문을 불러오는 중…</p>';
      try { SV = await import('./card/survey.js?v=10'); } catch (e) { box.innerHTML = '<p class="warn bad">설문을 불러오지 못했어요. 인터넷을 확인하고 다시 들어와 주세요.</p>'; return; }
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
        stampSlam('선도학교 설문', ready());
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
      if (r.done) { delete S.thanksRej; stamp('thanks'); if (msg) delete msg.dataset.keep; }
      else if (r.rejected) { S.thanksRej = r.rejected.note || ''; save(); }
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
      $('#thHow').innerHTML = '';   // 2026-12-09: 도장 받기 단추 대신 '저장한 카드를 관리자에게' 안내
      const rej = !done && S.thanksRej != null;
      if ($('#thRej')) $('#thRej').innerHTML = rej ? `<p class="warn bad"><b>선생님이 카드를 돌려보냈어요.</b>${S.thanksRej ? ' 까닭: ' + esc(S.thanksRej) : ''}<br>성의 있게, 고운 말로 카드를 다시 써서 우체통에 넣으면 도장을 받을 수 있어요.</p>` : '';
      if (!$('#thMsg').dataset.keep) $('#thMsg').textContent = done ? `도장을 받았어요. 카드는 받는 사람에게 닿아야 완성이에요!` : `카드방이 학번 ${S.sid || ''}으로 넣은 카드를 확인하면 도장이 찍혀요.`;
      $('#thAha').innerHTML = done ? aha('thanks') : '';
      if ($('#thCheck')) $('#thCheck').onclick = () => thanksCheck(true);
    };
    thanksPaint = paint;
    if ($('#thFrame')) { paint(); thanksCheck(false); return; }   // 창을 다시 만들면 카드방이 처음부터 열리므로 그대로 둔다
    box.innerHTML = `<div id="thRej"></div><ol class="rules-ol">
        <li>아래 창에서 <b>학번</b>을 넣고 카드방에 들어가요. 화면이 좁으면 <b>크게 보기</b>를 눌러요.</li>
        <li>고마운 사람을 고르고, AI가 묻는 말에 답하며 그 순간을 떠올려요. 앞면 그림은 AI와 같이, 편지는 <b>내 말로 직접</b> 써요.</li>
        <li><b>우체통에 넣으면</b> 선생님께는 선생님 우편함으로, 친구에게는 친구 우체통으로 바로 가요. 원하면 인쇄해서 줄 수도 있어요.</li>
        <li>선생님이 모든 카드를 읽어요. 성의 없거나 욕설·비방이 있는 카드는 <b>반려</b>되고 도장도 사라져요.</li>
        <li>창 안에서 우체통에 넣으면 카드방이 <b>내 학번</b>으로 넣은 카드를 확인하고 쿠폰에 도장이 저절로 찍혀요.</li>
      </ol>
      <p class="warn bad" style="margin:10px 0">⚠ 참여자가 많으면 오류로 카드가 제출되지 않을 수 있어요. 우체통에 넣기 전에 <b>꼭 카드 그림을 저장해 두세요.</b> 참여했는데도 제출이 안 되었거나 도장이 찍히지 않았으면, 저장한 카드를 가지고 <b>관리자(제1교무실 미래교육부 한예지 선생님)</b>에게 찾아와 주세요. 확인하고 승인해 줍니다.</p>
      ${F.thanksUrl ? `<div class="frame-wrap" id="thWrap"><div class="frame-bar"><span>마음으로 전하는 카드방</span><button type="button" class="btn" id="thBig">크게 보기</button></div>
        <iframe id="thFrame" src="${esc(F.thanksUrl + (F.thanksUrl.includes('?') ? '&' : '?') + 'sid=' + encodeURIComponent(S.sid || '') + '&tok=' + encodeURIComponent(S.tok || ''))}" title="마음으로 전하는 카드방" allow="web-share; clipboard-write"></iframe></div>
        <p class="hint"><a href="${esc(F.thanksUrl + (F.thanksUrl.includes('?') ? '&' : '?') + 'sid=' + encodeURIComponent(S.sid || '') + '&tok=' + encodeURIComponent(S.tok || ''))}" target="_blank" rel="noopener">창이 안 보이면 새 탭에서 열기</a></p>` : '<p class="warn bad">카드방 주소가 아직 설정되지 않았어요. 선생님께 알려 주세요.</p>'}
      <div id="thHow" style="margin-top:14px"></div>
      <p class="hint" id="thMsg"></p>
      <div id="thAha"></div>`;
    if ($('#thBig')) $('#thBig').onclick = () => thanksBig(!$('#thWrap').classList.contains('big'));
    paint(); thanksCheck(false);
  }

  /* ───────── 소원트리 ───────── */
  /* 2026-12-08 교사 의견: 모양을 늘리고, 고르는 칸에 생김새를 바로 보여 주고, 예시 장식은 빼고, 내 장식은 끌어서 옮길 수 있게 */
  const ORN_SHAPES = [
    { id: 'ball', label: '방울' }, { id: 'star', label: '별' }, { id: 'gift', label: '선물' }, { id: 'flake', label: '눈꽃' },
    { id: 'heart', label: '하트' }, { id: 'bell', label: '종' }, { id: 'candy', label: '지팡이 사탕' }, { id: 'sock', label: '양말' },
    { id: 'mitten', label: '벙어리장갑' }, { id: 'ginger', label: '쿠키 사람' }, { id: 'snowman', label: '눈사람' }, { id: 'moon', label: '달' },
    { id: 'bow', label: '리본' }, { id: 'pine', label: '솔방울' }, { id: 'cup', label: '코코아' }, { id: 'drop', label: '물방울 전구' }
  ];
  const ORN_COLORS = [{ id: 'r', label: '빨강', hex: '#ff6b81' }, { id: 'y', label: '노랑', hex: '#ffc857' }, { id: 'm', label: '민트', hex: '#7fe3c9' }, { id: 'v', label: '보라', hex: '#b4a6ff' }, { id: 'b', label: '하늘', hex: '#8fc8ff' }, { id: 'w', label: '하양', hex: '#ffffff' }];
  const orn = { shape: 'ball', color: 'y', auto: true };
  function suggest(wish) {
    const w = wish.replace(/\s/g, '');
    const rules = [[/공부|성적|시험|합격|대학|등급|자격증/, 'star', 'y'], [/건강|운동|살|다이어트|잠/, 'heart', 'm'], [/친구|가족|사랑|우리|반/, 'gift', 'r'], [/여행|꿈|노래|그림|기타|게임/, 'moon', 'b']];
    for (const [re, s, c] of rules) if (re.test(w)) return [s, c];
    return ['ball', ORN_COLORS[hash(w) % ORN_COLORS.length].id];
  }
  const colorHex = (id) => (ORN_COLORS.find((c) => c.id === id) || ORN_COLORS[1]).hex;
  /* 장식 그림: 선 없이 둥근 그라데이션(url(#g))과 흰 빛만. 크기는 대략 지름 20 */
  function ornShape(shape, g) {
    const F = `fill="url(#${g})"`, hl = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="#fff" opacity=".75"/>`;
    const cap = '<path d="M0 -15 V-9" stroke="#e9d9a6" stroke-width="1.2" opacity=".8"/><rect x="-3" y="-11" width="6" height="3.5" rx="1" fill="#e8c66a"/>';
    const S = {
      ball: `${cap}<circle r="8.5" ${F}/>${hl(-3, -3.5, 2.6)}`,
      star: `<polygon points="0,-11 3.1,-3.4 10.4,-3.3 4.7,1.4 6.6,8.8 0,4.6 -6.6,8.8 -4.7,1.4 -10.4,-3.3 -3.1,-3.4" ${F} stroke="url(#${g})" stroke-width="2.2" stroke-linejoin="round"/><circle cx="-2" cy="-3" r="1.6" fill="#fff" opacity=".8"/>`,
      gift: `<rect x="-8" y="-7" width="16" height="14" rx="3" ${F}/><rect x="-1.6" y="-7" width="3.2" height="14" fill="#fff" opacity=".8"/><path d="M0 -7 c-6 -6 -9 0 0 0 c6 -6 9 0 0 0" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>`,
      flake: `<g stroke="url(#${g})" stroke-width="3" stroke-linecap="round"><line x1="0" y1="-9" x2="0" y2="9"/><line x1="-8" y1="-4.5" x2="8" y2="4.5"/><line x1="-8" y1="4.5" x2="8" y2="-4.5"/></g><circle r="3" fill="#fff"/>`,
      heart: `<path d="M0 8 C-12 0 -10 -10 -4.5 -9 C-2 -8.6 -0.6 -6.8 0 -5.5 C0.6 -6.8 2 -8.6 4.5 -9 C10 -10 12 0 0 8Z" ${F}/>${hl(-4.5, -4.5, 2.2)}`,
      bell: `<path d="M-8 6 C-8 -2 -6 -9 0 -9.5 C6 -9 8 -2 8 6 Z" ${F}/><rect x="-9.5" y="5" width="19" height="3" rx="1.5" ${F}/><circle cy="9.5" r="2.4" fill="#e8c66a"/><circle cy="-10.5" r="1.8" fill="#e8c66a"/>${hl(-3.5, -3, 2)}`,
      candy: `<path d="M3 10 V-4 a4.5 4.5 0 0 0 -9 0" fill="none" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/><path d="M3 10 V-4 a4.5 4.5 0 0 0 -9 0" fill="none" stroke="url(#${g})" stroke-width="4.6" stroke-linecap="round" stroke-dasharray="3 3"/>`,
      sock: `<path d="M-5 -10 H4 V2 C4 6 6 7 8 7 C10 7 10 11 7 11 H-1 C-5 11 -6 8 -5 4 Z" ${F}/><rect x="-6" y="-12" width="11" height="5" rx="2" fill="#fff"/>`,
      mitten: `<path d="M-6 9 V-2 C-6 -9 6 -10 6 -2 V9 Z" ${F}/><ellipse cx="-7.5" cy="1" rx="3" ry="4.5" ${F}/><rect x="-7" y="7" width="14" height="5" rx="2" fill="#fff"/>${hl(-2, -4, 1.8)}`,
      ginger: `<g fill="#c98a4b"><circle cy="-7" r="4.5"/><path d="M-4 -3 H4 L9 1 L7.5 3.5 L4 1.5 L5.5 10 L2 10.5 L0 5 L-2 10.5 L-5.5 10 L-4 1.5 L-7.5 3.5 L-9 1 Z"/></g><circle cx="-1.6" cy="-7.6" r=".9" fill="#3b2412"/><circle cx="1.6" cy="-7.6" r=".9" fill="#3b2412"/><circle cy="0" r="1.3" fill="url(#${g})"/><circle cy="3.5" r="1.3" fill="url(#${g})"/>`,
      snowman: `<circle cx=".8" cy="4.8" r="6.6" fill="#c9d5e6"/><circle cx=".6" cy="-5.4" r="4.7" fill="#c9d5e6"/><circle cy="4" r="6.5" fill="#fbfdff"/><circle cy="-6" r="4.6" fill="#fbfdff"/><circle cx="-1.5" cy="-6.6" r=".8" fill="#24324a"/><circle cx="1.5" cy="-6.6" r=".8" fill="#24324a"/><path d="M0 -5.2 L3 -4.6 L0 -4.2Z" fill="#ff9c4a"/><rect x="-5" y="-2.4" width="10" height="2.6" rx="1.2" fill="url(#${g})"/>`,
      moon: `<path d="M3 -9.5 A10 10 0 1 0 9 6 A8 8 0 1 1 3 -9.5Z" ${F}/>${hl(-4, -2, 1.6)}`,
      bow: `<path d="M0 0 C-4 -7 -11 -7 -10 -1 C-9 4 -4 2 0 0 C4 2 9 4 10 -1 C11 -7 4 -7 0 0Z" ${F}/><path d="M-1 1 L-5 10 L-2 9 M1 1 L5 10 L2 9" fill="url(#${g})"/><circle r="2.6" fill="url(#${g})"/>`,
      pine: `<ellipse cy="1" rx="6.5" ry="9" fill="#8a5a33"/><g fill="url(#${g})" opacity=".85"><ellipse cy="-4" rx="5" ry="2.2"/><ellipse cy="0.5" rx="6" ry="2.4"/><ellipse cy="5" rx="5" ry="2.2"/></g><path d="M0 -10 c3 -3 6 -2 7 0" fill="none" stroke="#3f8f5a" stroke-width="2.4" stroke-linecap="round"/>`,
      cup: `<path d="M-8 -4 H6 V5 C6 9 3 10 -1 10 C-5 10 -8 9 -8 5 Z" ${F}/><path d="M6 -1 C11 -1 11 6 6 6" fill="none" stroke="url(#${g})" stroke-width="2.4"/><ellipse cx="-1" cy="-4" rx="7" ry="1.8" fill="#8a5a33"/><path d="M-4 -8 q2 -3 0 -5 M1 -8 q2 -3 0 -5" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>`,
      drop: `<rect x="-2.6" y="-13" width="5.2" height="4" rx="1" fill="#6d7b8d"/><path d="M0 -10 C6 -3 7 2 7 4 A7 7 0 0 1 -7 4 C-7 2 -6 -3 0 -10Z" ${F}/>${hl(-2.5, 1, 1.8)}`
    };
    return S[shape] || S.ball;
  }
  const ornDefs = () => `<defs>${ORN_COLORS.map((c) => `<radialGradient id="gO${c.hex.slice(1)}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".28" stop-color="${c.hex}"/><stop offset="1" stop-color="${c.hex}"/></radialGradient>`).join('')}
    <radialGradient id="gGlow"><stop offset="0" stop-color="#fff3b0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>`;
  function ornSVG(shape, hex, x, y, i, mine = true) {
    const sh = '<ellipse cx="1.5" cy="10" rx="7" ry="2.2" fill="#0d3b22" opacity=".22"/>';
    return `<g class="orn${mine ? ' mine' : ''}" data-i="${i}" transform="translate(${x} ${y}) scale(1.3)" tabindex="0" role="button" aria-label="${mine ? '내 소원 보기, 끌어서 옮길 수 있어요' : '친구 소원 보기'}">${mine ? '<circle r="17" fill="url(#gGlow)" opacity=".55"/>' : ''}${sh}${ornShape(shape, 'gO' + hex.slice(1))}</g>`;
  }
  /* 모양 고르기: 단추마다 지금 고른 색으로 그린 생김새를 위에, 이름을 아래에 */
  function renderOrnPickers() {
    const hex = colorHex(orn.color), gid = 'gO' + hex.slice(1);
    const el = $('#ornShapes');
    el.classList.add('orn-pick');
    el.innerHTML = ORN_SHAPES.map((s) => `<button type="button" class="pk${s.id === orn.shape ? ' on' : ''}" data-id="${s.id}" aria-pressed="${s.id === orn.shape}"><svg viewBox="-16 -16 32 32" aria-hidden="true">${ornDefs()}${ornShape(s.id, gid)}</svg><span>${esc(s.label)}</span></button>`).join('');
    el.onclick = (e) => { const b = e.target.closest('.pk'); if (b) { orn.shape = b.dataset.id; orn.auto = false; renderOrnPickers(); } };
    chipRow($('#ornColors'), ORN_COLORS, (c) => c.id === orn.color, (id) => { orn.color = id; orn.auto = false; renderOrnPickers(); });
  }
  $('#treeForm').wish.addEventListener('input', () => {
    if (!orn.auto) return;
    const [s, c] = suggest($('#treeForm').wish.value);
    orn.shape = s; orn.color = c;
    renderOrnPickers();
  });
  /* 나무 원뿔(그림 img/tree.jpg, 400×600 기준): 꼭대기 (200, 80), 잎 아래 끝 y≈430 */
  const TREE_TOP = 92, TREE_BOT = 425;
  const clampTree = (x, y) => {
    y = Math.max(TREE_TOP, Math.min(TREE_BOT, y));
    const half = Math.max(6, (y - 80) * 0.46 - 8);
    return [Math.round(Math.max(200 - half, Math.min(200 + half, x))), Math.round(y)];
  };
  const TREE_SLOTS = (() => {
    const slots = [];
    for (let r = 0; r < 11; r++) {
      const y = 118 + r * 29, half = (y - 80) * 0.46, n = Math.max(1, Math.floor((half * 2) / 30));
      for (let k = 0; k < n; k++) slots.push([n === 1 ? 200 : 200 - half + 14 + (k * (half * 2 - 28)) / Math.max(1, n - 1) + (r % 2 ? 7 : -7), y + ((k * 7) % 11) - 5]);
    }
    return slots.map((s, i) => [s, hash('slot' + i) % 1000]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  })();
  /* 2026-12-08 교사 요청: 한 트리가 가득 차면(TREE_CAP개) 다음 트리로 넘어간다. 장식마다 몇 번째 트리인지(t) 기억 */
  const TREE_CAP = 24;
  let treePage = 0;
  /* 2026-12-08 교사 요청: 모두가 함께 보는 공유 트리. 목록은 서버(/api/wishes)에, 내 장식(mine)만 옮기고 지울 수 있다 */
  let WL = [], WMAX = 3, wLoaded = 0, wTimer = 0;
  const treeOf = (w) => w.t || 0;
  const nextTree = () => { let t = 0; while (WL.filter((w) => treeOf(w) === t).length >= TREE_CAP) t++; return t; };
  function freeSlot(t = 0) {
    const used = WL.filter((w) => w.x != null && treeOf(w) === t);
    for (const s of TREE_SLOTS) if (!used.some((w) => Math.hypot(w.x - s[0], w.y - s[1]) < 18)) return clampTree(s[0], s[1]);
    return clampTree(120 + Math.random() * 160, 200 + Math.random() * 200);
  }
  async function loadWishes(force) {
    if (!force && Date.now() - wLoaded < 8000) return;
    try {
      const r = await api('api/wishes?sid=' + encodeURIComponent(S.sid || ''));
      if (r && r.list) { WL = r.list; WMAX = r.max || 3; wLoaded = Date.now(); }
    } catch (e) { /* 인터넷이 끊기면 가진 목록으로 */ }
  }
  /* 트리를 보고 있는 동안 30초마다 친구들 장식을 새로 받아 온다 */
  function treeLive(on) {
    clearInterval(wTimer);
    if (on) wTimer = setInterval(async () => { if ((location.hash || '').slice(1) !== 'tree') return treeLive(false); if (drag) return; await loadWishes(true); drawTree(false); }, 30000);
  }
  async function openTree() {
    drawTree(false);
    await loadWishes(true);
    const mineT = WL.filter((w) => w.mine).map(treeOf);
    if (mineT.length) treePage = Math.max(...mineT);
    drawTree(false);
    treeLive(true);
  }
  let allWishes = [];
  function drawTree(highlightId) {
    allWishes = WL.map((w) => ({ ...w, who: w.mine ? (w.nick ? w.nick + ' (나)' : '나') : w.nick }));
    const pages = Math.max(1, ...WL.map((w) => treeOf(w) + 1));
    treePage = Math.min(treePage, pages - 1);
    const orns = (mine) => allWishes.map((w, i) => (treeOf(w) === treePage && !!w.mine === mine ? ornSVG(w.shape, w.color, w.x, w.y, i, mine) : '')).join('');
    $('#treeSvg').innerHTML = `${ornDefs()}
      <image href="img/tree.jpg?v=1" x="0" y="0" width="400" height="600" preserveAspectRatio="xMidYMid slice"/>
      ${orns(false)}${orns(true)}`;
    const onPage = allWishes.filter((w) => treeOf(w) === treePage).length;
    const myN = WL.filter((w) => w.mine).length;
    $('#treeCount').innerHTML = (pages > 1 ? `<span class="tree-nav"><button type="button" class="btn" id="treePrev" ${treePage ? '' : 'disabled'} aria-label="앞 트리">◀</button><b>트리 ${treePage + 1}/${pages}</b><button type="button" class="btn" id="treeNext" ${treePage < pages - 1 ? '' : 'disabled'} aria-label="다음 트리">▶</button></span>` : '')
      + (allWishes.length ? `모두가 함께 꾸미는 트리예요. 이 트리 장식 ${onPage}/${TREE_CAP}개 · 모두 ${allWishes.length}개 · 내 소원 ${myN}/${WMAX}개. 반짝이는 내 장식은 꾹 눌러 끌면 옮길 수 있어요${onPage >= TREE_CAP ? '. 이 트리가 가득 차서 새 장식은 다음 트리에 달려요' : ''}` : '아직 장식이 없어요. 소원을 적어 첫 장식을 달아 보세요.');
    if ($('#treePrev')) { $('#treePrev').onclick = () => { treePage--; $('#treePop').hidden = true; drawTree(false); }; $('#treeNext').onclick = () => { treePage++; $('#treePop').hidden = true; drawTree(false); }; }
    window.__shownWishes = allWishes;
    if (highlightId) {
      const i = allWishes.findIndex((w) => w.id === highlightId);
      const g = $(`#treeSvg .orn[data-i="${i}"]`);
      if (g) { g.classList.add('pop'); showWish(i); }
    }
  }
  function showWish(i) {
    const w = window.__shownWishes[i];
    if (!w) return;
    const p = $('#treePop');
    p.hidden = false;
    p.innerHTML = `"${esc(w.wish)}" — ${esc(w.who)}${w.mine ? ' <button type="button" class="linkbtn" id="wishDel">내 소원 떼기</button>' : ''}`;
    if ($('#wishDel')) $('#wishDel').onclick = async () => {
      if (!confirm('이 소원 장식을 트리에서 뗄까요?')) return;
      await api('api/wishes', { op: 'del', sid: S.sid, id: w.id });
      p.hidden = true; await loadWishes(true); drawTree(false);
    };
  }
  /* 끌어서 옮기기(내 장식만): 6px 넘게 움직이면 옮기기, 아니면 눌러 소원 보기 */
  let drag = null;
  const svgPt = (e) => { const svg = $('#treeSvg'), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  const saveMove = (w) => api('api/wishes', { op: 'move', sid: S.sid, id: w.id, x: w.x, y: w.y }).catch(() => {});
  $('#treeSvg').addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.orn'); if (!g) return;
    e.preventDefault();
    drag = { g, i: Number(g.dataset.i), mine: g.classList.contains('mine'), sx: e.clientX, sy: e.clientY, moved: false };
    g.setPointerCapture(e.pointerId);
  });
  $('#treeSvg').addEventListener('pointermove', (e) => {
    if (!drag || !drag.mine) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
    drag.moved = true; drag.g.classList.add('dragging');
    const p = svgPt(e), [x, y] = clampTree(p.x, p.y);
    drag.g.setAttribute('transform', `translate(${x} ${y}) scale(1.3)`);
    drag.x = x; drag.y = y;
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag; drag = null; d.g.classList.remove('dragging');
    const w = allWishes[d.i];
    if (d.moved && d.x != null && w) { const o = WL.find((v) => v.id === w.id); if (o) { o.x = d.x; o.y = d.y; saveMove(o); } $('#treePop').hidden = true; } else showWish(d.i);
  };
  $('#treeSvg').addEventListener('pointerup', endDrag);
  $('#treeSvg').addEventListener('pointercancel', endDrag);
  $('#treeSvg').addEventListener('keydown', (e) => {
    const g = e.target.closest('.orn'); if (!g) return;
    const i = Number(g.dataset.i), mv = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showWish(i); }
    else if (mv && g.classList.contains('mine')) {
      e.preventDefault();
      const o = WL.find((v) => v.id === allWishes[i].id); if (!o) return;
      [o.x, o.y] = clampTree(o.x + mv[0], o.y + mv[1]);
      g.setAttribute('transform', `translate(${o.x} ${o.y}) scale(1.3)`);
      clearTimeout(o._mv); o._mv = setTimeout(() => saveMove(o), 500);
    }
  });
  let wishBusy = false;
  $('#treeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (wishBusy) return;
    if (!SID_RE.test(S.sid || '')) { toast('처음 화면에서 학번을 먼저 넣어 주세요'); return; }
    const wish = $('#treeForm').wish.value.trim();
    const flat = wish.replace(/[\s.,!?~]/g, '');
    if (BAD_WORDS.some((b) => flat.includes(b))) { toast('AI 필터: 모두가 볼 수 있는 말로 다시 적어 주세요'); return; }
    wishBusy = true;
    try {
      await loadWishes(true);
      const t = nextTree(), [x, y] = freeSlot(t);
      const r = await api('api/wishes', { sid: S.sid, nick: S.nick || '', wish, shape: orn.shape, color: colorHex(orn.color), x, y });
      if (!r || r.error) { toast(r && r.error ? r.error : '잠시 뒤에 다시 달아 주세요'); return; }
      await loadWishes(true);
      if (r.t > 0 && WL.filter((w) => treeOf(w) === r.t).length === 1) toast(`트리 ${r.t}이(가) 가득 차서 새 트리 ${r.t + 1}에 달았어요`);
      treePage = r.t;
      $('#treeForm').reset();
      orn.auto = true;
      renderOrnPickers();
      drawTree(r.id);
    } finally { wishBusy = false; }
    // 소원트리는 2026-12-08 교사 결정으로 도장(쿠폰) 대상에서 뺌: 너무 간단함
  });

  /* ───────── 선생님 ─────────
     2026-12-08 교사 요청: 활동 기록(누가 언제 무엇을), 교환권 대기 명단(체크하면 '받음'으로 빠짐), 체크한 학생 쿠폰만 인쇄 */
  const EV_NAME = (ev) => {
    if (ev === 'enter') return '처음 입장';
    if (ev === 'survey') return '설문 냄 · 필수';
    if (ev === 'done') return '쿠폰 완성!';
    if (ev === 'wish') return '소원트리에 소원 닮';
    if (ev === 'reject') return '감사 엽서 반려됨';
    if (ev === 'exchange') return '교환권 받음';
    if (ev === 'unexchange') return '교환 되돌림';
    if (ev === 'stamp:thanks:manual') return '도장 · 감사 엽서 (관리자 직접 승인)';
    if (ev === 'stamp:thanks:off') return '감사 엽서 도장 거둠 (관리자)';
    if (ev === 'pin:reset') return 'PIN 초기화 (관리자)';
    if (ev === 'agree') return '개인정보 수집·이용 동의';
    if (ev === 'pin:set') return 'PIN 바꿈 (관리자)';
    if (ev.startsWith('stamp:')) return '도장 · ' + stampName(ev.slice(6));
    return ev;
  };
  const kTime = (t) => { const d = new Date(t + 9 * 3600e3); return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}. ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  const adm = { pw: sessionStorage.getItem('festaAdm') || '', data: null, tab: 'wait', pick: new Set(), q: '' };
  /* 선도학교 설문 결과(2026-12-09): 고르기·5단계는 막대, 쓰는 칸은 최근 답부터. 더 자세한 표·결과 보고는 /card/admin '설문·통계' */
  async function admSvy() {
    try {
      const SVm = await import('./card/survey.js?v=10');
      const j = await fetch('card/api/a/survey', { headers: { 'x-pass': adm.pw } }).then((x) => x.json());
      adm.svy = { items: SVm.ITEMS, scale: SVm.SCALE, rows: (j.rows || []).slice().reverse() };
    } catch (e) { adm.svy = { err: 1 }; }
    if (adm.tab === 'svy') admRender();
  }
  function admSvyBody() {
    const V = adm.svy;
    if (!V) { admSvy(); return '<p class="hint">불러오는 중…</p>'; }
    if (V.err) return '<p class="warn bad">설문 결과를 불러오지 못했어요. [새로 고침]을 눌러 보세요.</p>';
    const R = V.rows, n = R.length;
    if (!n) return '<p class="hint">아직 설문에 답한 사람이 없어요.</p>';
    const bars = (pairs, mx, c) => `<div class="adm-bars">${pairs.map(([o, v]) => `<div><span>${esc(o)}</span><i style="--w:${(v / mx) * 100}%;--c:${c}"></i><b>${v}</b></div>`).join('')}</div>`;
    const parts = V.items.map((it) => {
      const ans = R.map((r) => r.data[it.k]).filter((v) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length));
      if (!ans.length) return '';
      let inner = '';
      if (it.type === 'scale') {
        const c = [0, 0, 0, 0, 0]; ans.forEach((v) => { if (v >= 1 && v <= 5) c[v - 1]++; });
        const m = (c.reduce((a, b, i) => a + b * (i + 1), 0) / (c.reduce((a, b) => a + b, 0) || 1)).toFixed(2);
        inner = bars(V.scale.map((o, i) => [o, c[i]]), Math.max(1, ...c), '#2f5fa8') + `<p class="hint">평균 <b>${m}</b> (5점 만점)</p>`;
      } else if (it.type === 'text') {
        inner = `<ul class="adm-txt">${ans.slice(0, 40).map((v) => `<li>${esc(String(v))}</li>`).join('')}</ul>${ans.length > 40 ? `<p class="hint">최근 40개만 보여요(모두 ${ans.length}개). CSV에 다 들어 있어요.</p>` : ''}`;
      } else {
        const c = {}; ans.forEach((v) => (Array.isArray(v) ? v : [v]).forEach((o) => { c[o] = (c[o] || 0) + 1; }));
        const opts = (it.opts || Object.keys(c)).filter((o) => c[o]).sort((a, b) => c[b] - c[a]);
        inner = bars(opts.map((o) => [o, c[o]]), Math.max(1, ...Object.values(c)), '#c0242a');
      }
      return `<details class="adm-q"${it.type === 'text' ? '' : ' open'}><summary>${esc(it.t)} <span class="hint">(답 ${ans.length}명)</span></summary>${inner}</details>`;
    }).join('');
    return `<p class="hint">설문에 답한 사람 <b>${n}</b>명. 고르기 문항은 많이 고른 순서예요. 학번은 이 화면에도 안 보여요. 자세한 표·결과 보고는 <a href="card/admin" target="_blank" rel="noopener">감사 엽서 관리</a>의 '설문·통계' 탭에 있어요.</p>
      <div class="adm-act"><button type="button" class="btn" id="svyCsv">학생별 전체 답 내려받기(CSV)</button><button type="button" class="btn" id="svySum">문항별 집계표 내려받기(CSV)</button></div><p class="hint">엑셀에서 바로 열려요. 설문 기간이 끝난 뒤에도 이 화면에서 언제든 다시 받을 수 있어요.</p>${parts}`;
  }
  const csvQ = (x) => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"';
  const csvGet = (lines, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' })); a.download = name + '_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click(); };
  /* 학생별 전체 답: 한 줄에 한 학생, 문항마다 한 칸(여러 개 고른 것은 ; 로) */
  function svyCsv() {
    const V = adm.svy; if (!V || !V.rows) return;
    const val = (it, v) => (Array.isArray(v) ? v.join('; ') : it.type === 'scale' && v ? `${v} (${V.scale[v - 1] || ''})` : v);
    const lines = [['학번', '학년', '반', ...V.items.map((i) => i.t), '응답 시각'].map(csvQ).join(',')]
      .concat(V.rows.map((r) => [r.sid, r.sid[0], r.sid[1], ...V.items.map((i) => val(i, r.data[i.k])), new Date(r.at).toLocaleString('ko-KR')].map(csvQ).join(',')));
    csvGet(lines, '선도학교설문_학생별');
  }
  /* 문항별 집계표: 보기마다 응답 수·비율, 5단계는 평균도 */
  function svySum() {
    const V = adm.svy; if (!V || !V.rows) return;
    const R = V.rows, out = [['문항', '종류', '답한 사람', '보기·답', '수', '비율(%)'].map(csvQ).join(',')];
    for (const it of V.items) {
      const ans = R.map((r) => r.data[it.k]).filter((v) => v !== undefined && v !== null && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length));
      if (!ans.length) continue;
      const n = ans.length, row = (o, c) => out.push([it.t, { scale: '5단계', multi: '여러 개 고르기', one: '하나 고르기', text: '쓰기' }[it.type] || it.type, n, o, c, ((c / n) * 100).toFixed(1)].map(csvQ).join(','));
      if (it.type === 'scale') {
        const c = [0, 0, 0, 0, 0]; ans.forEach((v) => { if (v >= 1 && v <= 5) c[v - 1]++; });
        V.scale.forEach((o, i) => row(`${i + 1} ${o}`, c[i]));
        out.push([it.t, '5단계', n, '평균(5점 만점)', (c.reduce((a, b, i) => a + b * (i + 1), 0) / (n || 1)).toFixed(2), ''].map(csvQ).join(','));
      } else if (it.type === 'text') {
        ans.forEach((v) => out.push([it.t, '쓰기', n, String(v), '', ''].map(csvQ).join(',')));
      } else {
        const c = {}; ans.forEach((v) => (Array.isArray(v) ? v : [v]).forEach((o) => { c[o] = (c[o] || 0) + 1; }));
        (it.opts || Object.keys(c)).filter((o) => c[o]).sort((a, b) => c[b] - c[a]).forEach((o) => row(o, c[o]));
      }
    }
    csvGet(out, '선도학교설문_집계');
  }
  const admWho = (sid) => (isTid(sid) ? ((adm.data && adm.data.tnames && adm.data.tnames[sid]) || '') + ' 선생님' : sidText(sid));
  async function admLoad() {
    const out = $('#doneList');
    const res = await fetch('api/done', { headers: { 'x-admin': adm.pw } });
    if (res.status === 401) { sessionStorage.removeItem('festaAdm'); adm.pw = ''; $('#doneForm').hidden = false; out.innerHTML = '<p class="warn bad">비밀번호가 맞지 않아요.</p>'; return; }
    adm.data = await res.json();
    sessionStorage.setItem('festaAdm', adm.pw);
    $('#doneForm').hidden = true;
    admRender();
  }
  async function admWishes() {
    const r = await fetch('api/wishes?all=1', { headers: { 'x-admin': adm.pw } }).then((x) => x.json()).catch(() => ({}));
    adm.wishes = r.list || [];
    if (adm.tab === 'wish') admRender();
  }
  function admRender() {
    const D = adm.data, rows = D.rows || [];
    const wait = rows.filter((r) => !r.exchanged_at), got = rows.filter((r) => r.exchanged_at);
    const tabs = [['wait', `교환 대기 ${wait.length}`], ['got', `받음 ${got.length}`], ['pend', `쿠폰 미완성 ${(D.pending || []).length}`], ['log', '활동 기록'], ['booth', '부스별'], ['svy', '설문 결과'], ['wish', '소원트리'], ['grant', '엽서 직접 승인'], ['pin', 'PIN 관리']];
    const head = `<div class="adm-sum"><span>입장 <b>${D.people}</b>명</span><span>설문 <b>${D.surveys}</b>명</span><span>쿠폰 완성 <b>${rows.length}</b>명</span><span>교환 <b>${got.length}</b>명</span><button type="button" class="linkbtn" id="admRe">새로 고침</button></div>
      <div class="adm-tabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" aria-selected="${adm.tab === k}" class="pk${adm.tab === k ? ' on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>`;
    let body = '';
    if (adm.tab === 'wait' || adm.tab === 'got') {
      const list = (adm.tab === 'wait' ? wait : got).slice().sort((a, b) => a.sid.localeCompare(b.sid));
      const n = list.filter((r) => adm.pick.has(r.sid)).length;
      body = list.length ? `<p class="hint">${adm.tab === 'wait' ? '쿠폰을 완성했지만 아직 교환권을 받지 않은 학생이에요. 체크한 뒤 아래 단추를 눌러요. 교환 완료로 옮기면 이 명단에서 빠져요.' : '교환권을 받은 학생이에요. 잘못 체크했으면 되돌릴 수 있어요.'}</p>
        <table class="adm-table"><tr><th><input type="checkbox" id="admAll" aria-label="모두 고르기"${n && n === list.length ? ' checked' : ''}></th><th>학번</th><th>학년·반·번호</th><th>완성</th><th>선택 체험</th>${adm.tab === 'got' ? '<th>받은 때</th>' : ''}</tr>
        ${list.map((r) => `<tr><td><input type="checkbox" class="admPick" value="${esc(r.sid)}"${adm.pick.has(r.sid) ? ' checked' : ''} aria-label="${esc(r.sid)} 고르기"></td><td>${esc(r.sid)}</td><td>${esc(admWho(r.sid))}</td><td>${kTime(r.first_at)}</td><td>${r.n}</td>${adm.tab === 'got' ? `<td>${kTime(r.exchanged_at)}</td>` : ''}</tr>`).join('')}</table>
        <div class="adm-act"><span>${n}명 고름</span>
          ${adm.tab === 'wait' ? `<button type="button" class="btn" id="admPrint"${n ? '' : ' disabled'}>고른 학생 쿠폰 인쇄</button><button type="button" class="btn gold" id="admGive"${n ? '' : ' disabled'}>고른 학생 교환 완료</button>` : `<button type="button" class="btn" id="admUndo"${n ? '' : ' disabled'}>교환 되돌리기</button>`}
          <button type="button" class="linkbtn" id="admCsv">CSV 내려받기</button></div>` : `<p class="hint">${adm.tab === 'wait' ? '기다리는 학생이 없어요.' : '아직 교환한 학생이 없어요.'}</p>`;
    } else if (adm.tab === 'pend') {
      /* 2026-12-08 교사 요청: 쿠폰 미완성 학생 명단. 기본은 '선택은 다 했는데 필수가 남은 학생'(도장이 많아 다 한 줄 알기 쉬움) */
      const need = D.need || F.need, all = (D.pending || []).slice().sort((x, y) => x.sid.localeCompare(y.sid));
      const onlyMust = all.filter((r) => r.ch >= need);
      const list = adm.pf === 'all' ? all : onlyMust;
      body = `<div class="adm-tabs"><button type="button" class="pk${adm.pf !== 'all' ? ' on' : ''}" data-pf="must">선택은 다 했는데 필수 남음 ${onlyMust.length}</button><button type="button" class="pk${adm.pf === 'all' ? ' on' : ''}" data-pf="all">미완성 모두 ${all.length}</button></div>
        <p class="hint">${adm.pf === 'all' ? '한 번이라도 들어왔지만 아직 쿠폰을 완성하지 못한 학생이에요.' : `선택 체험은 ${need}개 이상 했지만 필수(감사 엽서·설문)가 남아 쿠폰이 안 된 학생이에요. 도장이 많아 다 한 줄 알 수 있어요.`} 반별로 뽑아 담임 선생님께 드릴 수 있어요.</p>
        ${list.length ? `<table class="adm-table"><tr><th>학번</th><th>학년·반·번호</th><th>감사 엽서</th><th>설문</th><th>선택(${need}개면 됨)</th><th>남은 것</th><th>마지막 활동</th></tr>${list.map((r) => `<tr><td>${esc(r.sid)}</td><td>${esc(admWho(r.sid))}</td><td>${r.thanks ? '○' : '<b class="bad">✕</b>'}</td><td>${r.survey ? '○' : '<b class="bad">✕</b>'}</td><td>${r.ch}개</td><td>${esc(pendLeft(r, need))}</td><td>${r.last ? kTime(r.last) : ''}</td></tr>`).join('')}</table>
        <div class="adm-act"><button type="button" class="btn" id="admPendPrint">반별로 인쇄(담임 선생님께)</button><button type="button" class="linkbtn" id="admPendCsv">CSV 내려받기</button></div>` : '<p class="hint">해당하는 학생이 없어요.</p>'}`;
      adm.pendList = list;
    } else if (adm.tab === 'log') {
      const q = adm.q.trim();
      if (/^\d{4}$/.test(q) && !(adm.logBy = adm.logBy || {})[q]) { adm.logBy[q] = 'wait'; fetch('api/done?log=' + q, { headers: { 'x-admin': adm.pw } }).then((x) => x.json()).then((r) => { adm.logBy[q] = r.log || []; if (adm.tab === 'log' && adm.q.trim() === q) { admRender(); const e = $('#admQ'); if (e) { e.focus(); e.setSelectionRange(4, 4); } } }).catch(() => { delete adm.logBy[q]; }); }
      const full = /^\d{4}$/.test(q) && Array.isArray((adm.logBy || {})[q]) ? adm.logBy[q] : null;   // 그 학번 기록 모두(최근 1500건 밖도)
      const log = full || (D.log || []).filter((l) => !q || l.sid.includes(q));
      body = `<label class="adm-q">학번으로 찾기 <input id="admQ" inputmode="numeric" maxlength="4" value="${esc(q)}" placeholder="예) 1307"></label>
        <table class="adm-table"><tr><th>때</th><th>학번</th><th>학년·반·번호</th><th>한 일</th></tr>${log.slice(0, 400).map((l) => `<tr class="ev-${esc(l.ev.split(':')[0])}"><td>${kTime(l.at)}</td><td>${esc(l.sid)}</td><td>${esc(admWho(l.sid))}</td><td>${esc(EV_NAME(l.ev))}</td></tr>`).join('')}</table>
        <p class="hint">최근 ${Math.min(log.length, 400)}건(${q ? '찾은 것' : '모두'} ${log.length}건). 글 내용은 남기지 않고 무엇을 했는지만 남겨요.</p>`;
    } else if (adm.tab === 'pin' && !adm.super) {
      body = `<p class="hint"><b>PIN 관리는 관리자(미래교육부)만 할 수 있어요.</b> 관리자 비밀번호를 넣어 주세요. 학생이 PIN을 잊었으면 ${esc(F.ticketDesk)}로 보내 주세요.</p>
        <div class="adm-act"><input id="supPw" type="password" autocomplete="off" placeholder="관리자 비밀번호" aria-label="관리자 비밀번호"><button type="button" class="btn" id="supGo">확인</button></div>
        ${adm.supMsg ? `<p class="warn bad">${esc(adm.supMsg)}</p>` : ''}`;
    } else if (adm.tab === 'pin') {
      const P = adm.pin || {}, I = P.info;
      body = `<p class="hint">학생은 처음 들어올 때 PIN 4자리를 스스로 정하고, 다음부터 학번과 PIN으로 들어와요(감사 엽서 우체통도 같은 PIN). 잊었거나 다른 사람이 먼저 정했으면 여기서 <b>초기화</b>(학생이 다음에 새로 정함)하거나 <b>새 PIN으로 바꿔</b> 알려 주세요. 초기화하거나 바꾸면 그 학번으로 들어와 있던 휴대폰은 모두 로그아웃돼요. 선생님 참여는 공용 선생님 PIN이라 여기서 다루지 않아요.</p>
        <div class="adm-act"><input id="pinSid" inputmode="numeric" maxlength="4" placeholder="학번 4자리" value="${esc(P.sid || '')}" aria-label="학번 4자리"><button type="button" class="btn" id="pinLook">찾기</button></div>
        ${I ? `<table class="adm-table"><tr><th>학번</th><th>학년·반·번호</th><th>PIN</th><th>틀린 횟수</th><th>마지막 로그인</th></tr><tr><td>${esc(I.sid)}</td><td>${esc(sidText(I.sid))}</td><td>${I.has ? '정함' : '<b class="bad">아직 안 정함</b>'}${I.locked ? ' · <b class="bad">잠김(15분)</b>' : ''}</td><td>${I.fails}</td><td>${I.seen ? kTime(I.seen) : ''}</td></tr></table>
          <div class="adm-act"><button type="button" class="btn" id="pinReset">PIN 초기화(학생이 새로 정함)</button><input id="pinNew" inputmode="numeric" maxlength="4" placeholder="새 PIN 4자리" aria-label="새 PIN 4자리"><button type="button" class="btn" id="pinSet">이 PIN으로 바꾸기</button></div>` : ''}
        ${P.msg ? `<p class="hint"><b>${esc(P.msg)}</b></p>` : ''}`;
    } else if (adm.tab === 'grant') {
      const G = adm.grant || {};
      body = `<p class="hint">오류로 감사 엽서가 가지 않았거나 도장이 안 찍힌 학생·선생님이 <b>저장해 둔 카드 그림</b>을 보여 주면, 확인하고 여기서 도장을 줘요. 학번 4자리나 선생님 이름(같은 이름이면 T 번호)을 넣어요.</p>
        <div class="adm-act"><input id="grSid" autocomplete="off" maxlength="20" placeholder="학번 또는 선생님 이름" value="${esc(G.q || '')}" aria-label="학번 또는 선생님 이름"><button type="button" class="btn" id="grLook">찾기</button></div>
        ${G.r && G.r.sid ? `<table class="adm-table"><tr><th>누구</th><th>감사 엽서 도장</th><th>카드방 기록</th><th>쿠폰</th></tr><tr><td>${esc(G.r.name ? G.r.name + ' 선생님 (' + G.r.sid + ')' : G.r.sid + ' ' + sidText(G.r.sid))}</td><td>${G.r.stamp ? '받음' : '<b class="bad">없음</b>'}</td><td>${G.r.card ? '보낸 카드 있음' : '보낸 카드 없음'}</td><td>${G.r.exchanged ? '교환함' : G.r.done ? '완성' : '미완성'}</td></tr></table>
          <div class="adm-act">${G.r.stamp ? '<button type="button" class="btn" id="grOff">도장 거두기</button>' : '<button type="button" class="btn pri" id="grOn">저장한 카드 확인함 · 도장 주기</button>'}</div>` : ''}
        ${G.msg ? `<p class="hint"><b>${esc(G.msg)}</b></p>` : ''}`;
    } else if (adm.tab === 'svy') {
      body = admSvyBody();
    } else if (adm.tab === 'wish') {
      const W = adm.wishes;
      if (!W) { body = '<p class="hint">불러오는 중…</p>'; admWishes(); }
      else body = '<p class="hint">모두가 함께 보는 소원트리예요(새것부터). 욕설·비방은 달기 전에 걸러지지만, 어색한 소원은 [숨기기]로 트리에서 내려요. 학번은 이 화면에만 보여요.</p>'
        + (W.length ? '<table class="adm-table"><tr><th>때</th><th>학번</th><th>닉네임</th><th>소원</th><th>트리</th><th></th></tr>' + W.map((w) => `<tr${w.hidden ? ' style="opacity:.5"' : ''}><td>${kTime(w.at)}</td><td>${esc(w.sid)}</td><td>${esc(w.nick || '')}</td><td>${esc(w.wish)}</td><td>${(w.t || 0) + 1}</td><td><button type="button" class="linkbtn" data-wh="${w.id}" data-on="${w.hidden ? 0 : 1}">${w.hidden ? '다시 걸기' : '숨기기'}</button></td></tr>`).join('') + '</table>' : '<p class="hint">아직 소원이 없어요.</p>');
    } else {
      const cnt = Object.fromEntries((D.booths || []).map((b) => [b.id, b.n]));
      const all = [...STAMPABLE, SURVEY_X];
      const max = Math.max(1, ...all.map((e) => (e.id === 'survey' ? D.surveys : cnt[e.id] || 0)));
      body = `<div class="adm-bars">${all.map((e) => { const v = e.id === 'survey' ? D.surveys : cnt[e.id] || 0; return `<div><span>${esc(stampName(e.id))}</span><i style="--w:${(v / max) * 100}%;--c:${e.color}"></i><b>${v}</b></div>`; }).join('')}</div><p class="hint">부스마다 도장을 받은 학생 수예요.</p>`;
    }
    $('#doneList').innerHTML = head + body;
    $$('#doneList [data-tab]').forEach((b) => { b.onclick = () => { adm.tab = b.dataset.tab; adm.pick.clear(); admRender(); }; });
    $('#admRe').onclick = () => { adm.wishes = null; adm.logBy = {}; adm.svy = null; admLoad(); };
    if ($('#svyCsv')) $('#svyCsv').onclick = svyCsv;
    if ($('#svySum')) $('#svySum').onclick = svySum;
    $$('#doneList [data-wh]').forEach((b) => { b.onclick = async () => { await fetch('api/wishes', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin': adm.pw }, body: JSON.stringify({ op: 'hide', id: +b.dataset.wh, hidden: b.dataset.on === '1' }) }); toast(b.dataset.on === '1' ? '트리에서 내렸어요' : '다시 걸었어요'); admWishes(); }; });
    $$('.admPick').forEach((c) => { c.onchange = () => { if (c.checked) adm.pick.add(c.value); else adm.pick.delete(c.value); admRender(); }; });
    if ($('#admAll')) $('#admAll').onchange = (e) => { $$('.admPick').forEach((c) => (e.target.checked ? adm.pick.add(c.value) : adm.pick.delete(c.value))); admRender(); };
    if ($('#admQ')) $('#admQ').oninput = (e) => { adm.q = e.target.value; admRender(); const q = $('#admQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); };
    const mark = async (on) => {
      const sids = [...adm.pick];
      if (!sids.length) return;
      if (!confirm(`${sids.length}명을 ${on ? '교환 완료로' : '교환 대기로 되돌려'} 바꿀까요?`)) return;
      await fetch('api/exchange', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin': adm.pw }, body: JSON.stringify({ sids, on }) });
      adm.pick.clear(); toast(on ? '교환 완료로 옮겼어요' : '대기 명단으로 되돌렸어요'); admLoad();
    };
    $$('#doneList [data-pf]').forEach((b) => { b.onclick = () => { adm.pf = b.dataset.pf; admRender(); }; });
    if ($('#admPendPrint')) $('#admPendPrint').onclick = () => printPending(adm.pendList, adm.pf === 'all');
    if ($('#admPendCsv')) $('#admPendCsv').onclick = () => {
      const need = D.need || F.need;
      const csv = '\ufeff학번,학년·반·번호,감사 엽서,설문,선택 체험,남은 것,마지막 활동\n' + adm.pendList.map((r) => [r.sid, admWho(r.sid), r.thanks ? '○' : '✕', r.survey ? '○' : '✕', r.ch + '개', pendLeft(r, need), r.last ? kTime(r.last) : ''].join(',')).join('\n');
      const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); el.download = '쿠폰_미완성_명단.csv'; el.click();
    };
    /* 엽서 직접 승인(2026-12-09) */
    const grCall = async (op) => {
      const q = ($('#grSid') && $('#grSid').value.trim()) || (adm.grant && adm.grant.q) || '';
      if (!q) return;
      if (op === 'off' && !confirm('감사 엽서 도장을 거둘까요?')) return;
      const r = await fetch('api/grant', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin': adm.pw }, body: JSON.stringify({ op, sid: q }) }).then((x) => x.json()).catch(() => ({ error: '인터넷 연결을 확인해 주세요.' }));
      adm.grant = { q, r: r.sid ? r : null, msg: r.error || r.msg || '' };
      if (op !== 'info' && r.sid) await admLoad(); else admRender();   // 활동 기록·명단도 새로
    };
    if ($('#grLook')) { $('#grLook').onclick = () => grCall('info'); $('#grSid').onkeydown = (e) => { if (e.key === 'Enter') grCall('info'); }; }
    if ($('#grOn')) $('#grOn').onclick = () => grCall('on');
    if ($('#grOff')) $('#grOff').onclick = () => grCall('off');
    /* PIN 관리(2026-12-09) */
    const pinCall = async (op, extra) => {
      const sid = ($('#pinSid').value || '').replace(/\D/g, '');
      const r = await fetch('api/pinadmin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin': adm.pw, 'x-super': adm.super || '' }, body: JSON.stringify({ op, sid, ...(extra || {}) }) }).then((x) => x.json()).catch(() => ({ error: '인터넷 연결을 확인해 주세요.' }));
      if (r.superNeed) { adm.super = ''; adm.supMsg = r.error; admRender(); return; }
      adm.pin = { sid, info: r.info || null, msg: r.error || r.msg || '' }; admRender();
    };
    const supGo = async () => {
      const v = $('#supPw').value.trim(); if (!v) return;
      const r = await fetch('api/pinadmin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin': adm.pw, 'x-super': v }, body: JSON.stringify({ op: 'check' }) }).then((x) => x.json()).catch(() => ({ error: '인터넷 연결을 확인해 주세요.' }));
      if (r.ok) { adm.super = v; adm.supMsg = ''; } else adm.supMsg = r.error || '확인하지 못했어요.';
      admRender();
    };
    if ($('#supGo')) { $('#supGo').onclick = supGo; $('#supPw').onkeydown = (e) => { if (e.key === 'Enter') supGo(); }; }
    if ($('#pinLook')) { $('#pinLook').onclick = () => pinCall('info'); $('#pinSid').onkeydown = (e) => { if (e.key === 'Enter') pinCall('info'); }; }
    if ($('#pinReset')) $('#pinReset').onclick = () => { if (confirm(`${$('#pinSid').value}의 PIN을 초기화할까요?\n학생이 다음에 들어올 때 새 PIN을 정해요.`)) pinCall('reset'); };
    if ($('#pinSet')) $('#pinSet').onclick = () => { const p = $('#pinNew').value.trim(); if (!/^\d{4}$/.test(p)) { alert('새 PIN은 숫자 4자리로 넣어 주세요.'); return; } pinCall('set', { pin: p }); };
    if ($('#admGive')) $('#admGive').onclick = () => mark(true);
    if ($('#admUndo')) $('#admUndo').onclick = () => mark(false);
    if ($('#admPrint')) $('#admPrint').onclick = () => printCoupons([...adm.pick].sort());
    if ($('#admCsv')) $('#admCsv').onclick = () => {
      const csv = '﻿학번,학년·반·번호,완성한 때,선택 체험 수,받은 때\n' + rows.map((r) => [r.sid, admWho(r.sid), kTime(r.first_at), r.n, r.exchanged_at ? kTime(r.exchanged_at) : ''].join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = '교환권_명단.csv'; a.click();
    };
  }
  /* 인쇄 쿠폰: A4 한 장에 8장(2×4). 2026-12-10 오른쪽 칸: 발행 번호 + 메뉴 고르기(체크) + 발행 확인 칸 */
  function printCoupons(sids) {
    if (!sids.length) return;
    const noOf = {}; ((adm.data && adm.data.rows) || []).forEach((r) => { noOf[r.sid] = r.no; });
    const items = F.cafeItems || ['츄러스', '타코야끼'];
    const area = $('#printArea');
    area.innerHTML = sids.map((sid) => `<div class="pt">
      <div class="pt-main">
        <p class="pt-top"><span>${esc(F.title)}</span><span>${esc(F.school)}</span></p>
        <p class="pt-title">WINTER CAFE</p>
        <p class="pt-sub">교환권 · 1인 1매</p>
        <p class="pt-who"><b>${esc(sid)}</b> ${esc(admWho(sid))}</p>
        <p class="pt-what">${esc(F.cafeMenu)}<br>${esc(F.cafeWhen || '')}</p>
        <img class="pt-seal" src="img/seal_name.png" alt="미래교육부 한예지">
      </div>
      <div class="pt-stub">
        <p class="pt-no">발행 No.<b>${noOf[sid] ? String(noOf[sid]).padStart(4, '0') : '　　　　'}</b></p>
        <p class="pt-lab">메뉴 하나 체크</p>
        ${items.map((m) => `<p class="pt-item"><i></i>${esc(m)}</p>`).join('')}
        <p class="pt-lab">발행 확인</p>
        <i class="pt-ok"></i>
      </div>
    </div>`).join('');
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    Promise.all([...area.querySelectorAll('img')].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })))).then(() => print());
  }
  window.__festaPrint = printCoupons;   // 시험용
  const pendLeft = (r, need) => [!r.thanks && '감사 엽서', !r.survey && '선도학교 설문', r.ch < need && `선택 체험 ${need - r.ch}개`].filter(Boolean).join(' · ');
  /* 쿠폰 미완성 명단을 반마다 한 쪽씩(담임 선생님께 드림) */
  function printPending(list, all) {
    if (!list || !list.length) return;
    const need = (adm.data && adm.data.need) || F.need, by = {};
    for (const r of list) (by[r.sid.slice(0, 2)] = by[r.sid.slice(0, 2)] || []).push(r);
    const now = kTime(Date.now()), area = $('#printArea');
    const days = String(F.period).split(' · ')[0].replace('체험 ', '');
    area.classList.add('list');
    area.innerHTML = Object.keys(by).sort().map((k) => `<section class="pl">
      <p class="pl-top">${esc(F.title)} · ${esc(F.school)}</p>
      <h2>${k[0]}학년 ${k[1]}반 · 쿠폰 미완성 학생</h2>
      <p class="pl-sub">${now} 기준 · ${all ? '한 번이라도 들어왔지만 아직 쿠폰을 완성하지 못한 학생' : `선택 체험은 ${need}개 이상 했지만 필수가 남은 학생`} ${by[k].length}명</p>
      <table><tr><th>번호</th><th>학번</th><th>감사 엽서</th><th>설문</th><th>선택(${need}개면 됨)</th><th>남은 것</th></tr>${by[k].map((r) => `<tr><td>${Number(r.sid.slice(2))}</td><td>${esc(r.sid)}</td><td>${r.thanks ? '○' : '✕'}</td><td>${r.survey ? '○' : '✕'}</td><td>${r.ch}개</td><td><b>${esc(pendLeft(r, need))}</b></td></tr>`).join('')}</table>
      <p class="pl-note">쿠폰 = <b>필수 2가지(감사 엽서 공방 · 선도학교 설문)</b> + 선택 체험 ${need}개. 선택 체험을 많이 해도 필수를 대신하지 않아요. 체험은 ${esc(days)}, 쿠폰은 ${esc(F.cafeWhen || '')} WINTER CAFE에서 ${esc(F.cafeMenu)}로 바꿔 줍니다.</p>
      <p class="pl-foot">문의 ${esc(F.ticketDesk)}</p>
    </section>`).join('');
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); area.classList.remove('list'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => print(), 50);
  }
  window.__festaPend = printPending;   // 시험용
  function renderTeacher() {
    $('#cafeNote').textContent = `간식은 ${F.cafeLimit}개 준비 기준이에요. 참여 학생이 더 많을 수 있으니, 선착순 기준 등을 미리 정해 두세요.`;
    $('#doneForm').onsubmit = (e) => { e.preventDefault(); adm.pw = $('#donePw').value; $('#doneList').innerHTML = '<p class="hint">불러오는 중…</p>'; admLoad().catch((err) => { console.error(err); $('#doneList').innerHTML = '<p class="warn bad">불러오지 못했어요. 인터넷을 확인해 주세요.</p>'; }); };
    if (adm.pw) admLoad().catch(() => {});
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
      '제목을 먼저 뜯어 보고, 견줄 <b>기사 묶음 두 개</b>(예: 가까이서 겪은 지역 신문 / 멀리서 전한 전국 신문)를 골라요.',
      '보도량과 자주 쓴 말을 견주어, 같은 사건이 어떤 낱말로 전해졌는지 <b>틀(프레임)</b>을 가설로 세워요. 어느 신문이 옳은지·정치 성향을 가리는 활동이 아니에요.',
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
    const src = `lens/${L.file}.html?v=9&sid=${encodeURIComponent(S.sid || '')}`;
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
  /* 활동마다 교육적 의미(data.js EDU): 부스 머리 아래에 한 번만 붙인다 */
  function eduBox(view) {
    const E = (window.EDU || {})[view], sec = $('#v-' + view);
    if (!E || !sec || sec.querySelector('.edu')) return;
    const head = sec.querySelector('.exp-head');
    if (!head) return;
    head.insertAdjacentHTML('afterend', `<details class="edu"><summary>이 활동을 하는 까닭 <small>의도 · AI가 맡는 일 · 해 보면 얻는 것</small></summary>
      <dl><dt>의도</dt><dd>${esc(E.aim)}</dd><dt>AI가 맡는 일</dt><dd>${esc(E.ai)}</dd><dt>해 보면</dt><dd>${esc(E.effect)}</dd></dl></details>`);
  }
  function route() {
    const r = (location.hash || '#home').slice(1);
    const known = ['home', 'passport', 'pitch', 'study', 'thanks', 'tree', 'paper', 'webtoon', 'detect', 'comment', 'frame', 'survey', 'teacher'];
    const view = known.includes(r) ? r : 'home';
    eduBox(view);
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
    if (view === 'tree') { renderOrnPickers(); openTree(); }
    if (view === 'teacher') renderTeacher();
    showGate(view !== 'teacher' && (!SID_RE.test(S.sid || '') || !S.tok));
    if (view !== 'teacher' && !S.tok && !isT() && S.sid && !$('#gateSid').value) $('#gateSid').value = S.sid;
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

/* 2026-12-09: 새로 배포하면 열린 화면도 새 판으로(/api/ver) */
(() => {
  let V0 = null, shown = false;
  const ver = () => fetch('/api/ver', { cache: 'no-store' }).then((r) => r.json()).then((j) => j.v).catch(() => null);
  /* 쓰는 중이면(글자가 든 칸이 보이거나 칸에 커서가 있으면) 절대 저절로 새로 고치지 않음: 새로 고치면 쓰던 글이 사라진다 */
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') || document.activeElement && document.activeElement.tagName === 'IFRAME' || [...document.querySelectorAll('input, textarea')].some((el) => el.offsetParent !== null && !/^(hidden|checkbox|radio|button|submit)$/.test(el.type) && String(el.value || '').trim());
  const safe0 = () => ['', '#', '#home', '#passport'].includes(location.hash) && !document.querySelector('#teacher:not([hidden]) #doneList table');
  const safe = () => safe0() && !typing();
  function bar() {
    if (shown) return; shown = true;
    const d = document.createElement('div');
    d.setAttribute('role', 'status');
    d.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99999;background:#1d2b53;color:#fff;border:2px solid #fff;border-radius:12px;padding:10px 14px;font:600 15px/1.4 Pretendard,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);display:flex;gap:10px;align-items:center;max-width:92vw';
    d.innerHTML = '<span><b>새 판이 나왔어요.</b> 새로 고치면 <b>지금 쓰고 있는 글은 사라져요.</b> 쓰던 카드는 우체통에 넣거나 그림으로 저장한 다음에 누르세요.</span>';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = '새로 고침';
    b.style.cssText = 'background:#ffd23f;color:#1d2b53;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-weight:800;cursor:pointer;white-space:nowrap';
    b.onclick = () => { if (confirm('새로 고치면 지금 쓰고 있는 글이 사라져요.\n카드를 우체통에 넣었거나 저장했나요?\n\n[확인]을 누르면 새로 고칩니다.')) location.reload(); };
    d.appendChild(b); document.body.appendChild(d);
  }
  async function check() {
    const v = await ver(); if (!v || v === 'dev') return;
    if (V0 === null) { V0 = v; return; }
    if (v === V0) return;
    if (safe()) location.reload(); else bar();
  }
  check();
  setInterval(check, 180000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('hashchange', () => { if (shown && safe()) location.reload(); });
})();
