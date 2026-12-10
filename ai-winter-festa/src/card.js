// 감사 엽서 공방(AI 윈터 페스타 /card/) — 마음으로 전하는 카드방(마음카드방/앱/src/worker.js)을 _작업원본/AI윈터페스타/card_merge.mjs로 들여옴. 고칠 때는 원본이 아니라 이 파일과 card/를 고친다.
import { ITEMS, missing, shown } from '../card/survey.js';
/* 축제 엽서 공방은 설문을 받지 않는다(2026-12-08 교사 결정). 설문은 축제가 끝난 뒤 쿠폰 받기 조건으로 따로 옮길 예정 */
const NO_SURVEY = true;
// AI는 OpenRouter(키는 Secret OPENROUTER_KEY). 키가 없으면 연습 모드(정해 둔 질문, 흉내 그림).
// 카드 글은 서버에 남기지 않는다. 예외: '앞·안쪽 모두 인쇄'를 고른 카드의 글(인쇄 끝 표시하면 그림과 함께 지움), 마음 게시판에 올리기로 한 글,
// '선생님께 바로 보내기'를 고른 카드의 글·그림(mail 표, 받은 선생님이 지울 때까지).
// 남기는 것: 학번, 시각, 앞면 그림(출력하면 지움), 설문. (간식 교환권은 2026-12-07 없앰: 페스타 WINTER CAFE 쿠폰으로 하나로)

// 2026-12-02 gemini-2.5-flash가 OpenRouter에서 내려가 바꿈
const TEXT_MODEL = 'google/gemini-3.7-flash';
const IMAGE_MODEL = 'google/gemini-2.5-flash-image';
const LIMIT = { ask: 6, draw: 4, spell: 5 };  // 학생 한 명이 쓸 수 있는 횟수(전체)
export const WALL_KIND = '전체 선생님';
const DEFAULTS = { open: 1, grades: '1,2', dayImages: 1200, wallApprove: 1, event: '마음으로 전하는 카드방', school: '경포고등학교',
  // 포스터·결과 보고에 쓰는 일정(관리 화면 설정에서 고침)
  // 2026-12-02 교사가 정함: 카드방 12. 7.~12. 21.(점심시간만이 아니라 기간 내내), 간식 교환 12. 22. 점심시간(장소는 아직 안 정함)
  dates: '12. 9.(수) ~ 12. 21.(월)', place: '', truck: '12. 22.(화) WINTER CAFE', url: '',
  // 문의·교환권·인쇄한 카드 받는 곳(학생 화면·포스터·홍보 영상에 쓰임)
  contact: '제1교무실 미래교육부 한예지 선생님',
  // 학년마다 반 수('반 친구들'에게 보낼 때 고르는 반)
  classes: '7' };
const STYLES = {
  watercolor: 'soft watercolor painting on textured paper',
  pencil: 'colored pencil drawing with visible strokes, warm and hand-made',
  print: 'simple woodcut / linocut print look with two or three ink colors',
  paper: 'cut-paper collage made of colored paper pieces with slight shadows',
};

let ready = false;
async function init(db) {
  if (ready) return;
  for (const s of [
    `CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)`,
    `CREATE TABLE IF NOT EXISTS people (sid TEXT PRIMARY KEY, first_at INTEGER, ask_n INTEGER DEFAULT 0, draw_n INTEGER DEFAULT 0, ticket INTEGER, ticket_at INTEGER, given_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS cards (id INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT, sender TEXT, to_kind TEXT, style TEXT, image TEXT, ai INTEGER, created_at INTEGER, printed_at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS survey (sid TEXT PRIMARY KEY, data TEXT, rounds INTEGER, added INTEGER, draws INTEGER, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS wall (id INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT, card INTEGER, who TEXT, text TEXT, thumb TEXT, status TEXT, at INTEGER)`,
    `CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, images INTEGER DEFAULT 0, asks INTEGER DEFAULT 0)`,
  ]) await db.prepare(s).run();
  // 2026-12-02 더함: src(ai·upload, 앞면을 어떻게 얻었나), mode(front 앞면만·both 앞뒤·none 인쇄 안 함), body(앞뒤 인쇄용 글)
  for (const c of ['src TEXT', 'mode TEXT', 'body TEXT', 'taken_at INTEGER', 'tid INTEGER', 'to_sid TEXT']) { try { await db.prepare(`ALTER TABLE cards ADD COLUMN ${c}`).run(); } catch (e) {} }
  try { await db.prepare(`ALTER TABLE people ADD COLUMN spell_n INTEGER DEFAULT 0`).run(); } catch (e) {}
  try { await db.prepare(`ALTER TABLE people ADD COLUMN agree_at INTEGER`).run(); } catch (e) {}   // 2026-12-10 개인정보 수집·이용 동의(학번마다)
  // 2026-12-02 더함: 참여 취소(적절하지 않은 표현 등). canceled_at이 있으면 교환권이 무효이고 새 카드를 보낼 수 없다.
  for (const c of ['canceled_at INTEGER', 'cancel_note TEXT']) { try { await db.prepare(`ALTER TABLE people ADD COLUMN ${c}`).run(); } catch (e) {} }
  try { await db.prepare(`ALTER TABLE usage ADD COLUMN spells INTEGER DEFAULT 0`).run(); } catch (e) {}
  // 2026-12-02 더함: 선생님께 디지털로 보내기. teachers = 명단과 PIN, mail = 선생님 우편함(선생님이 지울 때까지 남음)
  await db.prepare(`CREATE TABLE IF NOT EXISTS teachers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, info TEXT, pin TEXT, token TEXT, hidden INTEGER DEFAULT 0, fail_n INTEGER DEFAULT 0, fail_at INTEGER, seen_at INTEGER)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS mail (id INTEGER PRIMARY KEY AUTOINCREMENT, card INTEGER, tid INTEGER, sid TEXT, sender TEXT, body TEXT, image TEXT, src TEXT, at INTEGER, read_at INTEGER)`).run();
  // 2026-12-02 더함: 학생 우체통. 친구에게 보낸 카드는 mail.to_sid, 우체통 PIN은 people.box_pin(해시)
  try { await db.prepare(`ALTER TABLE mail ADD COLUMN to_sid TEXT`).run(); } catch (e) {}
  // 2026-12-03 더함: 반 전체에게 보낸 카드(mail.to_class = 학년+반 두 자리, 예 '11'), 읽음·지움은 학생마다 mail_seen
  try { await db.prepare(`ALTER TABLE mail ADD COLUMN to_class TEXT`).run(); } catch (e) {}
  try { await db.prepare(`ALTER TABLE cards ADD COLUMN to_class TEXT`).run(); } catch (e) {}
  await db.prepare(`CREATE TABLE IF NOT EXISTS mail_seen (mail INTEGER, sid TEXT, read_at INTEGER, del INTEGER DEFAULT 0, PRIMARY KEY (mail, sid))`).run();
  // 2026-12-03 더함: 보내기 전에 걸러 낸 기록(글 전체는 남기지 않고 걸린 말과 이유만)
  await db.prepare(`CREATE TABLE IF NOT EXISTS screen (id INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT, at INTEGER, reason TEXT, hit TEXT)`).run();
  for (const c of ['box_pin TEXT', 'box_token TEXT', 'box_fail_n INTEGER DEFAULT 0', 'box_fail_at INTEGER', 'box_seen INTEGER']) { try { await db.prepare(`ALTER TABLE people ADD COLUMN ${c}`).run(); } catch (e) {} }
  // 2026-12-08 더함(AI 윈터 페스타): 선생님이 학생 카드를 모두 보고 성의 없음·욕설·비방이면 반려한다.
  // review = 카드마다 글 전체·작은 앞면 그림·확인 상태(null 확인 전, ok 통과, reject 반려). 반려된 카드는 cards.rejected_at.
  await db.prepare(`CREATE TABLE IF NOT EXISTS review (card INTEGER PRIMARY KEY, sid TEXT, sender TEXT, to_kind TEXT, dest TEXT, text TEXT, thumb TEXT, status TEXT, note TEXT, at INTEGER, decided_at INTEGER, seen_at INTEGER)`).run();
  try { await db.prepare(`ALTER TABLE cards ADD COLUMN rejected_at INTEGER`).run(); } catch (e) {}
  ready = true;
}
// 반려된 카드만 있고 살아 있는 카드가 없으면 가장 최근 반려 까닭을 돌려준다(학생 화면·페스타 쿠폰함 안내용)
async function rejectedOf(db, sid) {
  const r = await db.prepare(`SELECT r.note, r.decided_at FROM review r WHERE r.sid=? AND r.status='reject' ORDER BY r.decided_at DESC LIMIT 1`).bind(sid).first();
  return r ? { note: r.note || '', at: r.decided_at } : null;
}
async function pinHash(sid, pin) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`maeum-box:${sid}:${pin}`));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const now = () => Date.now();
const day = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜

