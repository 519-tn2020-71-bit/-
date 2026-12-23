/**
 * NFC CD 키링 웹앱 (Google Apps Script)
 * 1) 아래 PASSWORD를 8자 이상으로 바꿉니다.
 * 2) index.html 파일을 만들어 함께 붙여 넣습니다.
 * 3) 배포 > 새 배포 > 웹 앱 / 실행: 나 / 액세스: 모든 사용자
 * 제출물은 처음 제출될 때 자동으로 생기는 내 드라이브 폴더와 시트에 저장됩니다.
 */
const PASSWORD = '';           // 선생님용 비밀번호(8자 이상). 비어 있으면 선생님 화면이 열리지 않습니다.
const ACCEPTING = true;        // false로 바꾸고 다시 배포하면 제출을 받지 않습니다.

const PART_IDS = ['front', 'frontIn', 'side1', 'side2', 'side3', 'inner', 'back', 'cd'];
const MAX_PART = 900000;       // 조각 하나의 최대 글자 수

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('나만의 NFC 키링')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function store_() {
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty('FOLDER'), sheetId = props.getProperty('SHEET');
  if (!folderId) {
    folderId = DriveApp.createFolder('NFC 키링 제출').getId();
    props.setProperty('FOLDER', folderId);
  }
  if (!sheetId) {
    const ss = SpreadsheetApp.create('NFC 키링 제출 목록');
    ss.getSheets()[0].getRange('A:E').setNumberFormat('@');
    ss.getSheets()[0].appendRow(['제출 시각', '닉네임', '파일', '인쇄', '기기 확인값']);
    sheetId = ss.getId();
    props.setProperty('SHEET', sheetId);
    DriveApp.getFileById(sheetId).moveTo(DriveApp.getFolderById(folderId));
  }
  return { folder: DriveApp.getFolderById(folderId), sheet: SpreadsheetApp.openById(sheetId).getSheets()[0] };
}

/** 학생 제출 */
function submitDesign(data) {
  if (!ACCEPTING) throw new Error('지금은 제출을 받지 않아요.');
  const nick = String(data && data.nick || '').trim().replace(/\s+/g, ' '), key = String(data && data.key || '');
  if (!nick || nick.length > 12 || /^[=+\-@']/.test(nick)) throw new Error('닉네임을 확인해 주세요. 12자까지 쓸 수 있고, 기호로 시작할 수 없어요.');
  if (!/^[a-z0-9]{8,40}$/.test(key)) throw new Error('화면을 새로 열고 다시 제출해 주세요.');
  const parts = {};
  PART_IDS.forEach(function (id) {
    const v = data.parts && data.parts[id];
    if (typeof v !== 'string' || v.length > MAX_PART || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(v))
      throw new Error('도안 이미지를 읽지 못했어요. 다시 제출해 주세요.');
    parts[id] = v;
  });
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const s = store_();
    // 다른 기기에서 이미 쓴 닉네임은 막고, 같은 기기의 다시 제출만 받습니다.
    if (rows_(s.sheet).some(function (r) { return r[1].toLowerCase() === nick.toLowerCase() && r[4] !== key; }))
      throw new Error('이미 있는 닉네임이에요. 조금 바꿔서 제출해 주세요.');
    const time = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    const file = s.folder.createFile(time.replace(/\D/g, '') + '.json', JSON.stringify(parts), 'application/json');
    s.sheet.appendRow([time, nick, file.getId(), '', key]);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return true;
}

/** 아래는 비밀번호가 맞아야 동작합니다. */
function check_(pw) {
  if (PASSWORD.length < 8) throw new Error('Code.gs의 PASSWORD를 8자 이상으로 정하고 다시 배포해 주세요.');
  const cache = CacheService.getScriptCache(), fails = Number(cache.get('fails') || 0);
  if (fails >= 30) throw new Error('비밀번호가 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.');
  if (pw !== PASSWORD) { cache.put('fails', String(fails + 1), 600); throw new Error('비밀번호가 달라요.'); }
}
function rows_(sheet) {
  return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getDisplayValues();
}
function listDesigns(pw) {
  check_(pw);
  return rows_(store_().sheet).map(function (r) {
    return { time: r[0], nick: r[1], id: r[2], printed: r[3] };
  }).reverse();
}
function getDesign(pw, id) {
  check_(pw);
  if (!rows_(store_().sheet).some(function (r) { return r[2] === id; })) throw new Error('제출물을 찾지 못했어요.');
  return JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString());
}
function markPrinted(pw, ids) {
  check_(pw);
  const sheet = store_().sheet;
  rows_(sheet).forEach(function (r, i) { if (ids.indexOf(r[2]) >= 0) sheet.getRange(i + 2, 4).setValue('완료'); });
  return true;
}
