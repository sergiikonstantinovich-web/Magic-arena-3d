import * as THREE from 'three';
import { createScene, ARENA_SIZE, SPAWN_POINT } from './scene.js';
import { Player } from './player.js';

const { scene, camera, renderer } = createScene();
const player = new Player(scene);
player.mesh.position.set(-4, 0, 2);

const debugEl = document.getElementById('debug');

const mobs = [];
const mobGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
const mobMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.5 });

function spawnMob(speed = 2.6) {
  const mesh = new THREE.Mesh(mobGeo, mobMat);
  // Небольшой разброс вокруг точки спавна, чтобы мобы не стояли ровно друг в друге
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

  mobs.push({ mesh, speed });
}

// Заспавним стартовую пачку из верхнего правого угла
for (let i = 0; i < 5; i++) {
  spawnMob(2.2 + i * 0.35);
}

let lastTime = performance.now();
let frames = 0;
let fpsTime = 0;
let fps = 60;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  player.update(dt);

  // MOBA-камера следует за героем, но держит угол и не выезжает далеко за арену
  const camTargetX = THREE.MathUtils.clamp(player.mesh.position.x * 0.45, -5, 5);
  const camTargetZ = 13.5 + THREE.MathUtils.clamp(player.mesh.position.z * 0.35, -3, 3);
  const camTargetY = 17.5;

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, camTargetX, dt * 6);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, camTargetY, dt * 6);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, camTargetZ, dt * 6);
  camera.lookAt(camTargetX * 0.8, 0, -0.5 + player.mesh.position.z * 0.25);

  // Мобы идут из верхнего правого угла в сторону героя
  for (const mob of mobs) {
    const dx = player.mesh.position.x - mob.mesh.position.x;
    const dz = player.mesh.position.z - mob.mesh.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.7) {
      mob.mesh.position.x += (dx / dist) * mob.speed * dt;
      mob.mesh.position.z += (dz / dist) * mob.speed * dt;
    } else {
      // Временный цикл теста: коснулся героя — вернулся в точку спавна
      mob.mesh.position.set(SPAWN_POINT.x, SPAWN_POINT.y, SPAWN_POINT.z);
    }
  }

  renderer.render(scene, camera);

  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fps = Math.round(frames / fpsTime);
    frames = 0;
    fpsTime = 0;
  }
  const p = player.mesh.position;
  debugEl.textContent = `FPS: ${fps} | Pos: ${p.x.toFixed(1)}, ${p.z.toFixed(1)} | Mobs: ${mobs.length}`;
}

requestAnimationFrame(animate);
