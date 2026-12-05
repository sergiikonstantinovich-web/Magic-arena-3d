import * as THREE from 'three';
import { createScene, ARENA_SIZE, SPAWN_POINT } from './scene.js';
import { HERO_CLASSES } from './heroes.js';
import { DynamicJoystick } from './joystick.js';
import { AttackButton } from './attackButton.js';
import { MainMenu } from './menu.js';
import { PauseManager } from './pauseManager.js';
import { SquadManager } from './squadManager.js';
import { RightCombatHUD } from './rightCombatHud.js';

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
const respawnTimers = [];

const mobs = [];
const mobGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
const mobMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.5 });

function clearRespawnTimers() {
  while (respawnTimers.length > 0) {
    clearTimeout(respawnTimers.pop());
  }
}

function clearAllMobs() {
  for (let i = mobs.length - 1; i >= 0; i--) {
    scene.remove(mobs[i].mesh);
    mobs[i].hpBar?.destroy?.();
  }
  mobs.length = 0;
}

function spawnMob(speed = 2.6, maxHp = 70) {
  const mesh = new THREE.Mesh(mobGeo, mobMat);
  const jitterX = (Math.random() - 0.5) * 1.4;
  const jitterZ = (Math.random() - 0.5) * 1.4;

  const limitX = ARENA_SIZE.width / 2 - 0.8;
  const limitZ = ARENA_SIZE.depth / 2 - 0.8;

  mesh.position.set(
    THREE.MathUtils.clamp(SPAWN_POINT.x + jitterX, -limitX, limitX),
    SPAWN_POINT.y,
    THREE.MathUtils.clamp(SPAWN_POINT.z + jitterZ, -limitZ, limitZ)
  );
  mesh.castShadow = true;
  scene.add(mesh);

  const hpBar = {
    container: null,
    setRatio() {},
    updatePosition() {},
    destroy() {}
  };

  import('./healthBar.js').then(({ HealthBar }) => {
    const bar = new HealthBar({
      offsetY: 1.3,
      width: 44,
      height: 6,
      color: '#ef4444'
    });
    const existing = mobs.find((m) => m.mesh === mesh);
    if (existing) {
      existing.hpBar = bar;
    } else {
      bar.destroy();
    }
  }).catch(() => {});

  mobs.push({
    mesh,
    speed,
    baseSpeed: speed,
    hp: maxHp,
    maxHp,
    hpBar,
    hitCooldown: 0,
    slowTimer: 0,
    stunTimer: 0
  });
}

function spawnInitialWave() {
  clearRespawnTimers();
  clearAllMobs();
  for (let i = 0; i < 5; i++) {
    spawnMob(2.2 + i * 0.35, 70);
  }
}

function removeMob(index) {
  const mob = mobs[index];
  if (!mob) return;
  scene.remove(mob.mesh);
  mob.hpBar?.destroy?.();
  mobs.splice(index, 1);

  const timerId = setTimeout(() => {
    if (pauseManager.isGameplayActive) {
      spawnMob(2.2 + Math.random() * 1.2, 70);
    }
  }, 2000);
  respawnTimers.push(timerId);
}

function applyDamageToMobs(center, radius, damage) {
  for (let i = mobs.length - 1; i >= 0; i--) {
    const mob = mobs[i];
    if (!mob) continue;
    const dx = mob.mesh.position.x - center.x;
    const dz = mob.mesh.position.z - center.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= radius + 0.5) {
      mob.hp -= damage;
      if (dist > 0.001) {
        mob.mesh.position.x += (dx / dist) * 0.6;
        mob.mesh.position.z += (dz / dist) * 0.6;
      }
      if (mob.hp <= 0) {
        removeMob(i);
      }
    }
  }
}

