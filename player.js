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
    this.projectiles = [];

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
      this.hp = this.maxHp;
      this.mesh.position.set(0, 0, 5);
    }
  }

  _getForwardVector() {
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.mesh.quaternion);
    dir.y = 0;
    if (dir.lengthSq() < 0.0001) {
      dir.set(0, 0, -1);
    } else {
      dir.normalize();
    }
    return dir;
  }

  _spawnSlashRing(scene, pos, radius, duration = 0.18) {
    if (this.slashEffect && scene) {
      scene.remove(this.slashEffect);
    }
    const geo = new THREE.RingGeometry(0.4, radius, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: this.attackColor,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide
    });
    this.slashEffect = new THREE.Mesh(geo, mat);
    this.slashEffect.position.set(pos.x, 0.08, pos.z);
    scene.add(this.slashEffect);
    this.slashTimer = duration;
  }

  _spawnProjectile(scene, type, dir, onHit) {
    const isArrow = type === 'arrow';
    const geo = isArrow
      ? new THREE.ConeGeometry(0.16, 0.85, 8)
      : new THREE.SphereGeometry(0.32, 12, 12);

    if (isArrow) {
      geo.rotateX(Math.PI / 2);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: isArrow ? '#fde047' : '#c084fc',
      emissive: isArrow ? '#4ade80' : '#a855f7',
      emissiveIntensity: 0.45
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      this.mesh.position.x + dir.x * 0.8,
      0.95,
      this.mesh.position.z + dir.z * 0.8
    );

    const yaw = Math.atan2(dir.x, dir.z);
    mesh.rotation.y = yaw;
    scene.add(mesh);

    this.projectiles.push({
      type,
      mesh,
      dirX: dir.x,
      dirZ: dir.z,
      speed: isArrow ? 20 : 13.5,
      maxRange: Math.max(5.5, this.attackRadius * 2.1),
      traveled: 0,
      splashRadius: isArrow ? 0.65 : 1.85,
      damage: this.attackDamage,
      onHit
    });
  }

  performAttack(scene, onHit, mobs = []) {
      const aimRange = Math.max(7.5, this.attackRadius * 2.4);
      const nearestMob = this._findNearestMob(mobs, aimRange);
      const dir = nearestMob ? this._aimAtTarget(nearestMob.mesh.position) : this._getForwardVector();
      
      if (this.heroId === 'archer') {
        this._spawnProjectile(scene, 'arrow', dir, onHit);
        return;
      }
      
      if (this.heroId === 'mage') {
        this._spawnProjectile(scene, 'orb', dir, onHit);
        return;
      }
      
      // Воин: ближний удар по кругу вокруг героя
      this._spawnSlashRing(scene, this.mesh.position, this.attackRadius, 0.18);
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

  updateProjectiles(dt, scene, mobs) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const step = p.speed * dt;
      p.mesh.position.x += p.dirX * step;
      p.mesh.position.z += p.dirZ * step;
      p.traveled += step;

      let hitMob = false;
      if (Array.isArray(mobs)) {
        for (let m = 0; m < mobs.length; m++) {
          const mob = mobs[m];
          const dist = Math.hypot(
            mob.mesh.position.x - p.mesh.position.x,
            mob.mesh.position.z - p.mesh.position.z
          );
          if (dist <= p.splashRadius + 0.55) {
            hitMob = true;
            break;
          }
        }
      }

      const outOfBounds =
        Math.abs(p.mesh.position.x) > ARENA_SIZE.width / 2 ||
        Math.abs(p.mesh.position.z) > ARENA_SIZE.depth / 2;

      if (hitMob || p.traveled >= p.maxRange || outOfBounds) {
        if (hitMob && p.onHit) {
          p.onHit(p.mesh.position, p.splashRadius, p.damage);
        }
        if (p.type === 'orb' && hitMob && scene) {
          this._spawnSlashRing(scene, p.mesh.position, p.splashRadius, 0.22);
        }
        if (scene) {
          scene.remove(p.mesh);
        }
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  clearProjectiles(scene) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (scene) scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    this.projectiles.length = 0;
  }

  update(dt, scene, mobs = []) {
    this.updateProjectiles(dt, scene, mobs);

    if (this.slashEffect && this.slashTimer > 0) {
      this.slashTimer -= dt;
      const t = Math.max(0, this.slashTimer / 0.18);
      this.slashEffect.material.opacity = t * 0.75;
      this.slashEffect.scale.setScalar(1 + (1 - t) * 0.2);
      if (this.slashTimer <= 0 && scene) {
        scene.remove(this.slashEffect);
        this.slashEffect.geometry.dispose();
        this.slashEffect.material.dispose();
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
    _findNearestMob(mobs, maxDist = 14) {
    if (!Array.isArray(mobs) || mobs.length === 0) return null;

    let nearest = null;
    let bestDist = maxDist;

    for (let i = 0; i < mobs.length; i++) {
      const mob = mobs[i];
      if (!mob || !mob.mesh) continue;

      const dx = mob.mesh.position.x - this.mesh.position.x;
      const dz = mob.mesh.position.z - this.mesh.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= bestDist) {
        bestDist = dist;
        nearest = mob;
      }
    }

    return nearest;
  }

  _aimAtTarget(targetPos) {
    const dx = targetPos.x - this.mesh.position.x;
    const dz = targetPos.z - this.mesh.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.001) return this._getForwardVector();

    const yaw = Math.atan2(dx, dz);
    this.mesh.rotation.y = yaw;
    return { x: dx / len, z: dz / len };
  }
}
