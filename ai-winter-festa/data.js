/* 체험. 학생 폰의 아무 AI 앱(챗GPT, 제미나이, 뤼튼, 클로바X 등)과 함께 해요.
   lit: 끝내면 여권에 모이는 '알고 보니' 카드 */
window.EXPERIENCES = [
  { id: 'detect', kind: 'stamp', name: 'AI CHECK', color: '#ff6b81', title: 'AI 판별 훈련소', sub: '딥페이크 영상통화, AI 목소리 사기, 합성 사진, 가짜 뉴스. 단서를 찾아 진짜와 가짜를 가려요', time: '7분',
    lit: { word: '판별', text: 'AI 판별기도 자주 틀려요. 가장 확실한 건 원래 출처와 원래 연락처로 직접 확인하는 거예요.' } },
  { id: 'pitch', kind: 'stamp', name: 'SCHOOL PITCH', color: '#ffc857', title: '우리 학교 바꾸기 제안', sub: '불편한 점 하나를 AI와 함께 해결책으로 다듬어 학생회에 진짜로 제안해요', time: '10분',
    lit: { word: '제안', text: 'AI는 아이디어를 넓혀 주고 반대 의견을 미리 보여 줘요. 무엇을 고를지는 우리가 정해요.' } },
  { id: 'thanks', kind: 'stamp', name: 'THANK YOU', color: '#7fe3c9', title: 'AI 감사카드', sub: '고마운 사람과의 기억을 내 말로 적고, AI로 다듬어 카드로 전해요', time: '6분',
    lit: { word: '진심', text: 'AI는 문장을 다듬을 뿐이에요. 카드를 특별하게 만드는 건 나만 아는 그 순간의 기억이에요.' } },
  { id: 'tree', kind: 'stamp', name: 'TOGETHER', color: '#b4a6ff', title: '디지털 소원트리', sub: '내 새해 소원을 장식으로 달아 함께 트리 완성', time: '2분',
    lit: { word: '함께', text: '모두가 쓰는 공간에는 필터가 필요해요. 이 트리에도 바르지 않은 말을 거르는 필터가 있어요.' } }
];

/* ───── AI 판별 훈련소 ─────
   html 안의 class="hs" data-c="단서id" 부분을 누르면 단서를 찾은 거예요. data-c="" 은 함정(문제없는 곳)이에요.
   모두 이 행사를 위해 지어낸 연습용 화면이에요. */
