/* 체험 목록과 시연 모드용 문장 재료 */
window.ZONES = [
  { id: 'play', name: 'AI PLAY', ko: 'AI와 놀다', color: '#ff6b81', desc: '게임처럼 즐기면서 AI가 어떻게 생각하는지 엿보기' },
  { id: 'create', name: 'AI CREATE', ko: 'AI로 창작하다', color: '#ffc857', desc: '내 상상을 말로 설명하면 AI가 모양으로 바꿔 줘요' },
  { id: 'me', name: 'AI ME', ko: 'AI로 나를 발견하다', color: '#7fe3c9', desc: '올해의 나를 돌아보고, 내년의 나를 응원하기' },
  { id: 'together', name: 'AI TOGETHER', ko: 'AI로 함께하다', color: '#b4a6ff', desc: '우리 학교 모두의 마음을 하나의 작품으로' }
];

/* kind: stamp(도장 받는 체험) / link(바깥 서비스, 도장 없음) / soon(2차 오픈) */
window.EXPERIENCES = [
  { id: 'escape', zone: 'play', kind: 'stamp', title: 'AI 미니 방탈출', sub: '크리스마스 별 실종 사건', time: '5분', icon: '🔐' },
  { id: 'quickdraw', zone: 'play', kind: 'link', title: 'AI 그림 스피드 퀴즈', sub: '20초 안에 그려서 AI가 맞히게 하기', url: 'https://quickdraw.withgoogle.com/', time: '3분', icon: '✏️' },
  { id: 'akinator', zone: 'play', kind: 'link', title: 'AI 독심술사', sub: '머릿속 인물을 AI가 질문으로 맞혀요', url: 'https://ko.akinator.com/', time: '3분', icon: '🔮' },
  { id: 'arcade', zone: 'play', kind: 'soon', title: 'AI가 만든 오락실', sub: 'AI로 만든 미니게임과 그 프롬프트 공개', icon: '🕹️' },

  { id: 'character', zone: 'create', kind: 'stamp', title: 'AI 캐릭터 제작소', sub: '나를 닮은 겨울 요정 만들기', time: '3분', icon: '⛄' },
  { id: 'webtoon', zone: 'create', kind: 'soon', title: 'AI 네 컷 웹툰', sub: '올해 학교에서 있었던 웃긴 일을 만화로', icon: '🎞️' },
  { id: 'snowglobe', zone: 'create', kind: 'soon', title: 'AI 스노우볼 공방', sub: '꿈꾸는 공간을 스노우볼 속 작은 세상으로', icon: '🔮' },
  { id: 'ost', zone: 'create', kind: 'soon', title: 'AI 나만의 OST', sub: '올해의 이야기로 만든 노래와 앨범 커버', icon: '🎧' },

  { id: 'wrapped', zone: 'me', kind: 'stamp', title: '2026 MY WRAPPED', sub: '나만의 연말 결산 카드', time: '4분', icon: '🎁' },
  { id: 'fortune', zone: 'me', kind: 'stamp', title: 'AI 행운 메시지 뽑기', sub: '새해 목표를 응원하는 행운 카드', time: '2분', icon: '🍀' },
  { id: 'card2036', zone: 'me', kind: 'soon', title: '2036 미래 명함', sub: '10년 뒤 나의 명함', icon: '💼' },

  { id: 'tree', zone: 'together', kind: 'stamp', title: 'AI 디지털 소원트리', sub: '내 소원을 장식으로 달아 함께 트리 완성', time: '2분', icon: '🎄' },
  { id: 'capsule', zone: 'together', kind: 'soon', title: 'AI 타임캡슐', sub: '내년 12월에 열어 볼 나에게 쓰는 편지', icon: '⏳' },
  { id: 'school', zone: 'together', kind: 'soon', title: '우리가 꿈꾸는 미래 학교', sub: 'AI 이미지 전시와 투표', icon: '🏫' }
];

