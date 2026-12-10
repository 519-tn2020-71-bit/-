// AI 윈터 페스타 Worker: 축제 화면은 정적 파일, /card/ 아래는 감사 엽서 공방(카드방 코드, 데이터는 이 Worker의 D1),
// /api/suggest 는 웹앱 설계 부스의 'AI 기능 추천'(키는 카드방과 같은 OPENROUTER_KEY, 없으면 화면이 정해 둔 추천을 씀).
import card, { screenText, festaLogin, festaAuth, festaWho, festaAgree, festaTeacherToken, festaPinAdmin } from './card.js';
/* 2026-12-09 학번+PIN: 요청의 토큰(x-t)이 그 학번의 것인가 */
const authOk = (db, sid, req, b) => festaAuth(db, sid, req.headers.get('x-t') || (b && b.tok) || '');
const RELOGIN = () => J({ error: '로그인이 풀렸어요. 학번과 PIN으로 다시 들어와 주세요.', relogin: true }, 401);
/* 2026-12-10: 토큰이 없거나 틀리면 다시 로그인, 학생이 개인정보 동의를 안 했으면 동의 팝업(기록은 받지 않음) */
const NEEDAGREE = () => J({ error: '개인정보 수집·이용에 동의해야 참여 기록을 남길 수 있어요.', needAgree: true }, 403);
const authGate = async (db, sid, req, b) => { const w = await festaWho(db, sid, req.headers.get('x-t') || (b && b.tok) || ''); return !w ? RELOGIN() : !w.ok ? NEEDAGREE() : null; };
import { ITEMS, missing, shown } from '../card/survey.js';

// 카드방 코드는 자기가 사이트 맨 위(/)에 있다고 알고 있다. /card를 떼어 넘기고, 화면 파일은 /card/ 아래에서 찾게 한다.
const cardEnv = (env) => ({
  ...env,
  ASSETS: {
    fetch(r) {
      const u = new URL(r.url);
      u.pathname = '/card' + u.pathname.replace(/\.html$/, '');
      return env.ASSETS.fetch(new Request(u, r));
    },
  },
});

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const SUGGEST_MODEL = 'google/gemini-3.7-flash';
const SUGGEST_LIMIT = { per: 4, all: 1500 };   // 학번마다 하루 4번, 학교 전체 하루 1500번
const SUGGEST_SYSTEM = `너는 고등학생이 학교의 불편을 해결하는 웹앱을 설계할 때 곁에서 돕는 선배 개발자다.
학생의 설계서를 읽고, 이 앱을 학교에서 정말 쓰고 싶게 만들 기능을 4개 추천한다.
- 학생이 이미 정한 기능을 되풀이하지 않는다. 그 앱에 딱 맞는 구체적인 것(예: 수행평가 마감 앱이면 '달력으로 한눈에 보기', '마감 하루 전 알림')을 고른다.
- HTML 파일 하나(서버 없음, localStorage)로 첫 판을 만들 수 있는 것만. 브라우저 알림(Notification), 달력 그리기, .ics 파일로 휴대폰 달력에 넣기, 그래프, 검색·정렬, 공유 링크 복사 같은 것은 된다.
- 여러 사람의 기록을 실시간으로 모으기, 앱을 닫아도 오는 푸시 알림처럼 서버가 있어야 하는 것은 추천하지 않는다. 알림을 추천하면 '앱을 열어 두었을 때' 또는 '휴대폰 달력에 넣어 달력 앱이 알려 주게'처럼 되는 방법으로 쓴다.
- 개인정보를 더 모으는 기능은 추천하지 않는다.
- 고등학생에게 말하듯 쉬운 말로. 영어 낱말을 쓰지 않는다.
또, 학생이 AI에게 보낼 지시문을 더 구체적으로 쓰도록 '추가 질문' 3개를 만든다.
- 설계서에 아직 정하지 않은 것 중, 정하면 만들어지는 앱이 확 달라지는 것을 묻는다(예: 몇 분마다 바뀌는지, 누가 값을 넣는지, 무엇을 기준으로 줄 세우는지, 다 끝나면 어떻게 표시하는지).
- 질문마다 고를 수 있는 짧은 답 3개(각 15자 안쪽)를 준다. 학생이 바로 고를 수 있게 서로 뚜렷이 다르게.
- 설계서에 이미 답이 있는 것, 개인정보를 더 모으는 것은 묻지 않는다.
출력은 JSON 하나만: {"items":[{"t":"기능 이름(15자 안쪽)","why":"왜 좋은지, 누가 언제 편해지는지(40자 안쪽)","how":"화면에 어떻게 보이고 어떻게 쓰는지(60자 안쪽)"}],"qs":[{"q":"추가 질문(35자 안쪽)","why":"이걸 정하면 무엇이 달라지는지(35자 안쪽)","opts":["답1","답2","답3"]}]}`;

