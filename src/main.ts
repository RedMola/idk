// DOM wiring: screens, HUD, touch controls and preferences.

import './style.css';
import { AudioFx } from './audio';
import { Input } from './input';
import {
  SKILL_DEFS,
  characterById,
  Game,
  TOTAL_WAVES,
  type CharacterId,
  type GameCallbacks,
  type GameState,
  type HudState,
  type RunResult,
  type UpgradeChoice,
} from './game';
import {
  EQUIP_SLOT_NAMES,
  GACHA_COST,
  GACHA_COST10,
  RARITY_INFO,
  equipById,
  type EquipSlot,
} from './meta';
import { spritePortraitUrl } from './sprites';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

const app = el<HTMLDivElement>('app');
const canvas = el<HTMLCanvasElement>('game');
const hud = el<HTMLDivElement>('hud');
const controls = el<HTMLDivElement>('controls');
const menuScreen = el<HTMLElement>('screen-menu');
const upgradeScreen = el<HTMLElement>('screen-upgrade');
const pauseScreen = el<HTMLElement>('screen-pause');
const resultScreen = el<HTMLElement>('screen-result');
const banner = el<HTMLDivElement>('banner');
const bannerTitle = el<HTMLSpanElement>('bannerTitle');
const bannerSub = el<HTMLSpanElement>('bannerSub');
const toast = el<HTMLDivElement>('toast');
const hurtFlash = el<HTMLDivElement>('hurtFlash');

const hpFill = el<HTMLDivElement>('hpFill');
const hpText = el<HTMLSpanElement>('hpText');
const dashFill = el<HTMLDivElement>('dashFill');
const waveText = el<HTMLSpanElement>('waveText');
const runShardsText = el<HTMLSpanElement>('runShards');
const runShardsChip = el<HTMLSpanElement>('runShardsChip');
const scoreText = el<HTMLSpanElement>('scoreText');
const comboBox = el<HTMLDivElement>('comboBox');
const comboNum = el<HTMLSpanElement>('comboNum');
const comboMult = el<HTMLSpanElement>('comboMult');
const bossBar = el<HTMLDivElement>('bossBar');
const bossName = el<HTMLSpanElement>('bossName');
const bossFill = el<HTMLDivElement>('bossFill');

const pauseBtn = el<HTMLButtonElement>('pauseBtn');
const soundBtn = el<HTMLButtonElement>('soundBtn');
const vibeBtn = el<HTMLButtonElement>('vibeBtn');
const startBtn = el<HTMLButtonElement>('startBtn');
const infiniteBtn = el<HTMLButtonElement>('infiniteBtn');
const diffEasy = el<HTMLButtonElement>('diffEasy');
const diffNormal = el<HTMLButtonElement>('diffNormal');
const diffHard = el<HTMLButtonElement>('diffHard');
const bestScore = el<HTMLSpanElement>('bestScore');
const charRow = el<HTMLDivElement>('charRow');
const charDesc = el<HTMLParagraphElement>('charDesc');
const forgeScreen = el<HTMLElement>('screen-forge');
const forgeBtn = el<HTMLButtonElement>('forgeBtn');
const forgeShards = el<HTMLSpanElement>('forgeShards');
const forgeList = el<HTMLDivElement>('forgeList');
const forgeCloseBtn = el<HTMLButtonElement>('forgeCloseBtn');
const shardCount = el<HTMLSpanElement>('shardCount');
const resultEmbersTotal = el<HTMLSpanElement>('resultEmbersTotal');
const resultEmbersDetail = el<HTMLSpanElement>('resultEmbersDetail');
const resultLoot = el<HTMLParagraphElement>('resultLoot');
const gachaBtn = el<HTMLButtonElement>('gachaBtn');
const gachaScreen = el<HTMLElement>('screen-gacha');
const gachaShards = el<HTMLSpanElement>('gachaShards');
const gachaBtn1 = el<HTMLButtonElement>('gachaBtn1');
const gachaBtn10 = el<HTMLButtonElement>('gachaBtn10');
const gachaResults = el<HTMLDivElement>('gachaResults');
const gachaCloseBtn = el<HTMLButtonElement>('gachaCloseBtn');
const gearBtn = el<HTMLButtonElement>('gearBtn');
const gearScreen = el<HTMLElement>('screen-gear');
const gearSlots = el<HTMLDivElement>('gearSlots');
const gearList = el<HTMLDivElement>('gearList');
const gearCloseBtn = el<HTMLButtonElement>('gearCloseBtn');
const moreBtn = el<HTMLButtonElement>('moreBtn');
const moreScreen = el<HTMLElement>('screen-more');
const moreCloseBtn = el<HTMLButtonElement>('moreCloseBtn');
const achList = el<HTMLDivElement>('achList');
const exportSaveBtn = el<HTMLButtonElement>('exportSaveBtn');
const importSaveBtn = el<HTMLButtonElement>('importSaveBtn');
const importFile = el<HTMLInputElement>('importFile');
const leaderboard = el<HTMLDivElement>('leaderboard');
const cardRow = el<HTMLDivElement>('cardRow');
const upgradeTitle = el<HTMLHeadingElement>('upgradeTitle');
const resumeBtn = el<HTMLButtonElement>('resumeBtn');
const pauseMenuBtn = el<HTMLButtonElement>('pauseMenuBtn');
const retryBtn = el<HTMLButtonElement>('retryBtn');
const resultMenuBtn = el<HTMLButtonElement>('resultMenuBtn');

