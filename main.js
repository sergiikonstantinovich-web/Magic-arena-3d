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
    mobs[i].hpBar.destroy();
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

  // Используем HealthBar, если он подключён на сцене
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
    hp: maxHp,
    maxHp,
    hpBar,
    hitCooldown: 0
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
  onSkill: (skillIndex) => {
    if (!pauseManager.isGameplayActive) return;
    const leader = squad.getLeader();
    if (!leader || leader.isDowned) return;

    const mult = skillIndex === 3 ? 2.2 : 1.35;
    const radiusMult = skillIndex === 3 ? 1.45 : 1.15;

    leader.performAttack(
      scene,
      (center, radius, damage) => {
        applyDamageToMobs(center, radius * radiusMult, damage * mult);
      },
      mobs
    );
  }
});
rightHud.hide();

function triggerHeroAttack() {
  if (!pauseManager.isGameplayActive) return;
  const leader = squad.getLeader();
  if (!leader || leader.isDowned) return;

  leader.performAttack(
    scene,
    (center, radius, damage) => {
      applyDamageToMobs(center, radius, damage);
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
  squad.setVisible(false);
  rightHud.hide();
  attackButton.btn.style.display = 'none';
  joystick._reset?.();

  pauseManager.enterMenu();
  mainMenu.show(hasActiveRun);
}

const pauseManager = new PauseManager({
  onExitToMenu: resetLevelToMenu
});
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
    attackButton.update(dt);
    rightHud.update(dt, squad, squad.activeHeroId);

    squad.update(dt, joystick.state, mobs, (center, radius, damage) => {
      applyDamageToMobs(center, radius, damage);
    });

    const currentLeader = squad.getLeader();
    if (currentLeader && !currentLeader.isDowned) {
      const camTargetX = THREE.MathUtils.clamp(currentLeader.mesh.position.x * 0.45, -5, 5);
      const camTargetZ = 13.5 + THREE.MathUtils.clamp(currentLeader.mesh.position.z * 0.35, -3, 3);
      const camTargetY = 17.5;

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, camTargetX, dt * 6);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, camTargetY, dt * 6);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, camTargetZ, dt * 6);
      camera.lookAt(camTargetX * 0.8, 0, -0.5 + currentLeader.mesh.position.z * 0.25);

      for (let i = mobs.length - 1; i >= 0; i--) {
        const mob = mobs[i];
        if (mob.hitCooldown > 0) {
          mob.hitCooldown = Math.max(0, mob.hitCooldown - dt);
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
