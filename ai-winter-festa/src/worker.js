// AI 윈터 페스타 Worker: 축제 화면은 정적 파일, /card/ 아래는 감사 엽서 공방(카드방 코드, 데이터는 이 Worker의 D1).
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

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/card') return Response.redirect(url.origin + '/card/' + url.search, 301);
    if (url.pathname.startsWith('/card/')) {
      const u = new URL(url);
      u.pathname = url.pathname.slice(5);
      return card.fetch(new Request(u, req), cardEnv(env));
    }
    return env.ASSETS.fetch(req);
  },
};
