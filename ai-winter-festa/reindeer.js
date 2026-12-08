/* 지도 위 동글이 친구(2026-12-07): 이름표를 누르면 지도 속 흰 동글이(파란 목도리)가 통통 뛰어 그 부스로 간 뒤 체험이 열린다.
   처음엔 루돌프였다가 교사 요청으로 지도 그림의 캐릭터로 바꿈. Three.js(r128, cdnjs)로 도형을 이어 붙여 만든 작은 3D 인형을 지도 위 투명한 캔버스에 그린다.
   three.js를 못 받거나 '동작 줄이기' 설정이면 캐릭터 없이 예전처럼 바로 넘어간다.
   app.js는 window.Rudolph.runTo(x%, y%)가 있으면 그것을 기다렸다가 화면을 넘긴다. */
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const map = document.getElementById('map');
  if (!map) return;
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  s.async = true;
  s.onload = start;
  document.head.appendChild(s);

  function start() {
    const T = window.THREE;
    if (!T) return;
    let renderer;
    try { renderer = new T.WebGLRenderer({ alpha: true, antialias: true }); } catch (e) { return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const cv = renderer.domElement;
    cv.className = 'rudolph';
    cv.setAttribute('aria-hidden', 'true');
    map.insertBefore(cv, document.getElementById('pins'));   // 이름표 아래, 그림 위

    const scene = new T.Scene();
    const cam = new T.OrthographicCamera(0, 1, 0, -1, -500, 500);
    scene.add(new T.HemisphereLight(0xffffff, 0xb7c9e4, 0.78));   // 2026-12-08 교사 의견 '경계가 너무 구분돼': 테두리 없이 부드러운 빛으로만
    scene.add(new T.AmbientLight(0xfff4ea, 0.22));
    const sun = new T.DirectionalLight(0xfff6ee, 0.5);
    sun.position.set(-2, 3, 4);
    scene.add(sun);

    /* ── 흰 동글이 친구 만들기(지도 속 얼굴 없는 하얀 사람, 파란 목도리. 단위: 키 ≈ 2.3) ──
       2026-12-08 교사 의견 "도형을 뭉쳐 놓은 느낌": 몸과 머리를 한 덩어리로 돌려 깎고(목이 살짝 잘록), 팔다리는 끝이 둥근 막대로 몸에 묻히게 붙였다. */
    const toon = (c, sh = 14) => new T.MeshPhongMaterial({ color: c, shininess: sh, specular: 0x2a2a2a, transparent: true });
    const WHITE = toon(0xffffff), BLUE = toon(0x3d8be0), EYE = toon(0x2b2f3a, 60), CHEEK = toon(0xffa3b5, 4);
    const MATS = [WHITE, BLUE, EYE, CHEEK];
    /* 남색 테두리: 면을 바깥쪽으로 조금 부풀린 껍데기의 뒷면만 칠한다(모양이 어떻든 두께가 고름) */
    function line(m, th = 0.055) {
      const g = m.geometry.clone();
      g.computeVertexNormals();
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * th, p.getY(i) + n.getY(i) * th, p.getZ(i) + n.getZ(i) * th);
      return m;   // 2026-12-08: 남색 테두리 껍데기는 더 붙이지 않음(옛 판 _작업원본/AI윈터페스타/reindeer_before_soft.js)
    }
    const lathe = (pts, m) => new T.Mesh(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 28), m);
    /* 끝이 둥근 막대(위 끝이 0, 아래로 len만큼) */
    function stick(r, len, m) {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push([Math.max(0.001, r * Math.cos(a)), -len + r * Math.sin(a)]); }
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push([Math.max(0.001, r * Math.cos(a)), r * Math.sin(a)]); }
      return lathe(pts, m);
    }

    const deer = new T.Group();      // 자리·방향
    const bod = new T.Group();       // 걸을 때 몸 흔들림
    deer.add(bod);
    /* 몸+머리 한 덩어리: 아래 둥근 몸 → 잘록한 목 → 큰 동그란 머리 */
    const prof = [[0.001, 0.3], [0.22, 0.32], [0.38, 0.4], [0.47, 0.55], [0.5, 0.72], [0.47, 0.9], [0.38, 1.04]];
    const HC = 1.68, HR = 0.6;
    for (let i = 0; i <= 14; i++) { const a = -1.05 + (i / 14) * (Math.PI / 2 + 1.05); prof.push([Math.max(0.001, HR * Math.cos(a)), HC + HR * Math.sin(a)]); }
    const body = line(lathe(prof, WHITE)); bod.add(body);
    const head = new T.Group(); head.position.set(0, HC, 0); bod.add(head);   // (머리 갸웃은 몸 전체로)
    /* 얼굴: 작은 눈 둘과 발그레한 볼(앞은 +x 쪽) */
    for (const z of [0.2, -0.2]) {
      const e = new T.Mesh(new T.SphereGeometry(0.075, 16, 12), EYE); e.position.set(HR * 0.93, 0.04, z); e.scale.set(0.55, 1.15, 1); head.add(e);
      const c = new T.Mesh(new T.SphereGeometry(0.1, 16, 12), CHEEK); c.position.set(HR * 0.86, -0.13, z * 1.6); c.scale.set(0.35, 0.6, 1); head.add(c);
    }
    const legs = [], arms = [];
    for (const z of [0.2, -0.2]) {
      const g = new T.Group(); g.position.set(0, 0.5, z);
      g.add(line(stick(0.16, 0.34, WHITE)));
      bod.add(g); legs.push(g);
    }
    for (const z of [0.4, -0.4]) {
      const g = new T.Group(); g.position.set(0, 0.95, z);
      g.add(line(stick(0.12, 0.42, WHITE)));
      g.rotation.x = z > 0 ? 0.3 : -0.3;
      bod.add(g); arms.push(g);
    }
    const scarf = line(new T.Mesh(new T.TorusGeometry(0.36, 0.11, 12, 28), BLUE), 0.045); scarf.position.set(0, 1.1, 0); scarf.rotation.x = Math.PI / 2; bod.add(scarf);
    const tailS = new T.Group(); tailS.position.set(-0.3, 1.06, 0.16); bod.add(tailS);   // 등 뒤로 늘어진 목도리 끝
    const tail = line(stick(0.1, 0.3, BLUE), 0.045); tail.rotation.z = -0.5; tailS.add(tail);

    const shadow = new T.Mesh(new T.CircleGeometry(0.75, 24), new T.MeshBasicMaterial({ color: 0x1b2a4a, transparent: true, opacity: 0.18 }));
    shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.2, 1, 0.55);
    scene.add(shadow);
    scene.add(deer);
    deer.rotation.x = 0.42;    // 위에서 내려다보는 느낌

    /* 걸어간 자리에 남는 발자국(천천히 사라짐) */
    const prints = [];
    const printGeo = new T.CircleGeometry(1, 14);
    function stepPrint(x, y, side) {
      const p = new T.Mesh(printGeo, new T.MeshBasicMaterial({ color: 0x5f86b5, transparent: true, opacity: 0.5 }));
      p.position.set(x + side * U * 0.14, y - U * 0.02 + side * U * 0.05, 2);
      p.scale.set(U * 0.1, U * 0.065, 1);
      p.userData.t = 0;
      scene.add(p); prints.push(p);
      if (prints.length > 60) { const o = prints.shift(); scene.remove(o); o.material.dispose(); }
    }

    /* ── 지도 좌표(%) → 장면 좌표 ── */
    let W = 1, H = 1, U = 1;   // U: 사슴 한 단위의 화면 크기(px)
    function size() {
      W = map.clientWidth; H = map.clientHeight;
      if (!W || !H) return;
      renderer.setSize(W, H, false);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      cam.left = 0; cam.right = W; cam.top = 0; cam.bottom = -H; cam.updateProjectionMatrix();
      U = W * 0.04;
      deer.scale.setScalar(U); shadow.scale.set(1.2 * U, U, 0.55 * U);
    }
    const P = (xp, yp) => ({ x: (xp / 100) * W, y: -(yp / 100) * H });

    /* 지도 그림의 길(가로·세로 %). 캐릭터는 이 점들을 잇는 길로만 걷고, 부스마다 입구 앞(door)에 선다.
       콘텐츠존과 위쪽 마당은 한옥 정자와 보라 천막 사이 좁은 틈(ln1–ln2)으로 이어지고, 그 틈을 지날 땐 반쯤 흐려진다(천막 뒤로 지나가는 느낌). */
    /* 지도 5판(2026-12-08, 그림 위에 하늘 280px을 덧대어 세로 %는 1816 기준): 아래 입구 → 콘텐츠존 → (한옥 정자 뒤로) 탐구존 → 소원트리 광장 → AI 도구존 → 필수존 → 맨 위 WINTER CAFE */
    const N = {
      stairs: [49, 97.5], gate: [49, 93.2], pl: [38, 93.7], pr: [61, 93.7], h1: [46, 79.7], a1: [45, 71.2], tp: [43, 65.3], a2: [56, 57.4], tr: [62, 64.7],
      a3: [47, 48.4], a4: [54, 42.5],
      paper: [30, 92.8], webtoon: [49, 91.1], detect: [69, 92.8], comment: [38, 74.6], frame: [57, 77.6], tree: [48, 66.2],
      pitch: [37, 55.2], study: [62, 56.9], thanks: [41, 44.2], survey: [61, 45], passport: [56, 34.9]
    };
    const E = [['stairs', 'gate'], ['gate', 'webtoon'], ['gate', 'pl'], ['pl', 'paper'], ['gate', 'pr'], ['pr', 'detect'],
      ['gate', 'h1', 1], ['h1', 'comment'], ['h1', 'frame'], ['h1', 'a1'], ['a1', 'tp'], ['tp', 'tree'], ['tree', 'tr'], ['tr', 'a2'],
      ['a2', 'pitch'], ['a2', 'study'], ['a2', 'a3'], ['a3', 'thanks'], ['a3', 'a4'], ['a4', 'survey'], ['a4', 'passport']];
    const ADJ = {}; for (const k in N) ADJ[k] = [];
    for (const [p, q, h] of E) { ADJ[p].push([q, !!h]); ADJ[q].push([p, !!h]); }
    const dist = (p, q) => Math.hypot((N[p][0] - N[q][0]) * W / 100, (N[p][1] - N[q][1]) * H / 100);
    function route(from, to) {          // 가장 짧은 길(점이 몇 개 없어 단순하게)
      const d = { [from]: 0 }, prev = {}, done = new Set();
      for (;;) {
        let u = null; for (const k in d) if (!done.has(k) && (u === null || d[k] < d[u])) u = k;
        if (u === null || u === to) break; done.add(u);
        for (const [v] of ADJ[u]) { const nd = d[u] + dist(u, v); if (d[v] === undefined || nd < d[v]) { d[v] = nd; prev[v] = u; } }
      }
      const out = [to]; while (out[0] !== from && prev[out[0]]) out.unshift(prev[out[0]]);
      return out;
    }
    const hidden = (p, q) => ADJ[p].some(([v, h]) => v === q && h);

    let node = 'gate';
    let at = { x: N.gate[0], y: N.gate[1] };   // 지금 자리(%)
    let face = 1;                    // 1 오른쪽, -1 왼쪽
    let run = null;                  // {segs, len, t0, dur, steps, res, end}
    let lastHop = 0;

    function runTo(id) {
      if (!visible() || !N[id]) return Promise.resolve();
      const names = route(node, id);
      const pts = names.map((k) => P(N[k][0], N[k][1]));
      pts[0] = P(at.x, at.y);
      const segs = []; let len = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push({ a: pts[i - 1], b: pts[i], l, s: len, h: hidden(names[i - 1], names[i]) }); len += l; }
      node = id;
      if (!len) return Promise.resolve();
      const dur = Math.max(900, Math.min(4200, len / (W * 0.00028)));   // 천천히 걷기(교사 의견 2026-12-08)
      return new Promise((res) => { run = { segs, len, t0: performance.now(), dur, steps: Math.max(2, Math.round(len / (U * 0.5))), res, end: { x: N[id][0], y: N[id][1] } }; wake(); });
    }

    let raf = 0, alive = true;
    const visible = () => document.getElementById('v-home')?.classList.contains('on') && !document.hidden;
    function wake() { if (!raf && visible()) raf = requestAnimationFrame(tick); }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('hashchange', () => setTimeout(() => { size(); wake(); }, 60));
    new ResizeObserver(() => { size(); wake(); }).observe(map);

    function tick(now) {
      raf = 0;
      if (!alive || !visible()) return;
      const t = now / 1000;
      let pos = P(at.x, at.y), lift = 0, swing = 0, sway = 0, fade = 1;
      if (run) {
        const k = Math.min(1, (now - run.t0) / run.dur);
        const ee = 0.7 * k + 0.3 * k * k * (3 - 2 * k);   // 처음·끝만 살짝 부드럽게, 가운데는 고른 걸음
        const dpx = Math.min(1, ee) * run.len;
        const sg = run.segs.find((q) => dpx <= q.s + q.l) || run.segs[run.segs.length - 1];
        const f = sg.l ? Math.min(1, (dpx - sg.s) / sg.l) : 1;
        pos = { x: sg.a.x + (sg.b.x - sg.a.x) * f, y: sg.a.y + (sg.b.y - sg.a.y) * f };
        at = { x: pos.x / W * 100, y: -pos.y / H * 100 };
        if (Math.abs(sg.b.x - sg.a.x) > 3) face = sg.b.x > sg.a.x ? 1 : -1;
        fade = sg.h ? 0.3 : 1;
        const sp = Math.min(1, ee) * run.steps;               // 지금까지 걸음 수
        const ph = sp % 1;
        lift = Math.abs(Math.sin(ph * Math.PI)) * U * 0.07;   // 걸음마다 아주 살짝 들썩
        swing = Math.sin(sp * Math.PI) * 0.45;
        sway = Math.sin(sp * Math.PI) * 0.06;
        const stepNo = Math.floor(sp);
        if (stepNo !== lastHop && !sg.h) { lastHop = stepNo; stepPrint(pos.x, pos.y, stepNo % 2 ? 1 : -1); }
        if (k >= 1) { at = run.end; fade = 1; const r = run.res; run = null; lastHop = 0; setTimeout(r, 150); }
      } else {
        lift = (Math.sin(t * 2) * 0.5 + 0.5) * U * 0.02;          // 가만히 서서 숨쉬기
        sway = Math.sin(t * 1.3) * 0.03;
      }
      deer.position.set(pos.x, pos.y + lift, 10);
      deer.rotation.y = face > 0 ? -0.55 : Math.PI + 0.55;
      bod.rotation.x = sway;
      legs.forEach((l, i) => { l.rotation.z = (i % 2 ? 1 : -1) * swing; });
      arms.forEach((a, i) => { a.rotation.z = (i % 2 ? -1 : 1) * swing * 0.7; });
      tailS.rotation.z = -0.15 + Math.sin(t * 3) * 0.08 - (run ? 0.25 : 0);
      shadow.position.set(pos.x, pos.y - U * 0.05, 5);
      shadow.scale.set(1.2 * U, U, 0.55 * U);
      for (let i = prints.length - 1; i >= 0; i--) {
        const p = prints[i]; p.userData.t += 1 / 60;
        p.material.opacity = Math.max(0, 0.5 - Math.max(0, p.userData.t - 2) * 0.25);
        if (p.userData.t > 4) { scene.remove(p); p.material.dispose(); prints.splice(i, 1); }
      }
      MATS.forEach((m) => { m.opacity = fade; }); shadow.material.opacity = 0.18 * fade;
      renderer.render(scene, cam);
      raf = requestAnimationFrame(tick);
    }
    size();
    wake();
    window.Rudolph = { runTo, home: () => { node = 'gate'; at = { x: N.gate[0], y: N.gate[1] }; wake(); } };
  }
})();
