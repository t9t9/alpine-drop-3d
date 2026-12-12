import './style.css';
import { SnowboardGame } from './game.js';
import { getLang, toggleLang, t } from './i18n.js';

const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const menuOverlay = document.getElementById('menu-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const crashOverlay = document.getElementById('crash-overlay');
const speedVignette = document.getElementById('speed-vignette');

// HUD elements
const elZoneName = document.getElementById('hud-zone-name');
const elSteepness = document.getElementById('hud-steepness');
const elScore = document.getElementById('hud-score');
const elBest = document.getElementById('hud-best');
const elLives = document.getElementById('hud-lives');
const elLifePips = elLives ? Array.from(elLives.querySelectorAll('.life-pip')) : [];
const elComboPill = document.getElementById('hud-combo-pill');
const elComboTrack = document.getElementById('hud-combo-track');
const elComboFill = document.getElementById('hud-combo-fill');
const elSpeed = document.getElementById('hud-speed');
const elSpeedBlock = document.querySelector('.hud-speed-block');
const elDistance = document.getElementById('hud-distance');
const elDrop = document.getElementById('hud-drop');
const elTrickFeed = document.getElementById('trick-feed');
const elZoneBanner = document.getElementById('zone-banner');
const elZoneBannerTitle = document.getElementById('zone-banner-title');
const elZoneBannerSub = document.getElementById('zone-banner-sub');
const elAirIndicator = document.getElementById('air-indicator');
const elAirTime = document.getElementById('air-time');

// Menu & Summary elements
const elMenuBestRow = document.getElementById('menu-best-row');
const elMenuBestScore = document.getElementById('menu-best-score');
const elCrashReason = document.getElementById('crash-reason');
const elResultScore = document.getElementById('result-score');
const elResultNewBest = document.getElementById('result-new-best');
const elStatDistance = document.getElementById('stat-distance');
const elStatDrop = document.getElementById('stat-drop');
const elStatSpeed = document.getElementById('stat-speed');
const elStatTricks = document.getElementById('stat-tricks');

let zoneBannerTimer = null;
let isMuted = false;

function formatNum(n) {
  return Number(n).toLocaleString(getLang() === 'en' ? 'en-US' : 'ko-KR');
}

function applyLanguageUI() {
  const dict = t();
  document.title = dict.pageTitle;
  document.documentElement.lang = getLang();

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (typeof dict[key] === 'string') {
      el.textContent = dict[key];
    }
  });

  const btnMuteEl = document.getElementById('btn-mute');
  if (btnMuteEl) {
    btnMuteEl.textContent = isMuted ? dict.hudSoundOff : dict.hudSoundOn;
  }

  ['btn-lang-menu', 'btn-lang-hud'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.textContent = dict.langToggleBtn;
      btn.title = dict.langToggleTitle;
    }
  });
}

function showToast(label, points = null, combo = 1) {
  const toast = document.createElement('div');
  toast.className = 'trick-toast';
  if (points !== null) {
    toast.innerHTML = `<span>${label}</span><span class="trick-toast-pts">+${formatNum(points)}${combo > 1 ? ` ×${combo}` : ''}</span>`;
  } else {
    toast.textContent = label;
  }
  elTrickFeed.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 2150);
}

