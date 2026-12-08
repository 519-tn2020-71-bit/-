// AI 윈터 페스타 Worker: 축제 화면은 정적 파일, /card/ 아래는 감사 엽서 공방(카드방 코드, 데이터는 이 Worker의 D1),
// /api/suggest 는 웹앱 설계 부스의 'AI 기능 추천'(키는 카드방과 같은 OPENROUTER_KEY, 없으면 화면이 정해 둔 추천을 씀).
import card from './card.js';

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
출력은 JSON 하나만: {"items":[{"t":"기능 이름(15자 안쪽)","why":"왜 좋은지, 누가 언제 편해지는지(40자 안쪽)","how":"화면에 어떻게 보이고 어떻게 쓰는지(60자 안쪽)"}]}`;

async function suggest(req, env) {
  if (req.method !== 'POST') return J({ error: 'POST만 돼요.' }, 405);
  let b = {};
  try { b = await req.json(); } catch (e) {}
  const sid = String(b.sid || '');
  if (!/^[1-3][0-9]{3}$/.test(sid)) return J({ error: '학번을 먼저 넣어 주세요.' }, 400);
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
      body: JSON.stringify({ model: env.TEXT_MODEL || SUGGEST_MODEL, temperature: 0.6, max_tokens: 900, messages: [{ role: 'system', content: SUGGEST_SYSTEM }, { role: 'user', content: user }] }),
    });
    if (!r.ok) throw new Error('openrouter ' + r.status);
    const t = (await r.json()).choices?.[0]?.message?.content || '';
    const m = t.match(/\{[\s\S]*\}/), j = JSON.parse(m ? m[0] : t);
    const clean = (s, n) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);
    const items = (Array.isArray(j.items) ? j.items : []).map((x) => ({ t: clean(x.t, 24), why: clean(x.why, 80), how: clean(x.how, 120) })).filter((x) => x.t && x.how).slice(0, 4);
    if (!items.length) throw new Error('empty');
    return J({ items, ai: true });
  } catch (e) {
    console.error('suggest', String(e));
    return J({ items: null, ai: false });
  }
}

/* 교환권 명단: 도장을 다 모은 학번(학생 휴대전화가 보냄). 선생님은 관리 비밀번호로 본다. */
async function done(req, env) {
  const db = env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS festa_done (sid TEXT PRIMARY KEY, first_at INTEGER, last_at INTEGER, n INTEGER, ids TEXT)').run();
  if (req.method === 'GET') {
    const pw = String(env.ADMIN_PASSWORD || '').trim();
    if (!pw || req.headers.get('x-admin') !== pw) return J({ error: '비밀번호' }, 401);
    const { results } = await db.prepare('SELECT sid, first_at, n, ids FROM festa_done ORDER BY first_at').all();
    return J({ rows: results });
  }
  if (req.method !== 'POST') return J({ error: 'POST만 돼요.' }, 405);
  let b = {};
  try { b = await req.json(); } catch (e) {}
  const sid = String(b.sid || '');
  if (!/^[1-3][1-9](0[1-9]|[1-4][0-9])$/.test(sid)) return J({ error: '학번' }, 400);
  const OK = ['pitch', 'study', 'thanks', 'tree', 'paper', 'webtoon', 'detect'];
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String).filter((x) => OK.includes(x)))];
  if (ids.length < 4) return J({ error: '도장이 모자라요' }, 400);
  const now = Date.now();
  await db.prepare('INSERT INTO festa_done (sid, first_at, last_at, n, ids) VALUES (?,?,?,?,?) ON CONFLICT(sid) DO UPDATE SET last_at=excluded.last_at, n=MAX(n, excluded.n), ids=excluded.ids')
    .bind(sid, now, now, ids.length, ids.join(',')).run();
  return J({ ok: true });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/suggest') return suggest(req, env);
    if (url.pathname === '/api/done') return done(req, env);
    if (url.pathname === '/card') return Response.redirect(url.origin + '/card/' + url.search, 301);
    if (url.pathname.startsWith('/card/')) {
      const u = new URL(url);
      u.pathname = url.pathname.slice(5);
      return card.fetch(new Request(u, req), cardEnv(env));
    }
    return env.ASSETS.fetch(req);
  },
};