async function settings(db) {
  const r = await db.prepare(`SELECT v FROM kv WHERE k='settings'`).first();
  return { ...DEFAULTS, ...(r ? JSON.parse(r.v) : {}) };
}
function sidOk(sid, s) {
  if (/^T\d{3}$/.test(sid || '')) return '';   // 2026-12-09 축제 선생님 참여(T+명단 번호)
  if (!/^\d{4}$/.test(sid || '')) return '학번 네 자리를 써 주세요. (예: 1307)';
  const g = +sid[0], c = +sid.slice(1, 2), n = +sid.slice(2);
  if (!String(s.grades).split(',').map(Number).includes(g)) return `${g}학년은 이번 카드방에 참여하지 않아요.`;
  if (c < 1 || n < 1) return '학번을 다시 확인해 주세요.';
  return '';
}
async function person(db, sid) {
  let p = await db.prepare(`SELECT * FROM people WHERE sid=?`).bind(sid).first();
  if (!p) {
    await db.prepare(`INSERT OR IGNORE INTO people (sid, first_at) VALUES (?, ?)`).bind(sid, now()).run();
    p = await db.prepare(`SELECT * FROM people WHERE sid=?`).bind(sid).first();
  }
  return p;
}
async function body(req) { try { return await req.json(); } catch { return {}; } }
const rnd = n => { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a]; };
const newPin = () => String(100000 + rnd(1)[0] % 900000);
const newToken = () => rnd(4).map(x => x.toString(36)).join('');
// 인쇄 대기·받아 가기에 들어가지 않는 카드(인쇄 안 함, 선생님께 디지털로)
const NOPRINT = `COALESCE(mode,'front') NOT IN ('none','digital')`;
const clean = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- AI ----------
const ASK_SYSTEM = `너는 고등학생이 감사·응원 카드를 쓰도록 돕는 '되묻기 코치'다.
절대 지켜야 할 것:
- 학생 대신 문장을 쓰지 않는다. 고친 글, 예시 문장, 이어 쓸 말, 표현 추천을 주지 않는다.
- 맞춤법을 고쳐 주지 않는다. 틀린 낱말이 있으면 "○○라는 낱말을 한 번 더 확인해 볼까요?"처럼 묻기만 한다(최대 1개).
- 칭찬이나 평가를 길게 하지 않는다.
하는 일:
- 학생의 글을 읽고, 글을 더 구체적이고 그 사람만을 위한 글로 만들 수 있는 질문을 2~3개 한다.
- 질문은 기억을 떠올리게 한다: 언제, 어디서, 어떤 장면, 그 사람이 한 말이나 행동, 그때 내 마음, 앞으로 바라는 것.
- 이미 글에 있는 내용은 묻지 않는다.
- 고등학생에게 말하듯 존댓말로, 한 질문은 50자 안쪽으로 쓴다.
- 글에 누군가를 놀리거나 상처 줄 수 있는 말이 있으면, 받는 사람이 어떻게 느낄지 생각해 보게 하는 질문을 먼저 한다.
출력은 JSON 하나만: {"questions":["...","..."]}`;

const MOCK_Q = [
  '그분(그 친구)과 함께한 장면 중 가장 먼저 떠오르는 때는 언제인가요?',
  '그때 그분이 했던 말이나 행동 중 아직 기억나는 것이 있나요?',
  '그 일이 있고 나서 내 마음이나 생활은 어떻게 달라졌나요?',
  '내년에도 그분께 바라는 것이나 함께 하고 싶은 일이 있나요?',
  '이 카드를 받았을 때 그분이 어떤 표정을 지으면 좋겠나요?',
];