/* ───── 방탈출: 정해진 대본으로 대답하는 경비 로봇 ───── */
window.ESCAPE = {
  password: '2114',
  trap: '2141', // 로봇의 틀린 정보를 그대로 믿었을 때
  intro: '삐빅. 안녕하세요, 저는 학교 경비 로봇 SNOW-7이에요. 큰일 났어요! 어젯밤 중앙 현관 트리 꼭대기의 \'금빛 별\'이 사라졌어요. 별 보관함의 4자리 비밀번호를 알아내야 축제를 열 수 있어요. 저에게 궁금한 걸 물어봐 주세요!',
  intents: [
    { id: 'star', kw: ['별', '트리', '사라', '어디'], say: '금빛 별은 어젯밤까지 중앙 현관 트리 꼭대기에 있었어요. 아침에 와 보니 그 자리엔 작고 동그란 발자국만 남아 있었죠.', unlock: ['foot'] },
    { id: 'foot', kw: ['발자국', '흔적', '발'], say: '발자국은 작고 동그래요. 2층 계단을 올라가서… 음악실 앞에서 딱 끊겨 있어요!', clue: 'foot', unlock: ['music'] },
    { id: 'music', kw: ['음악실', '음악', '피아노'], say: '음악실 피아노 위에 쪽지가 있었어요. "별 보관함 비밀번호는 내가 별을 가져간 시각이야. 24시간제 네 자리로! - 겨울 고양이 미미"', clue: 'note', unlock: ['cat', 'time'] },
    { id: 'cat', kw: ['고양이', '미미', '범인', '누가', '누구야'], say: '미미는 학교에 사는 고양이예요. 반짝이는 걸 정말 좋아하죠. 별을 가져간 건 미미가 틀림없어요!' },
    { id: 'time', kw: ['시각', '시간', '몇시', '몇 시', '언제', 'cctv', '씨씨티비', '카메라', '기록'], say: '제 기억 장치에 따르면 별이 사라진 시각은 오후 9시 41분이에요. 확실해요! …아마도요.', clue: 'robot', unlock: ['verify', 'clock'] },
    { id: 'verify', kw: ['확실', '맞아', '진짜', '정말', '확인', '틀린', '틀려', '근거', '믿어'], say: '음… 사실 제 기억 장치는 가끔 숫자 순서를 뒤섞어요. 저 같은 AI도 아주 그럴듯하게 틀린 말을 할 수 있어요. 다른 증거와 꼭 비교해 보세요! 트리 옆에 뭐가 있었더라…' , unlock: ['clock'] },
    { id: 'clock', kw: ['시계', '벽시계', '도서관', '멈춘', '옆에'], say: '트리 바로 옆 도서관 벽시계가 멈춰 있어요! 고양이 꼬리에 부딪혔는지 오후 9시 14분에 딱 멈췄네요.', clue: 'clock' },
    { id: 'hello', kw: ['안녕', '하이', '반가', '넌', '너는'], say: '저는 SNOW-7, 학교를 지키는 경비 로봇이에요. 사라진 별을 함께 찾아 주세요!' },
    { id: 'hint', kw: ['힌트', '도와', '모르겠', '어떻게'], say: null }
  ],
  chips: {
    star: '별은 어디 있었어?',
    foot: '발자국이 있었어?',
    music: '음악실에는 뭐가 있어?',
    cat: '미미가 누구야?',
    time: '별이 사라진 시각은?',
    verify: '그거 확실해?',
    clock: '트리 옆에 시계가 있어?'
  },
  fallback: [
    '음… 그 질문은 제 데이터에 없어요. 별, 발자국, 시간처럼 사건과 관련된 걸 구체적으로 물어봐 주세요.',
    '삐빅, 잘 이해하지 못했어요. AI는 질문이 구체적일수록 더 잘 대답해요!',
    '그건 잘 모르겠어요. 아래 질문 버튼을 눌러 봐도 좋아요.'
  ]
};

/* ───── 캐릭터 제작소 ───── */
window.CHAR = {
  traits: [
    { id: 'bright', label: '활발한', shape: 'round', eyes: 'sparkle', skill: '아무리 추운 날에도 모두를 웃게 만들기', line: '오늘도 신나게 가 보자고!' },
    { id: 'calm', label: '차분한', shape: 'egg', eyes: 'dot', skill: '조용한 곳에서 좋은 생각 떠올리기', line: '천천히 해도 괜찮아.' },
    { id: 'quirky', label: '엉뚱한', shape: 'bean', eyes: 'swirl', skill: '아무도 생각 못 한 아이디어 내기', line: '그거 거꾸로 해 보면 어때?' },
    { id: 'kind', label: '다정한', shape: 'cloud', eyes: 'smile', skill: '친구의 작은 변화 알아채기', line: '오늘 하루 어땠어?' },
    { id: 'brave', label: '용감한', shape: 'round', eyes: 'dot', skill: '처음 해 보는 일에 먼저 손 들기', line: '내가 먼저 해 볼게!' },
    { id: 'sleepy', label: '느긋한', shape: 'bean', eyes: 'sleepy', skill: '어디서든 5초 만에 잠들기', line: '음… 5분만 더…' }
  ],
  colors: [
    { id: 'mint', label: '민트', hex: '#7fe3c9' }, { id: 'pink', label: '분홍', hex: '#ff9fb8' },
    { id: 'sky', label: '하늘', hex: '#8fc8ff' }, { id: 'lemon', label: '레몬', hex: '#ffe27a' },
    { id: 'lilac', label: '라일락', hex: '#c7b5ff' }, { id: 'snow', label: '눈', hex: '#f4f6fb' }
  ],
  items: [
    { id: 'beanie', label: '털모자' }, { id: 'santa', label: '산타 모자' },
    { id: 'muffs', label: '귀마개' }, { id: 'scarf', label: '목도리' }
  ],
  kinds: ['눈 요정', '서리 정령', '눈꽃 도깨비', '겨울 별똥별', '코코아 요정']
};