function applySingleTargetDamage(targetPos, damage) {
  if (!targetPos || mobs.length === 0) return;

  let bestIndex = -1;
  let bestDist = 1.35;

  for (let i = mobs.length - 1; i >= 0; i--) {
    const mob = mobs[i];
    if (!mob || !mob.mesh) continue;
    const dx = mob.mesh.position.x - targetPos.x;
    const dz = mob.mesh.position.z - targetPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= bestDist) {
      bestDist = dist;
      bestIndex = i;
    }
  }

  if (bestIndex !== -1) {
    const mob = mobs[bestIndex];
    mob.hp -= damage;
    const dx = mob.mesh.position.x - targetPos.x;
    const dz = mob.mesh.position.z - targetPos.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.001) {
      mob.mesh.position.x += (dx / len) * 0.45;
      mob.mesh.position.z += (dz / len) * 0.45;
    }
    if (mob.hp <= 0) {
      removeMob(bestIndex);
    }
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
    newLeader.onKeyboardAttack(triggerHeroAttack);

    if (newLeader.skillCooldowns) {
      rightHud.skillCooldowns[0] = newLeader.skillCooldowns.S1 || 0;
      rightHud.skillCooldowns[1] = newLeader.skillCooldowns.S2 || 0;
      rightHud.skillCooldowns[2] = newLeader.skillCooldowns.S3 || 0;
      rightHud.skillCooldowns[3] = newLeader.skillCooldowns.ULT || 0;
    }
  },
  onSquadDefeated: () => {
    hasActiveRun = false;
    resetLevelToMenu();
  }
});
squad.setVisible(false);

const rightHud = new RightCombatHUD({
  attackButton,
  onSwitchHero: (heroId) => {
    if (!pauseManager.isGameplayActive) return;
    squad.setActiveHero(heroId);
  },
  onSkillStart: (skillIndex, slotName) => {
    if (!pauseManager.isGameplayActive) return;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return;
    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    leader.beginAimSkill?.(resolvedSlot, scene, mobs, {
      aimX: 0,
      aimZ: 0,
      hasAim: false,
      chargeRatio: 0
    });
  },
  onSkillMove: (skillIndex, slotName, aimData) => {
    if (!pauseManager.isGameplayActive) return;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return;
    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    leader.updateAimSkill?.(resolvedSlot, scene, mobs, aimData);
  },
  onSkillRelease: (skillIndex, slotName, aimData) => {
    if (!pauseManager.isGameplayActive) return 0;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return 0;
    if (typeof leader.useSkill !== 'function') return 0;

    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    const result = leader.useSkill(
      resolvedSlot,
      scene,
      mobs,
      (center, radius, damage) => {
        applyDamageToMobs(center, radius, damage);
      },
      squad,
      aimData
    );

    if (result?.used && leader.heroId === 'archer' && resolvedSlot === 'S2') {
      attackButton.cooldown = leader.attackCooldown;
    }

    return result?.used ? result.cooldown : 0;
  },
  onSkill: (skillIndex, slotName, aimData) => {
    if (!pauseManager.isGameplayActive) return 0;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return 0;
    if (typeof leader.useSkill !== 'function') return 0;

    const resolvedSlot = slotName || (skillIndex === 3 ? 'ULT' : `S${skillIndex + 1}`);
    const result = leader.useSkill(
      resolvedSlot,
      scene,
      mobs,
      (center, radius, damage) => {
        applyDamageToMobs(center, radius, damage);
      },
      squad,
      aimData
    );

    if (result?.used && leader.heroId === 'archer' && resolvedSlot === 'S2') {
      attackButton.cooldown = leader.attackCooldown;
    }

    return result?.used ? result.cooldown : 0;
  }
});

rightHud.hide();

function triggerHeroAttack() {
  if (!pauseManager.isGameplayActive) return;
  const leader = squad.getLeader();
  if (!leader || leader.isDowned) return;

  leader.performAttack(
    scene,
    (targetPos, _radius, damage) => {
      applySingleTargetDamage(targetPos, damage);
    },
    mobs
  );
}

function resumeCurrentGame() {
  if (!hasActiveRun) return;
  squad.setVisible(true);
  rightHud.show();
  attackButton.btn.style.display = 'flex';
  pauseManager.enterGame();
}

function resetLevelToMenu() {
  clearRespawnTimers();
  squad.setVisible(false);
  rightHud.hide();
  attackButton.btn.style.display = 'none';
  joystick._reset?.();

  pauseManager.enterMenu();
  mainMenu.show(hasActiveRun);
}

pauseManager.enterMenu();

function startGameWithHero(heroId) {
  const config = HERO_CLASSES[heroId] ?? HERO_CLASSES.warrior;

  spawnInitialWave();
  squad.resetSquad(config.id, { x: -4, z: 2 });
  squad.setVisible(true);

  const leader = squad.getLeader();
  if (leader) {
    leader.onKeyboardAttack(triggerHeroAttack);
  }

  attackButton.cooldown = config.attackCooldown ?? 0.55;
  attackButton.remainingCooldown = 0;
  attackButton.btn.style.display = 'flex';
  rightHud.show();

  hasActiveRun = true;
  pauseManager.enterGame();
}