async function openrouter(env, payload) {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + String(env.OPENROUTER_KEY).trim(), 'content-type': 'application/json', 'x-title': 'Maeum Card Room' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error('AI ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

function pickQuestions(text) {
  let arr = [];
  try { const m = text.match(/\{[\s\S]*\}/); arr = JSON.parse(m ? m[0] : text).questions || []; } catch { arr = text.split('\n'); }
  return arr.map(q => clean(String(q).replace(/^[\s\-\d.)·•]+/, ''), 90))
    .filter(q => q.length >= 6 && /[?？]$/.test(q))   // 질문만 통과
    .slice(0, 3);
}

async function askAI(env, to, draft, round) {
  if (!env.OPENROUTER_KEY) {
    const start = (draft.length + round * 2) % MOCK_Q.length;
    return { questions: [MOCK_Q[start], MOCK_Q[(start + 1) % MOCK_Q.length]], mock: true };
  }
  const out = await openrouter(env, {
    model: env.TEXT_MODEL || TEXT_MODEL,
    temperature: 0.7,
    messages: [
      { role: 'system', content: ASK_SYSTEM },
      { role: 'user', content: `받는 사람: ${to}\n${round > 1 ? '(학생이 첫 질문을 보고 글을 고친 뒤 다시 물었다. 앞과 다른 방향으로 물어라.)\n' : ''}학생의 글:\n"""${draft}"""` },
    ],
  });
  const qs = pickQuestions(out.choices?.[0]?.message?.content || '');
  return { questions: qs.length >= 2 ? qs : [MOCK_Q[0], MOCK_Q[1]] };
}

function mockImage(scene) {
  const h = [...scene].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const hue = h % 360, hue2 = (hue + 40) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
<rect width="768" height="1024" fill="hsl(${hue},45%,88%)"/>
<circle cx="${200 + h % 360}" cy="300" r="120" fill="hsl(${hue2},70%,75%)"/>
<path d="M0 700 Q 200 600 400 690 T 768 650 V1024 H0Z" fill="hsl(${hue},35%,60%)"/>
<path d="M0 820 Q 260 740 520 820 T 768 800 V1024 H0Z" fill="hsl(${hue},40%,45%)"/>
<text x="384" y="960" font-size="30" text-anchor="middle" fill="#fff" font-family="sans-serif">연습 모드 그림</text></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

async function drawAI(env, scene, style) {
  if (!env.OPENROUTER_KEY) return { image: mockImage(scene), mock: true };
  const prompt = `Illustration for the front cover of a handmade thank-you card that a Korean high school student will give to someone.
Scene described by the student (in Korean): "${scene}"
Art style: ${STYLES[style] || STYLES.watercolor}.
Rules: absolutely no text, letters, numbers, signatures or logos in the image. Warm, gentle mood suitable for school.
Do not draw any real, identifiable person or celebrity. If people appear, show them as small simple figures, from behind or far away.
Leave calm space; portrait composition.`;
  const out = await openrouter(env, {
    model: env.IMAGE_MODEL || IMAGE_MODEL,
    modalities: ['image', 'text'],
    image_config: { aspect_ratio: '3:4' },
    messages: [{ role: 'user', content: prompt }],
  });
  const img = out.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!img) throw new Error('그림이 오지 않았어요');
  return { image: img };
}

// 맞춤법 '위치'만: 자주 틀리는 낱말(키 없이도 됨) + AI. 고친 말은 학생에게 돌려주지 않는다.
const OFTEN = ['됬', '되요', '몇일', '어떻해', '웬지', '할께', '갈께', '줄께', '볼께', '금새', '일일히', '오랫만', '설겆이', '희안', '어의없', '않되', '않해', '역활', '왠만', '뵈요', '건내', '댓가', '잠궈', '설레임', '바램'];
const SPELL_SYSTEM = `너는 고등학생 글에서 맞춤법·띄어쓰기가 틀렸을 '자리'만 짚어 주는 도우미다.
절대 지켜야 할 것: 고친 말, 바른 표기, 설명, 예시를 쓰지 않는다. 학생이 스스로 찾아 고치게 한다.
하는 일: 글에서 틀렸을 가능성이 큰 부분을 글에 나온 글자 그대로(1~3어절) 최대 5개 뽑는다. 확실하지 않으면 뽑지 않는다. 말투(반말·존댓말)나 문체는 건드리지 않는다.
출력은 JSON 하나만: {"spots":["글에 나온 그대로", "..."]}`;
async function spellAI(env, text) {
  const set = new Set();
  for (const w of OFTEN) if (text.includes(w)) set.add(w);
  if (env.OPENROUTER_KEY) {
    try {
      const out = await openrouter(env, { model: env.TEXT_MODEL || TEXT_MODEL, temperature: 0, messages: [{ role: 'system', content: SPELL_SYSTEM }, { role: 'user', content: `"""${text}"""` }] });
      const t = out.choices?.[0]?.message?.content || '';
      const m = t.match(/\{[\s\S]*\}/);
      for (const sp of (JSON.parse(m ? m[0] : t).spots || [])) {
        const s2 = String(sp).trim();
        if (s2 && s2.length <= 20 && text.includes(s2)) set.add(s2);   // 글에 없는 말(=고친 말)은 버린다
      }
    } catch (e) {}
  }
  return [...set].slice(0, 6);
}

// ---------- 욕설·비방 거르기 ----------
// 분명한 욕설만 목록으로 막는다(문맥이 필요한 말은 AI가 본다). 띄어쓰기·특수문자를 빼고 찾는다.
const BAD_WORDS = ['씨발', '시발', '씨바', '씨빨', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '븅신', '좆', 'ㅈ같', '개새끼', '개새기', '새끼야', '지랄', 'ㅈㄹ', '존나', 'ㅈㄴ', '닥쳐', '뒈져', '죽어라', '엿먹', '미친놈', '미친년', '미친새', '또라이', '찐따', '애미', '느금마', '썅', '쌍놈', '창녀', '장애인새', '틀딱', '한남충', '김치녀', '급식충', 'fuck', 'shit', 'bitch'];
const SCREEN_SYSTEM = `너는 고등학생이 친구·선생님·가족에게 보내는 감사 카드를 보내기 직전에 살피는 도우미다.
막아야 하는 것: 욕설·비속어(초성·변형 포함), 받는 사람이나 다른 사람을 깎아내리거나 놀리는 말(외모·성적·가정·능력 놀림), 성적인 표현, 혐오 표현, 위협, 특정인을 웃음거리로 만드는 장난.
막지 않는 것: 친한 사이의 가벼운 농담이나 장난스러운 말투라도 상대를 깎아내리지 않으면 통과, 맞춤법이 틀린 것, 서툰 표현, 슬픔·미안함 같은 감정.
확실할 때만 막는다. 애매하면 통과시킨다.
출력은 JSON 하나만: {"block":true 또는 false,"reason":"막는 까닭을 학생에게 말하듯 30자 안쪽(통과면 빈칸)","hit":"걸린 말을 글에 나온 그대로 20자 안쪽(통과면 빈칸)"}`;
export async function screenText(env, text) {
  const flat = text.toLowerCase().replace(/[\s.,!?~^*'"·_\-]/g, '');
  const w = BAD_WORDS.find(x => flat.includes(x));
  if (w) return { block: true, reason: '욕설이나 비속어가 들어 있어요.', hit: w };
  if (!env.OPENROUTER_KEY) return { block: false };
  try {
    const out = await openrouter(env, { model: env.TEXT_MODEL || TEXT_MODEL, temperature: 0, messages: [{ role: 'system', content: SCREEN_SYSTEM }, { role: 'user', content: `"""${text.slice(0, 1800)}"""` }] });
    const t = out.choices?.[0]?.message?.content || '';
    const m = t.match(/\{[\s\S]*\}/), j = JSON.parse(m ? m[0] : t);
    if (j.block === true) return { block: true, reason: clean(j.reason, 60) || '다른 사람을 아프게 할 수 있는 표현이 있어요.', hit: clean(j.hit, 30) };
  } catch (e) {}
  return { block: false };   // AI가 답하지 않으면 통과(낱말 목록은 이미 봄). 게시판은 어차피 선생님이 확인한다.
}

// ---------- 라우터 ----------
/* ───── 2026-12-09 AI 윈터 페스타 로그인: 학생 우체통의 학번+PIN을 축제 전체 로그인으로 함께 쓴다 ───── */
const STU_RE = /^[1-3][1-9](0[1-9]|[1-4][0-9])$/;
export async function festaLogin(db, b) {
  await init(db);
  const s = await settings(db);
  const sid = String(b.sid || ''), pin = String(b.pin || '').trim();
  if (!STU_RE.test(sid)) return { status: 400, error: '학번 4자리를 확인해 주세요.' };
  const me = await db.prepare(`SELECT * FROM people WHERE sid=?`).bind(sid).first();
  if (me && me.box_fail_n >= 10 && now() - (me.box_fail_at || 0) < 15 * 60e3) return { status: 429, error: `PIN을 여러 번 틀려 15분 동안 잠겼어요. 잠시 뒤에 다시 하거나 ${s.contact}께 말해 주세요.` };
  const has = !!(me && me.box_pin);
  if (b.check) return { need: has ? 'pin' : 'set' };
  if (!has) {
    if (!b.set) return { need: 'set' };
    if (!/^\d{4}$/.test(pin)) return { status: 400, error: 'PIN은 숫자 네 자리로 정해 주세요.' };
    if (!b.agree) return { status: 400, error: '개인정보 수집·이용에 동의해야 참여할 수 있어요. 동의 칸을 눌러 주세요.', needAgree: true };
    await person(db, sid);
    const tk = newToken();
    const r = await db.prepare(`UPDATE people SET box_pin=?, box_token=?, box_fail_n=0, box_seen=?, agree_at=COALESCE(agree_at, ?) WHERE sid=? AND box_pin IS NULL`).bind(await pinHash(sid, pin), tk, now(), now(), sid).run();
    if (!r.meta.changes) return { need: 'pin' };
    return { ok: true, token: tk, sid, agreed: true };
  }
  if (b.set) return { need: 'pin' };
  if (me.box_pin !== await pinHash(sid, pin)) {
    await db.prepare(`UPDATE people SET box_fail_n=CASE WHEN ? - COALESCE(box_fail_at,0) > 900000 THEN 1 ELSE COALESCE(box_fail_n,0)+1 END, box_fail_at=? WHERE sid=?`).bind(now(), now(), sid).run();
    return { status: 401, error: `PIN이 맞지 않아요. 잊었으면 ${s.contact}께 말해 초기화받아요.` };
  }
  const tk = me.box_token || newToken();
  await db.prepare(`UPDATE people SET box_fail_n=0, box_token=?, box_seen=? WHERE sid=?`).bind(tk, now(), sid).run();
  return { ok: true, token: tk, sid, agreed: !!me.agree_at };
}
/* 토큰이 그 학번(또는 선생님 T…)의 것인가 */
export async function festaWho(db, sid, tok) {
  if (!sid || !tok || String(tok).length < 10) return null;
  await init(db);
  const m = await db.prepare(`SELECT sid, agree_at FROM people WHERE sid=? AND box_token=?`).bind(sid, String(tok)).first();
  if (!m) return null;
  return { sid, ok: /^T\d{3}$/.test(sid) || !!m.agree_at };   // 선생님은 동의 대상이 아님
}
/* 토큰이 맞고, 학생이면 개인정보 동의까지 했는가 */
export async function festaAuth(db, sid, tok) {
  const w = await festaWho(db, sid, tok);
  return !!(w && w.ok);
}
/* 동의 저장 */
export async function festaAgree(db, sid, tok) {
  const w = await festaWho(db, sid, tok);
  if (!w) return false;
  await db.prepare(`UPDATE people SET agree_at=COALESCE(agree_at, ?) WHERE sid=?`).bind(now(), sid).run();
  return true;
}
/* 선생님 참여(T…): 이름+선생님 PIN을 확인한 뒤 토큰을 준다 */
export async function festaTeacherToken(db, sid) {
  await init(db);
  if (/^T\d{3}$/.test(sid)) await db.prepare(`UPDATE teachers SET seen_at=? WHERE id=?`).bind(now(), +sid.slice(1)).run();
  const me = await person(db, sid);
  const tk = me.box_token || newToken();
  await db.prepare(`UPDATE people SET box_token=?, box_seen=? WHERE sid=?`).bind(tk, now(), sid).run();
  return tk;
}
/* 관리: PIN 찾기·초기화·바꾸기. 바꾸면 토큰도 새로 → 그 학번으로 들어와 있던 휴대폰은 모두 로그아웃 */
export async function festaPinAdmin(db, b) {
  await init(db);
  const sid = String(b.sid || '').replace(/\D/g, '');
  if (!STU_RE.test(sid)) return { error: '학번 4자리를 넣어 주세요.' };
  const get = () => db.prepare(`SELECT * FROM people WHERE sid=?`).bind(sid).first();
  const info = (m) => ({ sid, has: !!(m && m.box_pin), locked: !!(m && m.box_fail_n >= 10 && now() - (m.box_fail_at || 0) < 15 * 60e3), fails: (m && m.box_fail_n) || 0, seen: (m && m.box_seen) || 0 });
  if (b.op === 'reset') {
    await db.prepare(`UPDATE people SET box_pin=NULL, box_token=NULL, box_fail_n=0, box_fail_at=NULL WHERE sid=?`).bind(sid).run();
    return { info: info(await get()), msg: `${sid}의 PIN을 초기화했어요. 학생이 다음에 들어올 때 새 PIN을 정해요.` };
  }
  if (b.op === 'set') {
    const pin = String(b.pin || '').trim();
    if (!/^\d{4}$/.test(pin)) return { info: info(await get()), error: '새 PIN은 숫자 4자리로 넣어 주세요.' };
    await person(db, sid);
    await db.prepare(`UPDATE people SET box_pin=?, box_token=?, box_fail_n=0, box_fail_at=NULL WHERE sid=?`).bind(await pinHash(sid, pin), newToken(), sid).run();
    return { info: info(await get()), msg: `${sid}의 PIN을 새로 바꿨어요. 학생에게 새 PIN을 알려 주세요.` };
  }
  const m = await get();
  return { info: info(m), msg: m && m.box_pin ? '' : '아직 PIN을 정하지 않은 학번이에요. 처음 들어올 때 학생이 정해요.' };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (!p.startsWith('/api/')) {
      if (p === '/admin') return env.ASSETS.fetch(new Request(new URL('/admin.html', url), req));
      if (p === '/wall') return env.ASSETS.fetch(new Request(new URL('/wall.html', url), req));
      if (p === '/queue') return env.ASSETS.fetch(new Request(new URL('/queue.html', url), req));
      if (p === '/poster') return env.ASSETS.fetch(new Request(new URL('/poster.html', url), req));
      if (p === '/promo') return env.ASSETS.fetch(new Request(new URL('/promo.html', url), req));
      if (p === '/t' || p === '/box') return env.ASSETS.fetch(new Request(new URL('/teacher.html', url), req));
      return env.ASSETS.fetch(req);
    }
    const db = env.DB;
    await init(db);
    const s = await settings(db);
    try {
      if (p.startsWith('/api/a/')) return admin(req, env, db, s, p, url);
      if (p.startsWith('/api/t/')) return teacher(req, db, s, p, url);
      if (p.startsWith('/api/b/')) return stuBox(req, db, s, p, url);   // 카드방이 닫힌 뒤에도 열린다

      if (p === '/api/wall') {
        const r = await db.prepare(`SELECT id, who, text, thumb, at FROM wall WHERE status='show' ORDER BY id DESC LIMIT 300`).all();
        return J({ event: s.event, school: s.school, cards: r.results });
      }
      if (p === '/api/info') return J({ wallApprove: !!+s.wallApprove, open: !!s.open, event: s.event, school: s.school, mock: !env.OPENROUTER_KEY,
        dates: s.dates, place: s.place, truck: s.truck, url: s.url, contact: s.contact, grades: s.grades, classes: s.classes,
        digital: !!(await db.prepare(`SELECT id FROM teachers WHERE hidden=0 LIMIT 1`).first()) });
      // 카드방 대기 화면(/queue): 접수 번호만 보인다
      if (p === '/api/board') {
        const w = await db.prepare(`SELECT id FROM cards WHERE printed_at IS NULL AND ${NOPRINT} ORDER BY id LIMIT 200`).all();
        const r = await db.prepare(`SELECT id FROM cards WHERE printed_at IS NOT NULL AND taken_at IS NULL AND ${NOPRINT} AND printed_at > ? ORDER BY printed_at DESC LIMIT 60`).bind(now() - 3 * 86400e3).all();
        return J({ event: s.event, waiting: w.results.map(x => x.id), ready: r.results.map(x => x.id) });
      }

      // AI 윈터 페스타 쿠폰함이 학번으로 묻는다: 우체통에 넣은 카드가 있나(참여 취소면 없음으로). 있다/없다만 돌려준다.
      if (p === '/api/festa') {
        const q = String(url.searchParams.get('sid') || '');
        const hit = /^(\d{4}|T\d{3})$/.test(q) && await db.prepare(`SELECT c.id FROM cards c LEFT JOIN people pp ON pp.sid=c.sid WHERE c.sid=? AND pp.canceled_at IS NULL AND c.rejected_at IS NULL LIMIT 1`).bind(q).first();
        const rej = !hit && /^(\d{4}|T\d{3})$/.test(q) ? await rejectedOf(db, q) : null;
        return new Response(JSON.stringify({ done: !!hit, rejected: rej }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
      }

      const b = await body(req);
      const sid = String(b.sid || '');
      const bad = sidOk(sid, s);
      if (bad) return J({ error: bad }, 400);
      // 2026-12-09 학번+PIN 로그인: AI 윈터 페스타에서 받은 토큰이 그 학번의 것이어야 한다
      { const w = await festaWho(db, sid, req.headers.get('x-t') || b.tok || '');
        if (!w) return J({ error: '로그인이 풀렸어요. AI 윈터 페스타 첫 화면에서 학번과 PIN으로 다시 들어와 주세요.', relogin: true }, 401);
        if (!w.ok) return J({ error: '개인정보 수집·이용에 동의해야 참여할 수 있어요. AI 윈터 페스타 첫 화면으로 돌아가 동의해 주세요.', needAgree: true }, 403); }
      if (!s.open) return J({ error: '지금은 카드방이 닫혀 있어요.' }, 403);
      const me = await person(db, sid);

      if (p === '/api/start') {
        const sv = await db.prepare(`SELECT sid FROM survey WHERE sid=?`).bind(sid).first();
        const okCard = await db.prepare(`SELECT id FROM cards WHERE sid=? AND rejected_at IS NULL LIMIT 1`).bind(sid).first();
        return J({ ok: true, askLeft: LIMIT.ask - me.ask_n, drawLeft: LIMIT.draw - me.draw_n, spellLeft: LIMIT.spell - (me.spell_n || 0), ticket: me.canceled_at ? null : me.ticket || null, surveyed: NO_SURVEY || !!sv, canceled: !!me.canceled_at, rejected: okCard ? null : await rejectedOf(db, sid) });
      }
      // 참여가 취소된 학생은 묻기·그리기·보내기를 할 수 없다(내 카드 상태 보기만 됨)
      if (me.canceled_at && p !== '/api/status') return J({ error: `참여가 취소되어 카드를 만들 수 없어요. ${s.contact}께 여쭤 주세요.`, canceled: true }, 403);

      if (p === '/api/ask') {
        const to = clean(b.to, 30), draft = String(b.draft || '').trim().slice(0, 1200);
        if (!to) return J({ error: '받는 사람을 먼저 써 주세요.' }, 400);
        if (draft.replace(/\s/g, '').length < 15) return J({ error: '먼저 직접 두세 문장을 써 주세요.' }, 400);
        if (me.ask_n >= LIMIT.ask) return J({ error: 'AI에게 물어볼 수 있는 횟수를 다 썼어요. 이제 스스로 다듬어 보세요.' }, 429);
        await db.prepare(`UPDATE people SET ask_n=ask_n+1 WHERE sid=?`).bind(sid).run();
        await db.prepare(`INSERT INTO usage (day, asks) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET asks=asks+1`).bind(day()).run();
        const r = await askAI(env, to, draft, +b.round || 1);
        return J({ ...r, askLeft: LIMIT.ask - me.ask_n - 1 });
      }

      // 내 카드가 인쇄되었나(학생 화면이 가끔 묻는다)
      if (p === '/api/status') {
        const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Boolean).slice(0, 20);
        const out = [];
        for (const id of ids) {
          const c = await db.prepare(`SELECT id, mode, printed_at, taken_at, tid, to_sid, to_class FROM cards WHERE id=? AND sid=?`).bind(id, sid).first();
          if (!c) continue;
          const mode = c.mode === 'digital' ? 'none' : (c.mode || 'front');
          let mail = null;
          if (c.to_class) { const m = await db.prepare(`SELECT id FROM mail WHERE card=?`).bind(id).first(); mail = { cls: 1, gone: !m, n: m ? (await db.prepare(`SELECT COUNT(*) n FROM mail_seen WHERE mail=? AND read_at IS NOT NULL`).bind(m.id).first()).n : 0 }; }
          else if (c.tid || c.to_sid || c.mode === 'digital') { const m = await db.prepare(`SELECT read_at FROM mail WHERE card=?`).bind(id).first(); mail = { read: !!(m && m.read_at), gone: !m }; }
          const ahead = c.printed_at || mode === 'none' ? 0 : (await db.prepare(`SELECT COUNT(*) n FROM cards WHERE printed_at IS NULL AND ${NOPRINT} AND id<?`).bind(id).first()).n;
          out.push({ id, mode, printed: !!c.printed_at, taken: !!c.taken_at, ahead, mail });
        }
        return J({ cards: out });
      }

      // 디지털로 받을 수 있는 선생님 명단(이름·과목만)
      if (p === '/api/teachers') {
        const r = await db.prepare(`SELECT id, name, info FROM teachers WHERE hidden=0 ORDER BY name`).all();
        return J({ teachers: r.results });
      }

      // 맞춤법: 고친 말은 주지 않고 '어디'만 돌려준다
      if (p === '/api/spell') {
        const text = String(b.text || '').slice(0, 1500);
        if (text.replace(/\s/g, '').length < 10) return J({ error: '조금 더 쓴 뒤에 확인해 보세요.' }, 400);
        if ((me.spell_n || 0) >= LIMIT.spell) return J({ error: `맞춤법 확인은 ${LIMIT.spell}번까지예요. 이제 스스로 살펴보세요.` }, 429);
        await db.prepare(`UPDATE people SET spell_n=COALESCE(spell_n,0)+1 WHERE sid=?`).bind(sid).run();
        await db.prepare(`INSERT INTO usage (day, spells) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET spells=COALESCE(spells,0)+1`).bind(day()).run();
        const spots = await spellAI(env, text);
        return J({ spots, spellLeft: LIMIT.spell - (me.spell_n || 0) - 1 });
      }

      if (p === '/api/draw') {
        const scene = clean(b.scene, 300), style = STYLES[b.style] ? b.style : 'watercolor';
        if (scene.replace(/\s/g, '').length < 8) return J({ error: '어떤 장면인지 조금 더 자세히 써 주세요.' }, 400);
        if (me.draw_n >= LIMIT.draw) return J({ error: '그림은 4번까지 그릴 수 있어요. 그린 것 중에서 골라 주세요.' }, 429);
        const u = await db.prepare(`SELECT images FROM usage WHERE day=?`).bind(day()).first();
        if (u && u.images >= +s.dayImages) return J({ error: '오늘 그릴 수 있는 그림 수를 다 썼어요. 내일 다시 와 주세요.' }, 429);
        await db.prepare(`UPDATE people SET draw_n=draw_n+1 WHERE sid=?`).bind(sid).run();
        await db.prepare(`INSERT INTO usage (day, images) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET images=images+1`).bind(day()).run();
        const r = await drawAI(env, scene, style);
        return J({ ...r, drawLeft: LIMIT.draw - me.draw_n - 1 });
      }

      if (p === '/api/send') {
        const image = String(b.image || '');
        if (!/^data:image\/(jpeg|png);base64,/.test(image) || image.length > 1_400_000) return J({ error: '앞면 그림을 다시 골라 주세요.' }, 400);
        const sender = clean(b.sender, 20);
        if (!sender) return J({ error: '카드 뒷면에 들어갈 보내는 사람 이름을 써 주세요.' }, 400);
        // mode는 인쇄만(안 함·앞면만·앞뒤). 선생님 우편함은 tid가 있으면 함께 간다(예전 화면의 digital은 인쇄 안 함 + 우편함).
        const mode = b.mode === 'digital' ? 'none' : ['front', 'both', 'none'].includes(b.mode) ? b.mode : 'front';
        const toSid = String(b.toSid || '').trim();
        if (toSid) { const bad2 = sidOk(toSid, s); if (bad2) return J({ error: '받는 친구 학번: ' + bad2 }, 400); if (toSid === sid) return J({ error: '내 학번에는 보낼 수 없어요. 받는 친구 학번을 확인해 주세요.' }, 400); }
        const toClass = String(b.toClass || '').trim();
        if (toClass) {
          const g = +toClass[0], c = +toClass.slice(1);
          if (!/^\d{2}$/.test(toClass) || !String(s.grades).split(',').map(Number).includes(g) || c < 1 || c > (+s.classes || 9)) return J({ error: '받는 반을 다시 골라 주세요.' }, 400);
        }
        const toMail = !!+b.tid || !!toSid || !!toClass;
        const src = b.src === 'upload' ? 'upload' : 'ai';
        const bodyText = mode === 'both' || toMail ? String(b.body || '').replace(/\r/g, '').trim().slice(0, 1500) : null;
        if (bodyText !== null && bodyText.replace(/\s/g, '').length < 10) return J({ error: mode === 'both' ? '안쪽에 인쇄할 글이 없어요.' : '보낼 글이 없어요.' }, 400);
        let tch = null;
        if (+b.tid) {
          tch = await db.prepare(`SELECT id, name FROM teachers WHERE id=? AND hidden=0`).bind(+b.tid || 0).first();
          if (!tch) return J({ error: '받으실 선생님을 명단에서 다시 골라 주세요.' }, 400);
        }
        if (toMail && image.length > 700_000) return J({ error: '그림이 너무 커요. 다시 골라 주세요.' }, 400);
        // 욕설·비방 거르기: 카드 글 전체 + 보내는 사람 + 게시판 글
        {
          const all = [String(b.check || b.body || ''), sender, b.wall ? String(b.wall.text || '') : ''].join('\n');
          const sc = await screenText(env, all);
          if (sc.block) {
            await db.prepare(`INSERT INTO screen (sid, at, reason, hit) VALUES (?,?,?,?)`).bind(sid, now(), sc.reason, sc.hit || '').run();
            return J({ error: `보내지 못했어요. ${sc.reason}${sc.hit ? ` (「${sc.hit}」)` : ''} 글쓰기로 돌아가 고친 뒤 다시 보내 주세요.`, screened: true }, 400);
          }
        }
        // 두 번째 카드부터는 설문을 다시 받지 않는다(첫 설문을 그대로 둠)
        const had = await db.prepare(`SELECT sid FROM survey WHERE sid=?`).bind(sid).first();
        const skipSurvey = NO_SURVEY || (had && !b.survey);
        const sv = b.survey || {}, ans = {};
        for (const it of ITEMS) {
          const v = sv[it.k];
          if (it.type === 'scale') ans[it.k] = Math.round(+v) || 0;
          else if (it.type === 'multi') ans[it.k] = (Array.isArray(v) ? v : []).filter(o => it.opts.includes(o));
          else if (it.type === 'one') ans[it.k] = it.opts.includes(v) ? v : '';
          else if (it.type === 'pickq') ans[it.k] = clean(v, 100);
          else ans[it.k] = clean(v, 400);
        }
        // 앞 답 때문에 보이지 않은 문항의 답은 남기지 않는다(예: 수업에서 '없다'인데 과목이 남은 것)
        for (const it of ITEMS) if (!shown(it, ans)) ans[it.k] = it.type === 'multi' ? [] : it.type === 'scale' ? 0 : '';
        const miss = skipSurvey ? '' : missing(ans, !!b.hasQuestions, src === 'ai');
        if (miss) return J({ error: '설문에 빠진 답이 있어요: ' + miss }, 400);
        const meta = b.meta || {};
        // 인쇄하지 않는 카드는 그림을 남기지 않고 바로 '끝'으로 둔다. 선생님 우편함 카드는 그림·글을 mail에 따로 둔다.
        const noPrint = mode === 'none';
        const ins = await db.prepare(`INSERT INTO cards (sid, sender, to_kind, style, image, ai, created_at, printed_at, src, mode, body, tid, to_sid, to_class) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .bind(sid, sender, clean(b.toKind, 10), clean(b.style, 12), noPrint ? null : image, env.OPENROUTER_KEY && src === 'ai' ? 1 : 0, now(), noPrint ? now() : null, src, mode, mode === 'both' ? bodyText : null, tch ? tch.id : null, !tch && toSid ? toSid : null, !tch && !toSid && toClass ? toClass : null).run();
        if (tch) await db.prepare(`INSERT INTO mail (card, tid, sid, sender, body, image, src, at) VALUES (?,?,?,?,?,?,?,?)`)
          .bind(ins.meta.last_row_id, tch.id, sid, sender, bodyText, image, src, now()).run();
        else if (toSid) await db.prepare(`INSERT INTO mail (card, to_sid, sid, sender, body, image, src, at) VALUES (?,?,?,?,?,?,?,?)`)
          .bind(ins.meta.last_row_id, toSid, sid, sender, bodyText, image, src, now()).run();
        else if (toClass) await db.prepare(`INSERT INTO mail (card, to_class, sid, sender, body, image, src, at) VALUES (?,?,?,?,?,?,?,?)`)
          .bind(ins.meta.last_row_id, toClass, sid, sender, bodyText, image, src, now()).run();
        if (!skipSurvey) await db.prepare(`INSERT INTO survey (sid, data, rounds, added, draws, at) VALUES (?,?,?,?,?,?) ON CONFLICT(sid) DO UPDATE SET data=excluded.data, rounds=excluded.rounds, added=excluded.added, draws=excluded.draws, at=excluded.at`)
          .bind(sid, JSON.stringify(ans), Math.min(9, +meta.rounds || 0), Math.max(-999, Math.min(2000, +meta.added || 0)), Math.min(9, +meta.draws || 0), now()).run();
        let ticket = me.ticket;
        if (!ticket) {
          const m = await db.prepare(`SELECT COALESCE(MAX(ticket),0)+1 AS n FROM people`).first();
          ticket = m.n;
          await db.prepare(`UPDATE people SET ticket=?, ticket_at=? WHERE sid=? AND ticket IS NULL`).bind(ticket, now(), sid).run();
          ticket = (await db.prepare(`SELECT ticket FROM people WHERE sid=?`).bind(sid).first()).ticket;
        }
        // 선생님 확인용(관리 '학생 카드' 탭): 글 전체와 작은 앞면 그림
        {
          const th = String((b.review && b.review.thumb) || (b.wall && b.wall.thumb) || '');
          const dest = tch ? tch.name + ' 선생님 우편함' : toSid ? toSid + ' 학생 우체통' : toClass ? `${toClass[0]}학년 ${toClass.slice(1)}반 우체통` : '';
          await db.prepare(`INSERT OR REPLACE INTO review (card, sid, sender, to_kind, dest, text, thumb, status, at) VALUES (?,?,?,?,?,?,?,NULL,?)`)
            .bind(ins.meta.last_row_id, sid, sender, clean(b.toKind, 10), dest, String(b.check || b.body || '').replace(/\r/g, '').slice(0, 1800), /^data:image\/jpeg;base64,/.test(th) && th.length < 200_000 ? th : null, now()).run();
        }
        let wall = null;
        if (b.wall) {
          const text = String(b.wall.text || '').replace(/\r/g, '').trim().slice(0, 1200);
          const thumb = String(b.wall.thumb || '');
          const who = b.wall.anon ? (sid[0] === 'T' ? '선생님' : `${sid[0]}학년 학생`) : sender;
          if (text.replace(/\s/g, '').length >= 10 && /^data:image\/jpeg;base64,/.test(thumb) && thumb.length < 200_000) {
            const st = +s.wallApprove ? 'wait' : 'show';
            await db.prepare(`INSERT INTO wall (sid, card, who, text, thumb, status, at) VALUES (?,?,?,?,?,?,?)`).bind(sid, ins.meta.last_row_id, who, text, thumb, st, now()).run();
            wall = st;
          }
        }
        return J({ ok: true, card: ins.meta.last_row_id, ticket, wall, mode, teacher: tch ? tch.name : null, toSid: !tch && toSid ? toSid : null, toClass: !tch && !toSid && toClass ? toClass : null });
      }
      return J({ error: 'not found' }, 404);
    } catch (e) {
      return J({ error: '잠시 문제가 생겼어요. 한 번 더 눌러 주세요.', detail: String(e.message || e).slice(0, 200) }, 500);
    }
  },
};

// ---------- 선생님 우편함 (/t) ----------
// 이름 + PIN 6자리로 들어오면 token을 준다. PIN을 새로 만들면 token도 바뀌어 예전 로그인은 풀린다.
// 보낸 학생은 학생이 쓴 From만 보인다(학번은 보이지 않음).
async function teacher(req, db, s, p, url) {
  const b = req.method === 'POST' ? await body(req) : {};
  if (p === '/api/t/login') {
    const name = clean(b.name, 20).replace(/\s/g, ''), pin = String(b.pin || '').trim();
    const rows = (await db.prepare(`SELECT * FROM teachers WHERE hidden=0`).all()).results.filter(t => t.name.replace(/\s/g, '') === name);
    if (!rows.length) return J({ error: `명단에 없는 이름이에요. ${s.contact}께 여쭤 주세요.` }, 400);
    // 같은 이름이 둘이면 PIN으로 가른다. 10번 틀리면 15분 잠금.
    const locked = rows.find(t => t.fail_n >= 10 && now() - (t.fail_at || 0) < 15 * 60e3);
    if (locked) return J({ error: 'PIN을 여러 번 틀려 15분 동안 잠겼어요. 잠시 뒤에 다시 해 주세요.' }, 429);
    let common = ''; try { const kv = await db.prepare(`SELECT v FROM festa_kv WHERE k='teacherPin'`).first(); common = String((kv && kv.v) || '').trim(); } catch (e) { /* 표 없음 */ }
    let t = null;   // 2026-12-09: 선생님마다 따로 된 옛 PIN은 쓰지 않음(공용 선생님 PIN만)
    if (!t && common && pin === common) {
      if (rows.length > 1) return J({ error: '같은 이름의 선생님이 여러 분이에요. 축제 사이트에서 [선생님 참여]로 들어가 감사 엽서 → 내 우체통 열기를 눌러 주세요.' }, 400);
      t = rows[0];
      if (!t.token) { t.token = newToken(); await db.prepare(`UPDATE teachers SET token=? WHERE id=?`).bind(t.token, t.id).run(); }
    }
    if (!t) {
      for (const x of rows) await db.prepare(`UPDATE teachers SET fail_n=CASE WHEN ? - COALESCE(fail_at,0) > 900000 THEN 1 ELSE fail_n+1 END, fail_at=? WHERE id=?`).bind(now(), now(), x.id).run();
      return J({ error: 'PIN이 맞지 않아요.' }, 401);
    }
    await db.prepare(`UPDATE teachers SET fail_n=0, seen_at=? WHERE id=?`).bind(now(), t.id).run();
    return J({ ok: true, token: t.token, name: t.name, info: t.info });
  }
  const tk = req.headers.get('x-t') || '';
  const t = tk.length >= 10 ? await db.prepare(`SELECT * FROM teachers WHERE token=? AND hidden=0`).bind(tk).first() : null;
  if (!t) return J({ error: '다시 들어와 주세요.' }, 401);
  if (p === '/api/t/mail') {
    await db.prepare(`UPDATE teachers SET seen_at=? WHERE id=?`).bind(now(), t.id).run();
    const r = await db.prepare(`SELECT id, card, sender, body, src, at, read_at FROM mail WHERE tid=? ORDER BY id DESC`).bind(t.id).all();
    return J({ name: t.name, info: t.info, event: s.event, school: s.school, mail: r.results });
  }
  if (p === '/api/t/img') {
    const m = await db.prepare(`SELECT image FROM mail WHERE id=? AND tid=?`).bind(+url.searchParams.get('id'), t.id).first();
    const mt = m && String(m.image).match(/^data:(image\/(?:jpeg|png));base64,(.*)$/);
    if (!mt) return new Response('', { status: 404 });
    const bin = Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0));
    return new Response(bin, { headers: { 'content-type': mt[1], 'cache-control': 'private, max-age=86400' } });
  }
  if (p === '/api/t/read') {
    await db.prepare(`UPDATE mail SET read_at=COALESCE(read_at, ?) WHERE id=? AND tid=?`).bind(now(), +b.id, t.id).run();
    return J({ ok: true });
  }
  if (p === '/api/t/del') {
    await db.prepare(`DELETE FROM mail WHERE id=? AND tid=?`).bind(+b.id, t.id).run();
    return J({ ok: true });
  }
  return J({ error: 'not found' }, 404);
}

// ---------- 학생 우체통(/box) ----------
// 학번 + PIN 4자리. 처음 열 때 학생이 PIN을 정한다(set). 잊으면 관리 화면에서 풀어 준다. 10번 틀리면 15분 잠금.
async function stuBox(req, db, s, p, url) {
  const b = req.method === 'POST' ? await body(req) : {};
  if (p === '/api/b/login') {
    const sid = String(b.sid || ''), pin = String(b.pin || '').trim();
    if (/^T\d{3}$/.test(sid)) return J({ error: '선생님은 축제 사이트에서 [선생님 참여](이름 + 선생님 PIN)로 들어와 감사 엽서 → [내 우체통 열기]를 눌러 주세요.' }, 400);
    const bad = sidOk(sid, s); if (bad) return J({ error: bad }, 400);
    const me = await person(db, sid);
    if (me.box_fail_n >= 10 && now() - (me.box_fail_at || 0) < 15 * 60e3) return J({ error: 'PIN을 여러 번 틀려 15분 동안 잠겼어요. 잠시 뒤에 다시 해 주세요.' }, 429);
    if (b.check) return J({ need: me.box_pin ? 'pin' : 'set' });   // 학번만 넣었을 때: PIN 칸을 고른다(틀린 횟수에 넣지 않음)
    if (!me.box_pin) {
      if (!b.set) return J({ need: 'set' });
      return J({ error: '처음이면 AI 윈터 페스타 첫 화면에서 학번을 등록(개인정보 동의·PIN 정하기)한 뒤 우체통을 열어 주세요.' }, 400);
      const tk = newToken();
      const r = await db.prepare(`UPDATE people SET box_pin=?, box_token=?, box_fail_n=0, box_seen=? WHERE sid=? AND box_pin IS NULL`).bind(await pinHash(sid, pin), tk, now(), sid).run();
      if (!r.meta.changes) return J({ error: '이미 PIN이 정해져 있어요. 다시 들어와 주세요.' }, 409);
      return J({ ok: true, token: tk, sid });
    }
    if (me.box_pin !== await pinHash(sid, pin)) {
      await db.prepare(`UPDATE people SET box_fail_n=CASE WHEN ? - COALESCE(box_fail_at,0) > 900000 THEN 1 ELSE COALESCE(box_fail_n,0)+1 END, box_fail_at=? WHERE sid=?`).bind(now(), now(), sid).run();
      return J({ error: `PIN이 맞지 않아요. 잊었으면 ${s.contact}께 여쭤 주세요.` }, 401);
    }
    const tk = me.box_token || newToken();
    await db.prepare(`UPDATE people SET box_fail_n=0, box_token=?, box_seen=? WHERE sid=?`).bind(tk, now(), sid).run();
    return J({ ok: true, token: tk, sid });
  }
  const tk = req.headers.get('x-t') || '';
  const me = tk.length >= 10 ? await db.prepare(`SELECT * FROM people WHERE box_token=?`).bind(tk).first() : null;
  if (!me) return J({ error: '다시 들어와 주세요.' }, 401);
  if (!/^T\d{3}$/.test(me.sid) && !me.agree_at) return J({ error: '개인정보 수집·이용에 동의해야 우체통을 열 수 있어요. AI 윈터 페스타 첫 화면에서 들어와 동의해 주세요.', needAgree: true }, 403);
  const tid = /^T\d{3}$/.test(me.sid) ? +me.sid.slice(1) : -1;   // 2026-12-09 축제 선생님 참여는 선생님 우편함 카드도 함께 봄
  if (p === '/api/b/mail') {
    await db.prepare(`UPDATE people SET box_seen=? WHERE sid=?`).bind(now(), me.sid).run();
    const r = await db.prepare(`SELECT m.id, m.card, m.sender, m.body, m.src, m.at, COALESCE(m.read_at, ms.read_at) read_at, m.to_class cls FROM mail m LEFT JOIN mail_seen ms ON ms.mail=m.id AND ms.sid=?
      WHERE m.to_sid=? OR m.tid=? OR (m.to_class=? AND m.sid<>? AND COALESCE(ms.del,0)=0) ORDER BY m.id DESC`).bind(me.sid, me.sid, tid, me.sid.slice(0, 2), me.sid).all();
    if (tid > 0) await db.prepare(`UPDATE teachers SET seen_at=? WHERE id=?`).bind(now(), tid).run();   // 관리 화면 '마지막 접속'
    const tr = tid > 0 ? await db.prepare(`SELECT name FROM teachers WHERE id=?`).bind(tid).first() : null;
    return J({ name: tr ? tr.name : me.sid, teacher: tid > 0, event: s.event, school: s.school, mail: r.results });
  }
  if (p === '/api/b/img') {
    const m = await db.prepare(`SELECT image FROM mail WHERE id=? AND (to_sid=? OR tid=? OR (to_class=? AND sid<>?))`).bind(+url.searchParams.get('id'), me.sid, tid, me.sid.slice(0, 2), me.sid).first();
    const mt = m && String(m.image).match(/^data:(image\/(?:jpeg|png));base64,(.*)$/);
    if (!mt) return new Response('', { status: 404 });
    const bin = Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0));
    return new Response(bin, { headers: { 'content-type': mt[1], 'cache-control': 'private, max-age=86400' } });
  }
  if (p === '/api/b/read') {
    await db.prepare(`UPDATE mail SET read_at=COALESCE(read_at, ?) WHERE id=? AND (to_sid=? OR tid=?)`).bind(now(), +b.id, me.sid, tid).run();
    if (await db.prepare(`SELECT id FROM mail WHERE id=? AND to_class=? AND sid<>?`).bind(+b.id, me.sid.slice(0, 2), me.sid).first())
      await db.prepare(`INSERT INTO mail_seen (mail, sid, read_at) VALUES (?,?,?) ON CONFLICT(mail, sid) DO UPDATE SET read_at=COALESCE(read_at, excluded.read_at)`).bind(+b.id, me.sid, now()).run();
    return J({ ok: true });
  }
  if (p === '/api/b/del') {
    await db.prepare(`DELETE FROM mail WHERE id=? AND (to_sid=? OR tid=?)`).bind(+b.id, me.sid, tid).run();
    // 반 카드는 반 친구들도 보므로 지우지 않고 내 우체통에서만 감춘다
    if (await db.prepare(`SELECT id FROM mail WHERE id=? AND to_class=?`).bind(+b.id, me.sid.slice(0, 2)).first())
      await db.prepare(`INSERT INTO mail_seen (mail, sid, del) VALUES (?,?,1) ON CONFLICT(mail, sid) DO UPDATE SET del=1`).bind(+b.id, me.sid).run();
    return J({ ok: true });
  }
  return J({ error: 'not found' }, 404);
}

// ---------- 관리 ----------
async function admin(req, env, db, s, p, url) {
  const pass = String(env.ADMIN_PASSWORD || '').trim();
  if (!pass || req.headers.get('x-pass') !== pass) return J({ error: '비밀번호가 맞지 않아요.' }, 401);
  const b = req.method === 'POST' ? await body(req) : {};

  if (p === '/api/a/summary') {
    const c = await db.prepare(`SELECT COUNT(*) n, SUM(printed_at IS NULL) wait FROM cards`).first();
    const w = await db.prepare(`SELECT SUM(status='wait') wait, SUM(status='show') shown FROM wall`).first();
    const t = await db.prepare(`SELECT COALESCE(SUM(ticket IS NOT NULL AND canceled_at IS NULL),0) issued, COUNT(given_at) given, COALESCE(SUM(ask_n>0 OR draw_n>0 OR ticket IS NOT NULL OR EXISTS(SELECT 1 FROM cards c WHERE c.sid=people.sid)),0) people, COUNT(canceled_at) canceled FROM people`).first();
    const u = await db.prepare(`SELECT * FROM usage ORDER BY day DESC LIMIT 14`).all();
    const rv = await db.prepare(`SELECT SUM(status IS NULL) wait FROM review`).first();
    return J({ settings: s, reviewWait: rv.wait || 0, cards: c.n || 0, wait: c.wait || 0, wallWait: w.wait || 0, wallShown: w.shown || 0, ...t, usage: u.results, mock: !env.OPENROUTER_KEY });
  }
  if (p === '/api/a/queue') {
    const r = await db.prepare(`SELECT id, sid, sender, to_kind, style, ai, src, mode, created_at, printed_at, ${url.searchParams.get('img') ? 'image, body' : "'' AS image"} FROM cards WHERE ${url.searchParams.get('done') ? 'printed_at IS NOT NULL' : 'printed_at IS NULL'} ORDER BY id LIMIT 60`).all();
    return J({ cards: r.results });
  }
  // 인쇄는 끝났고 아직 받아 가지 않은 카드
  if (p === '/api/a/ready') {
    const r = await db.prepare(`SELECT id, sid, sender, mode, printed_at FROM cards WHERE printed_at IS NOT NULL AND taken_at IS NULL AND ${NOPRINT} ORDER BY id LIMIT 300`).all();
    return J({ cards: r.results });
  }
  if (p === '/api/a/taken') {
    const ids = (b.ids || []).map(Number).filter(Boolean);
    for (const id of ids) await db.prepare(`UPDATE cards SET taken_at=? WHERE id=?`).bind(b.undo ? null : now(), id).run();
    return J({ ok: true });
  }
  // 결과 보고용 합계(카드 글·이름은 넣지 않는다)
  if (p === '/api/a/report') {
    const cards = await db.prepare(`SELECT CASE WHEN mode='digital' THEN 'none' ELSE COALESCE(mode,'front') END mode, COALESCE(src,'ai') src, to_kind, substr(sid,1,1) g, (tid IS NOT NULL OR mode='digital') mailed, COUNT(*) n FROM cards GROUP BY 1,2,3,4,5`).all();
    const ppl = await db.prepare(`SELECT COUNT(DISTINCT sid) n FROM cards`).first();
    const pg = await db.prepare(`SELECT substr(sid,1,1) g, COUNT(DISTINCT sid) n FROM cards GROUP BY 1`).all();
    const t = await db.prepare(`SELECT COALESCE(SUM(ticket IS NOT NULL AND canceled_at IS NULL),0) issued, COUNT(given_at) given, COUNT(canceled_at) canceled FROM people`).first();
    const w = await db.prepare(`SELECT COUNT(*) n FROM wall WHERE status='show'`).first();
    const u = await db.prepare(`SELECT SUM(asks) asks, SUM(images) images, SUM(COALESCE(spells,0)) spells, MIN(day) first, MAX(day) last FROM usage`).first();
    return J({ settings: s, cards: cards.results, people: ppl.n || 0, byGrade: pg.results, tickets: t, wall: w.n || 0, usage: u });
  }
  if (p === '/api/a/card') {
    const r = await db.prepare(`SELECT * FROM cards WHERE id=?`).bind(+url.searchParams.get('id')).first();
    return J({ card: r });
  }
  if (p === '/api/a/printed') {
    const ids = (b.ids || []).map(Number).filter(Boolean);
    for (const id of ids) await db.prepare(`UPDATE cards SET printed_at=?, image=NULL, body=NULL WHERE id=?`).bind(now(), id).run();
    return J({ ok: true, n: ids.length });
  }
  if (p === '/api/a/people') {
    const r = await db.prepare(`SELECT p.sid, p.ticket, p.ticket_at, p.given_at, p.ask_n, p.draw_n, p.canceled_at, p.cancel_note, (SELECT COUNT(*) FROM cards c WHERE c.sid=p.sid) cards FROM people p WHERE p.ask_n>0 OR p.draw_n>0 OR p.ticket IS NOT NULL OR EXISTS(SELECT 1 FROM cards c WHERE c.sid=p.sid) ORDER BY p.ticket IS NULL, p.ticket, p.sid`).all();
    return J({ people: r.results });
  }
  // 참여 취소: 교환권 무효, 게시판 글 숨김, 인쇄 전 카드는 대기에서 빼고 그림·글 지움, 선생님 우편함에 간 카드는 지움.
  // 되돌리기는 취소 표시만 푼다(지운 카드는 돌아오지 않음).
  if (p === '/api/a/cancel') {
    const sid = String(b.sid || '');
    if (!/^\d{4}$/.test(sid)) return J({ error: '학번이 맞지 않아요.' }, 400);
    await person(db, sid);
    if (b.undo) { await db.prepare(`UPDATE people SET canceled_at=NULL, cancel_note=NULL WHERE sid=?`).bind(sid).run(); return J({ ok: true }); }
    await db.prepare(`UPDATE people SET canceled_at=?, cancel_note=? WHERE sid=?`).bind(now(), clean(b.note, 100), sid).run();
    const w = await db.prepare(`UPDATE wall SET status='hide' WHERE sid=? AND status!='hide'`).bind(sid).run();
    const q = await db.prepare(`UPDATE cards SET printed_at=COALESCE(printed_at, ?), taken_at=COALESCE(taken_at, ?), image=NULL, body=NULL WHERE sid=? AND (printed_at IS NULL OR taken_at IS NULL)`).bind(now(), now(), sid).run();
    const m = await db.prepare(`DELETE FROM mail WHERE sid=?`).bind(sid).run();
    return J({ ok: true, wall: w.meta.changes || 0, cards: q.meta.changes || 0, mail: m.meta.changes || 0 });
  }
  if (p === '/api/a/give') {
    await db.prepare(`UPDATE people SET given_at=? WHERE sid=? AND ticket IS NOT NULL AND (? OR canceled_at IS NULL)`).bind(b.undo ? null : now(), String(b.sid), b.undo ? 1 : 0).run();
    return J({ ok: true });
  }
  if (p === '/api/a/survey') {
    const r = await db.prepare(`SELECT s.*, p.ticket FROM survey s LEFT JOIN people p ON p.sid=s.sid ORDER BY s.at`).all();
    return J({ rows: r.results.map(x => ({ ...x, data: JSON.parse(x.data || '{}') })) });
  }
  // 학생 카드 전체(2026-12-08): 글 전체·작은 앞면을 보고 통과·반려
  if (p === '/api/a/reviews') {
    const st = url.searchParams.get('st') || 'wait';
    const where = st === 'ok' ? `r.status='ok'` : st === 'reject' ? `r.status='reject'` : st === 'all' ? '1' : 'r.status IS NULL';
    const r = await db.prepare(`SELECT r.card, r.sid, r.sender, r.to_kind, r.dest, r.text, r.thumb, r.status, r.note, r.at, r.decided_at, pp.canceled_at FROM review r LEFT JOIN people pp ON pp.sid=r.sid WHERE ${where} ORDER BY r.card DESC LIMIT 400`).all();
    const n = await db.prepare(`SELECT SUM(status IS NULL) wait, SUM(status='ok') ok, SUM(status='reject') rej, COUNT(*) n FROM review`).first();
    return J({ list: r.results, count: n });
  }
  // 통과(ok)·반려(reject)·확인 전으로 되돌리기(wait). 반려하면: 인쇄 대기에서 빼고, 우체통·우편함에서 지우고, 게시판에서 숨기고,
  // 그 학생에게 살아 있는 카드가 더 없으면 페스타 쿠폰함의 감사 엽서 도장을 거둔다(이미 간식으로 바꾼 학생은 알려 줌).
  if (p === '/api/a/review') {
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Boolean).slice(0, 400);
    const st = ['ok', 'reject', 'wait'].includes(b.st) ? b.st : null;
    if (!ids.length || !st) return J({ error: '고른 카드가 없어요.' }, 400);
    const note = clean(b.note, 120);
    const warn = [];
    for (const id of ids) {
      const rv = await db.prepare(`SELECT card, sid, status FROM review WHERE card=?`).bind(id).first();
      if (!rv) continue;
      await db.prepare(`UPDATE review SET status=?, note=?, decided_at=?, seen_at=NULL WHERE card=?`).bind(st === 'wait' ? null : st, st === 'reject' ? note : null, now(), id).run();
      if (st === 'reject') {
        await db.prepare(`UPDATE cards SET rejected_at=?, printed_at=COALESCE(printed_at, ?), taken_at=COALESCE(taken_at, ?), image=NULL, body=NULL WHERE id=?`).bind(now(), now(), now(), id).run();
        const mm = await db.prepare(`SELECT id FROM mail WHERE card=?`).bind(id).all();
        for (const m of mm.results) await db.prepare(`DELETE FROM mail_seen WHERE mail=?`).bind(m.id).run();
        await db.prepare(`DELETE FROM mail WHERE card=?`).bind(id).run();
        await db.prepare(`UPDATE wall SET status='hide' WHERE card=?`).bind(id).run();
        const alive = await db.prepare(`SELECT id FROM cards WHERE sid=? AND rejected_at IS NULL LIMIT 1`).bind(rv.sid).first();
        if (!alive) {
          try {
            await db.prepare(`DELETE FROM festa_stamps WHERE sid=? AND id='thanks'`).bind(rv.sid).run();
            const d = await db.prepare(`SELECT exchanged_at FROM festa_done WHERE sid=?`).bind(rv.sid).first();
            if (d && d.exchanged_at) warn.push(`${rv.sid}: 이미 간식으로 바꾼 학생이에요`);
            else if (d) await db.prepare(`DELETE FROM festa_done WHERE sid=?`).bind(rv.sid).run();
            await db.prepare(`INSERT INTO festa_log (sid, ev, at) VALUES (?,?,?)`).bind(rv.sid, 'reject', now()).run();
          } catch (e) { /* 페스타 표가 아직 없으면 넘어감 */ }
        }
      } else if (rv.status === 'reject') {
        // 반려를 풀면 카드는 다시 살아난다(지운 우체통 카드·인쇄 대기는 돌아오지 않음). 도장은 학생이 쿠폰함을 열 때 다시 받는다.
        await db.prepare(`UPDATE cards SET rejected_at=NULL WHERE id=?`).bind(id).run();
      }
    }
    return J({ ok: true, n: ids.length, warn });
  }
  if (p === '/api/a/wall') {
    const r = await db.prepare(`SELECT * FROM wall ORDER BY status='wait' DESC, id DESC LIMIT 300`).all();
    return J({ cards: r.results });
  }
  if (p === '/api/a/screened') {
    const r = await db.prepare(`SELECT sid, at, reason, hit FROM screen ORDER BY id DESC LIMIT 200`).all();
    return J({ list: r.results });
  }
  if (p === '/api/a/wallall') {
    const r = await db.prepare(`UPDATE wall SET status='show' WHERE status='wait'`).run();
    return J({ ok: true, n: r.meta.changes || 0 });
  }
  if (p === '/api/a/wallset') {
    if (!['show', 'hide', 'wait'].includes(b.status)) return J({ error: 'bad' }, 400);
    await db.prepare(`UPDATE wall SET status=? WHERE id=?`).bind(b.status, +b.id).run();
    return J({ ok: true });
  }
  // 선생님 명단: 받은 카드 수만 보이고 글은 보이지 않는다
  if (p === '/api/a/teachers') {
    const r = await db.prepare(`SELECT t.id, t.name, t.info, t.pin, t.hidden, t.seen_at, (SELECT COUNT(*) FROM mail m WHERE m.tid=t.id) n, (SELECT COUNT(*) FROM mail m WHERE m.tid=t.id AND m.read_at IS NULL) unread FROM teachers t ORDER BY t.hidden, t.name`).all();
    return J({ teachers: r.results });
  }
  // 붙여 넣은 명단: 한 줄에 한 분, "이름, 과목·담임"(쉼표·탭으로 나눔). 이미 있는 (이름+설명)은 건너뛴다. 새 분은 PIN을 바로 만든다.
  if (p === '/api/a/tadd') {
    const have = new Set((await db.prepare(`SELECT name, info FROM teachers`).all()).results.map(t => t.name + '|' + (t.info || '')));
    const pins = new Set((await db.prepare(`SELECT pin FROM teachers WHERE pin IS NOT NULL`).all()).results.map(t => t.pin));
    let added = 0;
    for (const line of String(b.text || '').split(/\r?\n/).slice(0, 400)) {
      const [nm, ...rest] = line.split(/[,\t]/);
      const name = clean(nm, 20), info = clean(rest.join(' '), 30);
      if (!name || /^(이름|성명)$/.test(name) || have.has(name + '|' + info)) continue;
      let pin; do pin = newPin(); while (pins.has(pin)); pins.add(pin);
      await db.prepare(`INSERT INTO teachers (name, info, pin, token) VALUES (?,?,?,?)`).bind(name, info, pin, newToken()).run();
      have.add(name + '|' + info); added++;
    }
    return J({ ok: true, added });
  }
  if (p === '/api/a/tset') {
    const id = +b.id;
    if (b.act === 'pin') {
      const pins = new Set((await db.prepare(`SELECT pin FROM teachers WHERE pin IS NOT NULL`).all()).results.map(t => t.pin));
      let pin; do pin = newPin(); while (pins.has(pin));
      await db.prepare(`UPDATE teachers SET pin=?, token=?, fail_n=0 WHERE id=?`).bind(pin, newToken(), id).run();
    } else if (b.act === 'hide' || b.act === 'show') {
      await db.prepare(`UPDATE teachers SET hidden=? WHERE id=?`).bind(b.act === 'hide' ? 1 : 0, id).run();
    } else if (b.act === 'edit') {
      const name = clean(b.name, 20); if (!name) return J({ error: '이름이 비었어요.' }, 400);
      await db.prepare(`UPDATE teachers SET name=?, info=? WHERE id=?`).bind(name, clean(b.info, 30), id).run();
    } else if (b.act === 'del') {
      const n = (await db.prepare(`SELECT COUNT(*) n FROM mail WHERE tid=?`).bind(id).first()).n;
      if (n) return J({ error: '받은 카드가 있는 분은 지울 수 없어요. 숨기기를 써 주세요.' }, 400);
      await db.prepare(`DELETE FROM teachers WHERE id=?`).bind(id).run();
    } else return J({ error: 'bad' }, 400);
    return J({ ok: true });
  }
  // 문제가 생긴 카드의 보낸 학생 찾기(선생님이 알려 준 카드 번호로)
  if (p === '/api/a/boxreset') {
    return J({ error: '학생 PIN은 축제 관리 화면(#teacher)의 PIN 관리에서 관리자만 초기화할 수 있어요.' }, 403);   // 2026-12-09
    const sid = String(b.sid || '');
    if (!/^\d{4}$/.test(sid)) return J({ error: '학번이 맞지 않아요.' }, 400);
    const r = await db.prepare(`UPDATE people SET box_pin=NULL, box_token=NULL, box_fail_n=0 WHERE sid=?`).bind(sid).run();
    const n = (await db.prepare(`SELECT COUNT(*) n FROM mail WHERE to_sid=?`).bind(sid).first()).n;
    return J({ ok: true, changed: r.meta.changes || 0, mail: n });
  }
  if (p === '/api/a/mailwho') {
    const c = await db.prepare(`SELECT c.id, c.sid, c.sender, c.created_at, c.to_sid, c.to_class, t.name tname FROM cards c LEFT JOIN mail m ON m.card=c.id LEFT JOIN teachers t ON t.id=m.tid WHERE c.id=?`).bind(+url.searchParams.get('id')).first();
    return J({ card: c || null });
  }
  if (p === '/api/a/settings') {
    const keep = {};
    for (const k of Object.keys(DEFAULTS)) if (k in b) keep[k] = b[k];
    const next = { ...s, ...keep };
    await db.prepare(`INSERT INTO kv (k, v) VALUES ('settings', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v`).bind(JSON.stringify(next)).run();
    return J({ ok: true, settings: next });
  }
  return J({ error: 'not found' }, 404);
}
