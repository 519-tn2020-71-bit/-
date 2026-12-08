/* AI WINTER FESTA 도입 영상(2026-12-08 교사 요청: "지도 모습 등을 바탕으로 귀엽게").
   창마다 처음 한 번(sessionStorage), 약 7초. 눌러서 건너뛰기, 움직임 줄이기 설정이면 보이지 않는다.
   눈 내리는 밤하늘 → 축제 지도가 위(WINTER CAFE)에서 아래(입구)로 훑어 내려가며 부스 이름표가 퐁퐁 → 동글이가 손 흔들며 등장 → 제목 조각이 떨어짐 → [입장하기]. */
(function () {
  const KEY = 'festaIntro';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const again = /[?&]intro=1/.test(location.search);
  if (!again && (reduce || sessionStorage.getItem(KEY))) return;
  if (!again && location.hash && location.hash !== '#home') return;   // 부스 주소로 바로 들어오면 건너뜀
  sessionStorage.setItem(KEY, '1');

  const PAL = [['#fff', '#14213d'], ['#d62f3a', '#fff'], ['#ffc94a', '#14213d'], ['#8fc8ff', '#14213d'], ['#6fd6b8', '#14213d']];
  const letters = (t, d0) => [...t].map((c, i) => c === ' ' ? '<i class="sp"></i>'
    : `<b style="--c:${PAL[(i * 3 + t.length) % 5][0]};--f:${PAL[(i * 3 + t.length) % 5][1]};--r:${((i * 37) % 13) - 6}deg;--d:${(d0 + i * .06).toFixed(2)}s">${c}</b>`).join('');
  const pins = (typeof EXPERIENCES !== 'undefined' ? EXPERIENCES : window.EXPERIENCES || []).filter((e) => e.pin).sort((a, b) => a.pin.y - b.pin.y);
  const flakes = Array.from({ length: 26 }, (_, i) => `<span class="fi-snow" style="left:${(i * 37) % 100}%;--s:${4 + (i % 5) * 2}px;--t:${4 + (i % 4)}s;--d:${-(i % 7) * .6}s"></span>`).join('');

  const css = `
  #festaIntro{position:fixed;inset:0;z-index:9999;background:#14213d;overflow:hidden;color:#fff;font-family:"Noto Sans KR",sans-serif;cursor:pointer;transition:opacity .6s,transform .6s}
  #festaIntro.out{opacity:0;transform:scale(1.08);pointer-events:none}
  #festaIntro .fi-sky{position:absolute;inset:0;background:radial-gradient(120% 70% at 50% 0%,#2b4a86 0%,#14213d 60%)}
  #festaIntro .fi-snow{position:absolute;top:-10px;width:var(--s);height:var(--s);border-radius:50%;background:#fff;opacity:.85;animation:fiFall var(--t) linear var(--d) infinite}
  @keyframes fiFall{to{transform:translate(30px,110vh)}}
  #festaIntro .fi-mapbox{position:absolute;left:50%;top:55%;width:min(84vw,54vh);aspect-ratio:1024/1816;transform:translate(-50%,-50%);border:6px solid #fff;border-radius:22px;overflow:hidden;box-shadow:0 18px 40px rgba(0,0,0,.45);animation:fiBox 7s cubic-bezier(.3,0,.2,1) both}
  @keyframes fiBox{0%{transform:translate(-50%,120%) rotate(6deg)}14%{transform:translate(-50%,-50%) rotate(-2deg)}20%{transform:translate(-50%,-50%) rotate(0)}100%{transform:translate(-50%,-50%) rotate(0)}}
  #festaIntro .fi-map{position:absolute;left:0;top:0;width:100%;height:100%;background:url(img/map.jpg?v=5) center/cover}
  #festaIntro .fi-pin{position:absolute;transform:translate(-50%,-100%) scale(0);background:var(--c);color:#fff;font-weight:900;font-size:clamp(9px,1.6vh,13px);padding:3px 7px;border-radius:8px;border:2px solid #fff;white-space:nowrap;box-shadow:0 3px 0 rgba(0,0,0,.25);animation:fiPin .45s cubic-bezier(.2,1.8,.4,1) var(--d) both}
  @keyframes fiPin{to{transform:translate(-50%,-100%) scale(1)}}
  #festaIntro .fi-dongle{position:absolute;left:calc(50% - min(43vw,29vh) - 10px);bottom:4vh;width:min(30vw,20vh);animation:fiDong .7s cubic-bezier(.2,1.6,.4,1) 2.6s both}
  #festaIntro .fi-dongle img{width:100%;display:block;animation:fiWave 1s ease-in-out 3.3s infinite alternate;transform-origin:50% 90%}
  @keyframes fiDong{from{transform:translateY(60vh) rotate(-20deg)}to{transform:none}}
  @keyframes fiWave{from{transform:rotate(-5deg)}to{transform:rotate(6deg) translateY(-6px)}}
  #festaIntro .fi-say{position:absolute;left:62%;top:-18%;background:#fff;color:#14213d;font-weight:900;font-size:clamp(12px,2.2vh,18px);padding:6px 12px;border-radius:16px;white-space:nowrap;transform:scale(0);transform-origin:0 100%;animation:fiPop .4s cubic-bezier(.2,1.8,.4,1) 3.2s forwards}
  #festaIntro .fi-say::after{content:"";position:absolute;left:10px;bottom:-8px;border:8px solid transparent;border-top-color:#fff;border-bottom:0}
  @keyframes fiPop{to{transform:scale(1)}}
  #festaIntro .fi-title{position:absolute;left:0;right:0;top:5vh;text-align:center;line-height:1.05;pointer-events:none}
  #festaIntro .fi-title .row{display:flex;flex-wrap:nowrap;justify-content:center;gap:min(.6vh,1vw);margin:.6vh 0}
  #festaIntro .fi-title b{display:inline-block;font:400 clamp(20px,min(6.6vh,7.4vw),64px)/1 "Black Han Sans",sans-serif;padding:.14em .16em .18em;background:var(--c);color:var(--f);transform:rotate(var(--r));box-shadow:0 6px 12px rgba(0,0,0,.35);animation:fiDrop .5s cubic-bezier(.2,1.6,.4,1) var(--d) both}
  #festaIntro .fi-title .sp{width:1.4vh}
  @keyframes fiDrop{from{transform:translateY(-60vh) rotate(-30deg);opacity:0}to{transform:rotate(var(--r));opacity:1}}
  #festaIntro .fi-sub{font-weight:700;font-size:clamp(12px,2vh,17px);letter-spacing:.2em;color:#cfe0ff;opacity:0;animation:fiFade .5s ease 4.6s forwards}
  @keyframes fiFade{to{opacity:1}}
  #festaIntro .fi-go{position:absolute;left:50%;bottom:5vh;transform:translateX(-50%) scale(0);background:#ffc94a;color:#14213d;border:3px solid #14213d;border-radius:999px;font:400 clamp(18px,3vh,26px) "Black Han Sans",sans-serif;padding:.45em 1.4em;box-shadow:0 5px 0 #14213d;animation:fiPop2 .45s cubic-bezier(.2,1.8,.4,1) 5.2s forwards;cursor:pointer}
  @keyframes fiPop2{to{transform:translateX(-50%) scale(1)}}
  #festaIntro .fi-skip{position:absolute;right:12px;top:12px;background:rgba(255,255,255,.15);color:#fff;border:1px solid rgba(255,255,255,.5);border-radius:999px;padding:6px 14px;font-size:13px;cursor:pointer}
  #festaIntro .fi-zoom{position:absolute;inset:0;animation:fiPan 7s cubic-bezier(.45,0,.25,1) both}
  @keyframes fiPan{0%,14%{transform:scale(1.9) translateY(26%)}55%{transform:scale(1.9) translateY(-26%)}80%,100%{transform:scale(1) translateY(0)}}
  `;
  const el = document.createElement('div');
  el.id = 'festaIntro';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'AI WINTER FESTA 도입 화면. 눌러서 넘기기');
  el.innerHTML = `<style>${css}</style><div class="fi-sky"></div>${flakes}
    <div class="fi-mapbox"><div class="fi-zoom"><div class="fi-map"></div>
      ${pins.map((e, i) => `<span class="fi-pin" style="left:${e.pin.x}%;top:${e.pin.y}%;--c:${e.color};--d:${(1.2 + (pins.length - 1 - i) * .18).toFixed(2)}s">${e.pin.label}</span>`).join('')}
    </div></div>
    <div class="fi-dongle"><img src="img/dongle.png" alt=""><span class="fi-say">같이 가 보자!</span></div>
    <div class="fi-title"><div class="row">${letters('AI WINTER', 3.6)}</div><div class="row">${letters('FESTA', 4.1)}</div><div class="fi-sub">2026 · 경포고등학교</div></div>
    <button type="button" class="fi-go">입장하기 ▶</button>
    <button type="button" class="fi-skip">건너뛰기</button>`;
  let gone = false;
  const close = () => { if (gone) return; gone = true; el.classList.add('out'); setTimeout(() => el.remove(), 650); };
  el.addEventListener('click', close);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Enter') close(); });
  setTimeout(close, 9000);
  const add = () => document.body.appendChild(el);
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  window.__festaIntro = el;
})();