async function suggest(req, env) {
  if (req.method !== 'POST') return J({ error: 'POST만 돼요.' }, 405);
  let b = {};
  try { b = await req.json(); } catch (e) {}
  const sid = String(b.sid || '');
  if (!/^([1-3][0-9]{3}|T\d{3})$/.test(sid)) return J({ error: '학번을 먼저 넣어 주세요.' }, 400);
  { const g = await authGate(env.DB, sid, req, b); if (g) return g; }
  if (!env.OPENROUTER_KEY) return J({ items: null, ai: false });   // 화면이 정해 둔 추천을 쓴다
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const db = env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS suggest_use (day TEXT, sid TEXT, n INTEGER DEFAULT 0, PRIMARY KEY (day, sid))').run();
  const me = await db.prepare('SELECT n FROM suggest_use WHERE day=? AND sid=?').bind(day, sid).first();
  const all = await db.prepare('SELECT COALESCE(SUM(n),0) AS n FROM suggest_use WHERE day=?').bind(day).first();
  if ((me?.n || 0) >= SUGGEST_LIMIT.per || (all?.n || 0) >= SUGGEST_LIMIT.all) return J({ items: null, ai: false, limit: true });
  await db.prepare('INSERT INTO suggest_use (day, sid, n) VALUES (?,?,1) ON CONFLICT(day, sid) DO UPDATE SET n=n+1').bind(day, sid).run();
  const d = b.design || {};
  const cut = (v, n) => (Array.isArray(v) ? v.join(', ') : String(v || '')).replace(/[\r\n]+/g, ' ').slice(0, n);
  const user = `[설계서]
앱 이름: ${cut(d.name, 30)}
해결할 문제: ${cut(d.goal, 300)}
쓰는 사람: ${cut(d.users, 60)} / 쓰는 장면: ${cut(d.scene, 80)}
이미 정한 기능: ${cut(d.core, 200)}
첫 화면 한가운데: ${cut(d.first, 80)}
꼭 들어갈 모양: ${cut(d.look, 120)}
남길 기록: ${cut(d.data, 80)}`;
  try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${String(env.OPENROUTER_KEY).trim()}`, 'content-type': 'application/json', 'x-title': 'AI Winter Festa' },
      body: JSON.stringify({ model: env.TEXT_MODEL || SUGGEST_MODEL, temperature: 0.6, max_tokens: 1400, messages: [{ role: 'system', content: SUGGEST_SYSTEM }, { role: 'user', content: user }] }),
    });
    if (!r.ok) throw new Error('openrouter ' + r.status);
    const t = (await r.json()).choices?.[0]?.message?.content || '';
    const m = t.match(/\{[\s\S]*\}/), j = JSON.parse(m ? m[0] : t);
    const clean = (s, n) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);
    const items = (Array.isArray(j.items) ? j.items : []).map((x) => ({ t: clean(x.t, 24), why: clean(x.why, 80), how: clean(x.how, 120) })).filter((x) => x.t && x.how).slice(0, 4);
    if (!items.length) throw new Error('empty');
    const qs = (Array.isArray(j.qs) ? j.qs : []).map((x) => ({ q: clean(x.q, 60), why: clean(x.why, 60), opts: (Array.isArray(x.opts) ? x.opts : []).map((o) => clean(o, 24)).filter(Boolean).slice(0, 3) })).filter((x) => x.q && x.opts.length >= 2).slice(0, 3);
    return J({ items, qs, ai: true });
  } catch (e) {
    console.error('suggest', String(e));
    return J({ items: null, ai: false });
  }
}

/* ── 학번별 도장(2026-12-08 교사 요청: 친구 휴대폰으로 해도 이어지게) ──
   쿠폰 규칙(같은 날): 필수 = 감사 엽서(실제로 우체통에 넣은 카드가 있어야) + 선도학교 설문, 선택 = 체험 NEED개 이상.
   다 되면 서버가 스스로 교환권 명단(festa_done)에 올린다. */
const SID_RE = /^([1-3][1-9](0[1-9]|[1-4][0-9])|T\d{3})$/;   // 2026-12-09 선생님은 T+명단 번호
const isTid = (sid) => /^T\d{3}$/.test(sid);
const CHOICE = ['pitch', 'study', 'paper', 'webtoon', 'detect', 'comment', 'frame'];
const STAMP_OK = ['thanks', ...CHOICE];
const NEED = 2;   // 2026-12-08 교사 결정: 선택 체험 3개 → 2개(config.js need와 같게)
async function prep(db) {
  for (const q of [
    'CREATE TABLE IF NOT EXISTS festa_done (sid TEXT PRIMARY KEY, first_at INTEGER, last_at INTEGER, n INTEGER, ids TEXT)',
    'CREATE TABLE IF NOT EXISTS festa_stamps (sid TEXT, id TEXT, at INTEGER, PRIMARY KEY (sid, id))',
    'CREATE TABLE IF NOT EXISTS survey (sid TEXT PRIMARY KEY, data TEXT, rounds INTEGER, added INTEGER, draws INTEGER, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS festa_log (sid TEXT, ev TEXT, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS festa_kv (k TEXT PRIMARY KEY, v TEXT)'
  ]) await db.prepare(q).run();
  /* 2026-12-08 관리 화면: 교환권을 받았는지(exchanged_at) */
  try { await db.prepare('ALTER TABLE cards ADD COLUMN rejected_at INTEGER').run(); } catch (e) { /* 이미 있거나 카드방 표가 아직 없음 */ }
  try { await db.prepare('ALTER TABLE festa_done ADD COLUMN exchanged_at INTEGER').run(); } catch (e) { /* 이미 있음 */ }
}
/* 활동 기록: 누가 언제 무엇을(입장·도장·설문·쿠폰 완성·교환). 글 내용은 남기지 않는다 */
const logEv = (db, sid, ev) => db.prepare('INSERT INTO festa_log (sid, ev, at) VALUES (?,?,?)').bind(sid, ev, Date.now()).run().catch(() => {});
async function stateOf(db, sid) {
  const { results } = await db.prepare('SELECT id, at FROM festa_stamps WHERE sid=?').bind(sid).all();
  const stamps = {}; for (const r of results) stamps[r.id] = r.at;
  const sv = await db.prepare('SELECT at FROM survey WHERE sid=?').bind(sid).first();
  return { stamps, surveyed: !!sv };
}
async function checkDone(db, sid) {
  const st = await stateOf(db, sid);
  const ch = CHOICE.filter((x) => st.stamps[x]);
  const T = isTid(sid);   // 선생님: 감사 엽서 + 선택 3, 설문 없음
  const ok = !!st.stamps.thanks && (T || st.surveyed) && ch.length >= (T ? 3 : NEED);
  if (ok) {
    const now = Date.now(), ids = T ? ['thanks', ...ch] : ['thanks', 'survey', ...ch];
    if (!(await db.prepare('SELECT sid FROM festa_done WHERE sid=?').bind(sid).first())) await logEv(db, sid, 'done');
    await db.prepare('INSERT INTO festa_done (sid, first_at, last_at, n, ids) VALUES (?,?,?,?,?) ON CONFLICT(sid) DO UPDATE SET last_at=excluded.last_at, n=excluded.n, ids=excluded.ids')
      .bind(sid, now, now, ch.length, ids.join(',')).run();
  }
  const ex = ok ? await db.prepare('SELECT exchanged_at FROM festa_done WHERE sid=?').bind(sid).first() : null;
  /* 2026-12-08: 감사 엽서가 반려되어 도장을 거둔 학생은 화면에서도 도장을 지우게 알린다 */
  let rejected = null;
  if (!st.stamps.thanks) { try { const r = await db.prepare("SELECT note FROM review WHERE sid=? AND status='reject' ORDER BY decided_at DESC LIMIT 1").bind(sid).first(); if (r && !(await hasCard(db, sid))) rejected = { note: r.note || '' }; } catch (e) { /* 표가 아직 없음 */ } }
  return { ...st, done: ok, exchanged: !!(ex && ex.exchanged_at), rejected };
}
async function hasCard(db, sid) {
  try { return !!(await db.prepare('SELECT c.id FROM cards c LEFT JOIN people pp ON pp.sid=c.sid WHERE c.sid=? AND pp.canceled_at IS NULL AND c.rejected_at IS NULL LIMIT 1').bind(sid).first()); } catch (e) { return false; }
}
async function body(req) { try { return await req.json(); } catch (e) { return {}; } }

async function festaApi(req, env, path) {
  const db = env.DB;
  await prep(db);
  /* 교환권 명단: 선생님은 관리 비밀번호로 본다 */
  if (path === '/api/done' && req.method === 'GET') {
    const pw = String(env.ADMIN_PASSWORD || '').trim();
    if (!pw || req.headers.get('x-admin') !== pw) return J({ error: '비밀번호' }, 401);
    const one = new URL(req.url).searchParams.get('log') || '';
    if (SID_RE.test(one)) return J({ log: (await db.prepare('SELECT sid, ev, at FROM festa_log WHERE sid=? ORDER BY at DESC').bind(one).all()).results });
    const { results } = await db.prepare('SELECT rowid AS no, sid, first_at, n, ids, exchanged_at FROM festa_done ORDER BY first_at').all();
    const log = (await db.prepare('SELECT sid, ev, at FROM festa_log ORDER BY at DESC LIMIT 1500').all()).results;
    const booths = (await db.prepare('SELECT id, COUNT(*) n FROM festa_stamps GROUP BY id').all()).results;
    const people = await db.prepare('SELECT COUNT(DISTINCT sid) n FROM festa_log').first();
    const surveys = await db.prepare('SELECT COUNT(*) n FROM survey').first();
    /* 2026-12-08 교사 요청: 쿠폰 미완성 학생 명단(특히 선택은 다 했는데 필수가 남은 학생) → 담임 선생님께 알림 */
    const pend = (await db.prepare('SELECT s.sid, (SELECT MAX(at) FROM festa_log l WHERE l.sid=s.sid) last FROM (SELECT sid FROM festa_log UNION SELECT sid FROM festa_stamps UNION SELECT sid FROM survey) s WHERE s.sid NOT IN (SELECT sid FROM festa_done)').all()).results;
    const st = {}; for (const r of (await db.prepare('SELECT sid, id FROM festa_stamps').all()).results) (st[r.sid] = st[r.sid] || []).push(r.id);
    const sv = new Set((await db.prepare('SELECT sid FROM survey').all()).results.map((r) => r.sid));
    const pending = pend.filter((r) => /^\d{4}$/.test(r.sid))   /* 담임 선생님께 드리는 명단이라 선생님 참여(T…)는 뺌 */.map((r) => { const ids = st[r.sid] || []; return { sid: r.sid, thanks: ids.includes('thanks') ? 1 : 0, survey: sv.has(r.sid) ? 1 : 0, ch: ids.filter((x) => CHOICE.includes(x)).length, last: r.last || 0 }; });
    const tnames = {}; try { for (const t of (await db.prepare('SELECT id, name FROM teachers').all()).results) tnames['T' + String(t.id).padStart(3, '0')] = t.name; } catch (e) { /* 명단 표가 아직 없음 */ }
    return J({ rows: results, log, booths, people: people ? people.n : 0, surveys: surveys ? surveys.n : 0, pending, need: NEED, tneed: 3, tnames });
  }
  /* 교환 체크: 받은 학생은 대기 명단에서 빠진다(되돌리기 가능) */
  if (path === '/api/exchange') {
    const pw = String(env.ADMIN_PASSWORD || '').trim();
    if (!pw || req.headers.get('x-admin') !== pw) return J({ error: '비밀번호' }, 401);
    const b = await body(req), on = b.on !== false, now = Date.now();
    const sids = (Array.isArray(b.sids) ? b.sids : []).map(String).filter((s) => SID_RE.test(s)).slice(0, 500);
    for (const s of sids) {
      await db.prepare('UPDATE festa_done SET exchanged_at=? WHERE sid=?').bind(on ? now : null, s).run();
      await logEv(db, s, on ? 'exchange' : 'unexchange');
    }
    return J({ ok: true, n: sids.length });
  }
  /* 선생님 입장(2026-12-09): 이름 + 선생님 PIN(festa_kv 'teacherPin'). 감사 엽서 선생님 명단에서 이름으로 찾는다. 같은 이름이 여럿이면 고르게 */
  if (path === '/api/tlogin' && req.method === 'POST') {
    const b = await body(req);
    const kv = await db.prepare("SELECT v FROM festa_kv WHERE k='teacherPin'").first();
    const want = String((kv && kv.v) || env.TEACHER_PIN || '').trim();
    if (!want) return J({ error: '선생님 입장이 아직 준비되지 않았어요.' }, 503);
    if (String(b.pin || '').trim() !== want) return J({ error: 'PIN이 맞지 않아요.' }, 401);
    const norm = (x) => String(x || '').replace(/\s|선생님|쌤|샘/g, '');
    const nm = norm(b.name);
    if (nm.length < 2) return J({ error: '이름을 써 주세요.' }, 400);
    let list = [];
    try { list = (await db.prepare('SELECT id, name, info FROM teachers WHERE hidden=0 OR hidden IS NULL').all()).results; } catch (e) { list = []; }
    const sidOf = (t) => 'T' + String(t.id).padStart(3, '0');
    let hit = list.filter((t) => norm(t.name) === nm);
    if (b.pick) hit = hit.filter((t) => sidOf(t) === b.pick);
    if (!hit.length) return J({ error: '선생님 명단에서 찾지 못했어요. 이름을 다시 확인하거나 미래교육부에 말씀해 주세요.' }, 404);
    if (hit.length > 1) return J({ choose: hit.map((t) => ({ sid: sidOf(t), name: t.name, info: t.info || '' })) });
    const sid = sidOf(hit[0]);
    if (!(await db.prepare('SELECT sid FROM festa_log WHERE sid=? LIMIT 1').bind(sid).first())) await logEv(db, sid, 'enter');
    return J({ sid, name: hit[0].name, token: await festaTeacherToken(db, sid) });
  }
  /* 학생 로그인(2026-12-09): 처음엔 PIN을 정하고(set), 다음부터는 PIN을 넣는다 */
  if (path === '/api/login' && req.method === 'POST') {
    const lb = await body(req);
    const r = await festaLogin(db, lb);
    if (r.token && r.agreed) { const sid = r.sid; if (!(await db.prepare('SELECT sid FROM festa_log WHERE sid=? LIMIT 1').bind(sid).first())) await logEv(db, sid, 'enter');
      /* 2026-12-10: 처음 등록 화면에서 동의한 것도 활동 기록에 남김 */
      if (lb.set && !(await db.prepare("SELECT sid FROM festa_log WHERE sid=? AND ev='agree' LIMIT 1").bind(sid).first())) await logEv(db, sid, 'agree'); }
    const st = r.status || 200; delete r.status; return J(r, st);
  }
  /* 2026-12-09: 감사 엽서 직접 승인. 오류로 카드가 안 갔을 때 학생이 저장한 그림을 보여 주면 관리 화면에서 도장을 줌(또는 거둠) */
  if (path === '/api/grant' && req.method === 'POST') {
    const pw = String(env.ADMIN_PASSWORD || '').trim();
    if (!pw || req.headers.get('x-admin') !== pw) return J({ error: '비밀번호' }, 401);
    const b = await body(req);
    let sid = String(b.sid || '').trim().toUpperCase(), name = '';
    if (!SID_RE.test(sid)) {
      const nm = String(b.sid || '').replace(/\s|선생님|쌤|샘/g, '');
      let list = []; try { list = (await db.prepare('SELECT id, name, info FROM teachers WHERE hidden=0 OR hidden IS NULL').all()).results; } catch (e) { list = []; }
      const hit = nm.length >= 2 ? list.filter((t) => String(t.name).replace(/\s/g, '') === nm) : [];
      if (hit.length > 1) return J({ error: '같은 이름의 선생님이 여러 분이에요: ' + hit.map((t) => `${t.name}(${t.info || ''}) T${String(t.id).padStart(3, '0')}`).join(', ') + ' — T 번호로 넣어 주세요.' }, 400);
      if (hit.length) { sid = 'T' + String(hit[0].id).padStart(3, '0'); name = hit[0].name; }
    }
    if (!SID_RE.test(sid)) return J({ error: '학번 4자리나 선생님 이름(또는 T 번호)을 확인해 주세요.' }, 400);
    if (!name && isTid(sid)) { try { const t = await db.prepare('SELECT name FROM teachers WHERE id=?').bind(+sid.slice(1)).first(); name = t ? t.name : ''; } catch (e) { /* 없음 */ } }
    let msg = '';
    if (b.op === 'on') {
      await db.prepare("INSERT OR IGNORE INTO festa_stamps (sid, id, at) VALUES (?, 'thanks', ?)").bind(sid, Date.now()).run();
      await logEv(db, sid, 'stamp:thanks:manual');
      msg = '감사 엽서 도장을 주었어요. 학생 화면은 새로 고치면 보여요.';
    } else if (b.op === 'off') {
      await db.prepare("DELETE FROM festa_stamps WHERE sid=? AND id='thanks'").bind(sid).run();
      await db.prepare('DELETE FROM festa_done WHERE sid=? AND exchanged_at IS NULL').bind(sid).run();
      await logEv(db, sid, 'stamp:thanks:off');
      msg = '감사 엽서 도장을 거두었어요.';
    }
    const st = await checkDone(db, sid);
    return J({ sid, name, stamp: !!st.stamps.thanks, card: await hasCard(db, sid), done: !!st.done, exchanged: !!st.exchanged, msg });
  }
  if (path === '/api/pinadmin' && req.method === 'POST') {
    const pw = String(env.ADMIN_PASSWORD || '').trim();
    if (!pw || req.headers.get('x-admin') !== pw) return J({ error: '비밀번호' }, 401);
    /* 2026-12-09: PIN은 관리자만(관리 화면 비밀번호와 따로 된 관리자 비밀번호) */
    const sk = await db.prepare("SELECT v FROM festa_kv WHERE k='superPassword'").first();
    const sp = String((sk && sk.v) || '').trim();
    if (!sp) return J({ error: '관리자 비밀번호가 아직 정해지지 않았어요.', superNeed: true }, 403);
    if (String(req.headers.get('x-super') || '').trim() !== sp) return J({ error: '관리자 비밀번호가 맞지 않아요. PIN 관리는 관리자(미래교육부)만 할 수 있어요.', superNeed: true }, 403);
    const b = await body(req);
    if (b.op === 'check') return J({ ok: true });
    const r = await festaPinAdmin(db, b);
    if (r.msg && (b.op === 'reset' || b.op === 'set')) await logEv(db, String(b.sid || ''), 'pin:' + b.op);
    return J(r);
  }
  /* 2026-12-10 개인정보 수집·이용 동의: 이미 등록한 학생이 팝업에서 동의 */
  if (path === '/api/agree' && req.method === 'POST') {
    const b = await body(req);
    const sid = String(b.sid || '');
    if (!SID_RE.test(sid) || !b.agree) return J({ error: '동의 칸을 눌러 주세요.' }, 400);
    if (!(await festaAgree(db, sid, req.headers.get('x-t') || ''))) return RELOGIN();
    if (!(await db.prepare("SELECT sid FROM festa_log WHERE sid=? AND ev='agree' LIMIT 1").bind(sid).first())) await logEv(db, sid, 'agree');
    if (!(await db.prepare("SELECT sid FROM festa_log WHERE sid=? AND ev='enter' LIMIT 1").bind(sid).first())) await logEv(db, sid, 'enter');
    return J({ ok: true });
  }
  if (path === '/api/me' && req.method === 'GET') {
    const sid = new URL(req.url).searchParams.get('sid') || '';
    if (!SID_RE.test(sid)) return J({ error: '학번' }, 400);
    { const g = await authGate(db, sid, req); if (g) return g; }
    if (!(await db.prepare('SELECT sid FROM festa_log WHERE sid=? LIMIT 1').bind(sid).first())) await logEv(db, sid, 'enter');
    return J(await checkDone(db, sid));
  }
  if (req.method !== 'POST') return J({ error: 'POST만 돼요.' }, 405);
  const b = await body(req);
  const sid = String(b.sid || '');
  if (!SID_RE.test(sid)) return J({ error: '학번' }, 400);
  { const g = await authGate(db, sid, req, b); if (g) return g; }
  if (path === '/api/stamp') {
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : [b.id]).map(String).filter((x) => STAMP_OK.includes(x)))];
    for (const id of ids) {
      if (id === 'thanks' && !(await hasCard(db, sid))) continue;   // 감사 엽서는 실제 카드가 있어야
      const r = await db.prepare('INSERT OR IGNORE INTO festa_stamps (sid, id, at) VALUES (?,?,?)').bind(sid, id, Date.now()).run();
      if (r.meta && r.meta.changes) await logEv(db, sid, 'stamp:' + id);
    }
    return J(await checkDone(db, sid));
  }
  if (path === '/api/survey') {
    const sv = b.data || {}, ans = {};
    for (const it of ITEMS) {
      const v = sv[it.k];
      if (it.type === 'scale') ans[it.k] = Math.round(+v) || 0;
      else if (it.type === 'multi') ans[it.k] = (Array.isArray(v) ? v : []).filter((o) => it.opts.includes(o));
      else if (it.type === 'one') ans[it.k] = it.opts.includes(v) ? v : '';
      else ans[it.k] = String(v || '').replace(/[ -]/g, ' ').slice(0, 400);
    }
    for (const it of ITEMS) if (!shown(it, ans)) ans[it.k] = it.type === 'multi' ? [] : it.type === 'scale' ? 0 : '';
    const miss = missing(ans, false, false);
    if (miss) return J({ error: '아직 답하지 않은 문항이 있어요: ' + miss }, 400);
    await db.prepare('INSERT INTO survey (sid, data, rounds, added, draws, at) VALUES (?,?,0,0,0,?) ON CONFLICT(sid) DO UPDATE SET data=excluded.data, at=excluded.at')
      .bind(sid, JSON.stringify(ans), Date.now()).run();
    await logEv(db, sid, 'survey');
    return J(await checkDone(db, sid));
  }
  if (path === '/api/done') return J(await checkDone(db, sid));
  return J({ error: '없는 주소' }, 404);
}

/* ───── 분석기 부스(댓글 렌즈·프레임 렌즈) ─────
   /api/yt     : 유튜브 댓글 모으기(Data API v3, 비밀값 YT_KEY). 쓴 사람 이름은 받지 않는다. 같은 영상·개수·정렬은 6시간 D1에 담아 둠.
   /api/bareun : 바른 형태소 분석 대신 부르기(비밀값 BAREUN_KEY, 주소는 BAREUN_URL로 바꿀 수 있음). 같은 글은 30일 담아 둠.
   키가 없으면 친절한 오류 → 화면은 '가상 예시'·간이 분석으로 이어 간다. */
const LENS_N = [100, 300, 500];
async function lensPrep(db) { await db.prepare('CREATE TABLE IF NOT EXISTS lens_cache (k TEXT PRIMARY KEY, v TEXT, at INTEGER)').run(); }
async function cacheGet(db, k, ttl) {
  const r = await db.prepare('SELECT v, at FROM lens_cache WHERE k=?').bind(k).first();
  return r && Date.now() - r.at < ttl ? r.v : null;
}
// API가 막히면(사람이 몰려 한도가 참 등) 오래된 것이라도 담아 둔 댓글을 줌. 같은 영상의 다른 개수·순서도 받음(2026-12-08)
async function ytStale(db, v, n, o) {
  const r = await db.prepare('SELECT k, v FROM lens_cache WHERE k LIKE ? ORDER BY (k = ?) DESC, at DESC LIMIT 1').bind('yt:' + v + ':%', 'yt:' + v + ':' + n + ':' + o).first();
  return r ? r.v : null;
}
async function cachePut(db, k, v) { await db.prepare('INSERT OR REPLACE INTO lens_cache (k, v, at) VALUES (?,?,?)').bind(k, v, Date.now()).run(); }
const JS = (text, status = 200) => new Response(text, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function ytApi(req, env) {
  const q = new URL(req.url).searchParams;
  const v = q.get('v') || '';
  if (!/^[\w-]{11}$/.test(v)) return J({ error: '유튜브 영상 주소를 확인해 주세요.' }, 400);
  const n = LENS_N.includes(+q.get('n')) ? +q.get('n') : 300;
  const o = q.get('o') === 'time' ? 'time' : 'relevance';
  const key = String(env.YT_KEY || '').trim();
  const db = env.DB; await lensPrep(db);
  const stale = async (resp) => { const old = await ytStale(db, v, n, o); return old ? JS(old) : resp; };
  if (!key) return stale(J({ error: '실제 유튜브 댓글 모으기는 아직 준비 중이에요.' }, 503));
  const ck = `yt:${v}:${n}:${o}`;
  const hit = await cacheGet(db, ck, 6 * 3600e3);
  if (hit) return JS(hit);
  const G = async (u) => { const r = await fetch(u); const j = await r.json().catch(() => ({})); return { ok: r.ok, j }; };
  const base = 'https://www.googleapis.com/youtube/v3/';
  const vi = await G(`${base}videos?part=snippet&id=${v}&key=${encodeURIComponent(key)}`);
  const sn = vi.ok && vi.j.items && vi.j.items[0] && vi.j.items[0].snippet;
  if (!sn) return vi.ok ? J({ error: vi.ok ? '영상을 찾지 못했어요. 주소를 확인해 주세요.' : '유튜브에 연결하지 못했어요. 잠시 뒤 다시 해 보세요.' }, 404) : stale(J({ error: /quota/i.test(JSON.stringify(vi.j)) ? '오늘 유튜브 댓글 모으기 한도를 다 썼어요.' : '유튜브에 연결하지 못했어요. 잠시 뒤 다시 해 보세요.' }, 502));
  const comments = [];
  let page = '';
  while (comments.length < n) {
    const r = await G(`${base}commentThreads?part=snippet&videoId=${v}&maxResults=100&order=${o}&textFormat=plainText${page ? '&pageToken=' + page : ''}&key=${encodeURIComponent(key)}`);
    if (!r.ok) {
      const why = JSON.stringify(r.j.error || '');
      if (/commentsDisabled/.test(why)) return J({ error: '이 영상은 댓글을 막아 두었어요. 다른 영상을 골라 주세요.' }, 400);
      if (/quota/i.test(why) && !comments.length) return stale(J({ error: '오늘 유튜브 댓글 모으기 한도를 다 썼어요.' }, 429));
      if (comments.length) break;
      return stale(J({ error: '댓글을 가져오지 못했어요. 잠시 뒤 다시 해 보세요.' }, 502));
    }
    for (const it of r.j.items || []) {
      const s = it.snippet && it.snippet.topLevelComment && it.snippet.topLevelComment.snippet;
      if (!s) continue;
      const t = String(s.textDisplay || s.textOriginal || '').replace(/\s+/g, ' ').trim().slice(0, 500);
      if (t) comments.push({ t, l: +s.likeCount || 0, d: String(s.publishedAt || '').slice(0, 10) });   // 쓴 사람 이름은 넣지 않음
    }
    page = r.j.nextPageToken;
    if (!page) break;
  }
  const out = JSON.stringify({ title: String(sn.title || ''), channel: String(sn.channelTitle || ''), comments: comments.slice(0, n) });
  await cachePut(db, ck, out);
  return JS(out);
}

async function bareunApi(req, env) {
  if (req.method !== 'POST') return J({ error: 'POST만 돼요.' }, 405);
  const key = String(env.BAREUN_KEY || '').trim();
  if (!key && env.DEMO !== '1') return J({ error: '형태소 분석 키가 없어요(간이 분석으로 이어 가요).' }, 503);
  const b = await body(req);
  const phrase = String(b.phrase || '').slice(0, 5000).trim();
  if (!phrase) return J({ error: '글이 비었어요.' }, 400);
  const db = env.DB; await lensPrep(db);
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(phrase)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const ck = 'br:' + h;
  const hit = await cacheGet(db, ck, env.DEMO === '1' ? 3650 * 86400e3 : 30 * 86400e3);
  if (hit) return JS(hit);
  if (!key) return J({ error: '형태소 분석 키가 없어요(간이 분석으로 이어 가요).' }, 503);
  const url = String(env.BAREUN_URL || 'https://api.bareun.ai/bareun.LanguageService/AnalyzeSyntax').trim();
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'api-key': key },
    body: JSON.stringify({ document: { content: phrase, language: 'ko-KR' }, encoding_type: 'UTF8', auto_spacing: false, auto_jointing: false }) }).catch(() => null);
  if (!r || !r.ok) { const old = await cacheGet(db, ck, Infinity); return old ? JS(old) : J({ error: '형태소 분석 서버가 답하지 않아요(간이 분석으로 이어 가요).' }, 502); }
  const j = await r.json().catch(() => ({}));
  const txt = (x) => (x && typeof x === 'object' ? x.content : x) || '';
  // 화면이 쓰는 것만 남겨 작게
  const out = JSON.stringify({ sentences: (j.sentences || []).map((s) => ({ tokens: (s.tokens || []).map((t) => ({
    text: { content: txt(t.text) }, morphemes: (t.morphemes || []).map((m) => ({ text: { content: txt(m.text) }, tag: m.tag || '' })) })) })) });
  await cachePut(db, ck, out);
  return JS(out);
}

/* ───── 공유 소원트리(2026-12-08) ─────
   wishes: 학번마다 소원 3개까지. 화면에는 닉네임(없으면 'n학년 친구')만, 학번은 관리 화면에만.
   욕설·비방은 감사 엽서와 같은 거르기(낱말 목록 + AI)로 막고, 선생님이 관리 화면에서 숨길 수 있다. */
const TREE_CAP = 24, WISH_MAX = 3;
async function wishPrep(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS wishes (id INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT, nick TEXT, wish TEXT, shape TEXT, color TEXT, x REAL, y REAL, t INTEGER, at INTEGER, hidden INTEGER DEFAULT 0)').run();
}
const WISH_SHAPES = ['ball', 'star', 'gift', 'flake', 'heart', 'bell', 'candy', 'sock', 'mitten', 'ginger', 'snowman', 'moon', 'bow', 'pine', 'cup', 'drop'];
const clampN = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
async function wishApi(req, env) {
  const db = env.DB;
  await wishPrep(db);
  const url = new URL(req.url);
  const pw = String(env.ADMIN_PASSWORD || '').trim();
  const isAdm = !!pw && req.headers.get('x-admin') === pw;
  if (req.method === 'GET') {
    const sid = url.searchParams.get('sid') || '';
    if (isAdm && url.searchParams.get('all')) {
      const { results } = await db.prepare('SELECT * FROM wishes ORDER BY id DESC LIMIT 2000').all();
      return J({ list: results });
    }
    const { results } = await db.prepare('SELECT id, sid, nick, wish, shape, color, x, y, t FROM wishes WHERE hidden=0 ORDER BY id').all();
    return J({ cap: TREE_CAP, max: WISH_MAX, list: results.map((w) => ({ id: w.id, nick: w.nick || (w.sid[0] === 'T' ? '선생님' : w.sid[0] + '학년 친구'), wish: w.wish, shape: w.shape, color: w.color, x: w.x, y: w.y, t: w.t, mine: SID_RE.test(sid) && w.sid === sid })) });
  }
  const b = await body(req);
  if (b.op === 'hide') {
    if (!isAdm) return J({ error: '비밀번호' }, 401);
    await db.prepare('UPDATE wishes SET hidden=? WHERE id=?').bind(b.hidden ? 1 : 0, Number(b.id) || 0).run();
    return J({ ok: true });
  }
  const sid = String(b.sid || '');
  if (!SID_RE.test(sid)) return J({ error: '학번을 먼저 넣어 주세요.' }, 400);
  { const g = await authGate(env.DB, sid, req, b); if (g) return g; }
  if (b.op === 'move') {
    await db.prepare('UPDATE wishes SET x=?, y=? WHERE id=? AND sid=?').bind(clampN(b.x, 30, 370), clampN(b.y, 60, 440), Number(b.id) || 0, sid).run();
    return J({ ok: true });
  }
  if (b.op === 'del') {
    await db.prepare('DELETE FROM wishes WHERE id=? AND sid=?').bind(Number(b.id) || 0, sid).run();
    return J({ ok: true });
  }
  const wish = String(b.wish || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 30);
  if (wish.replace(/\s/g, '').length < 2) return J({ error: '소원을 적어 주세요.' }, 400);
  const nick = String(b.nick || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10);
  const mine = await db.prepare('SELECT COUNT(*) n FROM wishes WHERE sid=? AND hidden=0').bind(sid).first();
  if (mine.n >= WISH_MAX) return J({ error: `소원은 한 사람에 ${WISH_MAX}개까지 달 수 있어요. 내 장식을 눌러 지운 뒤 다시 달아 주세요.` }, 400);
  const sc = await screenText(env, wish + ' / ' + nick);
  if (sc.block) return J({ error: `모두가 보는 트리라 달 수 없어요. ${sc.reason}`, screened: true }, 400);
  /* 앞 트리부터 자리가 남은 곳에 단다 */
  const { results: cnt } = await db.prepare('SELECT t, COUNT(*) n FROM wishes WHERE hidden=0 GROUP BY t').all();
  const used = Object.fromEntries(cnt.map((r) => [r.t, r.n]));
  let t = 0; while ((used[t] || 0) >= TREE_CAP) t++;
  const shape = WISH_SHAPES.includes(b.shape) ? b.shape : 'ball';
  const color = /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#e74c3c';
  const r = await db.prepare('INSERT INTO wishes (sid, nick, wish, shape, color, x, y, t, at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(sid, nick, wish, shape, color, clampN(b.x, 30, 370), clampN(b.y, 60, 440), t, Date.now()).run();
  await logEv(db, sid, 'wish');
  return J({ ok: true, id: r.meta.last_row_id, t });
}

/* 체험판(DEMO=1)에서만 내보내는 화면 스크립트: 위쪽 띠, 체험 계정 안내, 무작위 학번 */
const DEMO_JS = `window.FESTA_DEMO = true;
Object.assign(window.FESTA, { period: '체험판 · 날짜와 상관없이 언제든 해 볼 수 있어요', paperUrl: 'https://paper-pop-game.jihan10.workers.dev/?demo=1' });
document.addEventListener('DOMContentLoaded', function () {
  var bar = document.createElement('div'); bar.className = 'demo-bar';
  bar.innerHTML = '<b>체험판</b><span>실제 행사 기록과 섞이지 않아요 · 학번은 아무거나 · 선생님: 체험교사 / PIN 0000 · <a href="#teacher">관리 화면</a>·<a href="card/admin" target="_blank" rel="noopener">엽서 관리</a> 비밀번호 demo</span>';
  document.body.prepend(bar); document.body.classList.add('is-demo');
  var f = document.getElementById('gateForm');
  if (f) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sub wide'; b.textContent = '아무 학번으로 체험하기';
    b.onclick = function () { var g = 1 + Math.floor(Math.random() * 2), c = 1 + Math.floor(Math.random() * 7), n = 1 + Math.floor(Math.random() * 30); document.getElementById('gateSid').value = '' + g + c + (n < 10 ? '0' + n : n); f.requestSubmit(); };
    f.insertBefore(b, document.getElementById('gateTeach'));
    var h = document.createElement('p'); h.className = 'hint'; h.textContent = '체험판: 처음 넣는 학번이면 PIN 4자리를 정해요(이미 누가 정한 학번이면 다른 학번으로). 아무 학번 단추가 편해요. 선생님 참여는 이름 체험교사, PIN 0000.'; f.appendChild(h); }
  var tn = document.getElementById('tGateName'); if (tn) tn.placeholder = '체험교사';
});
`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/ver') return new Response(JSON.stringify({ v: (env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.id) || 'dev' }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });   // 2026-12-09 새 판 알림
    if (url.pathname === '/demo.js') return new Response(env.DEMO === '1' ? DEMO_JS : '/* 실제 행사 사이트 */', { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
    if (url.pathname === '/api/wishes') return wishApi(req, env);
    if (url.pathname === '/api/suggest') return suggest(req, env);
    if (url.pathname === '/api/yt') return ytApi(req, env);
    if (url.pathname === '/api/bareun') return bareunApi(req, env);
    if (['/api/done', '/api/me', '/api/stamp', '/api/survey', '/api/exchange', '/api/tlogin', '/api/login', '/api/pinadmin', '/api/grant', '/api/agree'].includes(url.pathname)) return festaApi(req, env, url.pathname);
    if (url.pathname === '/card') return Response.redirect(url.origin + '/card/' + url.search, 301);
    if (url.pathname.startsWith('/card/')) {
      const u = new URL(url);
      u.pathname = url.pathname.slice(5);
      return card.fetch(new Request(u, req), cardEnv(env));
    }
    return env.ASSETS.fetch(req);
  },
};
