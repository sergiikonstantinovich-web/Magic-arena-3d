import * as THREE from 'three';
import { ARENA_SIZE } from './scene.js';
import { HERO_CLASSES } from './heroes.js';
import { buildHeroVisual } from './heroMeshes.js';

const HERO_SCALE = 1.2; // Увеличиваем размер героев в 1.2 раза без изменения камеры

export class Player {
  constructor(scene, config = HERO_CLASSES.warrior) {
    this.heroId = config.id;
    this.heroName = config.name;

    this.baseSpeed = config.speed;
    this.speed = config.speed;
    this.radius = 0.6 * HERO_SCALE;
    this.maxHp = config.maxHp;
    this.hp = this.maxHp;

    this.baseAttackCooldown = config.attackCooldown ?? 0.55;
    this.attackCooldown = this.baseAttackCooldown;
    this.attackRadius = config.attackRadius;
    this.attackDamage = config.attackDamage;
    this.attackColor = config.color;

    this.hasteTimer = 0;
    this.hasteMult = 1;
    this.rapidFireTimer = 0;

    this.shieldTimer = 0;
    this.damageReduction = 0;
    this.shieldDomeMesh = null;

    this.moveInput = { x: 0, z: 0 };
    // Храним силу отклонения джойстика (0..1) для переключения ходьбы и бега
    this.joystickInput = { x: 0, z: 0, force: 0, active: false };
    this.keyInput = { x: 0, z: 0 };

    this._animElapsed = 0;
    this._vfxElapsed = 0;

    this.slashEffect = null;
    this.slashTimer = 0;
    this.projectiles = [];
    this.waveEffects = [];
    this.volleyRainEffects = [];
    this.fireWalls = [];
    this.burstEffects = [];

    this.aimPreviewGroup = null;
    this.aimingSlot = null;

    this.dashTimer = 0;
    this.dashDir = { x: 0, z: 0 };
    this.dashSpeed = 24;

    this.skillCooldowns = {
      S1: 0,
      S2: 0,
      S3: 0,
      ULT: 0
    };

    this.mesh = new THREE.Group();
    this.mesh.scale.setScalar(HERO_SCALE);
    buildHeroVisual(this.mesh, config);

    this.mesh.position.set(0, 0, 5);
    scene.add(this.mesh);

    this.initControls();
  }

  _disposeObject3D(obj, scene = null) {
    if (!obj) return;
    if (scene && obj.parent === scene) {
      scene.remove(obj);
    } else if (obj.parent) {
      obj.parent.remove(obj);
    }
    obj.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }

  applyHaste(duration = 3.0, mult = 1.5) {
    this.hasteTimer = Math.max(this.hasteTimer, duration);
    this.hasteMult = Math.max(this.hasteMult, mult);
  }

  getEffectiveSpeed() {
    const mult = this.hasteTimer > 0 ? this.hasteMult : 1;
    return this.baseSpeed * mult;
  }

