import * as THREE from 'three';
import { ARENA_SIZE } from './scene.js';
import { HERO_CLASSES } from './heroes.js';
import { Player } from './player.js';
import { HealthBar } from './healthBar.js';

// Локальные смещения в системе координат отряда (при yaw = 0 "нос" смотрит в +Z)
const TRIANGLE_OFFSETS = {
  warrior: { x: 0.0, z: 1.75 },
  archer:  { x: -2.05, z: -1.25 },
  mage:    { x: 2.05, z: -1.25 }
};

const FORMATION_RADIUS = 3.25;

// Боковой ход лучника строго перпендикулярно стрелке (±3.0 м)
const ARCHER_MAX_SIDE_OFFSET = 3.0;

// Радиус круга свободного хода мага внутри его позиции
const MAGE_CIRCLE_RADIUS = 1.65;

export class SquadManager {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.order = ['warrior', 'archer', 'mage'];
    this.onHeroSwitch = options.onHeroSwitch ?? null;
    this.onSquadDefeated = options.onSquadDefeated ?? null;

    this.members = {};
    this.hpBars = {};
    this.activeHeroId = 'warrior';
    this.switchCooldown = 0;
    this.cameraFocusLerp = 7.0;

    this.squadCenter = { x: -4, z: 1 };
    this.targetSquadCenter = null;

    // Угол поворота строя (крутит воин)
    this.formationYaw = 0;
    this.rotateDir = 0;
    this.rotateSpeed = 2.6;

    // Свободное боковое смещение лучника перпендикулярно стрелке (в диапазоне [-3.0, +3.0] м)
    this.archerSideOffset = 0;

    // Свободный ход мага внутри круга радиусом MAGE_CIRCLE_RADIUS (в локальных координатах строя)
    this.mageFreeOffset = { x: 0, z: 0 };

    this.markerPulseTime = 0;
    this.rigElapsed = 0;
    this._isVisible = false;

