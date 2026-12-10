/* 행사 설정: 학교에 맞게 이 파일만 고치면 됩니다. */
window.FESTA = {
  school: '경포고등학교',
  title: '2026 AI WINTER FESTA',
  slogan: 'AI로 만나는 새로운 나, 새로운 세상',
  period: '체험 12. 9.(수) ~ 12. 21.(월) · WINTER CAFE 12. 22.(화)', // 2026-12-08 교사 확정
  ticketDesk: '제1교무실 미래교육부', // 문의하는 곳
  handout: '다음 날 오후', // 도장을 다 모은 학생에게 교환권을 나눠 주는 때(명단은 #teacher 화면)
  need: 2,          // 선택 체험 도장 수. 필수(감사 엽서·설문)와 함께 마치면 쿠폰(2026-12-08 교사 결정: 3개 → 2개)
  cafeMenu: '츄러스 또는 타코야끼 1개', // 쿠폰으로 바꿔 주는 것
  cafeItems: ['츄러스', '타코야끼'], // 인쇄 쿠폰에서 하나 골라 체크하는 칸(2026-12-10)
  cafeWhen: '12. 22.(화) 점심시간', // WINTER CAFE 여는 때(인쇄 쿠폰에 들어감)
  cafeLimit: 200,   // 준비한 간식 수(안내 문구에 사용)

  /* 완료 화면에 나오는 '오늘의 암호'. 날짜를 지정하지 않으면 아래 목록에서 날짜별로 자동으로 고릅니다.
     쿠폰을 내주는 선생님은 #teacher 화면에서 오늘의 암호를 확인할 수 있습니다. */
  dailyWords: { /* '2026-12-14': '눈사람' */ },
  wordPool: ['눈사람', '붕어빵', '목도리', '털장갑', '군고구마', '코코아', '오로라', '펭귄', '눈꽃', '호빵', '썰매', '벙어리장갑'],

  /* 감사 엽서 체험에서 사이트 안의 창으로 여는 카드방 주소. 이 사이트 안 /card/에 있고, 기록은 이 사이트의 D1에 저장돼요(관리 /card/admin).
     학생은 학번으로 들어가 카드를 쓰고 우체통에 넣어요. */
  thanksUrl: new URL('card/', location.href).href,

  /* '우리 학교를 바꾸는 웹앱' 마지막 화면에 '더 제대로 만들어 보기'로 연결할 웹앱 설계 도우미 주소(선택) */
  appDesignUrl: '',

  /* '기출 자기주도 앱 체험판' 주소 */
  studyUrl: 'https://gichul-demo.jihan10.workers.dev/',

  /* '종이에서 튀어나와!'(내 그림으로 하는 발판 게임) 주소. 한 판 끝나면 게임이 알려 와서 도장이 저절로 찍혀요. */
  paperUrl: 'https://paper-pop-game.jihan10.workers.dev/',

  /* 콘텐츠존: 이춘풍전 웹툰(이 사이트 안 webtoon/1~4.html, 한 화를 끝까지 내리면 도장)과
     젖은 발자국(듣기 판정 하나를 끝내면 게임이 알려 와서 도장) */
  webtoon: [
    { n: 1, t: '다락골의 한량' }, { n: 2, t: '평양, 추월의 집' }, { n: 3, t: '눈에는 풍년, 입에는 흉년' }, { n: 4, t: '비장이 된 아내' }, { n: 5, t: '매, 오천 냥, 그리고 갈분죽' }, { n: 6, lab: '에필로그', t: '한 장으로 보는 「이춘풍전」' }
  ],
  /* 쉽게 고전 익히기: 고전 RPG 게임(새 탭으로 연결) */
  rpg: [
    { t: '비장이 된 아내', w: '이춘풍전', u: 'https://519-tn2020-71-bit.github.io/leechunpung/' },
    { t: '피리 소리, 바다 건너', w: '최척전', u: 'https://519-tn2020-71-bit.github.io/choicheok/' },
    { t: '연광정의 북소리', w: '옥단춘전', u: 'https://519-tn2020-71-bit.github.io/okdanchun/' },
    { t: '풍운의 증표', w: '장풍운전', u: 'https://519-tn2020-71-bit.github.io/jangpungun/' },
    { t: '굴러라, 금방울', w: '금방울전', u: 'https://519-tn2020-71-bit.github.io/geumbanguljeon/' }
  ],
  detectUrl: 'https://519-tn2020-71-bit.github.io/wet-footprints/'
};
