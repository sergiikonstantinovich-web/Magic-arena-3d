import * as THREE from 'three';
import { ARENA_SIZE } from './scene.js';

export class Player {
  constructor(scene) {
    this.speed = 7.5;
    this.radius = 0.6;
    this.moveInput = { x: 0, z: 0 };

    // Группа героя (потом легко заменить на .glb модель)
    this.mesh = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 0.9, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 })
    );
    body.position.y = 0.9;
    body.castShadow = true;
    this.mesh.add(body);

    // «Нос» / индикатор направления взгляда
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.35),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.4 })
    );
    visor.position.set(0, 1.25, 0.42);
    this.mesh.add(visor);

    this.mesh.position.set(0, 0, 5);
    scene.add(this.mesh);

    this.initControls();
  }

  initControls() {
    let startX = 0;
    let startY = 0;
    let activeTouchId = null;
    const maxDist = 55;

    window.addEventListener('touchstart', (e) => {
      if (activeTouchId !== null) return;
      const touch = e.changedTouches[0];
      activeTouchId = touch.identifier;
      startX = touch.clientX;
      startY = touch.clientY;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier !== activeTouchId) continue;
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;
        const dist = Math.hypot(dx, dy);

        if (dist > 4) {
          const clamped = Math.min(dist, maxDist) / maxDist;
          this.moveInput.x = (dx / dist) * clamped;
          this.moveInput.z = (dy / dist) * clamped;
        } else {
          this.moveInput.x = 0;
          this.moveInput.z = 0;
        }
      }
    }, { passive: true });

    const resetTouch = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === activeTouchId) {
          activeTouchId = null;
          this.moveInput.x = 0;
          this.moveInput.z = 0;
        }
      }
    };

    window.addEventListener('touchend', resetTouch);
    window.addEventListener('touchcancel', resetTouch);

    // Поддержка клавиатуры (WASD / стрелки), если тестируешь с клавой
    const keys = {};
    window.addEventListener('keydown', (e) => { keys[e.code] = true; this.updateKeys(keys); });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; this.updateKeys(keys); });
  }

  updateKeys(keys) {
    let x = 0, z = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) x -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) x += 1;
    if (keys['KeyW'] || keys['ArrowUp']) z -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) z += 1;
    const len = Math.hypot(x, z);
    this.moveInput.x = len > 0 ? x / len : 0;
    this.moveInput.z = len > 0 ? z / len : 0;
  }

  update(dt) {
    const { x, z } = this.moveInput;
    if (x === 0 && z === 0) return;

    this.mesh.position.x += x * this.speed * dt;
    this.mesh.position.z += z * this.speed * dt;

    // Ограничиваем движение границами арены
    const limitX = ARENA_SIZE.width / 2 - this.radius - 0.3;
    const limitZ = ARENA_SIZE.depth / 2 - this.radius - 0.3;
    this.mesh.position.x = THREE.MathUtils.clamp(this.mesh.position.x, -limitX, limitX);
    this.mesh.position.z = THREE.MathUtils.clamp(this.mesh.position.z, -limitZ, limitZ);

    // Плавный поворот героя в сторону движения
    const targetAngle = Math.atan2(x, z);
    const currentQuat = this.mesh.quaternion;
    const targetQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetAngle);
    currentQuat.slerp(targetQuat, Math.min(1, dt * 14));
  }
}