window.CASES = [
  {
    kind: 'AI 목소리 사기', fake: true,
    lead: '밤 10시, 처음 보는 번호로 메시지가 왔어요.',
    html: `<div class="mk-chat">
      <p class="mk-top"><span class="hs" data-c="num">010-7XX3-19XX</span><small>저장되지 않은 번호</small></p>
      <p class="mk-in"><span class="hs" data-c="new">엄마야. 폰 액정 깨져서 이 번호로 잠깐 연락해</span></p>
      <p class="mk-in mk-voice"><span class="hs" data-c="voice">▶ 음성 메시지 0:07 "응 엄마야, 급해서 그래"</span></p>
      <p class="mk-in"><span class="hs" data-c="money">급하게 문화상품권 10만 원어치 사서 핀 번호 보내 줄래? 이따 줄게</span></p>
      <p class="mk-out"><span class="hs" data-c="">엄마 그럼 전화할게</span></p>
      <p class="mk-in"><span class="hs" data-c="nocall">지금 회의 중이라 통화는 안 돼. 문자로만 해</span></p>
    </div>`,
    clues: {
      num: '처음 보는 번호. "폰이 고장 나서 새 번호"는 가장 흔한 사기 시작 문장이에요.',
      voice: '목소리만으로는 믿을 수 없어요. AI는 몇 초짜리 영상 속 목소리만으로도 가족 목소리를 흉내 낼 수 있어요.',
      money: '급하게 돈, 상품권, 핀 번호를 요구하면 거의 확실한 사기 신호예요.',
      nocall: '통화를 피해요. 진짜 가족이라면 잠깐 통화는 할 수 있어요.'
    },
    act: '원래 저장된 엄마 번호로 직접 전화해서 확인해요. 가족끼리 정해 둔 확인 질문(가족 암호)이 있으면 더 좋아요.'
  },
  {
    kind: '딥페이크 영상통화', fake: true,
    lead: '친한 친구에게서 갑자기 영상통화가 걸려 왔어요. 화면 속 친구가 말해요.',
    html: `<div class="mk-video">
      <svg viewBox="0 0 300 220" aria-label="영상통화 화면">
        <rect width="300" height="220" fill="#2b3a55"/>
        <g class="hs" data-c="bg"><path d="M0 40 Q40 30 70 52 T150 40 T230 56 T300 38 V0 H0Z" fill="#4a5d80"/><path d="M212 70 l30 -8 l4 30 l-28 10z" fill="#6b7fa8" opacity=".8"/></g>
        <ellipse cx="150" cy="215" rx="70" ry="45" fill="#3e6c8f"/>
        <g class="hs" data-c="face"><ellipse cx="150" cy="110" rx="46" ry="56" fill="#f2c9a5"/><path d="M104 100 Q150 30 196 100 Q190 60 150 54 Q110 60 104 100Z" fill="#2a1d16"/></g>
        <g class="hs" data-c="eyes"><ellipse cx="132" cy="108" rx="6" ry="6" fill="#222"/><ellipse cx="168" cy="108" rx="6" ry="6" fill="#222"/><circle cx="134" cy="106" r="1.8" fill="#fff"/><circle cx="170" cy="106" r="1.8" fill="#fff"/></g>
        <g class="hs" data-c="mouth"><path d="M136 138 Q150 146 164 138" stroke="#a5523f" stroke-width="4" fill="none" stroke-linecap="round"/></g>
        <rect x="8" y="190" width="284" height="24" rx="6" fill="rgba(0,0,0,.55)"/>
        <text x="150" y="207" fill="#fff" font-size="11" text-anchor="middle" class="hs" data-c="ask">"내 계정 잠겼어. 문자로 간 인증번호 6자리 좀 불러 줘!"</text>
      </svg>
      <p class="mk-cap"><span class="hs" data-c="">통화 시간 00:41</span> · <span class="hs" data-c="sync">입은 거의 안 움직이는데 목소리는 또렷함</span></p>
    </div>`,
    clues: {
      eyes: '41초 동안 한 번도 눈을 깜빡이지 않아요. 딥페이크는 눈 깜빡임이 어색한 경우가 많아요.',
      sync: '입 모양과 목소리가 맞지 않아요. 딥페이크의 대표적인 흔적이에요.',
      bg: '얼굴 주변 배경이 물결처럼 일그러져 있어요. 합성한 얼굴 경계에서 자주 생겨요.',
      ask: '인증번호를 달라고 해요. 인증번호는 누구에게도 알려 주면 안 돼요. 그 순간 내 계정을 넘겨주는 거예요.'
    },
    act: '통화를 끊고 친구가 원래 쓰던 번호나 메신저로 따로 연락해 확인해요. 얼굴이 보여도 인증번호와 돈은 절대 주지 않아요.'
  },
  {
    kind: '합성 사진', fake: true,
    lead: '동네 소식 SNS에 이런 사진이 올라와 공유가 3천 번 넘게 됐어요. "어젯밤 우리 동네 공원에 나타난 북극곰 실제 사진 ㄷㄷ"',
    html: `<div class="mk-photo">
      <svg viewBox="0 0 300 220" aria-label="공원 사진">
        <rect width="300" height="220" fill="#1c2a44"/><rect y="150" width="300" height="70" fill="#dfe6ee"/>
        <g class="hs" data-c="sign"><rect x="18" y="64" width="96" height="30" rx="3" fill="#f5f5f5"/><text x="66" y="84" font-size="13" text-anchor="middle" fill="#222" font-weight="700">편의젇 24사l</text><rect x="62" y="94" width="5" height="58" fill="#777"/></g>
        <g class="hs" data-c="shadow"><rect x="230" y="70" width="6" height="82" fill="#999"/><circle cx="233" cy="66" r="9" fill="#ffe9a6"/><path d="M233 152 L285 166 L282 170 L230 156Z" fill="rgba(0,0,0,.35)"/><path d="M170 168 L105 182 L108 186 L172 172Z" fill="rgba(0,0,0,.35)"/></g>
        <g class="hs" data-c="bear"><ellipse cx="170" cy="140" rx="44" ry="26" fill="#f4f4ef"/><circle cx="208" cy="122" r="16" fill="#f4f4ef"/><circle cx="214" cy="118" r="2" fill="#111"/><g fill="#f4f4ef"><rect x="138" y="152" width="10" height="18" rx="4"/><rect x="152" y="154" width="10" height="17" rx="4"/><rect x="166" y="154" width="10" height="17" rx="4"/><rect x="180" y="154" width="10" height="17" rx="4"/><rect x="194" y="152" width="10" height="18" rx="4"/></g></g>
        <g class="hs" data-c=""><rect x="0" y="0" width="300" height="40" fill="#16223a"/><circle cx="40" cy="20" r="2" fill="#fff"/><circle cx="120" cy="12" r="1.5" fill="#fff"/></g>
      </svg>
      <p class="mk-cap"><span class="hs" data-c="src">올린 사람: 익명 · 원본 출처 없음</span> · <span class="hs" data-c="">좋아요 4.1천</span></p>
    </div>`,
    clues: {
      sign: '간판 글자가 "편의젇 24사l"처럼 깨져 있어요. AI 이미지는 글자를 자주 엉터리로 그려요.',
      shadow: '가로등은 하나인데 그림자 방향이 서로 반대예요. 빛의 방향이 맞지 않으면 합성을 의심해요.',
      bear: '다리가 다섯 개예요. AI 이미지는 손가락, 다리 개수를 자주 틀려요.',
      src: '원본 출처가 없어요. 공유 수가 많다고 진짜가 되는 건 아니에요.'
    },
    act: '이미지 검색(사진으로 검색)으로 처음 올라온 곳을 찾아보고, 지역 언론이나 공식 기관에 같은 소식이 있는지 확인해요. 확인 전에는 공유하지 않아요.'
  },
  {
    kind: '학교 안내문', fake: false,
    lead: '학급 단톡방에 이런 안내문 사진이 올라왔어요. "내일 단축 수업이래!"',
    html: `<div class="mk-doc">
      <p class="mk-doc-h"><span class="hs" data-c="from">우리 학교 교무부 알림</span></p>
      <p><b>12월 15일(화) 단축 수업 안내</b></p>
      <p><span class="hs" data-c="">교내 난방 설비 점검으로 12월 15일(화)은 5교시 후 하교합니다.</span></p>
      <p><span class="hs" data-c="site">학교 홈페이지 공지사항에도 같은 내용이 올라와 있습니다.</span></p>
      <p class="mk-doc-f"><span class="hs" data-c="date">2026. 12. 11. · 담당: 교무부</span> <span class="hs" data-c="tel">문의 교무실 (학교 대표 번호)</span></p>
    </div>`,
    clues: {
      from: '보낸 곳(교무부)이 분명해요.',
      site: '학교 홈페이지라는 공식 출처에서 다시 확인할 수 있어요. 진짜를 가리는 가장 강한 근거예요.',
      date: '작성 날짜와 담당 부서가 적혀 있어요.',
      tel: '확인할 수 있는 공식 연락처가 있어요.'
    },
    act: '이번엔 진짜예요! 모든 게 가짜는 아니에요. 다만 진짜라고 믿기 전에 학교 홈페이지 같은 공식 출처에서 한 번 확인하는 습관이면 충분해요.'
  },
  {
    kind: '가짜 뉴스', fake: true,
    lead: '친구가 이 기사 캡처를 보내면서 "실화냐?"라고 물었어요.',
    html: `<div class="mk-news">
      <p class="mk-news-t">[속보] 내년부터 고등학교 기말고사 전면 폐지 확정</p>
      <p class="mk-news-m"><span class="hs" data-c="byline">입력 시각·기자 이름 없음</span> · <span class="hs" data-c="url">news-hotissue24.xyz</span></p>
      <p><span class="hs" data-c="quote">한 관계자는 "학생들의 행복을 위해 시험을 없애기로 했다"고 밝혔다.</span></p>
      <p><span class="hs" data-c="">이번 결정은 전국 모든 고등학교에 적용된다.</span> <span class="hs" data-c="emo">학부모들은 충격에 빠졌고 학생들은 환호하고 있다!!!</span></p>
    </div>`,
    clues: {
      byline: '기자 이름과 입력 시각이 없어요. 진짜 기사는 누가 언제 썼는지 밝혀요.',
      url: '처음 보는 주소예요. 이름만 뉴스처럼 지은 사이트일 수 있어요.',
      quote: '"한 관계자"처럼 누가 말했는지 알 수 없는 인용뿐이에요. AI가 만든 가짜 기사의 흔한 모습이에요.',
      emo: '느낌표를 많이 쓰고 감정을 부추겨요. 사실보다 화제를 노린 글의 특징이에요.'
    },
    act: '포털에서 같은 내용을 여러 언론사가 보도했는지, 관련 기관 공식 발표가 있는지 확인해요. 혼자만 보도한 "속보"는 일단 의심해요.'
  },
  {
    kind: 'AI 가짜 리뷰', fake: true,
    lead: '무선 이어폰을 사려고 리뷰를 보는데, 별점 5점 리뷰만 잔뜩 있어요.',
    html: `<div class="mk-reviews">
      <p class="mk-rv"><b>★★★★★</b> <span class="hs" data-c="same">음질이 정말 뛰어나고 착용감도 훌륭합니다. 강력 추천합니다!</span> <small class="hs" data-c="date">12.03</small></p>
      <p class="mk-rv"><b>★★★★★</b> <span class="hs" data-c="same">음질이 매우 뛰어나며 착용감 또한 훌륭합니다. 적극 추천합니다!</span> <small class="hs" data-c="date">12.03</small></p>
      <p class="mk-rv"><b>★★★★★</b> <span class="hs" data-c="vague">가성비 최고의 제품입니다. 모든 면에서 만족스럽습니다.</span> <small class="hs" data-c="date">12.03</small></p>
      <p class="mk-rv"><b>★★☆☆☆</b> <span class="hs" data-c="">왼쪽만 한 달 만에 소리가 끊겨요. 교환 신청 중</span> <small>11.21</small></p>
    </div>`,
    clues: {
      same: '문장이 거의 똑같아요. AI로 리뷰를 찍어 내면 표현이 비슷해져요.',
      date: '같은 날 5점 리뷰가 몰려 있어요.',
      vague: '"모든 면에서 만족"처럼 직접 써 본 구체적인 경험이 없어요.'
    },
    act: '구체적인 경험이 담긴 리뷰, 특히 낮은 별점 리뷰를 먼저 읽어요. 낮은 별점 리뷰는 오히려 진짜 경험일 때가 많아요.'
  }
];
window.CHECKLIST = ['출처: 처음 올린 곳이 어디인가?', '확인: 원래 번호, 공식 사이트로 다시 확인했나?', '요구: 돈, 인증번호, 급한 결정을 요구하나?', '흔적: 글자, 손가락, 그림자, 입 모양이 이상한가?', '공유: 확인 전에 퍼뜨리지 않았나?'];

