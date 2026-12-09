// 선도학교 설문(페스타 쿠폰 도장 조건) — 학생 화면, 관리 화면, 서버가 함께 쓴다
// 2026-12-03 교사 요청으로 'AI 디지털 선도학교 설문'으로 바꿈(옛 카드 쓰기 설문은 _작업원본/마음카드방/before_survey3/survey.js).
// 같은 날 "진짜를 가려라로 가능한 거는 빼": 그 진단과 겹치는 것(진짜를 가려라 되묻기, 리터러시 주제)을 덜어 냄(진로 계열·학교 환경 문항은 교사 뜻으로 넣지 않음).
// 같은 날 "더 구체적으로" 요청으로 4쪽: 수업에서 한 활동·도구·좋았던 점·아쉬운 점, 프로그램마다 따로 묻기, 배우고 싶은 주제·방식, 때·횟수·길이.
// from 은 앞 문항(예 fDid)에서 고른 보기만 보이는 문항. 문항의 if(답) 이 false면 그 문항은 보이지 않고 묻지도 않는다. none 은 고르면 다른 보기가 풀리는 보기. opt 는 답하지 않아도 되는 문항.
export const SCALE = ['전혀 아니다', '아니다', '보통이다', '그렇다', '매우 그렇다'];
export const SURVEY_V = 8; // 2026-12-09 마음 우체통을 윈터 페스타에 합침
// 진짜를 가려라는 행사 사후 진단에서 따로 물으므로, 프로그램별 되묻기에서 뺀다
const ASKED_ELSEWHERE = 'AI 활용 윤리 교육 「진짜를 가려라」';
const NONE_P = '참여한 것이 없다';
export const PROGRAMS = ['AI 관련 특강(동아리 포함)', 'AI 연계 진로 부스', 'AI 활용 윤리 교육 「진짜를 가려라」', 'AI 윈터 페스타(감사 엽서 공방 포함)', '탐구 연구비 지원'];
const inClass = a => a.cls === '있다';
const has = (a, k, o) => Array.isArray(a[k]) && a[k].includes(o);
const joined = a => Array.isArray(a.prog) && a.prog.some(x => x !== NONE_P);
// 고른 프로그램마다: 도움이 되었는지(5단계). 기억에 남는 점은 가장 좋았던 프로그램 하나에만 묻는다(progBest).
const perProgram = PROGRAMS.flatMap((name, i) => name === ASKED_ELSEWHERE ? [] : [
  { k: 'p' + i + 'r', type: 'scale', if: a => has(a, 'prog', name), t: `[${name}] 참여해서 도움이 되었다` },
]);
// AI 윈터 페스타 활동(data.js 의 부스 이름과 맞춤)
export const FESTA = ['우리 학교를 바꾸는 웹앱', '기출 자기주도 앱', '감사 엽서 공방', '디지털 소원트리', '종이에서 튀어나와!', '쉽게 고전 익히기(웹툰·RPG)', '의도 파악 추리게임', '댓글 렌즈', '프레임 렌즈'];
const FNONE = '아직 해 본 것이 없다';
const didF = a => Array.isArray(a.fDid) && a.fDid.some(x => x !== FNONE);
export const SURVEY = [
  {
    sec: '수업에서 만난 AI',
    items: [
      { k: 'cls', type: 'one', t: '올해 수업 시간에 AI·디지털 도구를 활용한 수업을 한 적이 있나요?', opts: ['있다', '없다', '잘 모르겠다'] },
      { k: 'subj', type: 'multi', if: inClass, t: '어느 과목 수업이었나요? (모두 고르기)',
        opts: ['국어', '영어', '수학', '사회·역사', '과학', '기술·가정', '음악·미술', '체육', '진로', '제2외국어·한문', '기타'] },
      { k: 'clsAct', type: 'multi', if: inClass, t: '그 수업에서 AI·디지털로 무엇을 했나요? (모두 고르기)',
        opts: ['자료 조사·검색', '개념을 묻고 설명 듣기', '글쓰기·고쳐 쓰기에 도움(피드백) 받기', '그림·영상·음악 만들기', '발표 자료 만들기', '문제 풀이·퀴즈', '모둠 협업·의견 모으기(패들렛 등)', 'AI 답이 맞는지 따져 보기', '코딩·데이터 다루기', '기타'] },
      { k: 'clsTool', type: 'multi', if: inClass, none: '잘 모르겠다', t: '수업에서 써 본 도구를 모두 골라 주세요',
        opts: ['챗GPT', '제미나이', '뤼튼', '클로바X 등 네이버 AI', '캔바', '패들렛', '구글 클래스룸·문서', 'AI 디지털교과서', '선생님이 만든 웹앱', '기타', '잘 모르겠다'] },
      { k: 'clsWhat', type: 'text', req: 10, if: inClass, t: '가장 기억에 남는 수업 하나를 골라, 어떤 과목에서 무엇을 했는지 구체적으로 써 주세요',
        ph: '예: ○○ 시간에 AI에게 ○○을 물어보고, 그 답이 맞는지 교과서와 비교해 보았다' },
      { k: 'clsGood', type: 'multi', if: inClass, none: '특별히 없었다', t: '좋았던 점을 모두 골라 주세요',
        opts: ['수업이 더 재미있었다', '어려운 내용을 이해하는 데 도움이 되었다', '내 생각을 더 많이 말하고 썼다', '무언가를 직접 만들어 보았다', '자료를 빨리 찾을 수 있었다', '친구들과 의견을 쉽게 모았다', '특별히 없었다'] },
      { k: 'clsBad', type: 'multi', if: inClass, none: '특별히 없었다', t: '아쉬웠던 점을 모두 골라 주세요',
        opts: ['기기·인터넷이 잘 안 됐다', '쓰는 법을 익히는 데 시간이 걸렸다', 'AI 답을 그대로 옮겨 쓰게 되었다', 'AI 답이 틀리거나 믿기 어려웠다', '스스로 생각할 시간이 줄었다', '회원 가입·로그인이 번거로웠다', '특별히 없었다'] },
      { k: 'clsHelp', type: 'scale', if: inClass, t: 'AI·디지털을 활용한 수업이 배우는 데 도움이 되었다' },
      { k: 'clsMore', type: 'scale', if: inClass, t: '다른 과목에서도 이런 수업을 더 해 보고 싶다' },
    ],
  },
  {
    sec: '선도학교 프로그램',
    items: [
      { k: 'prog', type: 'multi', none: NONE_P, t: '수업 밖에서 참여한 AI 디지털 선도학교 프로그램을 모두 골라 주세요', opts: [...PROGRAMS, NONE_P] },
      ...perProgram,
      { k: 'progBest', type: 'text', req: 10, if: joined, t: '참여한 프로그램 중 가장 좋았던 것 하나를 골라, 기억에 남는 점과 아쉬웠던 점을 써 주세요', ph: '예: 진로 부스 — ○○을 직접 해 본 것이 기억에 남는다. ○○은 아쉬웠다' },
      { k: 'progHelp', type: 'scale', if: joined, t: '선도학교 프로그램 덕분에 AI를 더 잘, 더 바르게 쓰게 되었다' },
      { k: 'notWhy', type: 'multi', opt: 1, if: a => !(Array.isArray(a.prog) && PROGRAMS.every(p => a.prog.includes(p))) && Array.isArray(a.prog) && a.prog.length > 0,
        t: '참여하지 않은 프로그램이 있다면, 그 까닭은? (모두 고르기, 선택)', opts: ['열리는지 몰랐다', '시간이 맞지 않았다', '관심 있는 주제가 아니었다', '신청했지만 자리가 없었다', '어려울 것 같았다', '기타'] },
    ],
  },
  {
    // 2026-12-08 교사 요청: 축제 활동 중 인상 깊은 것과 까닭, 궁금한 활동, 내년에 체험판이 아니라 제대로 만들었으면 하는 활동
    sec: 'AI 윈터 페스타',
    items: [
      { k: 'fDid', type: 'multi', none: FNONE, t: 'AI 윈터 페스타에서 해 본 활동을 모두 골라 주세요', opts: [...FESTA, FNONE] },
      { k: 'fBest', type: 'one', if: didF, from: 'fDid', t: '해 본 활동 중 가장 인상 깊었던 것 하나를 골라 주세요', opts: FESTA },
      { k: 'fBestWhy', type: 'text', req: 10, if: didF, t: '그 활동이 인상 깊었던 까닭을 구체적으로 써 주세요',
        ph: '예: 댓글 렌즈 — 광고 영상 댓글에 제품 이야기가 생각보다 적어서 놀랐다' },
      { k: 'fNext', type: 'multi', none: '없다', t: '내년에는 체험판이 아니라 제대로 만들어졌으면 하는 활동을 모두 골라 주세요',
        opts: ['고전 소설 웹툰을 EBS 교재 작품 위주로', '고전 소설 RPG 게임을 더 많은 작품으로', '프레임 렌즈·댓글 렌즈를 탐구·보고서에 쓸 만큼 고도화', '기출 자기주도 앱을 실제 공부용으로', '우리 학교를 바꾸는 웹앱을 실제로 만들어 쓰기', '의도 파악 추리게임을 수업으로', '종이에서 튀어나와 게임을 더 크게', '감사 엽서·마음 우체통을 다시', '없다'] },
      { k: 'fNextHow', type: 'text', req: 5, if: a => Array.isArray(a.fNext) && a.fNext.some(x => x !== '없다'),
        t: '고른 활동이 내년에 어떻게 바뀌면 좋을지 구체적으로 써 주세요',
        ph: '예: 고전 소설 웹툰을 올해 EBS 교재에 나오는 작품으로 만들어 주세요 / 프레임 렌즈에서 기사 본문까지 분석하게 해 주세요' },
      { k: 'fCurious', type: 'text', opt: 1, t: '궁금한 활동이나 더 알고 싶은 것이 있으면 써 주세요 (선택)',
        ph: '예: 종이에서 튀어나와는 그림을 어떻게 게임으로 바꾸는지 궁금해요' },
    ],
  },
  {
    sec: '다음에는',
    items: [
      { k: 'keep', type: 'multi', none: '없다', t: '다음에도 이어졌으면 하는 활동을 모두 골라 주세요', opts: ['AI를 활용한 교과 수업', ...PROGRAMS, '없다'] },
      { k: 'topic', type: 'multi', t: '다음에 배워 보고 싶은 AI 주제를 모두 골라 주세요',
        opts: ['내 진로와 이어지는 AI 활용', 'AI로 그림·영상·음악 만들기', 'AI가 작동하는 원리', '코딩·데이터 분석', 'AI로 우리 학교·마을 문제 해결하기', 'AI로 교과 탐구·보고서 깊게 하기', '기타'] },
      { k: 'form', type: 'multi', t: '어떤 방식으로 하면 좋을까요? (모두 고르기)',
        opts: ['전문가 특강', '직접 해 보는 체험 부스', '모둠 프로젝트', '대회·챌린지(「진짜를 가려라」처럼)', '동아리 활동', '혼자 하는 탐구(연구비 지원)', '학교 행사와 묶어서(AI 윈터 페스타처럼)'] },
      { k: 'want', type: 'text', req: 5, t: '다음에는 해 주었으면 하는 활동을 구체적으로 써 주세요', ph: '예: 내 진로인 ○○과 이어지는 AI 활용 특강, AI로 ○○ 만들어 보기 …' },
    ],
  },
  {
    sec: '언제, 어떻게',
    items: [
      { k: 'when', type: 'multi', t: '이런 활동은 언제 하는 것이 좋을까요? (모두 고르기)',
        opts: ['교과 수업 시간 안에서', '창의적 체험활동(동아리·자율) 시간에', '방과후 프로그램으로 따로', '점심시간·쉬는 시간 행사로', '시험이 끝난 학기 말에', '방학 중 캠프로'] },
      { k: 'often', type: 'one', t: '얼마나 자주 있으면 좋을까요?', opts: ['한 학기에 한 번', '한 달에 한 번', '2주에 한 번', '매주'] },
      { k: 'len', type: 'one', t: '한 번 할 때 길이는 어느 정도가 좋을까요?', opts: ['30분 안쪽(점심시간 등)', '한 차시(50분)', '두세 차시', '하루 종일(캠프)'] },
      { k: 'whenWhy', type: 'text', t: '그렇게 고른 까닭은? (선택)', ph: '예: 수업 시간에 하면 모두가 해 볼 수 있어서' },
      { k: 'c3', type: 'text', t: '선도학교 활동이나 AI 윈터 페스타에 하고 싶은 말 (선택)', ph: '' },
    ],
  },
];
export const ITEMS = SURVEY.flatMap(s => s.items);
// 이 답에서 보이는 문항인가
export const shown = (it, ans) => !it.if || it.if(ans || {});

// 빠진 답이 있으면 그 문항 문장을, 다 되었으면 ''을 돌려준다
// usedAI=false(앞면을 직접 올림)이면 AI 그림 문항(ai:1)은 묻지 않는다. items 로 한 쪽만 볼 수 있다.
export function missing(ans, hasQuestions = true, usedAI = true, items = ITEMS) {
  for (const it of items) {
    const v = ans[it.k];
    if (it.ai && !usedAI) continue;
    if (it.opt || !shown(it, ans)) continue;
    if (it.type === 'scale' && !(v >= 1 && v <= 5)) return it.t;
    if (it.type === 'one' && !(it.opts || []).includes(v)) return it.t;
    if (it.from && !(Array.isArray(ans[it.from]) && ans[it.from].includes(v))) return it.t;
    if (it.type === 'multi' && !(Array.isArray(v) && v.length)) return it.t;
    if (it.type === 'pickq' && hasQuestions && !v) return it.t;
    if (it.type === 'text' && it.req && String(v || '').replace(/\s/g, '').length < it.req) return it.t + ` (${it.req}자 이상)`;
  }
  return '';
}
