// 오프닝(2026-12-02, 교사 요청 "판별앱처럼, 지금은 밋밋"): 첫 화면 앞에 7초쯤.
// 앱이 하는 일 그대로 — 엽서에 내 손으로 '고마워요'를 쓰고 → 봉투에 넣어 우표·소인 → 우체통에 쏙 → 제목.
// 그림은 앱에 있는 것만 쓴다(art/env_open·env_closed·stamp3·postbox). 누르면 언제든 건너뛰고, 움직임 줄이기 설정이면 나오지 않는다.
window.playOpening = function (opt = {}) {
  const done = () => { opt.onDone && opt.onDone(); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const vw = innerWidth || 375, vh = innerHeight || 700;
  const W = Math.round(Math.min(vw * .8, 340, vh * .5)), H = Math.round(W * .68);
  const cY = vh * .40;
  const EW = Math.round(W * .95), EOH = EW * 606 / 640, ECH = EW * 374 / 640;
  const envTop = vh * .55 - EOH / 2;
  const BW = Math.round(Math.min(vw * .4, 160, vh * .24)), BH = BW * 520 / 350;
  const k = EW * .78 / W;                       // 봉투에 들어갈 때 엽서 크기
  const closedCY = envTop + EOH - ECH / 2;      // 닫힌 봉투 가운데
  const slotX = vw / 2, slotY = vh - BH + BH * .29;
  const T = Math.round(Math.min(vw * .115, 54));
  const title = ['마음으로', '전하는 카드방'];

  const root = document.createElement('div');
  root.className = 'op'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '오프닝. 누르면 건너뜁니다');
  root.innerHTML = `<style>
.op{position:fixed;inset:0;z-index:9999;background:var(--bg,#faf8f5);overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent}
.op:before,.op:after{content:"";position:absolute;left:0;right:0;height:6px;background:repeating-linear-gradient(135deg,#e0352b 0 12px,#faf8f5 12px 18px,#1d1d1f 18px 30px,#faf8f5 30px 36px)}
.op:before{top:0}.op:after{bottom:0}
.op *{position:absolute;margin:0;box-sizing:border-box}
.op-card{left:${vw / 2 - W / 2}px;top:${cY - H / 2}px;width:${W}px;height:${H}px;background:#fff;border-radius:${W * .03}px;
  box-shadow:0 1px 0 #ece7e0,0 18px 36px -18px rgba(29,29,31,.35);transform-origin:50% 50%;
  background-image:repeating-linear-gradient(#fff 0 ${H * .27 - 1}px,#efe9e1 ${H * .27 - 1}px ${H * .27}px);background-position:0 ${H * .06}px}
.op-card:before{content:"";position:absolute;inset:${W * .025}px;border:1.5px solid rgba(224,53,43,.35);border-radius:${W * .02}px}
.op-card .st{right:${W * .05}px;top:${W * .05}px;width:${W * .15}px;transform:rotate(6deg)}
.op-card .ln{left:${W * .08}px;white-space:nowrap;font-family:'Nanum Pen Script',cursive;line-height:1;clip-path:inset(-20% 100% -20% 0)}
.op-card .l1{top:${H * .14}px;font-size:${W * .085}px;color:#e0352b}
.op-card .l2{top:${H * .36}px;font-size:${W * .25}px;color:#1d1d1f}
.op-card .ht{left:${W * .74}px;top:${H * .5}px;font-size:${W * .13}px;color:#e0352b;opacity:0;font-family:'Nanum Pen Script',cursive;line-height:1}
.op-pen{left:0;top:0;width:${W * .3}px;height:${W * .3}px;opacity:0;pointer-events:none;transform-origin:0 100%}
.op-env{left:${vw / 2 - EW / 2}px;top:${envTop}px;width:${EW}px;height:${EOH}px;opacity:0;transform-origin:50% ${EOH - ECH / 2}px}
.op-env img{left:0;width:100%;display:block}
.op-env .eo{top:0}
.op-pk{left:${vw / 2 - EW / 2}px;top:${envTop + EOH * .38}px;width:${EW}px;height:${EOH * .62}px;overflow:hidden;opacity:0}.op-pk img{left:0;bottom:0;width:100%}
.op-env .ec{bottom:0;opacity:0}
.op-env .es{left:auto;right:${EW * .07}px;top:${EOH - ECH + ECH * .1}px;width:${EW * .17}px;opacity:0}
.op-env .pm{right:${EW * .25}px;top:${EOH - ECH + ECH * .16}px;width:${EW * .21}px;height:${EW * .21}px;border:2.5px solid #1d1d1f;border-radius:50%;opacity:0;
  display:grid;place-items:center;text-align:center;font:800 ${EW * .036}px/1.15 var(--sans,sans-serif);color:#1d1d1f}
.op-box{left:${vw / 2 - BW / 2}px;top:${vh - BH}px;width:${BW}px;transform-origin:50% 100%;transform:translateY(${BH + 30}px)}
.op-box img{position:static;width:100%;display:block}
.op-glow{left:${vw / 2 - BW * .32}px;top:${slotY - 9}px;width:${BW * .64}px;height:18px;border-radius:9px;background:#ffd25a;filter:blur(7px);opacity:0}
.op-bit{left:${slotX}px;top:${slotY}px;width:8px;height:12px;border-radius:2px}
.op-tt{left:0;right:0;top:${vh * .13}px;text-align:center}
.op-tt *{position:static}
.op-tag{display:inline-block;background:#e0352b;color:#fff;font:800 ${Math.max(12, T * .3)}px/1 var(--sans,sans-serif);padding:.5em 1em;border-radius:99px;letter-spacing:.04em;opacity:0}
.op-h{margin-top:${T * .35}px;font:800 ${T}px/1.18 var(--sans,sans-serif);letter-spacing:-.04em;color:#1d1d1f}
.op-h span{display:block}.op-h i{display:inline-block;font-style:normal;opacity:0;white-space:pre}
.op-sub{margin-top:${T * .35}px;font:700 ${Math.max(14, T * .34)}px/1.4 var(--sans,sans-serif);color:#6b6b70;opacity:0}
.op-sub b{color:#e0352b}
.op-box{z-index:2}.op-env{z-index:3}.op-card{z-index:4}.op-pk{z-index:5}.op-pen,.op-bit{z-index:6}.op-glow{z-index:3}.op-tt{z-index:7}
.op-skip{right:14px;top:16px;border:0;background:rgba(29,29,31,.08);color:#1d1d1f;border-radius:99px;padding:8px 14px;font:700 13px/1 var(--sans,sans-serif);cursor:pointer;z-index:5}
</style>
<div class="op-card"><img class="st" src="art/stamp3.png" alt=""><p class="ln l1">To. 고마운 당신에게</p><p class="ln l2">고마워요</p><p class="ht">♥</p></div>
<div class="op-pk"><img src="art/env_open.png" alt=""></div>
<div class="op-env"><img class="eo" src="art/env_open.png" alt=""><img class="ec" src="art/env_closed.png" alt="">
  <img class="es" src="art/stamp3.png" alt=""><div class="pm">마음<br>우체국<br>2026</div></div>
<svg class="op-pen" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(-40 6 94)"><rect x="6" y="84" width="84" height="16" rx="3" fill="#e0352b"/><rect x="74" y="84" width="16" height="16" fill="#1d1d1f"/><path d="M6 84 L-12 92 L6 100Z" fill="#f2d3a8"/><path d="M-6 89.3 L-12 92 L-6 94.7Z" fill="#1d1d1f"/></g></svg>
<div class="op-glow"></div>
<div class="op-box"><img src="art/postbox.png" alt=""></div>
<div class="op-tt"><span class="op-tag">경포 마음 우체국</span><h1 class="op-h">${title.map(l => `<span>${[...l].map(c => `<i>${esc(c)}</i>`).join('')}</span>`).join('')}</h1>
  <p class="op-sub">${opt.dates ? `<b>${esc(opt.dates)}</b><br>` : ''}한 해 동안 고마웠던 사람에게, 카드 한 장</p></div>
<button class="op-skip" type="button">건너뛰기 ▶▶</button>`;
  document.body.appendChild(root);
  const q = s => root.querySelector(s);
  let over = false;
  const anims = [];
  const A = (el, kf, dur, at, o = {}) => { if (over) return; const a = el.animate(kf, { duration: dur, delay: at, fill: 'forwards', easing: 'cubic-bezier(.4,0,.2,1)', ...o }); anims.push(a); return a; };
  const finish = () => {
    if (over) return; over = true;
    const f = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: 'forwards' });
    f.onfinish = () => { anims.forEach(a => a.cancel()); root.remove(); done(); };
    setTimeout(() => { if (root.isConnected) { root.remove(); done(); } }, 900);   // 화면이 멈춰도 넘어가게
  };
  root.addEventListener('click', finish);

  const go = () => {
    if (over) return;
    const card = q('.op-card'), pen = q('.op-pen'), env = q('.op-env');
    // 1. 엽서가 놓이고, 펜이 글씨를 쓴다(왼쪽부터 드러냄)
    A(card, [{ opacity: 0, transform: 'translateY(30px) rotate(-4deg) scale(.92)' }, { opacity: 1, transform: 'rotate(-1.5deg)' }], 520, 0, { easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'both' });
    const cr = card.getBoundingClientRect();
    const pw = W * .3;
    const write = (el, at, dur, fill) => {
      const w = el.scrollWidth, h = el.offsetHeight, x0 = cr.left + el.offsetLeft, y0 = cr.top + el.offsetTop + h * .8;
      A(el, [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0% -20% 0)' }], dur, at, { easing: 'linear' });
      const n = 6, kf = [];
      for (let i = 0; i <= n; i++) kf.push({ transform: `translate(${x0 + w * i / n}px, ${y0 - pw - (i % 2 ? h * .18 : 0)}px)` });
      A(pen, kf, dur, at, { easing: 'linear', fill });
    };
    A(pen, [{ opacity: 0 }, { opacity: 1 }], 200, 380);
    write(q('.l1'), 450, 520, 'both');
    write(q('.l2'), 1050, 950, 'forwards');
    A(q('.ht'), [{ opacity: 0, transform: 'scale(2.2) rotate(-20deg)' }, { opacity: 1, transform: 'rotate(8deg)' }], 300, 2020, { easing: 'cubic-bezier(.3,1.6,.5,1)' });
    A(pen, [{ opacity: 1, transform: `translate(${cr.right - pw * .2}px, ${cr.top + H * .55 - pw}px)` }, { opacity: 0, transform: `translate(${vw + 20}px, ${cr.top - pw}px) rotate(20deg)` }], 420, 2000, { fill: 'forwards' });
    // 2. 봉투가 올라오고 엽서가 쏙 들어간다
    [env, q('.op-pk')].forEach(el => A(el, [{ opacity: 0, transform: `translateY(${vh * .35}px)` }, { opacity: 1, transform: 'none' }], 480, 2350, { easing: 'cubic-bezier(.2,.9,.3,1)' }));
    const inY = envTop + EOH * .30 - cY, downY = envTop + EOH * .55 - cY;
    A(card, [{ transform: 'rotate(-1.5deg)' }, { transform: `translateY(${inY}px) scale(${k})` }], 480, 2650);
    A(card, [{ transform: `translateY(${inY}px) scale(${k})` }, { transform: `translateY(${downY}px) scale(${k})` }], 420, 3130, { easing: 'cubic-bezier(.5,0,.6,1)' });
    A(q('.ec'), [{ opacity: 0 }, { opacity: 1 }], 200, 3560);
    [q('.eo'), q('.op-pk'), card].forEach(el => A(el, [{ opacity: 1 }, { opacity: 0 }], 200, 3560));
    A(env, [{ transform: 'none' }, { transform: 'scale(1.06,.92)' }, { transform: 'none' }], 280, 3600);
    // 3. 우표 · 소인 쾅
    A(q('.es'), [{ opacity: 0, transform: 'translateY(-50px) rotate(-30deg) scale(1.9)' }, { opacity: 1, transform: 'rotate(8deg)' }], 300, 3850, { easing: 'cubic-bezier(.3,1.5,.5,1)' });
    A(q('.pm'), [{ opacity: 0, transform: 'rotate(-30deg) scale(1.7)' }, { opacity: .85, transform: 'rotate(-14deg)' }], 260, 4150, { easing: 'cubic-bezier(.3,1.5,.5,1)' });
    A(root, [{ transform: 'none' }, { transform: 'translate(2px,3px)' }, { transform: 'translate(-2px,-1px)' }, { transform: 'none' }], 200, 4170, { fill: 'none' });
    // 4. 우체통이 솟고 봉투가 투입구로
    const upY = -vh * .1;
    A(env, [{ transform: 'none' }, { transform: `translateY(${upY}px) scale(.8)` }], 380, 4450);
    A(q('.op-box'), [{ transform: `translateY(${BH + 30}px)` }, { transform: 'translateY(-7%)', offset: .8 }, { transform: 'none' }], 560, 4560, { easing: 'cubic-bezier(.2,.9,.4,1)' });
    const dx = slotX - vw / 2, dy = slotY - closedCY;
    A(env, [{ transform: `translateY(${upY}px) scale(.8)` }, { transform: `translate(${dx * .5}px, ${dy * .5 - 70}px) rotate(-12deg) scale(.55)`, offset: .55 }, { transform: `translate(${dx}px, ${dy}px) scale(.3)` }], 720, 5150, { easing: 'cubic-bezier(.45,0,.4,1)' });
    A(env, [{ transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 1 }, { transform: `translate(${dx}px, ${dy + 10}px) scale(.27,.02)`, opacity: 0 }], 220, 5870);
    A(q('.op-glow'), [{ opacity: 0 }, { opacity: .9 }, { opacity: 0 }], 1200, 5600);
    A(q('.op-box'), [{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(-2deg)' }, { transform: 'none' }], 600, 6090);
    setTimeout(() => {
      if (over) return;
      const colors = ['#e0352b', '#1d1d1f', '#ffd25a', '#e0352b'];
      for (let i = 0; i < 28; i++) {
        const b = document.createElement('i'); b.className = 'op-bit'; b.style.background = colors[i % 4]; root.insertBefore(b, q('.op-tt'));
        const ang = (Math.random() * 140 + 20) * Math.PI / 180, sp = 90 + Math.random() * 140, x = Math.cos(ang) * sp * (Math.random() < .5 ? -1 : 1), y = -Math.sin(ang) * sp;
        A(b, [{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: `translate(calc(-50% + ${x}px), ${y}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: .5 }, { transform: `translate(calc(-50% + ${x * 1.3}px), ${y + 240}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], 1400 + Math.random() * 500, 0, { easing: 'cubic-bezier(.2,.6,.4,1)' });
      }
    }, 6090);
    // 5. 제목
    A(q('.op-tag'), [{ opacity: 0, transform: 'translateY(10px) scale(.8)' }, { opacity: 1, transform: 'none' }], 320, 6250, { easing: 'cubic-bezier(.3,1.5,.5,1)' });
    root.querySelectorAll('.op-h i').forEach((c, i) => A(c, [{ opacity: 0, transform: 'translateY(.5em) scale(.6)' }, { opacity: 1, transform: 'none' }], 340, 6400 + i * 45, { easing: 'cubic-bezier(.3,1.5,.5,1)' }));
    A(q('.op-sub'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 400, 7050);
    if (!opt.hold) setTimeout(finish, 8300);   // hold: 시험할 때 멈춰 두기
  };
  // 손글씨 글꼴과 그림이 준비되면 시작(늦어도 1.2초 뒤에는 시작)
  const imgs = [...root.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => i.onload = i.onerror = r));
  const font = document.fonts && document.fonts.load ? document.fonts.load(`${W * .25}px "Nanum Pen Script"`, '고마워요 To.당신에게') : 0;
  Promise.race([Promise.all([font, ...imgs]), new Promise(r => setTimeout(r, 1200))]).then(go);
};