/* ───── 우리 학교 바꾸기 제안 ───── */
window.PITCH = {
  areas: [
    { id: 'meal', label: '급식·매점' }, { id: 'space', label: '교실·시설' }, { id: 'time', label: '쉬는 시간·일과' },
    { id: 'event', label: '행사·동아리' }, { id: 'green', label: '환경' }, { id: 'people', label: '관계·안전' }, { id: 'etc', label: '그 밖에' }
  ],
  ex: {
    meal: '급식 줄이 너무 길어서 늦게 가는 반은 먹을 시간이 10분밖에 안 남아요.',
    space: '겨울에 복도 쪽 교실은 너무 추운데 창가 쪽은 더워서 자리마다 온도가 달라요.',
    time: '점심시간에 할 게 없어서 다들 휴대전화만 봐요.',
    event: '동아리 발표회가 1년에 한 번뿐이라 다른 동아리가 뭘 하는지 몰라요.',
    green: '분리배출함이 복도 끝에 하나뿐이라 교실에서 다 섞여서 버려져요.',
    people: '전학 온 친구들이 처음에 학교 지리나 규칙을 물어볼 곳이 없어요.',
    etc: '우리 학교에서 바뀌었으면 하는 점을 써 주세요.'
  }
};

/* ───── AI 감사카드 ───── */
window.THANKS = {
  to: [
    { id: 'teacher', label: '선생님' }, { id: 'friend', label: '친구' }, { id: 'family', label: '가족' },
    { id: 'cook', label: '조리사님' }, { id: 'staff', label: '지킴이·환경 선생님' }, { id: 'other', label: '그 밖의 고마운 분' }
  ],
  themes: [
    { id: 'snow', label: '눈 내리는 밤', bg: ['#13234a', '#0b1426'], paper: '#f7f3ea', ink: '#22304d', accent: '#ffc857' },
    { id: 'cocoa', label: '따뜻한 코코아', bg: ['#6b3e26', '#2e1a10'], paper: '#fff6ea', ink: '#4a2a18', accent: '#ff9a6b' },
    { id: 'mint', label: '민트 겨울', bg: ['#1f6f6a', '#0d3533'], paper: '#f1fbf8', ink: '#0d3533', accent: '#2bb39a' }
  ]
};

window.SAMPLE_WISHES = [
  '내년엔 수학 3등급 올리기', '우리 반 모두 건강하게!', '가족이랑 여행 가고 싶다', '고양이 키우게 해 주세요',
  '친구들이랑 졸업 여행', '원하는 대학 합격', '기타 한 곡 완주하기', '매일 운동하기', '덜 미루는 사람 되기',
  '첫눈 오는 날 좋은 일 생기기', '할머니 건강하세요', '자격증 따기', '내 그림 계정 팔로워 100명', '부모님께 효도하기',
  '농구 대회 우승', '하루에 책 10쪽 읽기', '새 친구 많이 사귀기', '지각 안 하기', '나를 더 좋아하기', '용돈 모아서 노트북 사기',
  '동생이랑 덜 싸우기', '내년에도 웃으며 지내기', '영어 회화 늘리기', '아침밥 꼭 먹기', '행복한 고3 되기'
];
window.BAD_WORDS = ['씨발', '시발', 'ㅅㅂ', '병신', 'ㅂㅅ', '개새', '좆', '존나', '꺼져', '죽어', '닥쳐', '미친놈', '미친년'];