const mainMenu = new MainMenu({
  defaultHeroId: 'warrior',
  onStart: startGameWithHero,
  onResume: resumeCurrentGame
});

spawnInitialWave();

let lastTime = performance.now();
let frames = 0;
let fpsTime = 0;
let fps = 60;

function animate(now) {
  requestAnimationFrame(animate);

  joystick.setEnabled(pauseManager.isGameplayActive);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  const leader = squad.getLeader();

  if (pauseManager.isGameplayActive && leader) {
    attackButton.cooldown = leader.attackCooldown ?? attackButton.cooldown;
    attackButton.update(dt);
    rightHud.update(dt, squad, squad.activeHeroId);

    squad.update(dt, joystick.state, mobs, (targetPos, _radius, damage) => {
      applySingleTargetDamage(targetPos, damage);
    });

    const currentLeader = squad.getLeader();
    if (currentLeader && !currentLeader.isDowned) {
      const px = currentLeader.mesh.position.x;
      const pz = currentLeader.mesh.position.z;

      const maxCamX = ARENA_SIZE.width * 0.5 - 5.5;
      const maxCamZOffset = ARENA_SIZE.depth * 0.5 - 5.5;

      const camTargetX = THREE.MathUtils.clamp(px, -maxCamX, maxCamX);
      const camTargetZ = 11.2 + THREE.MathUtils.clamp(pz, -maxCamZOffset, maxCamZOffset);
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

      for (let i = mobs.length - 1; i >= 0; i--) {
        const mob = mobs[i];
        if (!mob) continue;

        if (mob.hp <= 0) {
          removeMob(i);
          continue;
        }

        if (mob.burnTimer > 0) {
          mob.burnTimer = Math.max(0, mob.burnTimer - dt);
          mob.burnTickTimer = (mob.burnTickTimer ?? 0.5) - dt;
          if (mob.burnTickTimer <= 0) {
            mob.burnTickTimer = 0.5;
            mob.hp -= mob.burnDamage || 6;
            if (mob.hp <= 0) {
              removeMob(i);
              continue;
            }
          }
          if (mob.burnTimer === 0) {
            mob.burnDamage = 0;
          }
        }

        if (mob.hitCooldown > 0) {
          mob.hitCooldown = Math.max(0, mob.hitCooldown - dt);
        }

        if (mob.slowTimer > 0) {
          mob.slowTimer = Math.max(0, mob.slowTimer - dt);
          if (mob.slowTimer === 0 && typeof mob.baseSpeed === 'number') {
            mob.speed = mob.baseSpeed;
          }
        }

        if (mob.stunTimer > 0) {
          mob.stunTimer = Math.max(0, mob.stunTimer - dt);
          mob.hpBar?.setRatio?.(mob.hp, mob.maxHp);
          mob.hpBar?.updatePosition?.(mob.mesh.position, camera);
          continue;
        }

        const dx = currentLeader.mesh.position.x - mob.mesh.position.x;
        const dz = currentLeader.mesh.position.z - mob.mesh.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.85) {
          mob.mesh.position.x += (dx / dist) * mob.speed * dt;
          mob.mesh.position.z += (dz / dist) * mob.speed * dt;
        } else if (mob.hitCooldown <= 0) {
          squad.damageLeader(10);
          mob.hitCooldown = 1.0;
        }

        mob.hpBar?.setRatio?.(mob.hp, mob.maxHp);
        mob.hpBar?.updatePosition?.(mob.mesh.position, camera);
      }
    }

    squad.updateBarsCamera(camera);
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
    if (pauseManager.isInMenu) {
      debugEl.textContent = `FPS: ${fps} | Menu (Paused)`;
    } else if (pauseManager.isPaused && leader) {
      debugEl.textContent = `FPS: ${fps} | Paused | ${leader.heroName} HP: ${Math.ceil(leader.hp)}`;
    } else if (leader) {
      const p = leader.mesh.position;
      debugEl.textContent = `FPS: ${fps} | ${leader.heroName} HP: ${Math.ceil(leader.hp)} | Pos: ${p.x.toFixed(1)}, ${p.z.toFixed(1)} | Mobs: ${mobs.length}`;
    }
  }
}

window.__setLoaderProgress?.(85, 'Подготовка арены...');
renderer.render(scene, camera);
window.__hideLoader?.();

requestAnimationFrame(animate);
