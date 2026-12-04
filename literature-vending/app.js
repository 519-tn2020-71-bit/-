/* 문학자판기 화면 동작 */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  // ───────── 저장소
  const KEY = { settings: 'lvm.settings', custom: 'lvm.custom', off: 'lvm.disabled', stats: 'lvm.stats', recent: 'lvm.recent' };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const DEFAULTS = {
    school: '우리 학교',
    tagline: '버튼을 누르면 오늘의 문장이 나옵니다',
    footer: '오늘 당신에게 도착한 문장입니다.',
    paper: 80, large: false, cooldown: 8, dailyMax: 0,
    pin: '1234', printMode: 'screen', cut: true
  };
  let settings = { ...DEFAULTS, ...load(KEY.settings, {}) };
  let custom = load(KEY.custom, []);
  let disabled = new Set(load(KEY.off, []));
  let stats = load(KEY.stats, { total: 0, byWork: {}, byDay: {} });

  const allWorks = () => [...window.DEFAULT_WORKS, ...custom];
  const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD

  // ───────── 작품 고르기 (최근에 나온 작품은 피함)
  let length = 'short';
  const fits = (w, cat, len) => !disabled.has(w.id) && (cat === 'any' || w.cat === cat) && Receipt.lenOf(w) === len;

  function pick(cat) {
    const pool = allWorks().filter((w) => fits(w, cat, length));
    if (!pool.length) return null;
    const recent = load(KEY.recent, []);
    const avoid = new Set(recent.slice(-Math.min(15, pool.length - 1)));
    const fresh = pool.filter((w) => !avoid.has(w.id));
    const list = fresh.length ? fresh : pool;
    const w = list[Math.floor(Math.random() * list.length)];
    save(KEY.recent, [...recent, w.id].slice(-30));
    return w;
  }

  function record(w) {
    const d = today();
    stats.total += 1;
    stats.byWork[w.id] = (stats.byWork[w.id] || 0) + 1;
    stats.byDay[d] = (stats.byDay[d] || 0) + 1;
    save(KEY.stats, stats);
  }

  // ───────── 화면 반영
  function applySettings() {
    $('#schoolName').textContent = settings.school;
    $('#tagline').textContent = settings.tagline;
    const key = length === 'long' ? 'subLong' : 'subShort';
    for (const b of $$('.pick')) {
      b.disabled = !allWorks().some((w) => fits(w, b.dataset.cat, length));
      const sub = b.querySelector('.b-sub');
      if (sub.dataset[key]) sub.textContent = sub.dataset[key];
    }
    for (const l of $$('.len')) {
      const on = l.dataset.len === length;
      l.classList.toggle('on', on);
      l.setAttribute('aria-checked', String(on));
    }
  }

  // 길이 고르기: 1분 동안 아무도 누르지 않으면 '짧은 글'로 돌아갑니다.
  let lenTimer;
  for (const l of $$('.len')) {
    l.addEventListener('click', () => {
      length = l.dataset.len;
      applySettings();
      clearTimeout(lenTimer);
      lenTimer = setTimeout(() => { length = 'short'; applySettings(); }, 60000);
    });
  }

  let statusTimer;
  function setStatus(msg, ms = 4000) {
    $('#status').textContent = msg;
    clearTimeout(statusTimer);
    if (ms) statusTimer = setTimeout(() => { $('#status').textContent = ''; }, ms);
  }

  function receiptFor(w, serial) {
    return Receipt.render(w, {
      dots: settings.paper === 58 ? 384 : 576,
      large: settings.large,
      school: settings.school,
      footer: settings.footer,
      serial: serial ?? stats.total + 1,
      date: new Date()
    });
  }

  // ───────── 출력
  let busy = false;
  let lastAt = 0;
  let closeTimer;

  async function vend(cat) {
    if (busy) return;
    const wait = Math.ceil((lastAt + settings.cooldown * 1000 - Date.now()) / 1000);
    if (wait > 0) { setStatus(`잠시만요! ${wait}초 뒤에 다시 눌러 주세요.`); return; }
    if (settings.dailyMax > 0 && (stats.byDay[today()] || 0) >= settings.dailyMax) {
      setStatus('오늘 준비한 문장이 모두 나갔어요. 내일 또 만나요!'); return;
    }
    const w = pick(cat);
    if (!w) { setStatus('이 칸은 지금 비어 있어요.'); return; }

    busy = true;
    document.body.classList.add('busy');
    await Receipt.ensureFonts(w, settings.school + settings.footer);
    const canvas = receiptFor(w);
    showOverlay(canvas, '한 편을 고르는 중…');

    let ok = true;
    try {
      await Printer.print(canvas, settings);
    } catch (e) {
      ok = false;
      console.error(e);
    }
    record(w);
    lastAt = Date.now();
    busy = false;
    document.body.classList.remove('busy');

    if (settings.printMode === 'screen') {
      $('#overlayMsg').textContent = `「${w.title}」 · ${w.author}`;
    } else if (ok) {
      $('#overlayMsg').textContent = `「${w.title}」이(가) 나왔어요. 종이를 가져가세요!`;
    } else {
      $('#overlayMsg').textContent = '프린터에 문제가 있어 화면으로 보여 드려요. 선생님께 알려 주세요.';
    }
    // 화면 보기·오류일 때는 읽을 시간을 넉넉히
    const keep = (settings.printMode === 'screen' || !ok) ? 90000 : 12000;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(hideOverlay, keep);
  }

  function showOverlay(canvas, msg) {
    const img = $('#paper');
    img.src = canvas.toDataURL('image/png');
    $('#overlayMsg').textContent = msg;
    const wrap = $('#paperWrap');
    wrap.scrollTop = 0;
    wrap.classList.remove('feed');
    void wrap.offsetWidth; // 애니메이션 다시 시작
    wrap.classList.add('feed');
    $('#overlay').hidden = false;
  }
  function hideOverlay() { $('#overlay').hidden = true; clearTimeout(closeTimer); }

  // ───────── 관리자
  let taps = [];
  $('#title').addEventListener('click', () => {
    const now = Date.now();
    taps = taps.filter((t) => now - t < 2500).concat(now);
    if (taps.length >= 5) { taps = []; openPin(); }
  });

  function openPin() {
    $('#pinInput').value = '';
    $('#pinErr').textContent = '';
    $('#pinDialog').showModal();
    $('#pinInput').focus();
  }
  $('#pinCancel').addEventListener('click', () => $('#pinDialog').close());
  $('#pinForm').addEventListener('submit', (e) => {
    if ($('#pinInput').value === String(settings.pin)) { $('#pinDialog').close(); openAdmin(); }
    else { e.preventDefault(); $('#pinErr').textContent = '비밀번호가 맞지 않습니다.'; }
  });

  function openAdmin() {
    $('#sSchool').value = settings.school;
    $('#sTagline').value = settings.tagline;
    $('#sFooter').value = settings.footer;
    $('#sPaper').value = String(settings.paper);
    $('#sLarge').value = settings.large ? '1' : '0';
    $('#sCooldown').value = settings.cooldown;
    $('#sDailyMax').value = settings.dailyMax;
    $('#sPin').value = settings.pin;
    $('#sCut').checked = settings.cut !== false;
    for (const r of $$('input[name=pm]')) r.checked = r.value === settings.printMode;
    renderPrinterStatus();
    renderWorkList();
    renderStats();
    $('#admin').showModal();
  }

  function readForm() {
    settings.school = $('#sSchool').value.trim() || DEFAULTS.school;
    settings.tagline = $('#sTagline').value.trim();
    settings.footer = $('#sFooter').value.trim();
    settings.paper = Number($('#sPaper').value);
    settings.large = $('#sLarge').value === '1';
    settings.cooldown = Math.max(0, Number($('#sCooldown').value) || 0);
    settings.dailyMax = Math.max(0, Number($('#sDailyMax').value) || 0);
    settings.pin = $('#sPin').value.trim() || DEFAULTS.pin;
    settings.cut = $('#sCut').checked;
    const pm = $$('input[name=pm]').find((r) => r.checked);
    if (pm) settings.printMode = pm.value;
    save(KEY.settings, settings);
  }

  $('#adminClose').addEventListener('click', () => { readForm(); applySettings(); $('#admin').close(); });
  $('#admin').addEventListener('cancel', () => { readForm(); applySettings(); });

  for (const t of $$('.tabs button')) {
    t.addEventListener('click', () => {
      $$('.tabs button').forEach((b) => b.classList.toggle('on', b === t));
      $$('.tab').forEach((s) => s.classList.toggle('on', s.id === t.dataset.tab));
    });
  }

  // 미리 보기
  async function preview(w) {
    readForm();
    await Receipt.ensureFonts(w, settings.school + settings.footer);
    const c = receiptFor(w, 0);
    const win = document.createElement('dialog');
    win.className = 'preview';
    win.innerHTML = '<div class="pv-scroll"></div><form method="dialog"><button class="primary">닫기</button></form>';
    const img = new Image(); img.src = c.toDataURL('image/png');
    win.querySelector('.pv-scroll').appendChild(img);
    document.body.appendChild(win);
    win.addEventListener('close', () => win.remove());
    win.showModal();
  }
  $('#btnPreview').addEventListener('click', () => preview(pickPreview()));
  function pickPreview() {
    const list = allWorks().filter((w) => !disabled.has(w.id));
    return list[Math.floor(Math.random() * list.length)] || window.DEFAULT_WORKS[0];
  }

  $('#btnFullscreen').addEventListener('click', () => {
    const el = document.documentElement;
    (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el);
  });

  // 프린터
  function renderPrinterStatus() {
    const mode = $$('input[name=pm]').find((r) => r.checked)?.value || settings.printMode;
    const st = Printer.status(mode);
    $('#pStatus').textContent = st.text;
    $('#pStatus').className = `pstatus ${st.ok ? 'ok' : 'bad'}`;
    $('#btnConnect').hidden = !['usb', 'bluetooth', 'serial'].includes(mode);
  }
  for (const r of $$('input[name=pm]')) r.addEventListener('change', renderPrinterStatus);

  $('#btnConnect').addEventListener('click', async () => {
    const mode = $$('input[name=pm]').find((r) => r.checked)?.value;
    const t = Printer.direct[mode];
    if (!t) return;
    if (!t.supported()) { alert('이 브라우저에서는 이 방식을 쓸 수 없습니다.\n안드로이드 태블릿은 크롬, PC는 크롬이나 엣지를 사용해 주세요.'); return; }
    try { await t.request(); } catch (e) { if (e.name !== 'NotFoundError') alert(`연결하지 못했습니다.\n${e.message}`); }
    renderPrinterStatus();
  });

  $('#btnTest').addEventListener('click', async () => {
    readForm();
    const sample = { cat: 'poem', len: 'short', title: '시험 인쇄', author: settings.school, text: '가나다라마바사\n문학자판기 시험 인쇄입니다.\n글자가 또렷하게 나오면 준비 완료!', about: '용지 폭과 글자 크기를 확인하세요.', think: '모든 글자가 잘리지 않고 보이나요?' };
    await Receipt.ensureFonts(sample, settings.school + settings.footer);
    try { await Printer.print(receiptFor(sample, 0), settings); if (settings.printMode === 'screen') preview(sample); }
    catch (e) { alert(`인쇄하지 못했습니다.\n${e.message}`); }
    renderPrinterStatus();
  });

  // 작품 목록
  const CAT = Receipt.CAT_LABEL;
  function renderWorkList() {
    const ul = $('#workList');
    ul.innerHTML = '';
    for (const cat of ['poem', 'prose', 'sijo']) {
      const head = document.createElement('li');
      head.className = 'cat-head';
      head.textContent = CAT[cat];
      ul.appendChild(head);
      for (const w of allWorks().filter((x) => x.cat === cat)) {
        const li = document.createElement('li');
        const isCustom = w.id.startsWith('custom-');
        li.innerHTML = `<label class="check"><input type="checkbox"> <b></b> <span class="by"></span></label>
          <span class="cnt"></span>
          <button class="small pv">보기</button>${isCustom ? '<button class="small danger del">삭제</button>' : ''}`;
        li.querySelector('b').textContent = w.title;
        li.querySelector('.by').textContent = w.author + (w.scene ? ` · ${w.scene}` : '') + (isCustom ? ' · 추가' : '');
        const tag = document.createElement('span');
        const L = Receipt.lenOf(w);
        tag.className = `tag ${L}`;
        tag.textContent = Receipt.LEN_LABEL[L];
        li.querySelector('label').after(tag);
        li.querySelector('.cnt').textContent = stats.byWork[w.id] ? `${stats.byWork[w.id]}회` : '';
        const cb = li.querySelector('input');
        cb.checked = !disabled.has(w.id);
        cb.addEventListener('change', () => {
          if (cb.checked) disabled.delete(w.id); else disabled.add(w.id);
          save(KEY.off, [...disabled]);
          applySettings();
        });
        li.querySelector('.pv').addEventListener('click', () => preview(w));
        li.querySelector('.del')?.addEventListener('click', () => {
          if (!confirm(`「${w.title}」을(를) 삭제할까요?`)) return;
          custom = custom.filter((x) => x.id !== w.id);
          save(KEY.custom, custom);
          renderWorkList(); applySettings();
        });
        ul.appendChild(li);
      }
    }
  }
  $('#btnAllOn').addEventListener('click', () => { disabled.clear(); save(KEY.off, []); renderWorkList(); applySettings(); });

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('#btnExport').addEventListener('click', () => {
    readForm();
    const { pin, ...pub } = settings;
    download(`문학자판기-백업-${today()}.json`, JSON.stringify({ version: 1, settings: pub, custom, disabled: [...disabled] }, null, 2), 'application/json');
  });
  $('#fileImport').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (Array.isArray(data.custom)) {
        const ids = new Set(custom.map((w) => w.id));
        custom = custom.concat(data.custom.filter((w) => w && w.id && w.title && w.text && !ids.has(w.id)));
        save(KEY.custom, custom);
      }
      if (Array.isArray(data.disabled)) { disabled = new Set(data.disabled); save(KEY.off, data.disabled); }
      if (data.settings && typeof data.settings === 'object') {
        settings = { ...settings, ...data.settings, pin: settings.pin };
        save(KEY.settings, settings);
      }
      openAdmin(); applySettings();
      alert('가져오기를 마쳤습니다.');
    } catch (err) { alert('파일을 읽지 못했습니다.'); }
    e.target.value = '';
  });

  // 작품 추가
  function formWork() {
    const fd = new FormData($('#addForm'));
    const w = { id: `custom-${Date.now()}` };
    for (const [k, v] of fd.entries()) { const t = String(v).trim(); if (t) w[k] = t; }
    return w;
  }
  $('#btnAddPreview').addEventListener('click', () => {
    const w = formWork();
    if (!w.title || !w.text) { alert('제목과 본문을 넣어 주세요.'); return; }
    preview(w);
  });
  $('#addForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const w = formWork();
    custom.push(w);
    save(KEY.custom, custom);
    $('#addForm').reset();
    applySettings();
    alert(`「${w.title}」을(를) 추가했습니다.`);
  });

  // 통계
  function renderStats() {
    const days = Object.entries(stats.byDay).sort((a, b) => b[0].localeCompare(a[0]));
    const byId = Object.fromEntries(allWorks().map((w) => [w.id, w]));
    const top = Object.entries(stats.byWork).filter(([id]) => byId[id]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const box = $('#statsBox');
    box.innerHTML = '';
    const add = (tag, text) => { const el = document.createElement(tag); el.textContent = text; box.appendChild(el); return el; };
    add('p', `오늘 ${stats.byDay[today()] || 0}장 · 누적 ${stats.total}장 · 운영 ${days.length}일`).className = 'big';
    add('h3', '많이 나온 작품');
    const ol = document.createElement('ol');
    for (const [id, n] of top) { const li = document.createElement('li'); li.textContent = `「${byId[id].title}」 ${byId[id].author} — ${n}회`; ol.appendChild(li); }
    if (!top.length) add('p', '아직 기록이 없습니다.'); else box.appendChild(ol);
    add('h3', '최근 일주일');
    for (const [d, n] of days.slice(0, 7)) add('p', `${d} : ${n}장`);
  }
  $('#btnStatsCsv').addEventListener('click', () => {
    const rows = [['날짜', '출력 매수'], ...Object.entries(stats.byDay).sort()];
    const byId = Object.fromEntries(allWorks().map((w) => [w.id, w]));
    rows.push([], ['작품', '지은이', '출력 횟수']);
    for (const [id, n] of Object.entries(stats.byWork)) if (byId[id]) rows.push([byId[id].title, byId[id].author, n]);
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    download(`문학자판기-통계-${today()}.csv`, csv, 'text/csv');
  });
  $('#btnStatsReset').addEventListener('click', () => {
    if (!confirm('출력 기록을 모두 지울까요? 되돌릴 수 없습니다.')) return;
    stats = { total: 0, byWork: {}, byDay: {} };
    save(KEY.stats, stats);
    renderStats();
  });

  // ───────── 시작
  for (const b of $$('.pick')) b.addEventListener('click', () => vend(b.dataset.cat));
  $('#closeOverlay').addEventListener('click', hideOverlay);
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // 화면 꺼짐 방지
  let lock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { /* 무시 */ }
  }
  document.addEventListener('pointerdown', keepAwake);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

  // 이전에 허용한 USB/시리얼 프린터 자동 연결
  async function autoConnect() {
    const t = Printer.direct[settings.printMode];
    if (t && t.supported() && !t.connected()) { try { await t.auto(); } catch (e) { /* 무시 */ } }
  }
  if ('usb' in navigator) {
    navigator.usb.addEventListener('connect', autoConnect);
    navigator.usb.addEventListener('disconnect', () => { Printer.direct.usb.dev = null; setStatus('프린터 연결이 끊어졌어요.', 0); });
    navigator.usb.addEventListener('connect', () => setStatus('프린터가 연결되었어요.'));
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  applySettings();
  autoConnect();
  // 오프라인 대비: 시작할 때 모든 작품의 글자를 미리 불러 둡니다.
  Receipt.ensureFonts(null, allWorks().map((w) => [w.title, w.author, w.text, w.about, w.think, w.gloss, w.intro, w.source, w.scene, w.note].join('')).join('') + settings.school + settings.footer);
})();
