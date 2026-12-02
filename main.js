import * as THREE from 'three';
import { createScene, ARENA_SIZE, SPAWN_POINT } from './scene.js';
import { Player } from './player.js';
import { DynamicJoystick } from './joystick.js';
import { AttackButton } from './attackButton.js';
import { HealthBar } from './healthBar.js';

const joystick = new DynamicJoystick({
  maxRadius: 58,
  deadzone: 0.12,
  leftZoneRatio: 0.5,
  edgePadding: 16
});

const { scene, camera, renderer } = createScene();
const player = new Player(scene);
player.mesh.position.set(-4, 0, 2);

const playerHpBar = new HealthBar({
  offsetY: 2.2,
  width: 64,
  height: 8,
  color: '#38bdf8'
});

const debugEl = document.getElementById('debug');
const mobs = [];
const mobGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
const mobMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.5 });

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

  const hpBar = new HealthBar({
    offsetY: 1.3,
    width: 44,
    height: 6,
    color: '#ef4444'
  });

  mobs.push({
    mesh,
    speed,
    hp: maxHp,
    maxHp,
    hpBar,
    hitCooldown: 0
  });
}

function removeMob(index) {
  const mob = mobs[index];
  if (!mob) return;
  scene.remove(mob.mesh);
  mob.hpBar.destroy();
  mobs.splice(index, 1);

  // Респавн через 2 секунды, чтобы на арене всегда был экшен
  setTimeout(() => {
    spawnMob(2.2 + Math.random() * 1.2, 70);
  }, 2000);
}

function triggerHeroAttack() {
  player.performAttack(scene, (center, radius, damage) => {
    for (let i = mobs.length - 1; i >= 0; i--) {
      const mob = mobs[i];
      const dx = mob.mesh.position.x - center.x;
      const dz = mob.mesh.position.z - center.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= radius + 0.5) {
        mob.hp -= damage;
        // Лёгкий отброс моба от героя
        if (dist > 0.001) {
          mob.mesh.position.x += (dx / dist) * 0.6;
          mob.mesh.position.z += (dz / dist) * 0.6;
        }
        if (mob.hp <= 0) {
          removeMob(i);
        }
      }
    }
  });
}

const attackButton = new AttackButton({
  cooldown: 0.55,
  onAttack: triggerHeroAttack
});
player.onKeyboardAttack(triggerHeroAttack);

for (let i = 0; i < 5; i++) {
  spawnMob(2.2 + i * 0.35, 70);
}

let lastTime = performance.now();
let frames = 0;
let fpsTime = 0;
let fps = 60;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  attackButton.update(dt);
  player.setJoystickInput(joystick.state.x, joystick.state.y, joystick.state.force);
  player.update(dt, scene);

  const camTargetX = THREE.MathUtils.clamp(player.mesh.position.x * 0.45, -5, 5);
  const camTargetZ = 13.5 + THREE.MathUtils.clamp(player.mesh.position.z * 0.35, -3, 3);
  const camTargetY = 17.5;

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, camTargetX, dt * 6);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, camTargetY, dt * 6);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, camTargetZ, dt * 6);
  camera.lookAt(camTargetX * 0.8, 0, -0.5 + player.mesh.position.z * 0.25);

  for (let i = mobs.length - 1; i >= 0; i--) {
    const mob = mobs[i];
    if (mob.hitCooldown > 0) {
      mob.hitCooldown = Math.max(0, mob.hitCooldown - dt);
    }

    const dx = player.mesh.position.x - mob.mesh.position.x;
    const dz = player.mesh.position.z - mob.mesh.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.85) {
      mob.mesh.position.x += (dx / dist) * mob.speed * dt;
      mob.mesh.position.z += (dz / dist) * mob.speed * dt;
    } else if (mob.hitCooldown <= 0) {
      player.takeDamage(10);
      mob.hitCooldown = 1.0;
    }

    mob.hpBar.setRatio(mob.hp, mob.maxHp);
    mob.hpBar.updatePosition(mob.mesh.position, camera);
  }

  playerHpBar.setRatio(player.hp, player.maxHp);
  playerHpBar.updatePosition(player.mesh.position, camera);

  renderer.render(scene, camera);

  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fps = Math.round(frames / fpsTime);
    frames = 0;
    fpsTime = 0;
  }
  const p = player.mesh.position;
  debugEl.textContent = `FPS: ${fps} | HP: ${player.hp} | Pos: ${p.x.toFixed(1)}, ${p.z.toFixed(1)} | Mobs: ${mobs.length}`;
}

requestAnimationFrame(animate);