  applyShield(scene, duration = 2.5, reduction = 0.8) {
    this.shieldTimer = Math.max(this.shieldTimer, duration);
    this.damageReduction = Math.max(this.damageReduction, reduction);

    if (!this.shieldDomeMesh && scene) {
      const geo = new THREE.SphereGeometry(1.45 * HERO_SCALE, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
      const mat = new THREE.MeshBasicMaterial({
        color: '#67e8f9',
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide
      });
      this.shieldDomeMesh = new THREE.Mesh(geo, mat);
      this.shieldDomeMesh.position.set(this.mesh.position.x, 0.1, this.mesh.position.z);
      scene.add(this.shieldDomeMesh);
    }
  }

  _updateShieldDome(dt, scene) {
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldDomeMesh) {
        this.shieldDomeMesh.visible = !this.isDowned;
        this.shieldDomeMesh.position.set(this.mesh.position.x, 0.1, this.mesh.position.z);
      }
      if (this.shieldTimer === 0) {
        this.damageReduction = 0;
        if (this.shieldDomeMesh) {
          this._disposeObject3D(this.shieldDomeMesh, scene);
          this.shieldDomeMesh = null;
        }
      }
    }
  }

  // Записываем направление и силу нажатия джойстика (force от 0 до 1)
  setJoystickInput(x, z, force = 0) {
    if (force > 0) {
      this.joystickInput.x = x;
      this.joystickInput.z = z;
      this.joystickInput.force = Math.min(1, force);
      this.joystickInput.active = true;
    } else {
      this.joystickInput.x = 0;
      this.joystickInput.z = 0;
      this.joystickInput.force = 0;
      this.joystickInput.active = false;
    }
  }

  takeDamage(amount) {
    const finalDmg = amount * (1 - (this.damageReduction || 0));
    this.hp = Math.max(0, this.hp - finalDmg);
    if (this.hp <= 0) {
      this.hp = this.maxHp;
      this.mesh.position.set(0, 0, 5);
    }
    return finalDmg;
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

  _clampToArena(x, z) {
    const limitX = ARENA_SIZE.width / 2 - this.radius - 0.3;
    const limitZ = ARENA_SIZE.depth / 2 - this.radius - 0.3;
    return {
      x: THREE.MathUtils.clamp(x, -limitX, limitX),
      z: THREE.MathUtils.clamp(z, -limitZ, limitZ)
    };
  }

  _resolveAimTarget(mobs, aimData = {}, defaultDist = 6.5) {
    const { aimX = 0, aimZ = 0, hasAim = false } = aimData;

    if (hasAim) {
      const len = Math.hypot(aimX, aimZ);
      const nx = len > 0.001 ? aimX / len : 0;
      const nz = len > 0.001 ? aimZ / len : 1;
      const clamped = this._clampToArena(
        this.mesh.position.x + nx * defaultDist,
        this.mesh.position.z + nz * defaultDist
      );
      return {
        dirX: nx,
        dirZ: nz,
        targetX: clamped.x,
        targetZ: clamped.z
      };
    }

    const nearestMob = this._findNearestMob(mobs, 11);
    if (nearestMob) {
      const dx = nearestMob.mesh.position.x - this.mesh.position.x;
      const dz = nearestMob.mesh.position.z - this.mesh.position.z;
      const len = Math.hypot(dx, dz) || 1;
      return {
        dirX: dx / len,
        dirZ: dz / len,
        targetX: nearestMob.mesh.position.x,
        targetZ: nearestMob.mesh.position.z
      };
    }

    const fwd = this._getForwardVector();
    const clamped = this._clampToArena(
      this.mesh.position.x + fwd.x * defaultDist,
      this.mesh.position.z + fwd.z * defaultDist
    );
    return {
      dirX: fwd.x,
      dirZ: fwd.z,
      targetX: clamped.x,
      targetZ: clamped.z
    };
  }

  clearAimPreview(scene) {
    this.aimingSlot = null;
    if (this.aimPreviewGroup) {
      this._disposeObject3D(this.aimPreviewGroup, scene);
      this.aimPreviewGroup = null;
    }
  }

  _supportsAimHold(slot) {
    if (this.heroId === 'warrior') return slot === 'S3';
    if (this.heroId === 'archer') return slot === 'S3' || slot === 'ULT';
    if (this.heroId === 'mage') return slot === 'S2' || slot === 'S3' || slot === 'ULT';
    return false;
  }

  beginAimSkill(slot, scene, mobs = [], aimData = {}) {
    if (!this._supportsAimHold(slot)) return;
    if ((this.skillCooldowns[slot] || 0) > 0) return;

    this.clearAimPreview(scene);
    this.aimingSlot = slot;
    this.updateAimSkill(slot, scene, mobs, aimData);
  }

  updateAimSkill(slot, scene, mobs = [], aimData = {}) {
    if (!this._supportsAimHold(slot)) return;
    if (this.aimingSlot !== slot || !scene) return;

    const resolved = this._resolveAimTarget(mobs, aimData, slot === 'ULT' ? 7.5 : 6.5);
    this.mesh.rotation.y = Math.atan2(resolved.dirX, resolved.dirZ);

    if (!this.aimPreviewGroup) {
      this.aimPreviewGroup = new THREE.Group();
      scene.add(this.aimPreviewGroup);
    }

    while (this.aimPreviewGroup.children.length > 0) {
      const child = this.aimPreviewGroup.children.pop();
      this._disposeObject3D(child);
    }

    if (this.heroId === 'warrior' && slot === 'S3') {
      const waveLen = 7.5;
      const geo = new THREE.BoxGeometry(2.6, 0.22, waveLen);
      const mat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.42
      });
      const wavePreview = new THREE.Mesh(geo, mat);
      const yaw = Math.atan2(resolved.dirX, resolved.dirZ);
      wavePreview.rotation.y = yaw;
      wavePreview.position.set(
        this.mesh.position.x + resolved.dirX * (waveLen * 0.5 + 0.9),
        0.12,
        this.mesh.position.z + resolved.dirZ * (waveLen * 0.5 + 0.9)
      );
      this.aimPreviewGroup.add(wavePreview);
      return;
    }

    if (this.heroId === 'mage') {
      if (slot === 'S2') {
        const geo = new THREE.RingGeometry(0.25, 1.85, 24);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: '#fb923c',
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide
        });
        const ring = new THREE.Mesh(geo, mat);
        ring.position.set(resolved.targetX, 0.08, resolved.targetZ);
        this.aimPreviewGroup.add(ring);
      } else if (slot === 'S3') {
        const geo = new THREE.BoxGeometry(5.8, 0.35, 1.35);
        const mat = new THREE.MeshBasicMaterial({
          color: '#f97316',
          transparent: true,
          opacity: 0.42
        });
        const wallPreview = new THREE.Mesh(geo, mat);
        wallPreview.position.set(resolved.targetX, 0.2, resolved.targetZ);
        wallPreview.rotation.y = Math.atan2(resolved.dirX, resolved.dirZ);
        this.aimPreviewGroup.add(wallPreview);
      } else if (slot === 'ULT') {
        const geo = new THREE.RingGeometry(0.4, 5.2, 36);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: '#ef4444',
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide
        });
        const ultCircle = new THREE.Mesh(geo, mat);
        ultCircle.position.set(resolved.targetX, 0.09, resolved.targetZ);
        this.aimPreviewGroup.add(ultCircle);
      }
      return;
    }

    if (this.heroId === 'archer') {
      if (slot === 'S3') {
        const boxWidth = 6.2;
        const boxDepth = 4.2;
        const boxHeight = 0.25;
        const geo = new THREE.BoxGeometry(boxWidth, boxHeight, boxDepth);
        const mat = new THREE.MeshBasicMaterial({
          color: '#4ade80',
          transparent: true,
          opacity: 0.35
        });
        const rectMesh = new THREE.Mesh(geo, mat);
        rectMesh.position.set(resolved.targetX, boxHeight * 0.5 + 0.04, resolved.targetZ);
        rectMesh.rotation.y = Math.atan2(resolved.dirX, resolved.dirZ);
        this.aimPreviewGroup.add(rectMesh);
      } else if (slot === 'ULT') {
        const charge = aimData.chargeRatio ?? 0;
        const beamLen = 18;
        const beamWidth = 0.45 + charge * 0.65;
        const geo = new THREE.BoxGeometry(beamWidth, 0.14, beamLen);
        const mat = new THREE.MeshBasicMaterial({
          color: charge > 0.75 ? '#facc15' : '#fde047',
          transparent: true,
          opacity: 0.45 + charge * 0.35
        });
        const beamMesh = new THREE.Mesh(geo, mat);
        const yaw = Math.atan2(resolved.dirX, resolved.dirZ);
        beamMesh.rotation.y = yaw;
        beamMesh.position.set(
          this.mesh.position.x + resolved.dirX * (beamLen * 0.5 + 0.8),
          0.1,
          this.mesh.position.z + resolved.dirZ * (beamLen * 0.5 + 0.8)
        );
        this.aimPreviewGroup.add(beamMesh);
      }
    }
  }

  _applyBurnToMobsInRadius(mobs, center, radius, duration = 2.0, tickDamage = 8) {
    if (!Array.isArray(mobs)) return;
    for (let i = 0; i < mobs.length; i++) {
      const mob = mobs[i];
      if (!mob || !mob.mesh) continue;
      const dist = Math.hypot(mob.mesh.position.x - center.x, mob.mesh.position.z - center.z);
      if (dist <= radius) {
        mob.burnTimer = Math.max(mob.burnTimer || 0, duration);
        mob.burnTickTimer = 0.5;
        mob.burnDamage = Math.max(mob.burnDamage || 0, tickDamage);
      }
    }
  }

  // Вспышка и разлёт огненных искр при попадании/взрыве
  _spawnFireBurst(scene, pos, radius = 1.6, count = 8, color = '#fb923c') {
    if (!scene) return;
    const sparks = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const speed = 3.2 + Math.random() * 4.2;
      const sparkGeo = new THREE.SphereGeometry(0.14 + Math.random() * 0.08, 6, 6);
      const sparkMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#fde047' : color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.position.set(pos.x, 0.45, pos.z);
      scene.add(spark);
      sparks.push({
        mesh: spark,
        vx: Math.cos(ang) * speed,
        vz: Math.sin(ang) * speed,
        vy: 2.2 + Math.random() * 2.8
      });
    }

    this.burstEffects.push({
      sparks,
      life: 0.34,
      maxLife: 0.34,
      maxScale: Math.max(1.2, radius * 0.7)
    });
  }

  // Фаербол с горячим ядром, пламенной оболочкой и шлейфом
  _spawnFireball(scene, dirX, dirZ, onHit, mobs) {
    if (!scene) return;
    const startX = this.mesh.position.x + dirX * 0.9;
    const startZ = this.mesh.position.z + dirZ * 0.9;

    const group = new THREE.Group();
    group.position.set(startX, 0.95, startZ);

    const coreGeo = new THREE.SphereGeometry(0.28, 12, 12);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#fef08a'
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    const shellGeo = new THREE.IcosahedronGeometry(0.46, 1);
    const shellMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    group.add(shell);

    scene.add(group);

    // Шлейф позади фаербола
    const trail = [];
    for (let t = 0; t < 5; t++) {
      const ratio = 1 - t / 5;
      const tGeo = new THREE.SphereGeometry(0.32 * ratio + 0.08, 8, 8);
      const tMat = new THREE.MeshBasicMaterial({
        color: t < 2 ? '#fb923c' : '#ef4444',
        transparent: true,
        opacity: 0.55 * ratio,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const tMesh = new THREE.Mesh(tGeo, tMat);
      tMesh.position.set(startX - dirX * (t + 1) * 0.25, 0.95, startZ - dirZ * (t + 1) * 0.25);
      scene.add(tMesh);
      trail.push({ mesh: tMesh, baseScale: 0.65 + ratio * 0.45, baseOpacity: 0.55 * ratio });
    }

    this.projectiles.push({
      type: 'fireball',
      mesh: group,
      shell,
      trail,
      phase: Math.random() * Math.PI * 2,
      dirX,
      dirZ,
      speed: 16,
      maxRange: 13,
      traveled: 0,
      splashRadius: 1.85,
      damage: Math.round(this.attackDamage * 0.55),
      burnDuration: 2.0,
      burnTickDamage: 7,
      onHit,
      mobs
    });
  }

  // Стена пламени с колышущимися языками огня и светящейся полосой на полу
  _spawnFireWall(scene, centerX, centerZ, yaw, onHit, mobs) {
    if (!scene) return;
    const group = new THREE.Group();
    group.position.set(centerX, 0.04, centerZ);
    group.rotation.y = yaw;

    const baseGeo = new THREE.PlaneGeometry(5.8, 1.35);
    baseGeo.rotateX(-Math.PI / 2);
    const baseMat = new THREE.MeshBasicMaterial({
      color: '#ea580c',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const baseGlow = new THREE.Mesh(baseGeo, baseMat);
    baseGlow.position.y = 0.02;
    group.add(baseGlow);

    const flames = [];
    const flameCount = 11;
    const span = 5.2;

    for (let i = 0; i < flameCount; i++) {
      const t = flameCount > 1 ? i / (flameCount - 1) : 0.5;
      const fx = (t - 0.5) * span;
      const height = 0.95 + (i % 3) * 0.28;
      const radius = 0.34 + ((i + 1) % 2) * 0.1;

      const fGeo = new THREE.ConeGeometry(radius, height, 7);
      fGeo.translate(0, height * 0.5, 0);
      const fMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#f97316' : '#facc15',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const flame = new THREE.Mesh(fGeo, fMat);
      flame.position.set(fx, 0.05, ((i % 3) - 1) * 0.22);
      group.add(flame);

      flames.push({
        mesh: flame,
        baseX: flame.position.x,
        baseZ: flame.position.z,
        phase: i * 0.75,
        baseOpacity: 0.78
      });
    }

    scene.add(group);

    this.fireWalls.push({
      mesh: group,
      baseGlow,
      flames,
      x: centerX,
      z: centerZ,
      yaw,
      halfWidth: 2.9,
      halfDepth: 0.95,
      duration: 2.0,
      maxDuration: 2.0,
      tickTimer: 0,
      damage: Math.round(this.attackDamage * 0.72),
      hitIds: new Set(),
      onHit,
      mobs
    });
  }

  // Огненный дождь: залп падающих огненных метеоров с искривлением траектории и взрывами при касании земли
  _spawnFireStormUlt(scene, centerX, centerZ, onHit, mobs) {
    if (!scene) return;
    const radius = 5.2;

    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * radius;
      const fx = centerX + Math.cos(ang) * dist;
      const fz = centerZ + Math.sin(ang) * dist;

      const meteorGroup = new THREE.Group();
      const headGeo = new THREE.SphereGeometry(0.32, 10, 10);
      const headMat = new THREE.MeshBasicMaterial({
        color: '#fef08a'
      });
      const head = new THREE.Mesh(headGeo, headMat);
      meteorGroup.add(head);

      const tailGeo = new THREE.ConeGeometry(0.36, 1.35, 8);
      tailGeo.rotateX(Math.PI);
      tailGeo.translate(0, 0.65, 0);
      const tailMat = new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const tail = new THREE.Mesh(tailGeo, tailMat);
      meteorGroup.add(tail);

      meteorGroup.position.set(fx, 6.8 + (i % 6) * 0.95, fz);
      scene.add(meteorGroup);

      this.volleyRainEffects.push({
        mesh: meteorGroup,
        vx: (Math.random() - 0.5) * 1.4,
        vz: (Math.random() - 0.5) * 1.4,
        speed: 17 + (i % 4) * 2.2,
        targetY: 0.25,
        kind: 'meteor',
        color: '#ef4444'
      });
    }

    this._spawnSlashRing(scene, { x: centerX, z: centerZ }, radius, 0.35, '#ef4444');
    if (onHit) {
      onHit({ x: centerX, z: centerZ }, radius, Math.round(this.attackDamage * 2.6));
    }
  }

  _spawnArrowVolleyBox(scene, centerX, centerZ, yaw, onHit) {
    if (!scene) return;
    const halfW = 3.1;
    const halfD = 2.1;

    for (let i = 0; i < 12; i++) {
      const localX = (Math.random() * 2 - 1) * halfW;
      const localZ = (Math.random() * 2 - 1) * halfD;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const wx = centerX + localX * cosY + localZ * sinY;
      const wz = centerZ - localX * sinY + localZ * cosY;

      const geo = new THREE.ConeGeometry(0.14, 0.9, 6);
      geo.rotateX(Math.PI);
      const mat = new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#22c55e',
        emissiveIntensity: 0.5
      });
      const arrow = new THREE.Mesh(geo, mat);
      arrow.position.set(wx, 5.5 + (i % 4) * 0.7, wz);
      scene.add(arrow);

      this.volleyRainEffects.push({
        mesh: arrow,
        vx: 0,
        vz: 0,
        speed: 18,
        targetY: 0.3,
        kind: 'arrow'
      });
    }

    if (onHit) {
      onHit({ x: centerX, z: centerZ }, 3.8, Math.round(this.attackDamage * 1.85));
    }
  }

  _spawnPiercingArrow(scene, dirX, dirZ, chargeRatio, onHit, mobs) {
    if (!scene) return;
    const geo = new THREE.ConeGeometry(0.26 + chargeRatio * 0.14, 1.5, 8);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      this.mesh.position.x + dirX * 1.0,
      0.95,
      this.mesh.position.z + dirZ * 1.0
    );
    mesh.rotation.y = Math.atan2(dirX, dirZ);
    scene.add(mesh);

    const dmgMult = 2.2 + chargeRatio * 1.6;
    this.projectiles.push({
      type: 'pierce',
      mesh,
      dirX,
      dirZ,
      speed: 28,
      maxRange: 20,
      traveled: 0,
      splashRadius: 1.15 + chargeRatio * 0.45,
      damage: Math.round(this.attackDamage * dmgMult),
      hitMobs: new Set(),
      onHit,
      mobs
    });
  }

  _spawnSlashRing(scene, pos, radius, duration = 0.18, color = this.attackColor) {
    if (!scene) return;
    if (this.slashEffect) {
      this._disposeObject3D(this.slashEffect, scene);
      this.slashEffect = null;
    }
    const geo = new THREE.RingGeometry(0.45, radius, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });
    this.slashEffect = new THREE.Mesh(geo, mat);
    this.slashEffect.position.set(pos.x, 0.08, pos.z);
    scene.add(this.slashEffect);
    this.slashTimer = duration;
  }

  _spawnForwardWave(scene, dir, onHit, mobs) {
    if (!scene) return;
    const geo = new THREE.BoxGeometry(2.6, 0.45, 0.75);
    const mat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.85
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      this.mesh.position.x + dir.x * 1.1,
      0.45,
      this.mesh.position.z + dir.z * 1.1
    );
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    scene.add(mesh);

    this.waveEffects.push({
      mesh,
      dirX: dir.x,
      dirZ: dir.z,
      speed: 16,
      maxDist: 7.5,
      traveled: 0,
      hitIds: new Set(),
      damage: Math.round(this.attackDamage * 1.35),
      onHit,
      mobs
    });
  }

  _applyStunToMobsInRadius(mobs, center, radius, duration = 2.0) {
    if (!Array.isArray(mobs)) return;
    for (let i = 0; i < mobs.length; i++) {
      const mob = mobs[i];
      if (!mob || !mob.mesh) continue;
      const dist = Math.hypot(mob.mesh.position.x - center.x, mob.mesh.position.z - center.z);
      if (dist <= radius) {
        mob.stunTimer = Math.max(mob.stunTimer || 0, duration);
      }
    }
  }

  useSkill(slot, scene, mobs = [], onHit = null, squad = null, aimData = {}) {
    if ((this.skillCooldowns[slot] || 0) > 0) {
      this.clearAimPreview(scene);
      return { used: false, cooldown: this.skillCooldowns[slot] };
    }

    if (this.heroId === 'mage') {
      if (slot === 'S1') {
        if (squad && squad.members) {
          Object.keys(squad.members).forEach((id) => {
            const mate = squad.members[id];
            if (mate && typeof mate.applyShield === 'function') {
              mate.applyShield(scene, 2.5, 0.8);
            }
          });
        } else {
          this.applyShield(scene, 2.5, 0.8);
        }
        this.skillCooldowns.S1 = 6.5;
        return { used: true, cooldown: 6.5 };
      }

      if (slot === 'S2') {
        const resolved = this._resolveAimTarget(mobs, aimData, 6.5);
        this.mesh.rotation.y = Math.atan2(resolved.dirX, resolved.dirZ);
        this._spawnFireball(scene, resolved.dirX, resolved.dirZ, onHit, mobs);
        this.clearAimPreview(scene);
        this.skillCooldowns.S2 = 4.5;
        return { used: true, cooldown: 4.5 };
      }

      if (slot === 'S3') {
        const resolved = this._resolveAimTarget(mobs, aimData, 6.5);
        const yaw = Math.atan2(resolved.dirX, resolved.dirZ);
        this.mesh.rotation.y = yaw;
        this._spawnFireWall(scene, resolved.targetX, resolved.targetZ, yaw, onHit, mobs);
        this.clearAimPreview(scene);
        this.skillCooldowns.S3 = 7.0;
        return { used: true, cooldown: 7.0 };
      }

      if (slot === 'ULT') {
        const resolved = this._resolveAimTarget(mobs, aimData, 7.5);
        this.mesh.rotation.y = Math.atan2(resolved.dirX, resolved.dirZ);
        this._spawnFireStormUlt(scene, resolved.targetX, resolved.targetZ, onHit, mobs);
        this.clearAimPreview(scene);
        this.skillCooldowns.ULT = 11.0;
        return { used: true, cooldown: 11.0 };
      }

      return { used: false, cooldown: 0 };
    }

    if (this.heroId === 'archer') {
      if (slot === 'S1') {
        if (squad && squad.members) {
          Object.keys(squad.members).forEach((id) => {
            const mate = squad.members[id];
            if (mate && typeof mate.applyHaste === 'function') {
              mate.applyHaste(3.0, 1.5);
            }
          });
        } else {
          this.applyHaste(3.0, 1.5);
        }
        this._spawnSlashRing(scene, this.mesh.position, 2.2, 0.25, '#4ade80');
        this.skillCooldowns.S1 = 5.0;
        return { used: true, cooldown: 5.0 };
      }

      if (slot === 'S2') {
        this.rapidFireTimer = 5.0;
        this.attackCooldown = this.baseAttackCooldown * 0.5;
        this._spawnSlashRing(scene, this.mesh.position, 1.6, 0.2, '#fde047');
        this.skillCooldowns.S2 = 7.0;
        return { used: true, cooldown: 7.0 };
      }

      if (slot === 'S3') {
        const resolved = this._resolveAimTarget(mobs, aimData);
        const yaw = Math.atan2(resolved.dirX, resolved.dirZ);
        this.mesh.rotation.y = yaw;
        this._spawnArrowVolleyBox(scene, resolved.targetX, resolved.targetZ, yaw, onHit);
        this.clearAimPreview(scene);
        this.skillCooldowns.S3 = 6.5;
        return { used: true, cooldown: 6.5 };
      }

      if (slot === 'ULT') {
        const resolved = this._resolveAimTarget(mobs, aimData);
        const yaw = Math.atan2(resolved.dirX, resolved.dirZ);
        this.mesh.rotation.y = yaw;
        this._spawnPiercingArrow(
          scene,
          resolved.dirX,
          resolved.dirZ,
          aimData.chargeRatio ?? 0,
          onHit,
          mobs
        );
        this.clearAimPreview(scene);
        this.skillCooldowns.ULT = 10.0;
        return { used: true, cooldown: 10.0 };
      }

      return { used: false, cooldown: 0 };
    }

    if (this.heroId !== 'warrior') return { used: false, cooldown: 0 };

    if (slot === 'S1') {
      const hasMove = Math.hypot(this.moveInput.x, this.moveInput.z) > 0.1;
      const fwd = this._getForwardVector();
      const dirX = hasMove ? this.moveInput.x : fwd.x;
      const dirZ = hasMove ? this.moveInput.z : fwd.z;
      const len = Math.hypot(dirX, dirZ) || 1;

      this.dashDir = { x: dirX / len, z: dirZ / len };
      this.dashTimer = 0.22;
      this.mesh.rotation.y = Math.atan2(this.dashDir.x, this.dashDir.z);
      this._spawnSlashRing(scene, this.mesh.position, 1.35, 0.2, '#38bdf8');

      this.skillCooldowns.S1 = 3.5;
      return { used: true, cooldown: 3.5 };
    }

    if (slot === 'S2') {
      const radius = Math.max(2.8, this.attackRadius * 1.45);
      const dmg = Math.round(this.attackDamage * 1.5);
      this._spawnSlashRing(scene, this.mesh.position, radius, 0.25, '#60a5fa');
      if (onHit) {
        onHit(this.mesh.position, radius, dmg);
      }
      this.skillCooldowns.S2 = 4.5;
      return { used: true, cooldown: 4.5 };
    }

    if (slot === 'S3') {
      const resolved = this._resolveAimTarget(mobs, aimData, 5.0);
      const dir = { x: resolved.dirX, z: resolved.dirZ };
      this.mesh.rotation.y = Math.atan2(dir.x, dir.z);
      this._spawnForwardWave(scene, dir, onHit, mobs);
      this.clearAimPreview(scene);
      this.skillCooldowns.S3 = 6.0;
      return { used: true, cooldown: 6.0 };
    }

    if (slot === 'ULT') {
      const radius = Math.max(4.4, this.attackRadius * 2.2);
      this.clearAimPreview(scene);
      this._spawnSlashRing(scene, this.mesh.position, radius, 0.35, '#facc15');
      this._applyStunToMobsInRadius(mobs, this.mesh.position, radius, 2.2);
      this.skillCooldowns.ULT = 10.0;
      return { used: true, cooldown: 10.0 };
    }

    return { used: false, cooldown: 0 };
  }

  _spawnProjectile(scene, type, dir, onHit, targetMob = null) {
    if (!scene) return;
    const isArrow = type === 'arrow';
    const geo = isArrow
      ? new THREE.ConeGeometry(0.18, 0.95, 8)
      : new THREE.SphereGeometry(0.36, 14, 14);

    if (isArrow) {
      geo.rotateX(Math.PI / 2);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: isArrow ? '#fde047' : '#e879f9',
      emissive: isArrow ? '#4ade80' : '#c026d3',
      emissiveIntensity: 0.75
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      this.mesh.position.x + dir.x * 0.85,
      1.05,
      this.mesh.position.z + dir.z * 0.85
    );

    const yaw = Math.atan2(dir.x, dir.z);
    mesh.rotation.y = yaw;
    scene.add(mesh);

    const speedMult = isArrow && this.rapidFireTimer > 0 ? 1.35 : 1;
    const maxFlightDist = this.isEnemy
      ? Math.max(12, (this.attackRadius ?? 4) * 3.2)
      : Math.max(5.5, this.attackRadius * 2.1);

    this.projectiles.push({
      type,
      mesh,
      dirX: dir.x,
      dirZ: dir.z,
      speed: (isArrow ? 20 : 13.5) * speedMult,
      maxRange: maxFlightDist,
      traveled: 0,
      splashRadius: 0.55,
      targetMob,
      singleTarget: true,
      damage: this.attackDamage,
      onHit
    });
  }

  performAttack(scene, onHit, mobs = []) {
    const aimRange = this.isEnemy
      ? Math.max(12, (this.attackRadius ?? 4) * 3.0)
      : Math.max(7.5, this.attackRadius * 2.4);
    const nearestMob = this._findNearestMob(mobs, aimRange);
    const dir = nearestMob ? this._aimAtTarget(nearestMob.mesh.position) : this._getForwardVector();

    if (this.heroId === 'archer') {
      if (nearestMob) {
        this._spawnProjectile(scene, 'arrow', dir, onHit, nearestMob);
      }
      return;
    }

    if (this.heroId === 'mage') {
      if (nearestMob) {
        this._spawnProjectile(scene, 'orb', dir, onHit, nearestMob);
      }
      return;
    }

    const meleeRange = this.isEnemy
      ? Math.max(3.6, (this.attackRadius ?? 2.2) + 1.2)
      : this.attackRadius + 0.6;
    const singleTarget = this._findNearestMob(mobs, meleeRange);
    if (singleTarget && onHit) {
      this._aimAtTarget(singleTarget.mesh.position);
      if (this.isEnemy && scene) {
        this._spawnSlashRing(scene, singleTarget.mesh.position, 1.05, 0.16, '#fb7185');
      }
      onHit(singleTarget.mesh.position, 0.35, this.attackDamage);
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

  _updateFireWalls(dt, scene) {
    for (let i = this.fireWalls.length - 1; i >= 0; i--) {
      const fw = this.fireWalls[i];
      fw.duration -= dt;

      const lifeRatio = Math.max(0, fw.duration / fw.maxDuration);
      const fadeIn = Math.min(1, (fw.maxDuration - fw.duration) / 0.15);
      const visibilityScale = fadeIn * Math.min(1, lifeRatio * 3.5);

      if (fw.baseGlow?.material) {
        fw.baseGlow.material.opacity = 0.45 * visibilityScale;
      }

      if (Array.isArray(fw.flames)) {
        for (let f = 0; f < fw.flames.length; f++) {
          const fl = fw.flames[f];
          const wave = Math.sin(this._vfxElapsed * 14 + fl.phase);
          const sway = Math.cos(this._vfxElapsed * 10 + fl.phase) * 0.08;
          fl.mesh.scale.set(
            (1 + wave * 0.12) * Math.max(0.1, visibilityScale),
            (1 + wave * 0.28) * Math.max(0.1, visibilityScale),
            (1 - wave * 0.1) * Math.max(0.1, visibilityScale)
          );
          fl.mesh.position.x = fl.baseX + sway;
          fl.mesh.position.z = fl.baseZ + sway * 0.5;
          if (fl.mesh.material) {
            fl.mesh.material.opacity = fl.baseOpacity * visibilityScale;
          }
        }
      }

      if (Array.isArray(fw.mobs)) {
        const cosY = Math.cos(-fw.yaw);
        const sinY = Math.sin(-fw.yaw);

        for (let m = 0; m < fw.mobs.length; m++) {
          const mob = fw.mobs[m];
          if (!mob || !mob.mesh) continue;
          const relX = mob.mesh.position.x - fw.x;
          const relZ = mob.mesh.position.z - fw.z;
          const localX = relX * cosY - relZ * sinY;
          const localZ = relX * sinY + relZ * cosY;

          if (Math.abs(localX) <= fw.halfWidth + 0.45 && Math.abs(localZ) <= fw.halfDepth + 0.45) {
            if (!mob.baseSpeed) mob.baseSpeed = mob.speed;
            mob.speed = mob.baseSpeed * 0.45;
            mob.slowTimer = Math.max(mob.slowTimer || 0, 1.2);
            mob.burnTimer = Math.max(mob.burnTimer || 0, 2.0);
            mob.burnTickTimer = mob.burnTickTimer || 0.5;
            mob.burnDamage = Math.max(mob.burnDamage || 0, 7);

            if (!fw.hitIds.has(mob)) {
              fw.hitIds.add(mob);
              if (fw.onHit) {
                fw.onHit(mob.mesh.position, 0.45, fw.damage);
              }
            }
          }
        }
      }

      if (fw.duration <= 0) {
        this._disposeObject3D(fw.mesh, scene);
        this.fireWalls.splice(i, 1);
      }
    }
  }

  _updateVolleyRain(dt, scene) {
    for (let i = this.volleyRainEffects.length - 1; i >= 0; i--) {
      const v = this.volleyRainEffects[i];
      v.mesh.position.x += (v.vx || 0) * dt;
      v.mesh.position.z += (v.vz || 0) * dt;
      v.mesh.position.y -= v.speed * dt;

      if (v.mesh.position.y <= v.targetY) {
        if (v.kind === 'meteor' && scene) {
          this._spawnFireBurst(
            scene,
            { x: v.mesh.position.x, z: v.mesh.position.z },
            1.15,
            5,
            v.color || '#ef4444'
          );
        }
        this._disposeObject3D(v.mesh, scene);
        this.volleyRainEffects.splice(i, 1);
      }
    }
  }

  _updateBurstEffects(dt, scene) {
    for (let i = this.burstEffects.length - 1; i >= 0; i--) {
      const b = this.burstEffects[i];
      b.life -= dt;
      const progress = 1 - Math.max(0, b.life / b.maxLife);
      const fade = 1 - progress;

      for (let s = 0; s < b.sparks.length; s++) {
        const sp = b.sparks[s];
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.position.y = Math.max(0.05, sp.mesh.position.y + sp.vy * dt);
        sp.vy -= 12 * dt;
        sp.mesh.scale.setScalar(Math.max(0.15, fade));
        if (sp.mesh.material) {
          sp.mesh.material.opacity = fade;
        }
      }

      if (b.life <= 0) {
        for (let s = 0; s < b.sparks.length; s++) {
          this._disposeObject3D(b.sparks[s].mesh, scene);
        }
        this.burstEffects.splice(i, 1);
      }
    }
  }

  _updateWaves(dt, scene) {
    for (let i = this.waveEffects.length - 1; i >= 0; i--) {
      const w = this.waveEffects[i];
      const step = w.speed * dt;
      w.mesh.position.x += w.dirX * step;
      w.mesh.position.z += w.dirZ * step;
      w.traveled += step;

      if (Array.isArray(w.mobs)) {
        for (let m = 0; m < w.mobs.length; m++) {
          const mob = w.mobs[m];
          if (!mob || !mob.mesh || w.hitIds.has(mob)) continue;
          const dist = Math.hypot(
            mob.mesh.position.x - w.mesh.position.x,
            mob.mesh.position.z - w.mesh.position.z
          );
          if (dist <= 1.65) {
            w.hitIds.add(mob);
            if (!mob.baseSpeed) mob.baseSpeed = mob.speed;
            mob.speed = mob.baseSpeed * 0.45;
            mob.slowTimer = Math.max(mob.slowTimer || 0, 2.2);
            if (w.onHit) {
              w.onHit(mob.mesh.position, 0.4, w.damage);
            }
          }
        }
      }

      const outOfBounds =
        Math.abs(w.mesh.position.x) > ARENA_SIZE.width / 2 ||
        Math.abs(w.mesh.position.z) > ARENA_SIZE.depth / 2;

      if (w.traveled >= w.maxDist || outOfBounds) {
        this._disposeObject3D(w.mesh, scene);
        this.waveEffects.splice(i, 1);
      }
    }
  }

  _removeProjectileAt(index, scene) {
    const p = this.projectiles[index];
    this._disposeObject3D(p.mesh, scene);
    if (Array.isArray(p.trail)) {
      for (let t = 0; t < p.trail.length; t++) {
        this._disposeObject3D(p.trail[t].mesh, scene);
      }
    }
    this.projectiles.splice(index, 1);
  }

  updateProjectiles(dt, scene, mobs) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const step = p.speed * dt;
      p.mesh.position.x += p.dirX * step;
      p.mesh.position.z += p.dirZ * step;
      p.traveled += step;

      if (p.type === 'fireball') {
        p.phase += dt * 16;
        const pulse = 1 + Math.sin(p.phase) * 0.16;
        if (p.shell) {
          p.shell.rotation.y += dt * 7;
          p.shell.rotation.x += dt * 5;
          p.shell.scale.setScalar(pulse);
        }
        if (Array.isArray(p.trail)) {
          for (let t = 0; t < p.trail.length; t++) {
            const tr = p.trail[t];
            const distBack = (t + 1) * 0.26 + Math.sin(p.phase + t) * 0.04;
            tr.mesh.position.set(
              p.mesh.position.x - p.dirX * distBack,
              p.mesh.position.y + Math.cos(p.phase + t) * 0.05,
              p.mesh.position.z - p.dirZ * distBack
            );
            tr.mesh.scale.setScalar(tr.baseScale * (0.9 + Math.sin(p.phase - t) * 0.12));
          }
        }
      }

      if (p.type === 'pierce') {
        if (Array.isArray(mobs)) {
          for (let m = 0; m < mobs.length; m++) {
            const mob = mobs[m];
            if (!mob || !mob.mesh || p.hitMobs.has(mob)) continue;
            const dist = Math.hypot(
              mob.mesh.position.x - p.mesh.position.x,
              mob.mesh.position.z - p.mesh.position.z
            );
            if (dist <= p.splashRadius + 0.55) {
              p.hitMobs.add(mob);
              if (p.onHit) {
                p.onHit(mob.mesh.position, 0.45, p.damage);
              }
            }
          }
        }

        const outOfBounds =
          Math.abs(p.mesh.position.x) > ARENA_SIZE.width / 2 ||
          Math.abs(p.mesh.position.z) > ARENA_SIZE.depth / 2;

        if (p.traveled >= p.maxRange || outOfBounds) {
          this._removeProjectileAt(i, scene);
        }
        continue;
      }

      let hitTargetPos = null;
      if (Array.isArray(mobs)) {
        for (let m = 0; m < mobs.length; m++) {
          const mob = mobs[m];
          if (!mob || !mob.mesh || mob.isDowned || mob.hp <= 0) continue;
          const dist = Math.hypot(
            mob.mesh.position.x - p.mesh.position.x,
            mob.mesh.position.z - p.mesh.position.z
          );
          if (dist <= p.splashRadius + 0.65) {
            hitTargetPos = mob.mesh.position;
            break;
          }
        }
      }

      const outOfBounds =
        Math.abs(p.mesh.position.x) > ARENA_SIZE.width / 2 ||
        Math.abs(p.mesh.position.z) > ARENA_SIZE.depth / 2;

      if (hitTargetPos || p.traveled >= p.maxRange || outOfBounds) {
        if (hitTargetPos) {
          if (p.onHit) {
            if (p.singleTarget) {
              p.onHit(hitTargetPos, 0.35, p.damage);
            } else {
              p.onHit(p.mesh.position, p.splashRadius, p.damage);
            }
          }
          if (p.type === 'fireball') {
            this._applyBurnToMobsInRadius(
              mobs,
              p.mesh.position,
              p.splashRadius + 0.4,
              p.burnDuration,
              p.burnTickDamage
            );
          }
          if (p.type === 'fireball' && scene) {
            this._spawnSlashRing(scene, p.mesh.position, p.splashRadius, 0.22, '#fb923c');
            this._spawnFireBurst(scene, p.mesh.position, p.splashRadius, 9, '#fb923c');
          }
        }
        this._removeProjectileAt(i, scene);
      }
    }
  }

  clearProjectiles(scene) {
    this.clearAimPreview(scene);

    if (this.shieldDomeMesh) {
      this._disposeObject3D(this.shieldDomeMesh, scene);
      this.shieldDomeMesh = null;
    }
    this.shieldTimer = 0;
    this.damageReduction = 0;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this._removeProjectileAt(i, scene);
    }

    for (let i = this.waveEffects.length - 1; i >= 0; i--) {
      this._disposeObject3D(this.waveEffects[i].mesh, scene);
    }
    this.waveEffects.length = 0;

    for (let i = this.volleyRainEffects.length - 1; i >= 0; i--) {
      this._disposeObject3D(this.volleyRainEffects[i].mesh, scene);
    }
    this.volleyRainEffects.length = 0;

    for (let i = this.fireWalls.length - 1; i >= 0; i--) {
      this._disposeObject3D(this.fireWalls[i].mesh, scene);
    }
    this.fireWalls.length = 0;

    for (let i = this.burstEffects.length - 1; i >= 0; i--) {
      const b = this.burstEffects[i];
      for (let s = 0; s < b.sparks.length; s++) {
        this._disposeObject3D(b.sparks[s].mesh, scene);
      }
    }
    this.burstEffects.length = 0;
  }

  // Вспомогательный метод: обновляем скелетную анимацию даже при остановке персонажа
  _syncRigAnimation(dt) {
    const rig = this.mesh?.userData?.rig;
    if (!rig || typeof rig.update !== 'function') return;

    this._animElapsed += dt;
    const moveStrength = this.joystickInput.active
      ? (this.joystickInput.force ?? Math.min(1, Math.hypot(this.moveInput.x, this.moveInput.z)))
      : (Math.hypot(this.keyInput.x, this.keyInput.z) > 0.05 ? 1 : 0);

    rig.update(dt, this._animElapsed, moveStrength);
  }

  update(dt, scene, mobs = []) {
    this._vfxElapsed += dt;

    Object.keys(this.skillCooldowns).forEach((key) => {
      if (this.skillCooldowns[key] > 0) {
        this.skillCooldowns[key] = Math.max(0, this.skillCooldowns[key] - dt);
      }
    });

    this._updateShieldDome(dt, scene);

    if (this.hasteTimer > 0) {
      this.hasteTimer = Math.max(0, this.hasteTimer - dt);
      if (this.hasteTimer === 0) {
        this.hasteMult = 1;
      }
    }

    if (this.rapidFireTimer > 0) {
      this.rapidFireTimer = Math.max(0, this.rapidFireTimer - dt);
      if (this.rapidFireTimer === 0) {
        this.attackCooldown = this.baseAttackCooldown;
      }
    }

    this.speed = this.getEffectiveSpeed();

    this.updateProjectiles(dt, scene, mobs);
    this._updateWaves(dt, scene);
    this._updateVolleyRain(dt, scene);
    this._updateFireWalls(dt, scene);
    this._updateBurstEffects(dt, scene);

    if (this.slashEffect && this.slashTimer > 0) {
      this.slashTimer -= dt;
      const t = Math.max(0, this.slashTimer / 0.18);
      this.slashEffect.material.opacity = t * 0.75;
      this.slashEffect.scale.setScalar(1 + (1 - t) * 0.2);
      if (this.slashTimer <= 0 && scene) {
        this._disposeObject3D(this.slashEffect, scene);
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

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const next = this._clampToArena(
        this.mesh.position.x + this.dashDir.x * this.dashSpeed * dt,
        this.mesh.position.z + this.dashDir.z * this.dashSpeed * dt
      );
      this.mesh.position.x = next.x;
      this.mesh.position.z = next.z;
      this._syncRigAnimation(dt);
      return;
    }

    const { x, z } = this.moveInput;
    if (x === 0 && z === 0) {
      this._syncRigAnimation(dt);
      return;
    }

    const clamped = this._clampToArena(
      this.mesh.position.x + x * this.speed * dt,
      this.mesh.position.z + z * this.speed * dt
    );
    this.mesh.position.x = clamped.x;
    this.mesh.position.z = clamped.z;

    const targetAngle = Math.atan2(x, z);
    const currentQuat = this.mesh.quaternion;
    const targetQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetAngle);
    currentQuat.slerp(targetQuat, Math.min(1, dt * 14));

    this._syncRigAnimation(dt);
  }

  _findNearestMob(mobs, maxDist = 14) {
    if (!Array.isArray(mobs) || mobs.length === 0) return null;

    let nearest = null;
    let bestDist = maxDist;

    for (let i = 0; i < mobs.length; i++) {
      const mob = mobs[i];
      if (!mob || !mob.mesh || mob.isDowned || mob.hp <= 0) continue;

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
