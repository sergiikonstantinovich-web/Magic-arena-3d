import * as THREE from 'three';
import { ARENA_SIZE } from './scene.js';
import { HERO_CLASSES } from './heroes.js';

export class Player {
  constructor(scene, config = HERO_CLASSES.warrior) {
    this.heroId = config.id;
    this.heroName = config.name;

    this.speed = config.speed;
    this.radius = 0.6;
    this.maxHp = config.maxHp;
    this.hp = this.maxHp;

    this.attackRadius = config.attackRadius;
    this.attackDamage = config.attackDamage;
    this.attackColor = config.color;

    this.moveInput = { x: 0, z: 0 };
    this.joystickInput = { x: 0, z: 0, active: false };
    this.keyInput = { x: 0, z: 0 };
    this.slashEffect = null;
    this.slashTimer = 0;

    this.mesh = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 0.9, 6, 12),
      new THREE.MeshStandardMaterial({ color: config.color, roughness: 0.4 })
    );
    body.position.y = 0.9;
    body.castShadow = true;
    this.mesh.add(body);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.35),
      new THREE.MeshStandardMaterial({
        color: config.visorColor,
        emissive: config.visorColor,
        emissiveIntensity: 0.35
      })
    );
    visor.position.set(0, 1.25, 0.42);
    this.mesh.add(visor);

    this.mesh.position.set(0, 0, 5);
    scene.add(this.mesh);

    this.initControls();
  }

  setJoystickInput(x, z, force = 0) {
    if (force > 0) {
      this.joystickInput.x = x;
      this.joystickInput.z = z;
      this.joystickInput.active = true;
    } else {
      this.joystickInput.x = 0;
      this.joystickInput.z = 0;
      this.joystickInput.active = false;
    }
  }

  takeDamage(amount) {
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) {
      // Простой респавн на тест, пока нет экрана поражения
      this.hp = this.maxHp;
      this.mesh.position.set(0, 0, 5);
    }
  }

  performAttack(scene, onHit) {
    // Создаём визуальное кольцо удара вокруг героя
    if (this.slashEffect) {
      scene.remove(this.slashEffect);
    }
    const geo = new THREE.RingGeometry(0.5, this.attackRadius, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: this.attackColor,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide
    });
    this.slashEffect = new THREE.Mesh(geo, mat);
    this.slashEffect.position.set(this.mesh.position.x, 0.08, this.mesh.position.z);
    scene.add(this.slashEffect);
    this.slashTimer = 0.18;

    if (onHit) {
      onHit(this.mesh.position, this.attackRadius, this.attackDamage);
    }
  }

  initControls() {
    const keys = {};
    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      this.updateKeys(keys);
      if (e.code === 'Space' && this._onKeyboardAttack) {
        this._onKeyboardAttack();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
      this.updateKeys(keys);
    });
  }

  onKeyboardAttack(cb) {
    this._onKeyboardAttack = cb;
  }

  updateKeys(keys) {
    let x = 0;
    let z = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) x -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) x += 1;
    if (keys['KeyW'] || keys['ArrowUp']) z -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) z += 1;
    const len = Math.hypot(x, z);
    this.keyInput.x = len > 0 ? x / len : 0;
    this.keyInput.z = len > 0 ? z / len : 0;
  }

  update(dt, scene) {
    if (this.slashEffect && this.slashTimer > 0) {
      this.slashTimer -= dt;
      const t = Math.max(0, this.slashTimer / 0.18);
      this.slashEffect.material.opacity = t * 0.75;
      this.slashEffect.scale.setScalar(1 + (1 - t) * 0.2);
      if (this.slashTimer <= 0 && scene) {
        scene.remove(this.slashEffect);
        this.slashEffect = null;
      }
    }

    if (this.joystickInput.active) {
      this.moveInput.x = this.joystickInput.x;
      this.moveInput.z = this.joystickInput.z;
    } else {
      this.moveInput.x = this.keyInput.x;
      this.moveInput.z = this.keyInput.z;
    }

    const { x, z } = this.moveInput;
    if (x === 0 && z === 0) return;

    this.mesh.position.x += x * this.speed * dt;
    this.mesh.position.z += z * this.speed * dt;

    const limitX = ARENA_SIZE.width / 2 - this.radius - 0.3;
    const limitZ = ARENA_SIZE.depth / 2 - this.radius - 0.3;
    this.mesh.position.x = THREE.MathUtils.clamp(this.mesh.position.x, -limitX, limitX);
    this.mesh.position.z = THREE.MathUtils.clamp(this.mesh.position.z, -limitZ, limitZ);

    const targetAngle = Math.atan2(x, z);
    const currentQuat = this.mesh.quaternion;
    const targetQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetAngle);
    currentQuat.slerp(targetQuat, Math.min(1, dt * 14));
  }
}
