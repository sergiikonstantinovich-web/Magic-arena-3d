import * as THREE from 'three';
import { createScene, ARENA_SIZE } from './scene.js';
import { HERO_CLASSES } from './heroes.js';
import { DynamicJoystick } from './joystick.js';
import { AttackButton } from './attackButton.js';
import { MainMenu } from './menu.js';
import { PauseManager } from './pauseManager.js';
import { SquadManager } from './squadManager.js';
import { EnemySquadManager } from './enemySquadManager.js';
import { RightCombatHUD } from './rightCombatHud.js';

const MATCH_DURATION_SECONDS = 300; // 5 минут
const VOTE_DURATION_SECONDS = 12; // 12 секунд на голосование всех 6 игроков
const BASIC_ATTACK_DIVISOR = 5; // Базовый урон делится на 5

const joystick = new DynamicJoystick({
  maxRadius: 58,
  deadzone: 0.12,
  leftZoneRatio: 0.5,
  edgePadding: 16
});

const { scene, camera, renderer } = createScene();
scene.userData.camera = camera;

const debugEl = document.getElementById('debug');

let hasActiveRun = false;
let matchActive = false;
let isOvertime = false;
let matchTimeLeft = MATCH_DURATION_SECONDS;

let allyKills = 0;
let enemyKills = 0;
let currentDefeatScored = false;

// Автоатака активного лидера по ближайшему противнику
const AUTO_ATTACK_ENABLED = true;
let leaderAutoAttackTimer = 0.25;

// 6 слотов голосования: 0..2 — наша команда (синие), 3..5 — вражеская команда (красные)
// Значения: null (не проголосовал) | true (✓ ЗА) | false (✕ ПРОТИВ)
let playerVotes = [null, null, null, null, null, null];
let voteTimeLeft = VOTE_DURATION_SECONDS;
let voteOverlayVisible = false;
let resultOverlayVisible = false;

// --- Верхнее табло: уменьшено в 2 раза, на уровне строки FPS, поверх HP-баров ---
const scoreboardEl = document.createElement('div');
scoreboardEl.id = 'match-scoreboard';
Object.assign(scoreboardEl.style, {
  position: 'fixed',
  top: '10px',
  left: '50%',
  transform: 'translateX(-50%) scale(0.5)',
  transformOrigin: 'top center',
  zIndex: '40',
  display: 'none',
  alignItems: 'center',
  gap: '10px',
  padding: '6px 14px',
  borderRadius: '8px',
  background: 'rgba(9, 13, 26, 0.9)',
  border: '1px solid rgba(148, 163, 184, 0.35)',
  color: '#f8fafc',
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
  userSelect: 'none',
  webkitUserSelect: 'none',
  pointerEvents: 'none',
  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.45)'
});

const allyScoreEl = document.createElement('span');
Object.assign(allyScoreEl.style, {
  fontSize: '15px',
  fontWeight: '900',
  color: '#38bdf8',
  minWidth: '22px',
  textAlign: 'right'
});
allyScoreEl.textContent = '0';

const timerEl = document.createElement('span');
Object.assign(timerEl.style, {
  fontSize: '14px',
  fontWeight: '900',
  letterSpacing: '1px',
  padding: '2px 8px',
  borderRadius: '5px',
  background: 'rgba(30, 41, 59, 0.95)',
  color: '#facc15',
  fontVariantNumeric: 'tabular-nums'
});
timerEl.textContent = '05:00';

const enemyScoreEl = document.createElement('span');
Object.assign(enemyScoreEl.style, {
  fontSize: '15px',
  fontWeight: '900',
  color: '#fb7185',
  minWidth: '22px',
  textAlign: 'left'
});
enemyScoreEl.textContent = '0';

const vsLabelEl = document.createElement('span');
Object.assign(vsLabelEl.style, {
  fontSize: '10px',
  fontWeight: '800',
  color: '#94a3b8'
});
vsLabelEl.textContent = 'VS';

scoreboardEl.appendChild(allyScoreEl);
scoreboardEl.appendChild(vsLabelEl);
scoreboardEl.appendChild(timerEl);
scoreboardEl.appendChild(enemyScoreEl);
document.body.appendChild(scoreboardEl);