const game = new SnowboardGame(canvas, {
  onStateChange(state) {
    menuOverlay.classList.toggle('hidden', state !== 'menu');
    pauseOverlay.classList.toggle('hidden', state !== 'paused');
    crashOverlay.classList.toggle('hidden', state !== 'crashed');
    hud.classList.toggle('hidden', state === 'menu');

    if (state !== 'playing') {
      elAirIndicator.classList.add('hidden');
      speedVignette.style.opacity = '0';
    }
  },

  onHudUpdate(data) {
    elZoneName.textContent = data.zoneName;
    elSteepness.textContent = `${data.steepness}°`;
    elScore.textContent = formatNum(data.score);
    elBest.textContent = formatNum(data.bestScore);
    if (elLives) {
      elLives.classList.toggle('invuln', Boolean(data.invulnerable));
      elLifePips.forEach((pip, idx) => {
        pip.classList.toggle('active', idx < data.lives);
      });
    }
    elSpeed.textContent = String(data.speedKmh);
    elDistance.textContent = `${formatNum(data.distance)}m`;
    elDrop.textContent = `${formatNum(data.altitudeDrop)}m`;

    elSpeedBlock.classList.toggle('surge', data.surge);

    if (data.combo > 1 && data.comboProgress > 0) {
      elComboPill.textContent = `×${data.combo}`;
      elComboPill.classList.remove('hidden');
      elComboTrack.classList.remove('hidden');
      elComboFill.style.transform = `scaleX(${data.comboProgress.toFixed(3)})`;
    } else {
      elComboPill.classList.add('hidden');
      elComboTrack.classList.add('hidden');
    }

    if (data.airborne && data.airTime > 0.25) {
      elAirIndicator.classList.remove('hidden');
      elAirTime.textContent = `${data.airTime.toFixed(1)}s`;
    } else {
      elAirIndicator.classList.add('hidden');
    }

    // Dynamic high-speed vignette intensity
    const speedIntensity = Math.max(0, Math.min(1, (data.speedKmh - 72) / 55));
    speedVignette.classList.toggle('surge', data.surge);
    speedVignette.style.opacity = String(data.surge ? 0.9 : speedIntensity * 0.85);
  },

  onTrickPopup(label, points, combo) {
    showToast(label, points, combo);
  },

  onNotice(text) {
    showToast(text, null, 1);
  },

  onZoneBanner(zone) {
    clearTimeout(zoneBannerTimer);
    const zInfo = t().zones[zone.id] || t().zones[1];
    elZoneBannerTitle.textContent = zInfo.name;
    elZoneBannerSub.textContent = zInfo.sub(zone.steepness);
    elZoneBanner.classList.remove('hidden');
    // Restart animation cleanly
    elZoneBanner.style.animation = 'none';
    void elZoneBanner.offsetWidth;
    elZoneBanner.style.animation = '';
    zoneBannerTimer = setTimeout(() => {
      elZoneBanner.classList.add('hidden');
    }, 2650);
  },

  onCrash(summary) {
    elCrashReason.textContent = summary.reason;
    elResultScore.textContent = formatNum(summary.score);
    elResultNewBest.classList.toggle('hidden', !summary.isNewBest);
    elStatDistance.textContent = `${formatNum(summary.distance)}m`;
    elStatDrop.textContent = `${formatNum(summary.altitudeDrop)}m`;
    elStatSpeed.textContent = `${summary.topSpeedKmh} km/h`;
    elStatTricks.textContent = t().tricksUnit(summary.tricksLanded);

    if (summary.bestScore > 0) {
      elMenuBestRow.classList.remove('hidden');
      elMenuBestScore.textContent = formatNum(summary.bestScore);
    }
  }
});

applyLanguageUI();

// Show saved best score on start screen if available
if (game.bestScore > 0) {
  elMenuBestRow.classList.remove('hidden');
  elMenuBestScore.textContent = formatNum(game.bestScore);
}

// Button event bindings
document.getElementById('btn-start').addEventListener('click', () => game.startGame());
document.getElementById('btn-resume').addEventListener('click', () => game.togglePause());
document.getElementById('btn-pause-restart').addEventListener('click', () => game.restartGame());
document.getElementById('btn-restart').addEventListener('click', () => game.restartGame());
document.getElementById('btn-pause').addEventListener('click', () => game.togglePause());
document.getElementById('btn-camera').addEventListener('click', () => game.cycleCamera());

const btnMute = document.getElementById('btn-mute');
btnMute.addEventListener('click', () => {
  isMuted = game.toggleMute();
  btnMute.textContent = isMuted ? t().hudSoundOff : t().hudSoundOn;
});

['btn-lang-menu', 'btn-lang-hud'].forEach((id) => {
  const btn = document.getElementById(id);
  if (btn) {
    btn.addEventListener('click', () => {
      toggleLang();
      applyLanguageUI();
      game.emitHudUpdate(true);
    });
  }
});

// Touch controls binding
document.querySelectorAll('[data-touch]').forEach((btn) => {
  const action = btn.getAttribute('data-touch');
  const press = (e) => {
    e.preventDefault();
    game.setTouchControl(action, true);
  };
  const release = (e) => {
    e.preventDefault();
    game.setTouchControl(action, false);
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('pointercancel', release);
});