const resultKicker = el<HTMLSpanElement>('resultKicker');
const resultTitle = el<HTMLHeadingElement>('resultTitle');
const resultSub = el<HTMLParagraphElement>('resultSub');
const newBest = el<HTMLDivElement>('newBest');
const statScore = el<HTMLSpanElement>('statScore');
const statWave = el<HTMLSpanElement>('statWave');
const statCombo = el<HTMLSpanElement>('statCombo');
const statKills = el<HTMLSpanElement>('statKills');
const statTime = el<HTMLSpanElement>('statTime');
const statBest = el<HTMLSpanElement>('statBest');

const joyZone = el<HTMLDivElement>('joyZone');
const joyBase = el<HTMLDivElement>('joyBase');
const joyKnob = el<HTMLDivElement>('joyKnob');
const attackBtn = el<HTMLButtonElement>('attackBtn');
const dashBtn = el<HTMLButtonElement>('dashBtn');
const skillBtn = el<HTMLButtonElement>('skillBtn');
const skillName = el<HTMLSpanElement>('skillName');

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------

const SOUND_KEY = 'emberblade.sound.v1';
const VIBE_KEY = 'emberblade.vibe.v1';
const BEST_KEY = 'emberblade.best.v1';
const CHAR_KEY = 'emberblade.char.v1';

function readPref(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage failures
  }
}

const hasVibrate = 'vibrate' in navigator;
let soundOn = readPref(SOUND_KEY, '1') !== '0';
let vibeOn = hasVibrate && readPref(VIBE_KEY, '1') !== '0';

const audio = new AudioFx();
const input = new Input();

function applyPrefs(): void {
  audio.setMuted(!soundOn);
  soundBtn.classList.toggle('off', !soundOn);
  soundBtn.setAttribute('aria-pressed', String(soundOn));
  soundBtn.title = soundOn ? '소리 끄기' : '소리 켜기';

  vibeBtn.classList.toggle('off', !vibeOn);
  vibeBtn.setAttribute('aria-pressed', String(vibeOn));
  vibeBtn.title = vibeOn ? '진동 끄기' : '진동 켜기';
  if (!hasVibrate) vibeBtn.classList.add('hidden');
}

let lastVibeAt = 0;
function vibrate(ms: number): void {
  if (!vibeOn || !hasVibrate) return;
  const now = performance.now();
  if (ms < 30 && now - lastVibeAt < 30) return;
  lastVibeAt = now;
  try {
    navigator.vibrate(ms);
  } catch {
    // ignore
  }
}

function showBest(): void {
  const n = Number(readPref(BEST_KEY, '0'));
  bestScore.textContent = Number.isFinite(n) && n > 0 ? Math.max(0, Math.floor(n)).toLocaleString('ko-KR') : '0';
}

function blurActive(): void {
  const ae = document.activeElement;
  if (ae instanceof HTMLElement) ae.blur();
}

// ---------------------------------------------------------------------------
// UI feedback helpers
// ---------------------------------------------------------------------------

let toastTimer = 0;
function showToast(text: string, ms: number): void {
  window.clearTimeout(toastTimer);
  toast.textContent = text;
  toast.classList.add('show');
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), ms);
}

function hideToast(): void {
  window.clearTimeout(toastTimer);
  toast.classList.remove('show');
}

function retrigger(node: HTMLElement, cls: string): void {
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
}

function showBanner(title: string, sub: string, kind: 'wave' | 'boss' | 'clear'): void {
  banner.className = `banner banner--${kind}`;
  bannerTitle.textContent = title;
  bannerSub.textContent = sub;
  void banner.offsetWidth;
  banner.classList.add('show');
}