// --- Окно голосования из 6 человек (3 синих + 3 красных) ---
const voteOverlayEl = document.createElement('div');
voteOverlayEl.id = 'draw-vote-overlay';
Object.assign(voteOverlayEl.style, {
  position: 'fixed',
  inset: '0',
  zIndex: '3100',
  display: 'none',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '12px',
  background: 'rgba(2, 6, 23, 0.84)',
  color: '#f8fafc',
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
  userSelect: 'none',
  webkitUserSelect: 'none',
  pointerEvents: 'auto'
});

const voteCardEl = document.createElement('div');
Object.assign(voteCardEl.style, {
  width: '100%',
  maxWidth: '460px',
  padding: '14px 16px',
  borderRadius: '10px',
  background: 'rgba(15, 23, 42, 0.98)',
  border: '1.5px solid rgba(250, 204, 21, 0.55)',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.65)',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  textAlign: 'center'
});

const voteHeaderEl = document.createElement('div');
Object.assign(voteHeaderEl.style, {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px'
});

const voteTitleEl = document.createElement('div');
Object.assign(voteTitleEl.style, {
  fontSize: '15px',
  fontWeight: '900',
  letterSpacing: '0.8px',
  color: '#facc15'
});
voteTitleEl.textContent = 'НИЧЬЯ · ОВЕРТАЙМ ДО 1 УБИЙСТВА?';

const voteTimerBadgeEl = document.createElement('div');
Object.assign(voteTimerBadgeEl.style, {
  fontSize: '13px',
  fontWeight: '900',
  padding: '2px 8px',
  borderRadius: '6px',
  background: 'rgba(30, 41, 59, 0.95)',
  color: '#38bdf8',
  fontVariantNumeric: 'tabular-nums'
});
voteTimerBadgeEl.textContent = '12с';

voteHeaderEl.appendChild(voteTitleEl);
voteHeaderEl.appendChild(voteTimerBadgeEl);

const voteSubEl = document.createElement('div');
Object.assign(voteSubEl.style, {
  fontSize: '11px',
  color: '#cbd5e1',
  lineHeight: '1.3'
});
voteSubEl.textContent = 'Нужно 4+ ✓ из 6. При 3×3 или если хоть 1 не проголосует — ничья.';

// Индикатор 6 слотов (3 синих | 3 красных)
const voteSlotsRowEl = document.createElement('div');
Object.assign(voteSlotsRowEl.style, {
  display: 'grid',
  gridTemplateColumns: 'repeat(6, 1fr)',
  gap: '6px'
});

const slotBadges = [];
const slotLabels = ['ВЫ', 'ИГР 2', 'ИГР 3', 'ВРГ 1', 'ВРГ 2', 'ВРГ 3'];

