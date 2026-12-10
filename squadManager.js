import * as THREE from 'three';
import { ARENA_SIZE } from './scene.js';
import { HERO_CLASSES } from './heroes.js';
import { Player } from './player.js';
import { HealthBar } from './healthBar.js';
import { AUTO_ATTACK_RANGE } from './enemySquadManager.js';

const TRIANGLE_OFFSETS = {
  warrior: { x: 0.0, z: 1.75 },
  archer:  { x: -2.05, z: -1.25 },
  mage:    { x: 2.05, z: -1.25 }
};

const FORMATION_RADIUS = 3.25;
const ARCHER_MAX_SIDE_OFFSET = 3.0;
const MAGE_CIRCLE_RADIUS = 1.65;
const DEV_RESPAWN_SECONDS = 5.0;
const ALLY_HP_BAR_COLOR = '#22c55e';
const BASIC_ATTACK_DIVISOR = 5; // Делим урон базовой атаки на 5
const UP_AXIS = new THREE.Vector3(0, 1, 0);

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
    this.spawnBasePos = { x: -4, z: 2 };
    this.targetSquadCenter = null;

    this.formationYaw = 0;
    this.rotateDir = 0;
    this.rotateSpeed = 2.6;

    // Позиция тела/трупа воина при выбывании (используется для фиксации стрелки)
    this.warriorCorpsePos = null;
    this.respawnTimer = 0;
    this.isRespawning = false;

    this.archerSideOffset = 0;
    this.mageFreeOffset = { x: 0, z: 0 };

    this.markerPulseTime = 0;
    this.rigElapsed = 0;
    this._isVisible = false;

    this._createLeaderMarker();
    this._createFormationRing();
    this._createRoleTracks();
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

  _createArcherStripTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Полоса коридора движения лучника
    ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
    ctx.fillRect(16, 22, canvas.width - 32, 52);

    ctx.strokeStyle = 'rgba(134, 239, 172, 0.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 22, canvas.width - 32, 52);

    // Центральная пунктирная линия
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
    ctx.beginPath();
    ctx.moveTo(46, 48);
    ctx.lineTo(canvas.width - 46, 48);
    ctx.stroke();
    ctx.setLineDash([]);

    // Стрелки направления влево и вправо
    ctx.fillStyle = 'rgba(187, 247, 208, 0.95)';
    ctx.beginPath();
    ctx.moveTo(14, 48);
    ctx.lineTo(40, 28);
    ctx.lineTo(40, 41);
    ctx.lineTo(74, 41);
    ctx.lineTo(74, 55);
    ctx.lineTo(40, 55);
    ctx.lineTo(40, 68);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(canvas.width - 14, 48);
    ctx.lineTo(canvas.width - 40, 28);
    ctx.lineTo(canvas.width - 40, 41);
    ctx.lineTo(canvas.width - 74, 41);
    ctx.lineTo(canvas.width - 74, 55);
    ctx.lineTo(canvas.width - 40, 55);
    ctx.lineTo(canvas.width - 40, 68);
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  _createRoleTracks() {
    // 1. Круг под ногами мага (зона радиального движения)
    const mageRingGeo = new THREE.RingGeometry(MAGE_CIRCLE_RADIUS - 0.1, MAGE_CIRCLE_RADIUS + 0.04, 40);
    mageRingGeo.rotateX(-Math.PI / 2);
    const mageRingMat = new THREE.MeshBasicMaterial({
      color: '#c084fc',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    });
    this.mageTrackRing = new THREE.Mesh(mageRingGeo, mageRingMat);
    this.mageTrackRing.position.y = 0.05;
    this.mageTrackRing.visible = false;
    this.scene.add(this.mageTrackRing);

    const mageFillGeo = new THREE.CircleGeometry(MAGE_CIRCLE_RADIUS - 0.1, 40);
    mageFillGeo.rotateX(-Math.PI / 2);
    const mageFillMat = new THREE.MeshBasicMaterial({
      color: '#a855f7',
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide
    });
    this.mageTrackFill = new THREE.Mesh(mageFillGeo, mageFillMat);
    this.mageTrackFill.position.y = -0.004;
    this.mageTrackRing.add(this.mageTrackFill);

    // 2. Полоса со стрелками под ногами лучника (боковой коридор + направление поворота строя)
    const stripWidth = ARCHER_MAX_SIDE_OFFSET * 2 + 1.4;
    const stripDepth = 1.25;
    const stripGeo = new THREE.PlaneGeometry(stripWidth, stripDepth);
    stripGeo.rotateX(-Math.PI / 2);
    const stripTex = this._createArcherStripTexture();
    const stripMat = new THREE.MeshBasicMaterial({
      map: stripTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.archerTrackStrip = new THREE.Mesh(stripGeo, stripMat);
    this.archerTrackStrip.position.y = 0.05;
    this.archerTrackStrip.visible = false;
    this.scene.add(this.archerTrackStrip);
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

  _isWarriorDowned() {
    const w = this.members.warrior;
    return !w || Boolean(w.isDowned);
  }

  _getArrowYaw() {
    if (this._isWarriorDowned() && this.warriorCorpsePos) {
      const dx = this.warriorCorpsePos.x - this.squadCenter.x;
      const dz = this.warriorCorpsePos.z - this.squadCenter.z;
      if (Math.hypot(dx, dz) > 0.01) {
        return Math.atan2(dx, dz);
      }
    }
    return this.formationYaw;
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
      hero.roleId = heroId;
      hero.isDowned = false;
      hero.botAttackTimer = 0.4 + idx * 0.25;

      const bar = new HealthBar({
        offsetY: 2.2,
        width: 56,
        height: 7,
        color: ALLY_HP_BAR_COLOR
      });
      bar.container.style.display = 'none';

      this.members[heroId] = hero;
      this.hpBars[heroId] = bar;
    });
  }

  _wrapBasicHitCallback(onHitCallback) {
    if (!onHitCallback) return null;
    return (targetPos, radius, damage) => {
      const dividedDmg = Math.max(1, Math.round((damage ?? 0) / BASIC_ATTACK_DIVISOR));
      onHitCallback(targetPos, radius, dividedDmg);
    };
  }

  getAliveMembers() {
    if (this.isRespawning || !this._isVisible) return [];
    return this.order
      .map((id) => this.members[id])
      .filter((m) => m && !m.isDowned && m.hp > 0 && m.mesh?.visible);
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

    const arrowYaw = this._getArrowYaw();

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      if (!hero || hero.isDowned) return;
      const localOff = this._getHeroLocalOffset(heroId);
      const rotOff = this._rotateOffset(localOff, arrowYaw);
      hero.mesh.position.set(this.squadCenter.x + rotOff.x, 0, this.squadCenter.z + rotOff.z);
    });

    if (this.formationRingGroup) {
      this.formationRingGroup.position.set(this.squadCenter.x, 0.04, this.squadCenter.z);
      this.formationRingGroup.rotation.y = arrowYaw;
    }
  }

  _updateLeaderMarker(dt, leader) {
    if (!this.leaderMarker || !leader || leader.isDowned || !leader.mesh.visible || this.isRespawning) {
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
    const warriorAlive = !this._isWarriorDowned();
    const canShow = this._isVisible && !this.isRespawning;
    const isWarriorActive = canShow && this.activeHeroId === 'warrior';
    const isArcherActive = canShow && this.activeHeroId === 'archer';
    const isMageActive = canShow && this.activeHeroId === 'mage';
    const canShowControls = isWarriorActive && warriorAlive;
    const arrowYaw = this._getArrowYaw();

    // Показываем только траекторию выбранного в данный момент героя
    if (this.formationRingGroup) {
      this.formationRingGroup.visible = isWarriorActive;
      if (isWarriorActive) {
        this.formationRingGroup.position.set(this.squadCenter.x, 0.04, this.squadCenter.z);
        this.formationRingGroup.rotation.y = arrowYaw;
      }
    }

    const mageHero = this.members.mage;
    if (this.mageTrackRing) {
      const mageAlive = isMageActive && mageHero && !mageHero.isDowned;
      this.mageTrackRing.visible = Boolean(mageAlive);
      if (mageAlive) {
        const mageBaseRot = this._rotateOffset(TRIANGLE_OFFSETS.mage, arrowYaw);
        this.mageTrackRing.position.set(
          this.squadCenter.x + mageBaseRot.x,
          0.05,
          this.squadCenter.z + mageBaseRot.z
        );
      }
    }

    const archerHero = this.members.archer;
    if (this.archerTrackStrip) {
      const archerAlive = isArcherActive && archerHero && !archerHero.isDowned;
      this.archerTrackStrip.visible = Boolean(archerAlive);
      if (archerAlive) {
        const archerBaseRot = this._rotateOffset(TRIANGLE_OFFSETS.archer, arrowYaw);
        this.archerTrackStrip.position.set(
          this.squadCenter.x + archerBaseRot.x,
          0.05,
          this.squadCenter.z + archerBaseRot.z
        );
        this.archerTrackStrip.rotation.y = arrowYaw;
      }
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
      const rotOff = this._rotateOffset(localOff, this._getArrowYaw());
      this.squadCenter.x = spawnPos.x - rotOff.x;
      this.squadCenter.z = spawnPos.z - rotOff.z;
      this.targetSquadCenter = null;
      this._syncPositionsImmediate();
    } else if (heroId !== this.activeHeroId) {
      this.switchCooldown = 0.2;
      this.cameraFocusLerp = 2.6;
    }

    this.activeHeroId = heroId;
    this._updateFormationVisualsAndButtons(this.scene.userData?.camera ?? null);

    if (this.onHeroSwitch) {
      this.onHeroSwitch(target);
    }
    return true;
  }

  getLeader() {
    return this.members[this.activeHeroId] ?? this.members.warrior;
  }

  resetSquad(startHeroId = 'warrior', basePos = null) {
    if (basePos) {
      this.spawnBasePos = { x: basePos.x, z: basePos.z };
    }

    this.switchCooldown = 0;
    this.cameraFocusLerp = 7.0;
    this.markerPulseTime = 0;
    this.targetSquadCenter = null;
    this.formationYaw = 0;
    this.rotateDir = 0;
    this.warriorCorpsePos = null;
    this.respawnTimer = 0;
    this.isRespawning = false;
    this.archerSideOffset = 0;
    this.mageFreeOffset.x = 0;
    this.mageFreeOffset.z = 0;

    this.activeHeroId = HERO_CLASSES[startHeroId] ? startHeroId : 'warrior';
    const localOff = this._getHeroLocalOffset(this.activeHeroId);
    const rotOff = this._rotateOffset(localOff, this.formationYaw);
    this.squadCenter = this._clampCenter(this.spawnBasePos.x - rotOff.x, this.spawnBasePos.z - rotOff.z);

    this.order.forEach((heroId, idx) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!hero) return;
      hero.clearProjectiles(this.scene);
      hero.hp = hero.maxHp;
      hero.isDowned = false;
      hero.dashTimer = 0;
      hero.hasteTimer = 0;
      hero.hasteMult = 1;
      hero.rapidFireTimer = 0;
      hero.attackCooldown = hero.baseAttackCooldown ?? hero.attackCooldown;
      hero.speed = hero.baseSpeed ?? hero.speed;
      hero.botAttackTimer = 0.35 + idx * 0.2;
      hero.setJoystickInput(0, 0, 0);
      hero.keyInput = { x: 0, z: 0 };
      hero.mesh.visible = this._isVisible;
      if (bar?.container) {
        bar.container.style.display = this._isVisible ? 'block' : 'none';
      }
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
      if (hero?.mesh) hero.mesh.visible = this._isVisible && !hero.isDowned && !this.isRespawning;
      if (hero?.shieldDomeMesh) {
        hero.shieldDomeMesh.visible = this._isVisible && !hero.isDowned && !this.isRespawning && hero.shieldTimer > 0;
      }
      if (bar?.container) {
        bar.container.style.display = this._isVisible && !hero?.isDowned && !this.isRespawning ? 'block' : 'none';
      }
    });

    if (!this._isVisible) {
      this.rotateDir = 0;
      if (this.leaderMarker) this.leaderMarker.visible = false;
      if (this.formationRingGroup) this.formationRingGroup.visible = false;
      if (this.mageTrackRing) this.mageTrackRing.visible = false;
      if (this.archerTrackStrip) this.archerTrackStrip.visible = false;
      if (this.rotateHudEl) this.rotateHudEl.style.display = 'none';
    }
  }

  _handleHeroDowned(heroId) {
    const hero = this.members[heroId];
    if (!hero || hero.isDowned) return;

    if (heroId === 'warrior' && hero.mesh) {
      this.warriorCorpsePos = {
        x: hero.mesh.position.x,
        z: hero.mesh.position.z
      };
      this.formationYaw = this._getArrowYaw();
      this.rotateDir = 0;
    }

    hero.hp = 0;
    hero.isDowned = true;
    hero.mesh.visible = false;
    if (this.hpBars[heroId]?.container) {
      this.hpBars[heroId].container.style.display = 'none';
    }
    if (typeof hero.clearAimPreview === 'function') {
      hero.clearAimPreview(this.scene);
    }

    const aliveIds = this.order.filter((id) => {
      const m = this.members[id];
      return m && !m.isDowned && m.hp > 0;
    });

    if (aliveIds.length === 0) {
      this.isRespawning = true;
      this.respawnTimer = DEV_RESPAWN_SECONDS;
      this.rotateDir = 0;
      if (this.leaderMarker) this.leaderMarker.visible = false;
      if (this.formationRingGroup) this.formationRingGroup.visible = false;
      if (this.mageTrackRing) this.mageTrackRing.visible = false;
      if (this.archerTrackStrip) this.archerTrackStrip.visible = false;
      if (this.rotateHudEl) this.rotateHudEl.style.display = 'none';
      if (this.onSquadDefeated) this.onSquadDefeated();
      return;
    }

    if (heroId === this.activeHeroId) {
      const fallbackId = aliveIds[0];
      this.activeHeroId = fallbackId;
      if (this.onHeroSwitch && this.members[fallbackId]) {
        this.onHeroSwitch(this.members[fallbackId]);
      }
    }
  }

  damageMember(targetOrId, amount) {
    if (this.isRespawning) return;

    let heroId = null;
    if (typeof targetOrId === 'string') {
      heroId = targetOrId;
    } else if (targetOrId && typeof targetOrId === 'object') {
      heroId = targetOrId.roleId ?? this.order.find((id) => this.members[id] === targetOrId) ?? null;
    }

    const hero = heroId ? this.members[heroId] : null;
    if (!hero || hero.isDowned || hero.hp <= 0) return;

    const reduction = hero.damageReduction || 0;
    const finalDmg = amount * (1 - reduction);
    hero.hp = Math.max(0, hero.hp - finalDmg);
    if (hero.hp <= 0) {
      this._handleHeroDowned(heroId);
    }
  }

  damageLeader(amount) {
    if (this.isRespawning) return;
    const leader = this.getLeader();
    if (!leader || leader.isDowned) return;
    this.damageMember(leader, amount);
  }

  _lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, t);
  }

  _smoothRotateMeshToYaw(mesh, targetYaw, dt, speed = 8) {
    const targetQuat = new THREE.Quaternion().setFromAxisAngle(UP_AXIS, targetYaw);
    mesh.quaternion.slerp(targetQuat, Math.min(1, dt * speed));
  }

  _computeMoveYaw(ix, iz, isMoving) {
    if (!isMoving) return null;
    // В верхней точке джойстика (iz < 0, ix около 0) гасим микроколебания ix вокруг 0,
    // чтобы Math.atan2(ix, iz) не прыгал между +PI и -PI
    const cleanX = (Math.abs(ix) < 0.025 && iz < -0.15) ? 0 : ix;
    return Math.atan2(cleanX, iz);
  }

  update(dt, joystickState, mobs, onHitCallback) {
    this.rigElapsed += dt;

    if (this.isRespawning) {
      this.respawnTimer -= dt;
      if (this.leaderMarker) this.leaderMarker.visible = false;
      if (this.formationRingGroup) this.formationRingGroup.visible = false;
      if (this.mageTrackRing) this.mageTrackRing.visible = false;
      if (this.archerTrackStrip) this.archerTrackStrip.visible = false;
      if (this.rotateHudEl) this.rotateHudEl.style.display = 'none';

      if (this.respawnTimer <= 0) {
        this.resetSquad('warrior', this.spawnBasePos);
      }
      return;
    }

    if (this.switchCooldown > 0) {
      this.switchCooldown = Math.max(0, this.switchCooldown - dt);
    }

    const warriorAlive = !this._isWarriorDowned();

    let activeLeader = this.getLeader();
    if (!activeLeader || activeLeader.isDowned) {
      const aliveId = this.order.find((id) => {
        const m = this.members[id];
        return m && !m.isDowned && m.hp > 0;
      });
      if (!aliveId) {
        this.isRespawning = true;
        this.respawnTimer = DEV_RESPAWN_SECONDS;
        return;
      }
      this.activeHeroId = aliveId;
      activeLeader = this.members[aliveId];
    }

    if (this.activeHeroId === 'warrior' && warriorAlive && this.rotateDir !== 0) {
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
    const moveYaw = this._computeMoveYaw(ix, iz, isMoving);

    const activeArrowYaw = this._getArrowYaw();
    const arrowFx = Math.sin(activeArrowYaw);
    const arrowFz = Math.cos(activeArrowYaw);
    const perpRightX = arrowFz;
    const perpRightZ = -arrowFx;

    let activeHeroMoving = false;

    if (this.activeHeroId === 'warrior' && warriorAlive) {
      if (activeLeader.dashTimer > 0) {
        activeHeroMoving = true;
        this.targetSquadCenter = null;
        const dashSpeed = activeLeader.dashSpeed || 24;
        this.squadCenter.x += activeLeader.dashDir.x * dashSpeed * dt;
        this.squadCenter.z += activeLeader.dashDir.z * dashSpeed * dt;

        const clamped = this._clampCenter(this.squadCenter.x, this.squadCenter.z);
        this.squadCenter.x = clamped.x;
        this.squadCenter.z = clamped.z;
      } else if (isMoving) {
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
      if (isMoving) {
        activeHeroMoving = true;
        const nx = ix / inputLen;
        const nz = iz / inputLen;
        const clampedForce = Math.min(1, inputLen);

        const cos = Math.cos(-activeArrowYaw);
        const sin = Math.sin(-activeArrowYaw);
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

    const finalArrowYaw = this._getArrowYaw();
    const dividedBasicHit = this._wrapBasicHitCallback(onHitCallback);

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!hero || hero.isDowned) {
        if (bar) bar.container.style.display = 'none';
        return;
      }

      const localOff = this._getHeroLocalOffset(heroId);
      const rotOff = this._rotateOffset(localOff, finalArrowYaw);
      const posX = this.squadCenter.x + rotOff.x;
      const posZ = this.squadCenter.z + rotOff.z;
      hero.mesh.position.set(posX, 0, posZ);

      let isThisHeroMoving = false;

      if (heroId === this.activeHeroId) {
        isThisHeroMoving = activeHeroMoving;
        const prevQuat = hero.mesh.quaternion.clone();
        activeLeader.setJoystickInput(joystickState.x, joystickState.y, joystickState.force);
        activeLeader.update(dt, this.scene, mobs);
        hero.mesh.position.set(posX, 0, posZ);
        hero.mesh.quaternion.copy(prevQuat);

        // Плавно поворачиваем корпус по кватерниону вслед за джойстиком во время бега,
        // а когда джойстик отпущен — плавно возвращаем к направлению строя
        const desiredYaw = (isThisHeroMoving && moveYaw !== null) ? moveYaw : finalArrowYaw;
        this._smoothRotateMeshToYaw(hero.mesh, desiredYaw, dt, 8);

        if (hero.hp <= 0 && !hero.isDowned) {
          this._handleHeroDowned(this.activeHeroId);
        }
      } else {
        isThisHeroMoving = this.activeHeroId === 'warrior' && warriorAlive && isMoving;

        if (typeof hero._updateShieldDome === 'function') {
          hero._updateShieldDome(dt, this.scene);
        }

        if (hero.hasteTimer > 0) {
          hero.hasteTimer = Math.max(0, hero.hasteTimer - dt);
          if (hero.hasteTimer === 0) hero.hasteMult = 1;
        }

        this._smoothRotateMeshToYaw(hero.mesh, finalArrowYaw, dt, 10);

        hero.updateProjectiles(dt, this.scene, mobs);

        hero.botAttackTimer -= dt;
        if (hero.botAttackTimer <= 0 && Array.isArray(mobs) && mobs.length > 0) {
          const range = AUTO_ATTACK_RANGE[heroId] ?? 7.5;
          const nearest = hero._findNearestMob(mobs, range);
          if (nearest) {
            hero.performAttack(this.scene, dividedBasicHit, mobs);
            hero.mesh?.userData?.rig?.triggerAction?.();
            hero.botAttackTimer = HERO_CLASSES[heroId]?.attackCooldown ?? 0.85;
          } else {
            hero.botAttackTimer = 0.25;
          }
        }
      }

      // Передаём силу выжима джойстика (0..1) для активного героя: полунажатие -> Walk, в упор -> Run
      if (!hero.isDowned && hero.mesh?.userData?.rig) {
        const stickForce = Math.min(
          1,
          joystickState?.force ?? Math.hypot(joystickState?.x || 0, joystickState?.y || 0)
        );
        const animAmount = heroId === this.activeHeroId
          ? (isThisHeroMoving ? Math.max(stickForce, inputLen > 0.15 ? 0.5 : 0) : 0)
          : (isThisHeroMoving ? 1 : 0);
        hero.mesh.userData.rig.update(dt, this.rigElapsed, animAmount);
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
    if (this.isRespawning) return;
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
    if (this.mageTrackRing && this.mageTrackRing.parent) {
      this.mageTrackRing.parent.remove(this.mageTrackRing);
    }
    if (this.archerTrackStrip && this.archerTrackStrip.parent) {
      this.archerTrackStrip.parent.remove(this.archerTrackStrip);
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
