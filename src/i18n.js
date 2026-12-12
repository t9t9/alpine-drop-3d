const STORAGE_KEY_LANG = 'alpine_drop_lang_v1';

export const TRANSLATIONS = {
  ko: {
    pageTitle: 'ALPINE DROP — 3D 설산 스노우보드',
    heroSubtitle: '눈 덮인 가파른 설산을 가르며 점프와 공중 트릭에 도전하세요.',
    startBtn: '활강 시작',
    ctrlMoveKey: 'A / D 또는 ◀ / ▶',
    ctrlMoveDesc: '설원 카빙 / 공중 스핀',
    ctrlSpeedKey: 'W / S 또는 ▲ / ▼',
    ctrlSpeedDesc: '자세 숙여 가속 / 브레이크 / 공중 플립',
    ctrlJumpKey: 'Space',
    ctrlJumpDesc: '점프 (점프대 끝에서 누르면 슈퍼 점프)',
    ctrlGrabKey: 'Shift 또는 E',
    ctrlGrabDesc: '공중 인디 그랩 보너스',
    menuBestPrefix: '최고 기록',
    menuBestSuffix: '점',
    hudBest: '최고',
    hudShield: '보호',
    hudCameraBtn: '시점 (C)',
    hudSoundOn: '사운드 켜짐',
    hudSoundOff: '음소거됨',
    hudPauseBtn: '일시정지',
    hudAirTrick: '공중 트릭!',
    hudRun: '활강',
    hudDrop: '고도 하강',
    hintCarve: '카빙·스핀',
    hintTuck: '가속·플립',
    hintBrake: '브레이크',
    hintJump: '점프',
    hintGrab: '그랩',
    touchJump: '점프',
    touchGrab: '그랩',
    pauseTitle: '일시정지',
    pauseDesc: '숨을 고르고 다시 가파른 설원으로 내려가세요.',
    resumeBtn: '계속 활강',
    pauseRestartBtn: '처음부터 다시 (R)',
    crashTitle: '활강 종료',
    resultScoreLabel: '최종 점수',
    resultNewBest: '새 최고 기록 달성!',
    statDistance: '활강 거리',
    statDrop: '고도 하강',
    statSpeed: '최고 속도',
    statTricks: '성공 트릭',
    tricksUnit: (n) => `${n}회`,
    restartBtn: '다시 활강 (Space)',
    cameraModes: ['체이스 뷰', '액션 뷰', '와이드 뷰'],
    cameraNotice: (name) => `카메라: ${name}`,
    zones: {
      1: { name: '설원 능선', sub: (deg) => `평균 경사 ${deg}°` },
      2: { name: '가파른 협곡', sub: (deg) => `평균 경사 ${deg}°` },
      3: { name: '블랙 다이아몬드', sub: (deg) => `평균 경사 ${deg}°` }
    },
    features: {
      'cliff-drop': '절벽 급강하! · 40°+ 급경사 낙하 구간',
      chute: '빙하 협곡 · 좁은 암벽 고속 활강로',
      'twin-ridge': '쌍둥이 설원 능선 · 중앙 스파인 좌·우 갈림길',
      bowl: '광활한 파우더 분지 · 자유 카빙 & 대형 점프 구역'
    },
    tricks: {
      spin: (deg) => `${deg}° 스핀`,
      backflip: '백플립',
      frontflip: '프론트플립',
      doublePrefix: '더블 ',
      indyGrab: '인디 그랩',
      bigAir: '빅 에어'
    },
    events: {
      speedGate: '스피드 게이트 돌파!',
      nearMiss: '아슬아슬 회피!',
      roughLanding: '거친 착지! 자세를 바로잡았습니다',
      zoneHeal: '구간 진입 보너스: 보호 +1 회복!',
      gateHeal: '게이트 3회 돌파: 보호 +1 회복!',
      bumpAbsorb: (lives) => `충돌 방어! 남은 보호 ${lives}회`,
      crashTree: '소나무와 여러 차례 충돌해 활강이 종료되었습니다.',
      crashRock: '설산 바위와 여러 차례 충돌해 활강이 종료되었습니다.'
    },
    langToggleBtn: 'EN',
    langToggleTitle: 'Switch to English'
  },
  en: {
    pageTitle: 'ALPINE DROP — 3D Steep Mountain Snowboard',
    heroSubtitle: 'Carve down steep snow-covered alpine slopes and land big-air tricks.',
    startBtn: 'Start Descent',
    ctrlMoveKey: 'A / D or ◀ / ▶',
    ctrlMoveDesc: 'Carve snow / Mid-air spin',
    ctrlSpeedKey: 'W / S or ▲ / ▼',
    ctrlSpeedDesc: 'Aero tuck / Brake / Mid-air flip',
    ctrlJumpKey: 'Space',
    ctrlJumpDesc: 'Jump (Super boost off kicker lip)',
    ctrlGrabKey: 'Shift or E',
    ctrlGrabDesc: 'Mid-air Indy Grab bonus',
    menuBestPrefix: 'Best Score',
    menuBestSuffix: 'pts',
    hudBest: 'Best',
    hudShield: 'Shield',
    hudCameraBtn: 'View (C)',
    hudSoundOn: 'Sound On',
    hudSoundOff: 'Muted',
    hudPauseBtn: 'Pause',
    hudAirTrick: 'Air Trick!',
    hudRun: 'Run',
    hudDrop: 'Drop',
    hintCarve: 'Carve·Spin',
    hintTuck: 'Tuck·Flip',
    hintBrake: 'Brake',
    hintJump: 'Jump',
    hintGrab: 'Grab',
    touchJump: 'Jump',
    touchGrab: 'Grab',
    pauseTitle: 'Paused',
    pauseDesc: 'Catch your breath before dropping back into the powder.',
    resumeBtn: 'Resume Run',
    pauseRestartBtn: 'Restart Run (R)',
    crashTitle: 'Run Complete',
    resultScoreLabel: 'Final Score',
    resultNewBest: 'New Personal Best!',
    statDistance: 'Distance',
    statDrop: 'Vertical Drop',
    statSpeed: 'Top Speed',
    statTricks: 'Tricks Landed',
    tricksUnit: (n) => `${n}`,
    restartBtn: 'Ride Again (Space)',
    cameraModes: ['Chase View', 'Action View', 'Wide View'],
    cameraNotice: (name) => `Camera: ${name}`,
    zones: {
      1: { name: 'Alpine Ridge', sub: (deg) => `Avg Slope ${deg}°` },
      2: { name: 'Steep Gorge', sub: (deg) => `Avg Slope ${deg}°` },
      3: { name: 'Black Diamond', sub: (deg) => `Avg Slope ${deg}°` }
    },
    features: {
      'cliff-drop': 'Cliff Plunge! · 40°+ Steep Drop Ahead',
      chute: 'Glacial Chute · Narrow High-Speed Couloir',
      'twin-ridge': 'Twin Snow Ridge · Split Central Spine',
      bowl: 'Open Powder Bowl · Wide Free-Carve Arena'
    },
    tricks: {
      spin: (deg) => `${deg}° Spin`,
      backflip: 'Backflip',
      frontflip: 'Frontflip',
      doublePrefix: 'Double ',
      indyGrab: 'Indy Grab',
      bigAir: 'Big Air'
    },
    events: {
      speedGate: 'Speed Gate!',
      nearMiss: 'Near Miss!',
      roughLanding: 'Rough landing! Recovered balance',
      zoneHeal: 'New zone bonus: +1 Shield!',
      gateHeal: '3 Gates cleared: +1 Shield!',
      bumpAbsorb: (lives) => `Impact absorbed! ${lives} shields left`,
      crashTree: 'Run ended after multiple tree impacts.',
      crashRock: 'Run ended after multiple boulder impacts.'
    },
    langToggleBtn: '한국어',
    langToggleTitle: '한국어로 전환'
  }
};

let currentLang = localStorage.getItem(STORAGE_KEY_LANG) === 'en' ? 'en' : 'ko';

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'ko';
  localStorage.setItem(STORAGE_KEY_LANG, currentLang);
  document.documentElement.lang = currentLang;
  return currentLang;
}

export function toggleLang() {
  return setLang(currentLang === 'ko' ? 'en' : 'ko');
}

export function t() {
  return TRANSLATIONS[currentLang];
}