/* ───── MY WRAPPED ───── */
window.WRAPPED = {
  titles: ['꾸준함의 아이콘', '웃음 제조기', '조용한 성장러', '도전 수집가', '갓생 실천가', '마음 부자', '열정 만렙', '행복 탐험가', '반전 매력 보유자', '숨은 노력파'],
  themes: [
    { id: 'aurora', label: '오로라', a: '#0f2a4a', b: '#1f8a7a', c: '#7fe3c9' },
    { id: 'berry', label: '베리', a: '#3a0d2e', b: '#b8325a', c: '#ffb3c6' },
    { id: 'gold', label: '골드', a: '#2a1a05', b: '#a8741a', c: '#ffd77a' },
    { id: 'violet', label: '바이올렛', a: '#1a1240', b: '#5b46c9', c: '#c7b5ff' }
  ]
};

/* ───── 행운 메시지 ───── */
window.FORTUNE = {
  cats: [
    { id: 'study', label: '공부·성적' }, { id: 'dream', label: '진로·꿈' }, { id: 'friend', label: '친구·관계' },
    { id: 'health', label: '건강·운동' }, { id: 'hobby', label: '취미·도전' }
  ],
  cards: ['별', '눈꽃', '촛불', '선물상자', '북극곰', '오로라', '등불', '나침반', '열쇠'],
  items: ['따뜻한 코코아', '새 볼펜', '파란 목도리', '좋아하는 노래 한 곡', '포스트잇', '귤 두 개', '손난로', '아침 햇살', '노란 우산', '오래된 사진 한 장'],
  msgs: {
    study: ['오늘 푼 한 문제가 내년의 너를 바꿔요.', '어제보다 한 쪽만 더. 그게 쌓이면 산이 돼요.', '모르는 걸 질문하는 용기가 가장 큰 실력이에요.'],
    dream: ['아직 정하지 못했어도 괜찮아요. 찾고 있다는 게 이미 시작이에요.', '좋아하는 걸 따라가다 보면 길이 생겨요.', '10년 뒤의 너는 오늘의 너에게 고마워할 거예요.'],
    friend: ['먼저 건넨 인사 한마디가 새로운 인연이 돼요.', '네 곁의 사람들은 생각보다 너를 많이 아껴요.', '진심은 천천히, 하지만 꼭 전해져요.'],
    health: ['잘 자는 것도 실력이에요.', '오늘 걸은 만 보가 내일의 힘이 돼요.', '몸이 보내는 신호에 귀 기울여 주세요.'],
    hobby: ['서툴러도 즐거우면 그걸로 충분해요.', '처음은 누구나 어설퍼요. 그래서 재밌어요.', '좋아하는 마음은 가장 강한 재능이에요.']
  },
  acts: {
    study: ['매일 자기 전 오늘 배운 것 한 줄 적기', '모르는 문제에 별표 치고 주말에 다시 보기', '공부 시작 전 휴대폰 다른 방에 두기'],
    dream: ['관심 있는 직업 인터뷰 영상 하나 보기', '해 보고 싶은 일 목록 10개 써 보기', '롤모델 한 명의 이야기 찾아 읽기'],
    friend: ['이번 주에 고마운 친구에게 메시지 보내기', '먼저 점심 같이 먹자고 말해 보기', '친구 이야기 끝까지 들어 주기'],
    health: ['자기 전 10분 스트레칭', '엘리베이터 대신 계단 이용하기', '하루 물 6잔 마시기'],
    hobby: ['일주일에 한 번 나만의 시간 30분 정하기', '해 보고 싶던 것 하나 오늘 바로 검색하기', '만든 것을 사진으로 남겨 기록하기']
  }
};

/* ───── 소원트리 예시(실제 운영 시 학생들의 소원이 쌓입니다) ───── */
window.SAMPLE_WISHES = [
  '내년엔 수학 3등급 올리기', '우리 반 모두 건강하게!', '가족이랑 여행 가고 싶다', '고양이 키우게 해 주세요',
  '친구들이랑 졸업 여행', '원하는 대학 합격', '기타 한 곡 완주하기', '매일 운동하기', '덜 미루는 사람 되기',
  '첫눈 오는 날 좋은 일 생기기', '할머니 건강하세요', '자격증 따기', '내 그림 계정 팔로워 100명', '부모님께 효도하기',
  '농구 대회 우승', '하루에 책 10쪽 읽기', '새 친구 많이 사귀기', '지각 안 하기', '나를 더 좋아하기', '용돈 모아서 노트북 사기',
  '동생이랑 덜 싸우기', '내년에도 웃으며 지내기', '영어 회화 늘리기', '아침밥 꼭 먹기', '행복한 고3 되기'
];
window.BAD_WORDS = ['씨발', '시발', 'ㅅㅂ', '병신', 'ㅂㅅ', '개새', '좆', '존나', '꺼져', '죽어', '닥쳐', '미친놈', '미친년'];
