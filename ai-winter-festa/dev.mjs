// 설치 없이 돌리는 미리보기 서버 (Node 22.5 이상의 node:sqlite로 D1을 흉내 낸다)
// node dev.mjs [포트] [DB 파일]     운영자 비밀번호는 test1234
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from './src/worker.js';
// AI 윈터 페스타 + 감사 엽서 공방(/card/) 미리보기. 카드방 관리 /card/admin, 비밀번호 test1234

const here = path.dirname(fileURLToPath(import.meta.url));
const port = +(process.argv[2] || 8792);
const dbFile = process.argv[3] || path.join(here, '..', '..', '_작업원본', 'AI윈터페스타', 'dev.sqlite');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

function d1(file) {
  const db = new DatabaseSync(file);
  const conv = a => a.map(v => v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  class Stmt {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...a) { return new Stmt(this.sql, a); }
    async first(col) { const r = db.prepare(this.sql).get(...conv(this.args)); if (!r) return null; return col ? r[col] : { ...r }; }
    async all() { return { results: db.prepare(this.sql).all(...conv(this.args)).map(r => ({ ...r })) }; }
    async run() { const r = db.prepare(this.sql).run(...conv(this.args)); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
  }
  return { prepare: sql => new Stmt(sql) };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml' };
const pub = here;
const ASSETS = {
  async fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p.endsWith('/')) p += 'index.html';
    let f = path.join(pub, p);
    if (!f.startsWith(pub)) return new Response('no', { status: 403 });
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('Not found', { status: 404 });
    return new Response(fs.readFileSync(f), { headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' } });
  },
};
const env = { DB: d1(dbFile), ASSETS, ADMIN_PASSWORD: 'test1234', OPENROUTER_KEY: process.env.OPENROUTER_KEY || '' };

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = new Request(`http://localhost:${port}${req.url}`, {
    method: req.method, headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });
  try {
    const out = await worker.fetch(r, env);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) { res.writeHead(500); res.end(String(e && e.stack || e)); }
}).listen(port, () => console.log(`미리보기: http://localhost:${port}  (감사 엽서 공방 /card/, 관리 /card/admin, 비밀번호 test1234, DB ${dbFile})`));