    this._createLeaderMarker();
    this._createFormationRing();
    this._createRotateControls();
    this._initMembers();
    this._syncPositionsImmediate();
  }

  _createLeaderMarker() {
    this.leaderMarker = new THREE.Group();

    const ringGeo = new THREE.RingGeometry(0.68, 0.95, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    this.groundRing = new THREE.Mesh(ringGeo, ringMat);
    this.groundRing.position.y = 0.06;
    this.leaderMarker.add(this.groundRing);

    const pointerGeo = new THREE.ConeGeometry(0.28, 0.5, 4);
    pointerGeo.rotateX(Math.PI);
    const pointerMat = new THREE.MeshLambertMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65
    });
    this.headPointer = new THREE.Mesh(pointerGeo, pointerMat);
    this.headPointer.position.y = 3.0;
    this.leaderMarker.add(this.headPointer);

    this.leaderMarker.visible = false;
    this.scene.add(this.leaderMarker);
  }

  _createFormationRing() {
    this.formationRingGroup = new THREE.Group();
    this.formationRingGroup.position.y = 0.04;

    const outerRingGeo = new THREE.RingGeometry(FORMATION_RADIUS - 0.12, FORMATION_RADIUS + 0.04, 48);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide
    });
    this.outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    this.formationRingGroup.add(this.outerRingMesh);

    const fillGeo = new THREE.CircleGeometry(FORMATION_RADIUS - 0.12, 48);
    fillGeo.rotateX(-Math.PI / 2);
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.position.y = -0.005;
    this.formationRingGroup.add(fillMesh);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.72);
    arrowShape.lineTo(0.46, -0.15);
    arrowShape.lineTo(0.18, -0.05);
    arrowShape.lineTo(0.18, -0.45);
    arrowShape.lineTo(-0.18, -0.45);
    arrowShape.lineTo(-0.18, -0.05);
    arrowShape.lineTo(-0.46, -0.15);
    arrowShape.closePath();

    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);
    arrowGeo.rotateY(Math.PI);

    const arrowMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide
    });
    this.directionArrow = new THREE.Mesh(arrowGeo, arrowMat);
    this.directionArrow.position.set(0, 0.02, FORMATION_RADIUS + 0.25);
    this.formationRingGroup.add(this.directionArrow);

    this.formationRingGroup.visible = false;
    this.scene.add(this.formationRingGroup);
  }

  _createRotateControls() {
    this.rotateHudEl = document.createElement('div');
    this.rotateHudEl.style.cssText = `
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 24;
      display: none;
    `;

    const makeBtn = (label, title, dir) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.title = title;
      btn.style.cssText = `
        position: fixed;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: 2px solid rgba(250, 204, 21, 0.85);
        background: rgba(15, 23, 42, 0.78);
        color: #fef08a;
        font-size: 20px;
        font-weight: 700;
        line-height: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: auto;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
        transform: translate(-50%, -50%);
      `;

      const startRotate = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.rotateDir = dir;
        btn.style.background = 'rgba(250, 204, 21, 0.28)';
      };

      const stopRotate = (e) => {
        if (e) e.stopPropagation();
        if (this.rotateDir === dir) {
          this.rotateDir = 0;
        }
        btn.style.background = 'rgba(15, 23, 42, 0.78)';
      };

      btn.addEventListener('pointerdown', startRotate);
      btn.addEventListener('pointerup', stopRotate);
      btn.addEventListener('pointercancel', stopRotate);
      btn.addEventListener('pointerleave', stopRotate);

      return btn;
    };

    this.btnRotateLeft = makeBtn('↺', 'Повернуть строй влево', -1);
    this.btnRotateRight = makeBtn('↻', 'Повернуть строй вправо', 1);

    this.rotateHudEl.appendChild(this.btnRotateLeft);
    this.rotateHudEl.appendChild(this.btnRotateRight);
    document.body.appendChild(this.rotateHudEl);
  }

  _rotateOffset(off, yaw) {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    return {
      x: off.x * cos + off.z * sin,
      z: -off.x * sin + off.z * cos
    };
  }

  _getHeroLocalOffset(heroId) {
    const base = TRIANGLE_OFFSETS[heroId] ?? { x: 0, z: 0 };

    if (heroId === 'archer') {
      return {
        x: base.x + this.archerSideOffset,
        z: base.z
      };
    }

    if (heroId === 'mage') {
      return {
        x: base.x + this.mageFreeOffset.x,
        z: base.z + this.mageFreeOffset.z
      };
    }

    return { x: base.x, z: base.z };
  }

  _initMembers() {
    this.order.forEach((heroId, idx) => {
      const cfg = HERO_CLASSES[heroId] ?? HERO_CLASSES.warrior;
      const hero = new Player(this.scene, cfg);
      hero.isDowned = false;
      hero.botAttackTimer = 0.4 + idx * 0.25;

      const bar = new HealthBar({
        offsetY: 2.2,
        width: 56,
        height: 7,
        color: heroId === 'warrior' ? '#38bdf8' : heroId === 'archer' ? '#4ade80' : '#c084fc'
      });
      bar.container.style.display = 'none';

      this.members[heroId] = hero;
      this.hpBars[heroId] = bar;
    });
  }

  _clampCenter(cx, cz) {
    const limitX = ARENA_SIZE.width / 2 - FORMATION_RADIUS - 0.5;
    const limitZ = ARENA_SIZE.depth / 2 - FORMATION_RADIUS - 0.5;
    return {
      x: THREE.MathUtils.clamp(cx, -limitX, limitX),
      z: THREE.MathUtils.clamp(cz, -limitZ, limitZ)
    };
  }

  _syncPositionsImmediate() {
    const clamped = this._clampCenter(this.squadCenter.x, this.squadCenter.z);
    this.squadCenter.x = clamped.x;
    this.squadCenter.z = clamped.z;

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      if (!hero || hero.isDowned) return;
      const localOff = this._getHeroLocalOffset(heroId);
      const rotOff = this._rotateOffset(localOff, this.formationYaw);
      hero.mesh.position.set(this.squadCenter.x + rotOff.x, 0, this.squadCenter.z + rotOff.z);
    });

    if (this.formationRingGroup) {
      this.formationRingGroup.position.set(this.squadCenter.x, 0.04, this.squadCenter.z);
      this.formationRingGroup.rotation.y = this.formationYaw;
    }
  }

  _updateLeaderMarker(dt, leader) {
    if (!this.leaderMarker || !leader || leader.isDowned || !leader.mesh.visible) {
      if (this.leaderMarker) this.leaderMarker.visible = false;
      return;
    }

    this.markerPulseTime += dt * 5;
    this.leaderMarker.visible = true;
    this.leaderMarker.position.set(leader.mesh.position.x, 0, leader.mesh.position.z);

    if (this.headPointer) {
      this.headPointer.position.y = 3.0 + Math.sin(this.markerPulseTime) * 0.1;
      this.headPointer.rotation.y += dt * 2.5;
    }

    if (this.groundRing) {
      const pulse = 1 + Math.sin(this.markerPulseTime * 0.8) * 0.06;
      this.groundRing.scale.setScalar(pulse);
    }
  }

  _updateFormationVisualsAndButtons(camera) {
    const canShowControls = this._isVisible && this.activeHeroId === 'warrior';

    if (this.formationRingGroup) {
      this.formationRingGroup.visible = this._isVisible;
      this.formationRingGroup.position.set(this.squadCenter.x, 0.04, this.squadCenter.z);
      this.formationRingGroup.rotation.y = this.formationYaw;
    }

    if (!this.rotateHudEl) return;

    if (!canShowControls || !camera) {
      this.rotateHudEl.style.display = 'none';
      this.rotateDir = 0;
      return;
    }

    this.rotateHudEl.style.display = 'block';

    const heroLevelY = 1.25;
    const leftWorld = new THREE.Vector3(this.squadCenter.x - FORMATION_RADIUS, heroLevelY, this.squadCenter.z);
    const rightWorld = new THREE.Vector3(this.squadCenter.x + FORMATION_RADIUS, heroLevelY, this.squadCenter.z);

    leftWorld.project(camera);
    rightWorld.project(camera);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const pad = 42;

    const leftX = THREE.MathUtils.clamp((leftWorld.x * 0.5 + 0.5) * w, pad, w - pad);
    const leftY = THREE.MathUtils.clamp((-leftWorld.y * 0.5 + 0.5) * h, pad, h - pad);

    const rightX = THREE.MathUtils.clamp((rightWorld.x * 0.5 + 0.5) * w, pad, w - pad);
    const rightY = THREE.MathUtils.clamp((-rightWorld.y * 0.5 + 0.5) * h, pad, h - pad);

    this.btnRotateLeft.style.left = `${leftX}px`;
    this.btnRotateLeft.style.top = `${leftY}px`;

    this.btnRotateRight.style.left = `${rightX}px`;
    this.btnRotateRight.style.top = `${rightY}px`;
  }

  setActiveHero(heroId, spawnPos = null) {
    const target = this.members[heroId];
    if (!target || target.isDowned || target.hp <= 0) return false;
    if (this.switchCooldown > 0 && heroId !== this.activeHeroId) return false;

    const prev = this.getLeader();
    if (prev && typeof prev.clearAimPreview === 'function') {
      prev.clearAimPreview(this.scene);
    }

    if (heroId !== 'warrior') {
      this.rotateDir = 0;
    }

    if (spawnPos) {
      this.archerSideOffset = 0;
      this.mageFreeOffset.x = 0;
      this.mageFreeOffset.z = 0;

      const localOff = this._getHeroLocalOffset(heroId);
      const rotOff = this._rotateOffset(localOff, this.formationYaw);
      this.squadCenter.x = spawnPos.x - rotOff.x;
      this.squadCenter.z = spawnPos.z - rotOff.z;
      this.targetSquadCenter = null;
      this._syncPositionsImmediate();
    } else if (heroId !== this.activeHeroId) {
      this.switchCooldown = 0.2;
      this.cameraFocusLerp = 2.6;
    }

    this.activeHeroId = heroId;

    if (this.onHeroSwitch) {
      this.onHeroSwitch(target);
    }
    return true;
  }

  getLeader() {
    return this.members[this.activeHeroId] ?? this.members.warrior;
  }

  resetSquad(startHeroId = 'warrior', basePos = { x: -4, z: 2 }) {
    this.switchCooldown = 0;
    this.cameraFocusLerp = 7.0;
    this.markerPulseTime = 0;
    this.targetSquadCenter = null;
    this.formationYaw = 0;
    this.rotateDir = 0;
    this.archerSideOffset = 0;
    this.mageFreeOffset.x = 0;
    this.mageFreeOffset.z = 0;

    this.activeHeroId = HERO_CLASSES[startHeroId] ? startHeroId : 'warrior';
    const localOff = this._getHeroLocalOffset(this.activeHeroId);
    const rotOff = this._rotateOffset(localOff, this.formationYaw);
    this.squadCenter = this._clampCenter(basePos.x - rotOff.x, basePos.z - rotOff.z);

    this.order.forEach((heroId, idx) => {
      const hero = this.members[heroId];
      if (!hero) return;
      hero.clearProjectiles(this.scene);
      hero.hp = hero.maxHp;
      hero.isDowned = false;
      hero.hasteTimer = 0;
      hero.hasteMult = 1;
      hero.rapidFireTimer = 0;
      hero.attackCooldown = hero.baseAttackCooldown ?? hero.attackCooldown;
      hero.speed = hero.baseSpeed ?? hero.speed;
      hero.botAttackTimer = 0.35 + idx * 0.2;
      hero.setJoystickInput(0, 0, 0);
      hero.keyInput = { x: 0, z: 0 };
      hero.mesh.visible = true;
    });

    this._syncPositionsImmediate();

    const leader = this.getLeader();
    if (leader && this.onHeroSwitch) {
      this.onHeroSwitch(leader);
    }
  }

  setVisible(visible) {
    this._isVisible = Boolean(visible);

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!this._isVisible && typeof hero?.clearAimPreview === 'function') {
        hero.clearAimPreview(this.scene);
      }
      if (hero?.mesh) hero.mesh.visible = this._isVisible && !hero.isDowned;
      if (hero?.shieldDomeMesh) {
        hero.shieldDomeMesh.visible = this._isVisible && !hero.isDowned && hero.shieldTimer > 0;
      }
      if (bar?.container) bar.container.style.display = this._isVisible && !hero?.isDowned ? 'block' : 'none';
    });

    if (!this._isVisible) {
      this.rotateDir = 0;
      if (this.leaderMarker) this.leaderMarker.visible = false;
      if (this.formationRingGroup) this.formationRingGroup.visible = false;
      if (this.rotateHudEl) this.rotateHudEl.style.display = 'none';
    }
  }

  _handleHeroDowned(heroId) {
    const hero = this.members[heroId];
    if (!hero) return;
    hero.hp = 0;
    hero.isDowned = true;
    hero.mesh.visible = false;
    if (typeof hero.clearAimPreview === 'function') {
      hero.clearAimPreview(this.scene);
    }

    const nextAliveId = this.order.find((id) => {
      const m = this.members[id];
      return m && !m.isDowned && m.hp > 0;
    });

    if (!nextAliveId) {
      if (this.leaderMarker) this.leaderMarker.visible = false;
      if (this.formationRingGroup) this.formationRingGroup.visible = false;
      if (this.rotateHudEl) this.rotateHudEl.style.display = 'none';
      if (this.onSquadDefeated) this.onSquadDefeated();
      return;
    }

    if (heroId === this.activeHeroId) {
      const fallback = this.members[nextAliveId];
      this.activeHeroId = nextAliveId;
      this.setActiveHero(nextAliveId);
      if (this.onHeroSwitch && fallback) this.onHeroSwitch(fallback);
    }
  }

  damageLeader(amount) {
    const leader = this.getLeader();
    if (!leader || leader.isDowned) return;
    const reduction = leader.damageReduction || 0;
    const finalDmg = amount * (1 - reduction);
    leader.hp = Math.max(0, leader.hp - finalDmg);
    if (leader.hp <= 0) {
      this._handleHeroDowned(this.activeHeroId);
    }
  }

  _lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, t);
  }

  update(dt, joystickState, mobs, onHitCallback) {
    this.rigElapsed += dt;

    if (this.switchCooldown > 0) {
      this.switchCooldown = Math.max(0, this.switchCooldown - dt);
    }

    const activeLeader = this.getLeader();
    if (!activeLeader || activeLeader.isDowned) {
      this._updateLeaderMarker(dt, null);
      this._updateFormationVisualsAndButtons(this.scene.userData?.camera ?? null);
      return;
    }

    // Воин крутит строй на 360°
    if (this.activeHeroId === 'warrior' && this.rotateDir !== 0) {
      this.formationYaw += this.rotateDir * this.rotateSpeed * dt;
      if (this.formationYaw > Math.PI * 2) this.formationYaw -= Math.PI * 2;
      if (this.formationYaw < -Math.PI * 2) this.formationYaw += Math.PI * 2;
    }

    if (activeLeader.hasteTimer > 0) {
      activeLeader.hasteTimer = Math.max(0, activeLeader.hasteTimer - dt);
      if (activeLeader.hasteTimer === 0) activeLeader.hasteMult = 1;
    }
    const moveSpeed = typeof activeLeader.getEffectiveSpeed === 'function'
      ? activeLeader.getEffectiveSpeed()
      : activeLeader.speed;

    let ix = joystickState.x || 0;
    let iz = joystickState.y || 0;
    if (activeLeader.keyInput) {
      ix += activeLeader.keyInput.x || 0;
      iz += activeLeader.keyInput.z || 0;
    }
    const inputLen = Math.hypot(ix, iz);
    const isMoving = inputLen > 0.15;

    // Вектор стрелки (вперёд по formationYaw) и перпендикуляр вправо (+1) / влево (-1)
    const arrowFx = Math.sin(this.formationYaw);
    const arrowFz = Math.cos(this.formationYaw);
    const perpRightX = arrowFz;
    const perpRightZ = -arrowFx;

    let activeHeroMoving = false;

    if (this.activeHeroId === 'warrior') {
      if (isMoving) {
        activeHeroMoving = true;
        this.targetSquadCenter = null;
        const nx = ix / inputLen;
        const nz = iz / inputLen;
        const clampedForce = Math.min(1, inputLen);

        this.squadCenter.x += nx * moveSpeed * clampedForce * dt;
        this.squadCenter.z += nz * moveSpeed * clampedForce * dt;

        const clamped = this._clampCenter(this.squadCenter.x, this.squadCenter.z);
        this.squadCenter.x = clamped.x;
        this.squadCenter.z = clamped.z;
      } else if (this.targetSquadCenter) {
        const dx = this.targetSquadCenter.x - this.squadCenter.x;
        const dz = this.targetSquadCenter.z - this.squadCenter.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.04) {
          const step = Math.min(dist, moveSpeed * 1.4 * dt);
          this.squadCenter.x += (dx / dist) * step;
          this.squadCenter.z += (dz / dist) * step;
        } else {
          this.squadCenter.x = this.targetSquadCenter.x;
          this.squadCenter.z = this.targetSquadCenter.z;
          this.targetSquadCenter = null;
        }
      }
    } else if (this.activeHeroId === 'archer') {
      // Свободный боковой ход лучника строго перпендикулярно стрелке в пределах ±3.0 м (без возврата в центр)
      if (isMoving) {
        activeHeroMoving = true;
        const nx = ix / inputLen;
        const nz = iz / inputLen;
        const sideDot = nx * perpRightX + nz * perpRightZ;
        const clampedForce = Math.min(1, inputLen);

        this.archerSideOffset = THREE.MathUtils.clamp(
          this.archerSideOffset + sideDot * moveSpeed * 1.35 * clampedForce * dt,
          -ARCHER_MAX_SIDE_OFFSET,
          ARCHER_MAX_SIDE_OFFSET
        );
      }
    } else if (this.activeHeroId === 'mage') {
      // Свободный ход мага внутри круга радиусом MAGE_CIRCLE_RADIUS (без возврата в центр)
      if (isMoving) {
        activeHeroMoving = true;
        const nx = ix / inputLen;
        const nz = iz / inputLen;
        const clampedForce = Math.min(1, inputLen);

        const cos = Math.cos(-this.formationYaw);
        const sin = Math.sin(-this.formationYaw);
        const localDirX = nx * cos + nz * sin;
        const localDirZ = -nx * sin + nz * cos;

        this.mageFreeOffset.x += localDirX * moveSpeed * clampedForce * dt;
        this.mageFreeOffset.z += localDirZ * moveSpeed * clampedForce * dt;

        const r = Math.hypot(this.mageFreeOffset.x, this.mageFreeOffset.z);
        if (r > MAGE_CIRCLE_RADIUS) {
          this.mageFreeOffset.x = (this.mageFreeOffset.x / r) * MAGE_CIRCLE_RADIUS;
          this.mageFreeOffset.z = (this.mageFreeOffset.z / r) * MAGE_CIRCLE_RADIUS;
        }
      }
    }

    const formationLookYaw = this.formationYaw;

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!hero || hero.isDowned) {
        if (bar) bar.container.style.display = 'none';
        return;
      }

      const localOff = this._getHeroLocalOffset(heroId);
      const rotOff = this._rotateOffset(localOff, this.formationYaw);
      const posX = this.squadCenter.x + rotOff.x;
      const posZ = this.squadCenter.z + rotOff.z;
      hero.mesh.position.set(posX, 0, posZ);

      let isThisHeroMoving = false;

      if (heroId === this.activeHeroId) {
        isThisHeroMoving = activeHeroMoving;
        activeLeader.setJoystickInput(joystickState.x, joystickState.y, joystickState.force);
        activeLeader.update(dt, this.scene, mobs);
        hero.mesh.position.set(posX, 0, posZ);
        hero.mesh.rotation.y = this._lerpAngle(hero.mesh.rotation.y, formationLookYaw, dt * 12);
        if (hero.hp <= 0 && !hero.isDowned) {
          this._handleHeroDowned(this.activeHeroId);
        }
      } else {
        isThisHeroMoving = this.activeHeroId === 'warrior' && isMoving;

        if (typeof hero._updateShieldDome === 'function') {
          hero._updateShieldDome(dt, this.scene);
        }

        if (hero.hasteTimer > 0) {
          hero.hasteTimer = Math.max(0, hero.hasteTimer - dt);
          if (hero.hasteTimer === 0) hero.hasteMult = 1;
        }

        hero.mesh.rotation.y = this._lerpAngle(hero.mesh.rotation.y, formationLookYaw, dt * 10);

        hero.updateProjectiles(dt, this.scene, mobs);

        hero.botAttackTimer -= dt;
        if (hero.botAttackTimer <= 0 && Array.isArray(mobs) && mobs.length > 0) {
          const nearest = hero._findNearestMob(mobs, Math.max(7, hero.attackRadius * 2.3));
          if (nearest) {
            hero.performAttack(this.scene, onHitCallback, mobs);
            hero.mesh?.userData?.rig?.triggerAction?.();
            hero.botAttackTimer = HERO_CLASSES[heroId]?.attackCooldown ?? 0.85;
          } else {
            hero.botAttackTimer = 0.25;
          }
        }
      }

      if (!hero.isDowned && hero.mesh?.userData?.rig) {
        hero.mesh.userData.rig.update(dt, this.rigElapsed, isThisHeroMoving);
      }

      if (bar) {
        bar.container.style.display = 'block';
        bar.setRatio(hero.hp, hero.maxHp);
        bar.updatePosition(hero.mesh.position, this.scene.userData?.camera ?? null);
      }
    });

    const currentAfterUpdate = this.getLeader();
    this._updateLeaderMarker(dt, currentAfterUpdate && !currentAfterUpdate.isDowned ? currentAfterUpdate : null);
    this._updateFormationVisualsAndButtons(this.scene.userData?.camera ?? null);
  }

  updateBarsCamera(camera) {
    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (hero && bar && !hero.isDowned) {
        bar.setRatio(hero.hp, hero.maxHp);
        bar.updatePosition(hero.mesh.position, camera);
      }
    });
    this._updateFormationVisualsAndButtons(camera);
  }

  destroy() {
    this.rotateDir = 0;
    if (this.rotateHudEl && this.rotateHudEl.parentNode) {
      this.rotateHudEl.parentNode.removeChild(this.rotateHudEl);
    }
    if (this.formationRingGroup && this.formationRingGroup.parent) {
      this.formationRingGroup.parent.remove(this.formationRingGroup);
    }
    if (this.leaderMarker && this.leaderMarker.parent) {
      this.leaderMarker.parent.remove(this.leaderMarker);
    }
    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (hero) {
        hero.clearAimPreview(this.scene);
        hero.clearProjectiles(this.scene);
        if (hero.mesh) this.scene.remove(hero.mesh);
      }
      if (bar) bar.destroy();
    });
  }
}