function showUpgrades(choices: UpgradeChoice[], wave: number): void {
  upgradeTitle.textContent = `WAVE ${wave} 클리어!`;
  cardRow.innerHTML = '';
  choices.forEach((c, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.dataset.id = c.id;
    const pips = Array.from({ length: c.max }, (_, k) => `<i class="pip${k < c.level ? ' on' : ''}"></i>`).join('');
    btn.innerHTML = `
      <span class="card-key">${i + 1}</span>
      <span class="card-icon-wrap"><img class="card-icon" src="${c.icon}" alt="" draggable="false"></span>
      <span class="card-lv">Lv.${c.level} → Lv.${c.level + 1}</span>
      <span class="card-name">${c.name}</span>
      <span class="card-desc">${c.desc}</span>
      <span class="card-pips">${pips}</span>`;
    btn.addEventListener('click', () => {
      game.chooseUpgrade(i);
    });
    cardRow.appendChild(btn);
  });
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function showResult(r: RunResult): void {
  resultScreen.dataset.result = r.victory ? 'win' : 'lose';
  resultKicker.textContent = r.victory ? 'VICTORY' : 'RUN OVER';
  resultTitle.textContent = r.victory ? '차원 마왕을 물리쳤다!' : '차원문이 닫혔다';
  resultSub.textContent = r.victory
    ? '검은 여전히 뜨겁다. 다음 불씨가 너를 기다린다.'
    : '붉은 예고를 보고, 한 번 더 회피하라.';
  newBest.classList.toggle('hidden', !r.newBest);
  statScore.textContent = r.score.toLocaleString('ko-KR');
  statWave.textContent = game.infiniteMode ? `${r.wave} (무한)` : `${r.wave} / ${TOTAL_WAVES}`;
  statCombo.textContent = `${r.maxCombo}`;
  statKills.textContent = `${r.kills}`;
  statTime.textContent = formatTime(r.time);
  statBest.textContent = r.best.toLocaleString('ko-KR');
  resultEmbersTotal.textContent = `게이트 조각 +${r.embers} · 보유 ${r.embersTotal}`;
  resultEmbersDetail.textContent = `전투 수집 ${r.runEmbers} + 완주 보상 ${r.emberBonus}`;
  if (r.loot.length) {
    resultLoot.textContent = `획득 장비: ${r.loot.map((d) => (d.isNew ? `${d.name} [${d.rarity}]` : `${d.name} 중복 → ◆ +${d.refund}`)).join(' · ')}`;
    resultLoot.classList.remove('hidden');
  } else {
    resultLoot.classList.add('hidden');
  }
  showBest();
  updateShardsUI();
  // leaderboard update
  const lb = loadLb();
  lb.push({ score: r.score, wave: r.wave, date: new Date().toLocaleDateString('ko-KR') });
  lb.sort((a, b) => b.score - a.score);
  saveLb(lb);
  // achievements
  if (r.victory) unlockAch('first');
  if (r.kills >= 100) unlockAch('kills100');
  if (r.wave >= 12) unlockAch('wave12');
  if (game.infiniteMode && r.wave >= 15) unlockAch('infinite');
  if (game.difficultyMode === 'hard' && r.victory) unlockAch('hard');
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

let lastCombo = 0;
let lastRunEmbers = 0;

function updateHud(h: HudState): void {
  const hp = Math.max(0, Math.min(h.maxHp, h.hp));
  hpFill.style.width = `${(hp / Math.max(1, h.maxHp)) * 100}%`;
  hpText.textContent = `${h.hp}`;
  dashFill.style.width = `${Math.max(0, Math.min(1, h.dashReady)) * 100}%`;
  dashBtn.style.setProperty('--cd', `${Math.max(0, Math.min(1, 1 - h.dashReady))}`);
  dashBtn.classList.toggle('ready', h.dashReady >= 1);
  waveText.textContent = `${h.stageName} ${h.stageWave}/${h.stageWaves}`;
  scoreText.textContent = h.score.toLocaleString('ko-KR');

  const sk = SKILL_DEFS[game.character.skill];
  skillName.textContent = sk.name;
  skillBtn.style.setProperty('--skill-color', sk.color);
  skillBtn.style.setProperty('--cd', `${Math.max(0, Math.min(1, 1 - h.skillReady))}`);
  skillBtn.classList.toggle('ready', h.skillReady >= 1);

  if (h.runEmbers !== lastRunEmbers) {
    if (h.runEmbers > lastRunEmbers) retrigger(runShardsChip, 'pop');
    lastRunEmbers = h.runEmbers;
    runShardsText.textContent = h.runEmbers.toLocaleString('ko-KR');
  }

  app.classList.toggle('low-hp', hp > 0 && hp / Math.max(1, h.maxHp) <= 0.3);

  if (h.combo !== lastCombo) {
    if (h.combo >= 2) {
      comboNum.textContent = `${h.combo}`;
      comboMult.textContent = `x${h.comboMult.toFixed(2)}`;
      comboBox.classList.add('on');
      retrigger(comboNum, 'pop');
    } else {
      comboBox.classList.remove('on');
    }
    lastCombo = h.combo;
  }

  if (h.bossName) {
    bossBar.classList.remove('hidden');
    bossName.textContent = `${h.bossName} · GATE LORD`;
    bossFill.style.width = `${Math.max(0, Math.min(1, h.bossHp / Math.max(1, h.bossMax))) * 100}%`;
  } else {
    bossBar.classList.add('hidden');
  }
}

// ---------------------------------------------------------------------------
// State transitions
// ---------------------------------------------------------------------------

function releaseControls(): void {
  attackId = null;
  attackBtn.classList.remove('pressed');
  dashBtn.classList.remove('pressed');
  joyId = null;
  joyKnob.style.transform = 'translate(0px, 0px)';
  joyZone.classList.remove('active');
  input.setTouchAttack(false);
  input.setJoystick(0, 0);
}

function setState(state: GameState): void {
  if (state !== 'menu') {
    closeForge(false);
    closeGacha(false);
    closeGear(false);
    closeMore(false);
  }
  app.dataset.state = state;
  menuScreen.classList.toggle('hidden', state !== 'menu');
  hud.classList.toggle('hidden', !(state === 'playing' || state === 'paused' || state === 'upgrade'));
  controls.classList.toggle('hidden', state !== 'playing');
  controls.setAttribute('aria-hidden', String(state !== 'playing'));
  upgradeScreen.classList.toggle('hidden', state !== 'upgrade');
  pauseScreen.classList.toggle('hidden', state !== 'paused');
  resultScreen.classList.toggle('hidden', !(state === 'gameover' || state === 'victory'));

  input.enabled = state === 'playing';
  if (state !== 'playing') {
    input.clear();
    releaseControls();
    hideToast();
    if (state === 'menu' || state === 'gameover' || state === 'victory') {
      app.classList.remove('low-hp');
      bossBar.classList.add('hidden');
      comboBox.classList.remove('on');
    }
  } else {
    blurActive();
  }
  if (state === 'menu') {
    lastCombo = 0;
    showBest();
    updateShardsUI();
  }
}

function startGame(): void {
  audio.unlock();
  blurActive();
  hideToast();
  lastCombo = 0;
  game.startRun();
  const firstRun = window.localStorage.getItem('emberblade.tutorial.v1') !== '1';
  if (firstRun) {
    window.localStorage.setItem('emberblade.tutorial.v1', '1');
    window.setTimeout(() => showToast('WASD/스틱으로 이동, 공격 버튼으로 3연격', 2600), 300);
    window.setTimeout(() => showToast('E/스킬 버튼으로 고유 스킬 사용', 2600), 3000);
    window.setTimeout(() => showToast('보스를 쓰러뜨리고 게이트 조각을 모아라', 2600), 5700);
  }
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  showToast(
    coarse ? '스틱으로 이동 · 검을 꾹 누르면 3연격' : 'WASD 이동 · J/스페이스 공격 · K/Shift 회피',
    4200,
  );
}

// ---------------------------------------------------------------------------
// Game instance
// ---------------------------------------------------------------------------

const callbacks: GameCallbacks = {
  onState: (state) => setState(state),
  onHud: (h) => updateHud(h),
  onUpgrade: (choices, wave) => showUpgrades(choices, wave),
  onBanner: (title, sub, kind) => showBanner(title, sub, kind),
  onRunEnd: (r) => showResult(r),
  onHurt: () => retrigger(hurtFlash, 'hit'),
  onHaptic: (ms) => vibrate(ms),
};

const game = new Game(canvas, input, audio, callbacks);

function layout(): void {
  game.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
}
layout();

let resizeRaf = 0;
function requestLayout(): void {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(layout);
}
window.addEventListener('resize', requestLayout);
window.addEventListener('orientationchange', () => {
  window.setTimeout(requestLayout, 120);
});
if (window.visualViewport) window.visualViewport.addEventListener('resize', requestLayout);

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

startBtn.addEventListener('click', startGame);
infiniteBtn.addEventListener('click', () => { audio.unlock(); blurActive(); hideToast(); lastCombo = 0; game.startRun(true); const coarse = window.matchMedia('(pointer: coarse)').matches; showToast(coarse ? '무한 모드' : '무한 모드 시작', 2000); });
function syncDiffUI(): void {
  const d = game.difficultyMode;
  diffEasy.classList.toggle('btn-primary', d === 'easy');
  diffEasy.classList.toggle('btn-ghost', d !== 'easy');
  diffNormal.classList.toggle('btn-primary', d === 'normal');
  diffNormal.classList.toggle('btn-ghost', d !== 'normal');
  diffHard.classList.toggle('btn-primary', d === 'hard');
  diffHard.classList.toggle('btn-ghost', d !== 'hard');
}
syncDiffUI();
diffEasy.addEventListener('click', () => { game.setDifficulty('easy'); syncDiffUI(); audio.select(); });
diffNormal.addEventListener('click', () => { game.setDifficulty('normal'); syncDiffUI(); audio.select(); });
diffHard.addEventListener('click', () => { game.setDifficulty('hard'); syncDiffUI(); audio.select(); });
retryBtn.addEventListener('click', startGame);
forgeBtn.addEventListener('click', () => {
  blurActive();
  audio.unlock();
  openForge();
});
forgeCloseBtn.addEventListener('click', () => {
  blurActive();
  closeForge();
});
gachaBtn.addEventListener('click', () => {
  blurActive();
  audio.unlock();
  openGacha();
});
gachaCloseBtn.addEventListener('click', () => {
  blurActive();
  closeGacha();
});
gachaBtn1.addEventListener('click', () => pullGacha(1));
gachaBtn10.addEventListener('click', () => pullGacha(10));
gearBtn.addEventListener('click', () => {
  blurActive();
  audio.unlock();
  openGear();
});
gearCloseBtn.addEventListener('click', () => {
  blurActive();
  closeGear();
});
resultMenuBtn.addEventListener('click', () => {
  blurActive();
  game.toMenu();
});
pauseMenuBtn.addEventListener('click', () => {
  blurActive();
  game.toMenu();
});
resumeBtn.addEventListener('click', () => {
  blurActive();
  game.resume();
});
pauseBtn.addEventListener('click', () => {
  blurActive();
  audio.unlock();
  game.pause();
});
soundBtn.addEventListener('click', () => {
  audio.unlock();
  soundOn = !soundOn;
  writePref(SOUND_KEY, soundOn ? '1' : '0');
  applyPrefs();
  if (soundOn) audio.select();
  blurActive();
});
vibeBtn.addEventListener('click', () => {
  if (!hasVibrate) return;
  vibeOn = !vibeOn;
  writePref(VIBE_KEY, vibeOn ? '1' : '0');
  applyPrefs();
  if (vibeOn) vibrate(20);
  blurActive();
});

// ---------------------------------------------------------------------------
// Character select
// ---------------------------------------------------------------------------

let selectedChar: CharacterId = characterById(readPref(CHAR_KEY, '')).id;
if (!game.isOwned(selectedChar)) selectedChar = 'knight';

function syncCharUI(): void {
  const def = characterById(selectedChar);
  charRow.querySelectorAll<HTMLButtonElement>('.char-card').forEach((b) => {
    const on = b.dataset.id === def.id;
    b.classList.toggle('sel', on);
    b.setAttribute('aria-checked', String(on));
  });
  const sk = SKILL_DEFS[def.skill];
  charDesc.textContent = `${def.desc} 스킬 [${sk.name}] ${sk.desc}`;
  skillName.textContent = sk.name;
  skillBtn.style.setProperty('--skill-color', sk.color);
  skillBtn.setAttribute('aria-label', `스킬: ${sk.name}`);
}

function selectCharacter(id: CharacterId, sound = false): void {
  const def = characterById(id);
  if (def.gacha && !game.isOwned(def.id)) return;
  selectedChar = def.id;
  writePref(CHAR_KEY, selectedChar);
  game.setCharacter(def.id);
  syncCharUI();
  if (sound) {
    audio.unlock();
    audio.select();
  }
}

function buildCharCards(): void {
  charRow.innerHTML = '';
  for (const c of game.ownedCharacters()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'char-card';
    btn.dataset.id = c.id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');
    btn.style.setProperty('--char-accent', c.accent);

    const portrait = document.createElement('span');
    portrait.className = 'char-portrait';
    const img = document.createElement('img');
    img.src = spritePortraitUrl(c.sprite, 3);
    img.alt = '';
    img.draggable = false;
    portrait.appendChild(img);

    const name = document.createElement('span');
    name.className = 'char-name';
    name.textContent = c.name;
    const role = document.createElement('span');
    role.className = 'char-role';
    role.textContent = `${c.role} · ${RARITY_INFO[c.rarity].label}`;

    btn.append(portrait, name, role);
    btn.addEventListener('click', () => selectCharacter(c.id, true));
    charRow.appendChild(btn);
  }
}

buildCharCards();
selectCharacter(selectedChar);

// ---------------------------------------------------------------------------
// Ember Forge (permanent stat training)
// ---------------------------------------------------------------------------

let forgeOpen = false;

function updateShardsUI(): void {
  const text = game.shardsCount.toLocaleString('ko-KR');
  shardCount.textContent = text;
  forgeShards.textContent = text;
  gachaShards.textContent = text;
  updateGachaButtons();
}

function renderForge(): void {
  updateShardsUI();
  forgeList.innerHTML = '';
  for (const t of game.getTraining()) {
    const row = document.createElement('div');
    row.className = `forge-row${t.level >= t.max ? ' maxed' : t.canBuy ? '' : ' locked'}`;

    const info = document.createElement('div');
    info.className = 'forge-info';
    const top = document.createElement('div');
    top.className = 'forge-top';
    const name = document.createElement('span');
    name.className = 'forge-name';
    name.textContent = t.name;
    const lv = document.createElement('span');
    lv.className = 'forge-lv';
    lv.textContent = `Lv.${t.level} / ${t.max}`;
    top.append(name, lv);
    const desc = document.createElement('div');
    desc.className = 'forge-desc';
    desc.textContent = t.desc;
    const pips = document.createElement('div');
    pips.className = 'forge-pips';
    for (let k = 0; k < t.max; k++) {
      const pip = document.createElement('i');
      pip.className = `pip${k < t.level ? ' on' : ''}`;
      pips.appendChild(pip);
    }
    info.append(top, desc, pips);

    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'forge-buy';
    buy.disabled = !t.canBuy;
    buy.innerHTML = t.cost === null ? 'MAX' : `<span class="forge-cost">◆ ${t.cost}</span><span class="forge-buy-label">강화</span>`;
    buy.setAttribute(
      'aria-label',
      t.cost === null ? `${t.name} 최대 레벨` : `${t.name} 강화, 게이트 조각 ${t.cost} 필요`,
    );
    buy.addEventListener('click', () => {
      if (game.buyTraining(t.id)) {
        audio.select();
        renderForge();
      }
    });

    row.append(info, buy);
    forgeList.appendChild(row);
  }
}

function openForge(): void {
  if (game.state !== 'menu' || forgeOpen || gachaOpen || gearOpen) return;
  forgeOpen = true;
  app.dataset.forgeOpen = '1';
  forgeScreen.classList.remove('hidden');
  renderForge();
}

function closeForge(playSound = true): void {
  if (!forgeOpen) return;
  forgeOpen = false;
  delete app.dataset.forgeOpen;
  forgeScreen.classList.add('hidden');
  if (playSound) audio.select();
}

// ---------------------------------------------------------------------------
// Gacha (hero summon)
// ---------------------------------------------------------------------------

let gachaOpen = false;

function updateGachaButtons(): void {
  const n = game.shardsCount;
  gachaBtn1.disabled = n < GACHA_COST;
  gachaBtn10.disabled = n < GACHA_COST10;
}

function openGacha(): void {
  if (game.state !== 'menu' || gachaOpen || forgeOpen || gearOpen) return;
  gachaOpen = true;
  app.dataset.gachaOpen = '1';
  gachaScreen.classList.remove('hidden');
  gachaResults.innerHTML = '<p class="gacha-hint">소환 버튼을 누르면 영웅이 나타난다.<br>중복 영웅은 게이트 조각으로 환급된다.</p>';
  updateShardsUI();
}

function closeGacha(playSound = true): void {
  if (!gachaOpen) return;
  gachaOpen = false;
  delete app.dataset.gachaOpen;
  gachaScreen.classList.add('hidden');
  if (playSound) audio.select();
}

function pullGacha(count: 1 | 10): void {
  const pulls = game.pullGacha(count);
  if (!pulls) {
    showToast('게이트 조각이 부족하다', 1500);
    return;
  }
  audio.unlock();
  gachaResults.innerHTML = '';
  let gotSSR = false;
  pulls.forEach((p, i) => {
    const def = characterById(p.id);
    const info = RARITY_INFO[p.rarity];
    const card = document.createElement('div');
    card.className = `gacha-card gacha-${p.rarity.toLowerCase()} ${p.isNew ? 'gacha-new' : 'gacha-dup'}`;
    card.style.setProperty('--rarity', info.color);
    card.style.setProperty('--rarity-glow', info.glow);
    card.style.animationDelay = `${i * 85}ms`;
    card.innerHTML = `
      <span class="gacha-rarity">${info.label} · ${p.rarity}</span>
      <span class="gacha-portrait"><img src="${spritePortraitUrl(def.sprite, 4)}" alt="" draggable="false"></span>
      <span class="gacha-name">${p.name}</span>
      <span class="gacha-tag">${p.isNew ? 'NEW' : `중복 · ◆ ${p.refund}`}</span>`;
    gachaResults.appendChild(card);
    if (p.rarity === 'SSR') gotSSR = true;
  });
  if (gotSSR) audio.upgrade();
  else audio.select();
  updateShardsUI();
  buildCharCards();
  syncCharUI();
  if (pulls.some((p) => p.isNew)) showToast('새 영웅이 합류했다!', 1600);
}

// ---------------------------------------------------------------------------
// Equipment
// ---------------------------------------------------------------------------

let gearOpen = false;
let moreOpen = false;

function renderGear(): void {
  const eq = game.getEquipped();
  gearSlots.innerHTML = '';
  for (const slot of ['weapon', 'armor', 'accessory'] as EquipSlot[]) {
    const def = equipById(eq[slot]);
    const box = document.createElement('div');
    box.className = `gear-slot${def ? ' filled' : ''}`;
    if (def) box.style.setProperty('--rarity', RARITY_INFO[def.rarity].color);
    box.innerHTML = `
      <span class="gear-slot-label">${EQUIP_SLOT_NAMES[slot]}</span>
      <span class="gear-slot-name">${def ? def.name : '비어 있음'}</span>
      <span class="gear-slot-stat">${def ? def.desc : '장비를 장착하세요'}</span>`;
    if (def) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gear-equip gear-unequip';
      btn.textContent = '해제';
      btn.addEventListener('click', () => {
        if (game.unequipSlot(slot)) {
          audio.select();
          renderGear();
        }
      });
      box.appendChild(btn);
    }
    gearSlots.appendChild(box);
  }

  const equippedIds = new Set(Object.values(eq).filter((v): v is string => !!v));
  const owned = game.getOwnedEquip();
  gearList.innerHTML = '';
  if (!owned.length) {
    const p = document.createElement('p');
    p.className = 'gear-empty';
    p.textContent = '아직 장비가 없다. 모험을 끝내면 장비를 얻는다.';
    gearList.appendChild(p);
    return;
  }
  for (const def of owned) {
    const info = RARITY_INFO[def.rarity];
    const on = equippedIds.has(def.id);
    const row = document.createElement('div');
    row.className = `gear-row${on ? ' equipped' : ''}`;
    row.style.setProperty('--rarity', info.color);
    row.innerHTML = `
      <span class="gear-row-info">
        <span class="gear-row-top"><span class="gear-row-name">${def.name}</span><span class="gear-row-rar">${info.label} · ${EQUIP_SLOT_NAMES[def.slot]}</span></span>
        <span class="gear-row-desc">${def.desc}</span>
      </span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gear-equip';
    btn.textContent = on ? '장착됨' : '장착';
    btn.disabled = on;
    btn.addEventListener('click', () => {
      if (game.equipItem(def.id)) {
        audio.select();
        renderGear();
      }
    });
    row.appendChild(btn);
    gearList.appendChild(row);
  }
}

function openGear(): void {
  if (game.state !== 'menu' || gearOpen || forgeOpen || gachaOpen) return;
  gearOpen = true;
  app.dataset.gearOpen = '1';
  gearScreen.classList.remove('hidden');
  renderGear();
}

function closeGear(playSound = true): void {
  if (!gearOpen) return;
  gearOpen = false;
  delete app.dataset.gearOpen;
  gearScreen.classList.add('hidden');
  if (playSound) audio.select();
}

updateShardsUI();

// ---------------------------------------------------------------------------
// More: achievements, leaderboard, save backup
// ---------------------------------------------------------------------------

const ACH_KEY = 'emberblade.ach.v1';
const LB_KEY = 'emberblade.lb.v1';
const ACH_DEFS = [
  { id: 'first', name: '첫 승리', desc: '게임에서 승리한다.' },
  { id: 'kills100', name: '백 처치', desc: '한 판에 적 100명을 처치한다.' },
  { id: 'wave12', name: '12웨이브', desc: '12웨이브에 도달한다.' },
  { id: 'infinite', name: '무한 생존', desc: '무한 모드에서 15웨이브에 도달한다.' },
  { id: 'hard', name: '어려움 정복', desc: '어려움 난이도로 승리한다.' },
];

function loadAch(): Set<string> {
  try { return new Set(JSON.parse(window.localStorage.getItem(ACH_KEY) ?? '[]')); } catch { return new Set(); }
}
function saveAch(s: Set<string>): void {
  try { window.localStorage.setItem(ACH_KEY, JSON.stringify([...s])); } catch {}
}
let unlockedAch = loadAch();

function unlockAch(id: string): void {
  if (unlockedAch.has(id)) return;
  const def = ACH_DEFS.find((a) => a.id === id);
  if (!def) return;
  unlockedAch.add(id);
  saveAch(unlockedAch);
  showToast(`업적 달성: ${def.name}`, 2200);
}

function renderAch(): void {
  achList.innerHTML = '';
  for (const a of ACH_DEFS) {
    const row = document.createElement('div');
    row.className = `ach-row${unlockedAch.has(a.id) ? ' on' : ''}`;
    row.innerHTML = `<span class="ach-name">${a.name}</span><span class="ach-desc">${a.desc}</span><span class="ach-state">${unlockedAch.has(a.id) ? '달성' : '미달성'}</span>`;
    achList.appendChild(row);
  }
}

function loadLb(): Array<{ score: number; wave: number; date: string }> {
  try { return JSON.parse(window.localStorage.getItem(LB_KEY) ?? '[]'); } catch { return []; }
}
function saveLb(list: Array<{ score: number; wave: number; date: string }>): void {
  try { window.localStorage.setItem(LB_KEY, JSON.stringify(list.slice(0, 5))); } catch {}
}
function renderLb(): void {
  const list = loadLb();
  leaderboard.innerHTML = '<div class="lb-title">리더보드 (상위 5)</div>';
  if (!list.length) { leaderboard.innerHTML += '<p class="gear-empty">기록이 없다.</p>'; return; }
  list.forEach((e, i) => {
    const row = document.createElement('div');
    row.className = 'lb-row';
    row.innerHTML = `<span>${i + 1}.</span><span>${e.score.toLocaleString('ko-KR')}</span><span>W${e.wave}</span><span>${e.date}</span>`;
    leaderboard.appendChild(row);
  });
}

function openMore(): void {
  if (game.state !== 'menu' || moreOpen) return;
  moreOpen = true;
  moreScreen.classList.remove('hidden');
  renderAch();
  renderLb();
}
function closeMore(playSound = true): void {
  if (!moreOpen) return;
  moreOpen = false;
  moreScreen.classList.add('hidden');
  if (playSound) audio.select();
}

moreBtn.addEventListener('click', () => { blurActive(); audio.unlock(); openMore(); });
moreCloseBtn.addEventListener('click', () => { blurActive(); closeMore(); });
exportSaveBtn.addEventListener('click', () => {
  const data: Record<string, string | null> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k) data[k] = window.localStorage.getItem(k);
  }
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'emberblade-save.json'; a.click();
  URL.revokeObjectURL(url);
  showToast('저장을 내보냈다', 1500);
});
importSaveBtn.addEventListener('click', () => importFile.click());
importFile.addEventListener('change', () => {
  const f = importFile.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(String(r.result)) as Record<string, string | null>;
      for (const k of Object.keys(data)) {
        const v = data[k];
        if (v === null) window.localStorage.removeItem(k);
        else window.localStorage.setItem(k, v);
      }
      showToast('저장을 가져왔다. 새로고침한다', 1800);
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      showToast('가져오기 실패', 1500);
    }
  };
  r.readAsText(f);
});

applyPrefs();
showBest();

// ---------------------------------------------------------------------------
// Touch controls
// ---------------------------------------------------------------------------

let joyId: number | null = null;

function updateJoy(e: PointerEvent): void {
  const r = joyBase.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const travel = r.width * 0.34;
  let dx = (e.clientX - cx) / travel;
  let dy = (e.clientY - cy) / travel;
  let len = Math.hypot(dx, dy);
  if (len > 1) {
    dx /= len;
    dy /= len;
    len = 1;
  }
  const dead = 0.16;
  if (len > dead) {
    const m = (len - dead) / (1 - dead);
    const nx = dx / len;
    const ny = dy / len;
    input.setJoystick(nx * m, ny * m);
  } else {
    input.setJoystick(0, 0);
  }
  joyKnob.style.transform = `translate(${Math.round(dx * travel)}px, ${Math.round(dy * travel)}px)`;
}

joyZone.addEventListener('pointerdown', (e) => {
  if (joyId !== null) return;
  e.preventDefault();
  joyId = e.pointerId;
  try {
    joyZone.setPointerCapture(e.pointerId);
  } catch {
    // pointer capture can fail on some browsers; dragging still works
  }
  joyZone.classList.add('active');
  updateJoy(e);
});
joyZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyId) return;
  e.preventDefault();
  updateJoy(e);
});
function endJoy(e: PointerEvent): void {
  if (e.pointerId !== joyId) return;
  joyId = null;
  joyZone.classList.remove('active');
  joyKnob.style.transform = 'translate(0px, 0px)';
  input.setJoystick(0, 0);
}
joyZone.addEventListener('pointerup', endJoy);
joyZone.addEventListener('pointercancel', endJoy);
joyZone.addEventListener('lostpointercapture', endJoy);

let attackId: number | null = null;
attackBtn.addEventListener('pointerdown', (e) => {
  if (attackId !== null) return;
  e.preventDefault();
  attackId = e.pointerId;
  try {
    attackBtn.setPointerCapture(e.pointerId);
  } catch {
    // ignore
  }
  attackBtn.classList.add('pressed');
  input.setTouchAttack(true);
});
function endAttack(e: PointerEvent): void {
  if (e.pointerId !== attackId) return;
  attackId = null;
  attackBtn.classList.remove('pressed');
  input.setTouchAttack(false);
}
attackBtn.addEventListener('pointerup', endAttack);
attackBtn.addEventListener('pointercancel', endAttack);
attackBtn.addEventListener('lostpointercapture', endAttack);

dashBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  dashBtn.classList.add('pressed');
  input.queueDash();
  try {
    dashBtn.setPointerCapture(e.pointerId);
  } catch {
    // ignore
  }
});
function endDash(e: PointerEvent): void {
  e.preventDefault();
  dashBtn.classList.remove('pressed');
}
dashBtn.addEventListener('pointerup', endDash);
dashBtn.addEventListener('pointercancel', endDash);
dashBtn.addEventListener('lostpointercapture', endDash);

skillBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  skillBtn.classList.add('pressed');
  game.useSkill();
  try {
    skillBtn.setPointerCapture(e.pointerId);
  } catch {
    // ignore
  }
});
function endSkill(e: PointerEvent): void {
  e.preventDefault();
  skillBtn.classList.remove('pressed');
}
skillBtn.addEventListener('pointerup', endSkill);
skillBtn.addEventListener('pointercancel', endSkill);
skillBtn.addEventListener('lostpointercapture', endSkill);

app.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------------------
// Keyboard shortcuts for menus / pause / upgrades
// ---------------------------------------------------------------------------

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (forgeOpen || gachaOpen || gearOpen || moreOpen) {
    if (e.code === 'Escape' || e.code === 'KeyF' || e.code === 'KeyG' || e.code === 'KeyE') {
      e.preventDefault();
      if (forgeOpen) closeForge();
      else if (gachaOpen) closeGacha();
      else if (gearOpen) closeGear();
      else closeMore();
    }
    return;
  }
  const st = game.state;
  const onButton = document.activeElement instanceof HTMLButtonElement;

  if (st === 'playing' && e.code === 'KeyE') {
    e.preventDefault();
    audio.unlock();
    game.useSkill();
    return;
  }

  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (st === 'playing' || st === 'paused') {
      e.preventDefault();
      game.togglePause();
    }
    return;
  }

  if (st === 'menu' && e.code === 'KeyF') {
    e.preventDefault();
    audio.unlock();
    openForge();
    return;
  }

  if (st === 'menu' && e.code === 'KeyG') {
    e.preventDefault();
    audio.unlock();
    openGacha();
    return;
  }

  if (st === 'menu' && e.code === 'KeyE') {
    e.preventDefault();
    audio.unlock();
    openGear();
    return;
  }

  if (st === 'menu' && /^Digit[1-9]$/.test(e.code)) {
    const pick = game.ownedCharacters()[Number(e.code.slice(-1)) - 1];
    if (pick) {
      e.preventDefault();
      selectCharacter(pick.id, true);
    }
    return;
  }

  if ((st === 'menu' || st === 'gameover' || st === 'victory') && (e.code === 'Enter' || e.code === 'Space')) {
    if (onButton) return;
    e.preventDefault();
    startGame();
    return;
  }

  if (st === 'paused' && e.code === 'Enter') {
    if (onButton) return;
    e.preventDefault();
    game.resume();
    return;
  }

  if (st === 'upgrade') {
    const pick = e.code === 'Digit1' || e.code === 'Numpad1' ? 0 : e.code === 'Digit2' || e.code === 'Numpad2' ? 1 : e.code === 'Digit3' || e.code === 'Numpad3' ? 2 : -1;
    if (pick >= 0) {
      e.preventDefault();
      game.chooseUpgrade(pick);
    }
  }
});

// Unlock audio on the first interaction so hit sounds are never late.
window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
window.addEventListener('keydown', () => audio.unlock());

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') game.pause();
});

// Android app shell hooks: pause a running fight and never resume it,
// and let the back button close the Ember Forge overlay first.
window.addEventListener('ember-native-pause', () => {
  if (game.state === 'playing') game.pause();
});
window.addEventListener('ember-native-back', () => {
  if (forgeOpen) closeForge();
  else if (gachaOpen) closeGacha();
  else if (gearOpen) closeGear();
  else if (moreOpen) closeMore();
});

// ---------------------------------------------------------------------------
// PWA service worker (production only, so dev previews never serve stale code)
// ---------------------------------------------------------------------------

// The Android app shell (EmberBladeShell) bundles every asset in the APK, so it
// skips the service worker and avoids stale caches after an app update.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !navigator.userAgent.includes('EmberBladeShell')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // offline support is optional; the game still runs online
    });
  });
}

// Dev-only handle so automated checks can inspect the running game.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__emberGame = game;
}