for (let i = 0; i < 6; i++) {
  const isAlly = i < 3;
  const slotBox = document.createElement('div');
  Object.assign(slotBox.style, {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 4px',
    borderRadius: '8px',
    background: isAlly ? 'rgba(14, 116, 144, 0.22)' : 'rgba(159, 18, 57, 0.22)',
    border: isAlly ? '1px solid rgba(56, 189, 248, 0.45)' : '1px solid rgba(251, 113, 133, 0.45)'
  });

  const nameEl = document.createElement('span');
  Object.assign(nameEl.style, {
    fontSize: '9.5px',
    fontWeight: '800',
    color: isAlly ? '#7dd3fc' : '#fda4af'
  });
  nameEl.textContent = slotLabels[i];

  const statusCircle = document.createElement('div');
  Object.assign(statusCircle.style, {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '14px',
    fontWeight: '900',
    background: 'rgba(30, 41, 59, 0.9)',
    border: '1.5px solid rgba(148, 163, 184, 0.4)',
    color: '#94a3b8'
  });
  statusCircle.textContent = '?';

  // Мини-кнопки ✓ / ✕ под каждым слотом для локального теста всех 6 игроков
  const miniBtns = document.createElement('div');
  Object.assign(miniBtns.style, {
    display: 'flex',
    gap: '3px'
  });

  const yesMini = document.createElement('button');
  yesMini.type = 'button';
  yesMini.textContent = '✓';
  Object.assign(yesMini.style, {
    width: '22px',
    height: '22px',
    borderRadius: '5px',
    border: '1px solid rgba(34, 197, 94, 0.65)',
    background: 'rgba(22, 163, 74, 0.22)',
    color: '#86efac',
    fontSize: '11px',
    fontWeight: '900',
    cursor: 'pointer',
    padding: '0'
  });

  const noMini = document.createElement('button');
  noMini.type = 'button';
  noMini.textContent = '✕';
  Object.assign(noMini.style, {
    width: '22px',
    height: '22px',
    borderRadius: '5px',
    border: '1px solid rgba(244, 63, 94, 0.65)',
    background: 'rgba(225, 29, 72, 0.22)',
    color: '#fda4af',
    fontSize: '11px',
    fontWeight: '900',
    cursor: 'pointer',
    padding: '0'
  });

  yesMini.addEventListener('click', (e) => {
    e.stopPropagation();
    castPlayerVote(i, true);
  });

  noMini.addEventListener('click', (e) => {
    e.stopPropagation();
    castPlayerVote(i, false);
  });

  miniBtns.appendChild(yesMini);
  miniBtns.appendChild(noMini);

  slotBox.appendChild(nameEl);
  slotBox.appendChild(statusCircle);
  slotBox.appendChild(miniBtns);
  voteSlotsRowEl.appendChild(slotBox);

  slotBadges.push({ statusCircle, yesMini, noMini });
}

// Счётчик голосов снизу карточки
const voteSummaryEl = document.createElement('div');
Object.assign(voteSummaryEl.style, {
  fontSize: '12px',
  fontWeight: '800',
  color: '#e2e8f0'
});
voteSummaryEl.textContent = 'ЗА: 0 · ПРОТИВ: 0 · ОЖИДАНИЕ: 6';

voteCardEl.appendChild(voteHeaderEl);
voteCardEl.appendChild(voteSubEl);
voteCardEl.appendChild(voteSlotsRowEl);
voteCardEl.appendChild(voteSummaryEl);
voteOverlayEl.appendChild(voteCardEl);
document.body.appendChild(voteOverlayEl);

// --- Экран результата матча ---
const resultOverlayEl = document.createElement('div');
resultOverlayEl.id = 'match-result-overlay';
Object.assign(resultOverlayEl.style, {
  position: 'fixed',
  inset: '0',
  zIndex: '3150',
  display: 'none',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '16px',
  background: 'rgba(2, 6, 23, 0.86)',
  color: '#f8fafc',
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
  userSelect: 'none',
  webkitUserSelect: 'none',
  pointerEvents: 'auto'
});

const resultCardEl = document.createElement('div');
Object.assign(resultCardEl.style, {
  width: '100%',
  maxWidth: '380px',
  padding: '18px 20px',
  borderRadius: '10px',
  background: 'rgba(15, 23, 42, 0.98)',
  border: '1.5px solid rgba(148, 163, 184, 0.35)',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.65)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '12px',
  textAlign: 'center'
});

const resultTitleEl = document.createElement('div');
Object.assign(resultTitleEl.style, {
  fontSize: '22px',
  fontWeight: '900',
  letterSpacing: '1.5px'
});

const resultScoreEl = document.createElement('div');
Object.assign(resultScoreEl.style, {
  fontSize: '14px',
  fontWeight: '800',
  color: '#cbd5e1'
});

const resultActionsEl = document.createElement('div');
Object.assign(resultActionsEl.style, {
  display: 'flex',
  gap: '10px',
  marginTop: '4px'
});

const rematchBtn = document.createElement('button');
rematchBtn.type = 'button';
rematchBtn.textContent = 'ЕЩЁ МАТЧ';
Object.assign(rematchBtn.style, {
  padding: '9px 18px',
  borderRadius: '6px',
  border: 'none',
  background: 'linear-gradient(135deg, #facc15 0%, #f97316 100%)',
  color: '#090d1a',
  fontSize: '12px',
  fontWeight: '900',
  cursor: 'pointer'
});

const toMenuBtn = document.createElement('button');
toMenuBtn.type = 'button';
toMenuBtn.textContent = 'В МЕНЮ';
Object.assign(toMenuBtn.style, {
  padding: '9px 16px',
  borderRadius: '6px',
  border: '1px solid rgba(148, 163, 184, 0.4)',
  background: 'rgba(30, 41, 59, 0.9)',
  color: '#f8fafc',
  fontSize: '12px',
  fontWeight: '800',
  cursor: 'pointer'
});

rematchBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  hideResultOverlay();
  startGameWithHero(squad.activeHeroId || 'warrior');
});

toMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  hideResultOverlay();
  hasActiveRun = false;
  resetLevelToMenu();
});

resultActionsEl.appendChild(rematchBtn);
resultActionsEl.appendChild(toMenuBtn);
resultCardEl.appendChild(resultTitleEl);
resultCardEl.appendChild(resultScoreEl);
resultCardEl.appendChild(resultActionsEl);
resultOverlayEl.appendChild(resultCardEl);
document.body.appendChild(resultOverlayEl);

// Запускает анимацию атаки или скилла у рига героя с учётом его класса
function triggerHeroRigAction(hero, actionType = 'ATK') {
  const rig = hero?.mesh?.userData?.rig;
  if (!rig) return;
  const role = hero.heroId || hero.roleId || '';
  if (typeof rig.playAction === 'function') {
    rig.playAction({ actionType, role });
  } else if (typeof rig.triggerAction === 'function') {
    rig.triggerAction({ actionType, role });
  }
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function updateScoreboardDom() {
  allyScoreEl.textContent = String(allyKills);
  enemyScoreEl.textContent = String(enemyKills);

  if (isOvertime) {
    timerEl.textContent = 'OT · 1 KILL';
    timerEl.style.color = '#fb7185';
    timerEl.style.background = 'rgba(136, 19, 55, 0.55)';
  } else {
    timerEl.textContent = formatClock(matchTimeLeft);
    if (matchTimeLeft <= 30) {
      timerEl.style.color = '#f97316';
      timerEl.style.background = 'rgba(124, 45, 18, 0.45)';
    } else {
      timerEl.style.color = '#facc15';
      timerEl.style.background = 'rgba(30, 41, 59, 0.95)';
    }
  }
}

function showScoreboard(visible) {
  scoreboardEl.style.display = visible ? 'flex' : 'none';
}

function renderVoteSlotsDom() {
  let yesCount = 0;
  let noCount = 0;
  let pendingCount = 0;

  for (let i = 0; i < 6; i++) {
    const v = playerVotes[i];
    const badge = slotBadges[i];
    if (!badge) continue;

    if (v === true) {
      yesCount++;
      badge.statusCircle.textContent = '✓';
      badge.statusCircle.style.background = 'rgba(34, 197, 94, 0.28)';
      badge.statusCircle.style.borderColor = '#4ade80';
      badge.statusCircle.style.color = '#4ade80';
      badge.yesMini.style.background = 'rgba(34, 197, 94, 0.7)';
      badge.yesMini.style.color = '#052e16';
      badge.noMini.style.background = 'rgba(225, 29, 72, 0.22)';
      badge.noMini.style.color = '#fda4af';
    } else if (v === false) {
      noCount++;
      badge.statusCircle.textContent = '✕';
      badge.statusCircle.style.background = 'rgba(244, 63, 94, 0.28)';
      badge.statusCircle.style.borderColor = '#fb7185';
      badge.statusCircle.style.color = '#fb7185';
      badge.noMini.style.background = 'rgba(244, 63, 94, 0.7)';
      badge.noMini.style.color = '#4c0519';
      badge.yesMini.style.background = 'rgba(22, 163, 74, 0.22)';
      badge.yesMini.style.color = '#86efac';
    } else {
      pendingCount++;
      badge.statusCircle.textContent = '?';
      badge.statusCircle.style.background = 'rgba(30, 41, 59, 0.9)';
      badge.statusCircle.style.borderColor = 'rgba(148, 163, 184, 0.4)';
      badge.statusCircle.style.color = '#94a3b8';
      badge.yesMini.style.background = 'rgba(22, 163, 74, 0.22)';
      badge.yesMini.style.color = '#86efac';
      badge.noMini.style.background = 'rgba(225, 29, 72, 0.22)';
      badge.noMini.style.color = '#fda4af';
    }
  }

  voteSummaryEl.textContent = `ЗА: ${yesCount} · ПРОТИВ: ${noCount} · ОЖИДАНИЕ: ${pendingCount}`;
}

function openDrawVote() {
  matchActive = false;
  playerVotes = [null, null, null, null, null, null];
  voteTimeLeft = VOTE_DURATION_SECONDS;
  voteTimerBadgeEl.textContent = `${Math.ceil(voteTimeLeft)}с`;
  renderVoteSlotsDom();
  voteOverlayVisible = true;
  voteOverlayEl.style.display = 'flex';
}

function hideDrawVote() {
  voteOverlayVisible = false;
  voteOverlayEl.style.display = 'none';
}

function castPlayerVote(slotIndex, choice) {
  if (!voteOverlayVisible) return;
  if (slotIndex < 0 || slotIndex >= 6) return;
  playerVotes[slotIndex] = Boolean(choice);
  renderVoteSlotsDom();
  evaluateSixPlayerVotes(false);
}

function evaluateSixPlayerVotes(timedOut) {
  const yesCount = playerVotes.filter((v) => v === true).length;
  const noCount = playerVotes.filter((v) => v === false).length;
  const pendingCount = playerVotes.filter((v) => v === null).length;

  if (timedOut && pendingCount > 0) {
    hideDrawVote();
    showMatchResult('draw', 'Не все игроки проголосовали');
    return;
  }

  if (pendingCount > 0) return;

  hideDrawVote();
  if (yesCount >= 4) {
    isOvertime = true;
    matchActive = true;
    updateScoreboardDom();
  } else {
    const reason = yesCount === 3 && noCount === 3 ? 'Голоса разделились 3×3' : `ЗА только ${yesCount} из 6`;
    showMatchResult('draw', reason);
  }
}

function showMatchResult(outcome, subtitle = '') {
  matchActive = false;
  hasActiveRun = false;
  resultOverlayVisible = true;

  if (outcome === 'win') {
    resultTitleEl.textContent = 'ПОБЕДА';
    resultTitleEl.style.color = '#4ade80';
  } else if (outcome === 'loss') {
    resultTitleEl.textContent = 'ПОРАЖЕНИЕ';
    resultTitleEl.style.color = '#fb7185';
  } else {
    resultTitleEl.textContent = 'НИЧЬЯ';
    resultTitleEl.style.color = '#facc15';
  }

  resultScoreEl.textContent = subtitle
    ? `${subtitle} · Счёт: ${allyKills} : ${enemyKills}`
    : `Счёт убийств: ${allyKills} : ${enemyKills}`;
  resultOverlayEl.style.display = 'flex';
}

function hideResultOverlay() {
  resultOverlayVisible = false;
  resultOverlayEl.style.display = 'none';
}

function finishMatchByTimer() {
  if (allyKills > enemyKills) {
    showMatchResult('win');
  } else if (enemyKills > allyKills) {
    showMatchResult('loss');
  } else {
    openDrawVote();
  }
}

function getAliveEnemyTargets() {
  return enemySquad?.getAliveMembers?.() ?? [];
}

function findNearestEnemyTarget(fromHero, maxRange) {
  const targets = getAliveEnemyTargets();
  if (!fromHero || !fromHero.mesh || targets.length === 0) return null;
  if (typeof fromHero._findNearestMob === 'function') {
    return fromHero._findNearestMob(targets, maxRange);
  }

  let nearest = null;
  let bestDist = maxRange;
  for (let i = 0; i < targets.length; i++) {
    const mob = targets[i];
    if (!mob || !mob.mesh) continue;
    const dist = Math.hypot(
      mob.mesh.position.x - fromHero.mesh.position.x,
      mob.mesh.position.z - fromHero.mesh.position.z
    );
    if (dist <= bestDist) {
      bestDist = dist;
      nearest = mob;
    }
  }
  return nearest;
}

function applyAreaDamageToEnemies(center, radius, damage) {
  enemySquad.applyAreaDamage(center, radius, damage);
}

function applySingleDamageToEnemies(targetPos, damage) {
  enemySquad.applySingleTargetDamage(targetPos, damage);
}

function handleBasicAttackHit(targetPos, radius, damage) {
  const dividedDmg = Math.max(1, Math.round((damage ?? 0) / BASIC_ATTACK_DIVISOR));
  if (radius && radius > 1.2) {
    applyAreaDamageToEnemies(targetPos, radius, dividedDmg);
  } else {
    applySingleDamageToEnemies(targetPos, dividedDmg);
  }
}

const pauseManager = new PauseManager({
  onExitToMenu: resetLevelToMenu
});

const attackButton = new AttackButton({
  cooldown: 0.55,
  onAttack: triggerHeroAttack
});
attackButton.btn.style.display = 'none';

const squad = new SquadManager(scene, {
  onHeroSwitch: (newLeader) => {
    attackButton.cooldown = newLeader.attackCooldown ?? 0.55;
    attackButton.remainingCooldown = 0;
    leaderAutoAttackTimer = 0.15;
    newLeader.onKeyboardAttack(triggerHeroAttack);

    if (newLeader.skillCooldowns) {
      rightHud.skillCooldowns[0] = newLeader.skillCooldowns.S1 || 0;
      rightHud.skillCooldowns[1] = newLeader.skillCooldowns.S2 || 0;
      rightHud.skillCooldowns[2] = newLeader.skillCooldowns.S3 || 0;
      rightHud.skillCooldowns[3] = newLeader.skillCooldowns.ULT || 0;
    }
  },
  onSquadDefeated: () => {
    if (!matchActive || currentDefeatScored) return;
    currentDefeatScored = true;
    enemyKills += 1;
    updateScoreboardDom();
    if (isOvertime) {
      showMatchResult('loss', 'Овертайм до 1 убийства');
    }
  }
});

Object.values(squad.hpBars || {}).forEach((bar) => {
  if (bar?.container) {
    bar.container.style.zIndex = '15';
  }
});
squad.setVisible(false);

const enemySquad = new EnemySquadManager(scene, {
  onEnemyHeroDowned: () => {
    if (!matchActive) return;
    allyKills += 1;
    updateScoreboardDom();
    if (isOvertime) {
      showMatchResult('win', 'Золотой фраг в овертайме');
    }
  }
});
enemySquad.setVisible(false);

const rightHud = new RightCombatHUD({
  attackButton,
  onSwitchHero: (heroId) => {
    if (!matchActive || voteOverlayVisible || resultOverlayVisible) return;
    squad.setActiveHero(heroId);
  },
  onSkillStart: (skillIndex, slotName) => {
    if (!matchActive || voteOverlayVisible || resultOverlayVisible) return;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return;
    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    leader.beginAimSkill?.(resolvedSlot, scene, getAliveEnemyTargets(), {
      aimX: 0,
      aimZ: 0,
      hasAim: false,
      chargeRatio: 0
    });
  },
  onSkillMove: (skillIndex, slotName, aimData) => {
    if (!matchActive || voteOverlayVisible || resultOverlayVisible) return;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return;
    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    leader.updateAimSkill?.(resolvedSlot, scene, getAliveEnemyTargets(), aimData);
  },
  onSkillRelease: (skillIndex, slotName, aimData) => {
    if (!matchActive || voteOverlayVisible || resultOverlayVisible) return 0;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return 0;
    if (typeof leader.useSkill !== 'function') return 0;

    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    const result = leader.useSkill(
      resolvedSlot,
      scene,
      getAliveEnemyTargets(),
      (center, radius, damage) => {
        applyAreaDamageToEnemies(center, radius, damage);
      },
      squad,
      aimData
    );

    if (result?.used) {
      // Запускаем анимацию конкретного скилла под класс героя
      triggerHeroRigAction(leader, resolvedSlot);
      if (leader.heroId === 'archer' && resolvedSlot === 'S2') {
        attackButton.cooldown = leader.attackCooldown;
      }
    }

    return result?.used ? result.cooldown : 0;
  },
  onSkill: (skillIndex, slotName, aimData) => {
    if (!matchActive || voteOverlayVisible || resultOverlayVisible) return 0;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return 0;
    if (typeof leader.useSkill !== 'function') return 0;

    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    const result = leader.useSkill(
      resolvedSlot,
      scene,
      getAliveEnemyTargets(),
      (center, radius, damage) => {
        applyAreaDamageToEnemies(center, radius, damage);
      },
      squad,
      aimData
    );

    if (result?.used) {
      // Запускаем анимацию конкретного скилла под класс героя
      triggerHeroRigAction(leader, resolvedSlot);
      if (leader.heroId === 'archer' && resolvedSlot === 'S2') {
        attackButton.cooldown = leader.attackCooldown;
      }
    }

    return result?.used ? result.cooldown : 0;
  }
});

rightHud.hide();

function executeHeroAttack(leader, targets) {
  if (!leader || leader.isDowned) return false;
  if (!Array.isArray(targets) || targets.length === 0) return false;

  leader.performAttack(scene, handleBasicAttackHit, targets);
  // Запускаем базовую атаку с учётом класса героя ('warrior' | 'archer' | 'mage')
  triggerHeroRigAction(leader, 'ATK');
  return true;
}

function triggerHeroAttack() {
  if (!matchActive || voteOverlayVisible || resultOverlayVisible) return;
  const leader = squad.getLeader();
  if (!leader || leader.isDowned) return;

  const targets = getAliveEnemyTargets();
  if (executeHeroAttack(leader, targets)) {
    leaderAutoAttackTimer = leader.attackCooldown ?? 0.55;
  }
}

function updateLeaderAutoAttack(dt, leader) {
  if (!AUTO_ATTACK_ENABLED || !leader || leader.isDowned) return;

  leaderAutoAttackTimer = Math.max(0, leaderAutoAttackTimer - dt);
  if (leaderAutoAttackTimer > 0) return;

  const isRanged = leader.heroId === 'archer' || leader.heroId === 'mage';
  const range = isRanged
    ? Math.max(7.5, (leader.attackRadius ?? 4) * 2.4)
    : (leader.attackRadius ?? 2.2) + 0.6;

  const nearestEnemy = findNearestEnemyTarget(leader, range);
  if (!nearestEnemy) {
    leaderAutoAttackTimer = 0.15;
    return;
  }

  const targets = getAliveEnemyTargets();
  if (executeHeroAttack(leader, targets)) {
    leaderAutoAttackTimer = leader.attackCooldown ?? 0.55;
  } else {
    leaderAutoAttackTimer = 0.2;
  }
}

function resumeCurrentGame() {
  if (!hasActiveRun) return;
  squad.setVisible(true);
  enemySquad.setVisible(true);
  rightHud.show();
  attackButton.btn.style.display = 'flex';
  showScoreboard(!voteOverlayVisible && !resultOverlayVisible);
  pauseManager.enterGame();
}

function resetLevelToMenu() {
  squad.setVisible(false);
  enemySquad.setVisible(false);
  rightHud.hide();
  attackButton.btn.style.display = 'none';
  joystick._reset?.();

  pauseManager.enterMenu();
  mainMenu.show(hasActiveRun);
}

pauseManager.enterMenu();

function startGameWithHero(heroId) {
  const config = HERO_CLASSES[heroId] ?? HERO_CLASSES.warrior;

  hideDrawVote();
  hideResultOverlay();

  allyKills = 0;
  enemyKills = 0;
  currentDefeatScored = false;
  isOvertime = false;
  matchTimeLeft = MATCH_DURATION_SECONDS;
  matchActive = true;
  hasActiveRun = true;
  leaderAutoAttackTimer = 0.25;
  updateScoreboardDom();
  showScoreboard(true);

  squad.resetSquad(config.id, { x: -4, z: 2 });
  squad.setVisible(true);

  enemySquad.resetEnemySquad({ x: 4.5, z: -2.0 });
  enemySquad.setVisible(true);

  const leader = squad.getLeader();
  if (leader) {
    leader.onKeyboardAttack(triggerHeroAttack);
  }

  attackButton.cooldown = config.attackCooldown ?? 0.55;
  attackButton.remainingCooldown = 0;
  attackButton.btn.style.display = 'flex';
  rightHud.show();

  pauseManager.enterGame();
}

const mainMenu = new MainMenu({
  defaultHeroId: 'warrior',
  onStart: startGameWithHero,
  onResume: resumeCurrentGame
});

let lastTime = performance.now();
let frames = 0;
let fpsTime = 0;
let fps = 60;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Таймер голосования (если хоть 1 из 6 не успел проголосовать — ничья)
  if (voteOverlayVisible) {
    voteTimeLeft = Math.max(0, voteTimeLeft - dt);
    voteTimerBadgeEl.textContent = `${Math.ceil(voteTimeLeft)}с`;
    if (voteTimeLeft <= 0) {
      evaluateSixPlayerVotes(true);
    }
  }

  // Основной 5-минутный таймер (в овертайме играем до 1-го убийства без таймера)
  if (matchActive && !isOvertime && !voteOverlayVisible && !resultOverlayVisible) {
    matchTimeLeft = Math.max(0, matchTimeLeft - dt);
    updateScoreboardDom();
    if (matchTimeLeft <= 0) {
      finishMatchByTimer();
    }
  }

  const canControlGameplay = matchActive && !voteOverlayVisible && !resultOverlayVisible && !pauseManager.isInMenu;
  joystick.setEnabled(canControlGameplay);

  const leader = squad.getLeader();
  const enemyTargets = getAliveEnemyTargets();

  if (canControlGameplay && leader) {
    if (!squad.isRespawning) {
      currentDefeatScored = false;
    }

    attackButton.cooldown = leader.attackCooldown ?? attackButton.cooldown;
    attackButton.update(dt);
    rightHud.update(dt, squad, squad.activeHeroId);

    squad.update(dt, joystick.state, enemyTargets, handleBasicAttackHit);
    enemySquad.update(dt, squad, (dmg, targetAlly) => {
      squad.damageMember(targetAlly, dmg);
    });

    const currentLeader = squad.getLeader();
    updateLeaderAutoAttack(dt, currentLeader);

    if (currentLeader && !currentLeader.isDowned) {
      const px = currentLeader.mesh.position.x;
      const pz = currentLeader.mesh.position.z;

      const maxCamX = ARENA_SIZE.width * 0.5 - 5.5;
      const maxCamZOffset = ARENA_SIZE.depth * 0.5 - 5.5;
      const cameraScreenDownOffset = -0.2;

      const camTargetX = THREE.MathUtils.clamp(px, -maxCamX, maxCamX);
      const camTargetZ = 11.2 + THREE.MathUtils.clamp(pz + cameraScreenDownOffset, -maxCamZOffset, maxCamZOffset);
      const camTargetY = 14.5;

      const camSpeed = squad.cameraFocusLerp ?? 5.0;
      const alpha = Math.min(1, dt * camSpeed);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, camTargetX, alpha);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, camTargetY, alpha);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, camTargetZ, alpha);
      camera.lookAt(camera.position.x, 0, camera.position.z - 11.2);

      if (typeof squad.cameraFocusLerp === 'number' && squad.cameraFocusLerp < 5.0) {
        squad.cameraFocusLerp = Math.min(5.0, squad.cameraFocusLerp + dt * 1.1);
      }
    }

    squad.updateBarsCamera(camera);
    enemySquad.updateBarsCamera(camera);
  } else if (hasActiveRun && !voteOverlayVisible && !resultOverlayVisible) {
    squad.update(dt, { x: 0, y: 0, force: 0 }, enemyTargets, handleBasicAttackHit);
    enemySquad.update(dt, squad, (dmg, targetAlly) => {
      squad.damageMember(targetAlly, dmg);
    });
  }

  renderer.render(scene, camera);

  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fps = Math.round(frames / fpsTime);
    frames = 0;
    fpsTime = 0;
  }

  if (debugEl) {
    debugEl.textContent = `FPS: ${fps}`;
  }
}

window.__setLoaderProgress?.(85, 'Подготовка арены...');
renderer.render(scene, camera);
window.__hideLoader?.();

requestAnimationFrame(animate);