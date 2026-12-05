import * as THREE from 'three';
import { ARENA_SIZE } from './scene.js';
import { HERO_CLASSES } from './heroes.js';
import { Player } from './player.js';
import { HealthBar } from './healthBar.js';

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

    this.formationYaw = 0;
    this.markerPulseTime = 0;
    this.rigElapsed = 0;

    this._createLeaderMarker();
    this._initMembers();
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
    const pointerMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      roughness: 0.25
    });
    this.headPointer = new THREE.Mesh(pointerGeo, pointerMat);
    this.headPointer.position.y = 3.0;
    this.leaderMarker.add(this.headPointer);

    this.leaderMarker.visible = false;
    this.scene.add(this.leaderMarker);
  }

  _initMembers() {
    this.order.forEach((heroId, idx) => {
      const cfg = HERO_CLASSES[heroId] ?? HERO_CLASSES.warrior;
      const hero = new Player(this.scene, cfg);
      hero.mesh.position.set(-4 - (idx % 2) * 1.6, 0, 1 + (idx - 1) * 2.2);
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

  setActiveHero(heroId, spawnPos = null) {
    const target = this.members[heroId];
    if (!target || target.isDowned || target.hp <= 0) return false;
    if (this.switchCooldown > 0 && heroId !== this.activeHeroId) return false;

    const prev = this.getLeader();
    if (prev && typeof prev.clearAimPreview === 'function') {
      prev.clearAimPreview(this.scene);
    }

    if (spawnPos) {
      target.mesh.position.set(spawnPos.x, 0, spawnPos.z);
    } else if (prev && prev.mesh && heroId !== this.activeHeroId) {
      target.mesh.position.set(prev.mesh.position.x, 0, prev.mesh.position.z);
      target.mesh.quaternion.copy(prev.mesh.quaternion);
    }

    if (heroId !== this.activeHeroId) {
      this.switchCooldown = 0.55;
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
    this.formationYaw = 0;
    this.markerPulseTime = 0;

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
      hero.mesh.position.set(basePos.x - idx * 1.2, 0, basePos.z + (idx - 1) * 2.0);
      hero.mesh.visible = true;
    });

    this.activeHeroId = HERO_CLASSES[startHeroId] ? startHeroId : 'warrior';
    this.setActiveHero(this.activeHeroId, basePos);
  }

  setVisible(visible) {
    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!visible && typeof hero?.clearAimPreview === 'function') {
        hero.clearAimPreview(this.scene);
      }
      if (hero?.mesh) hero.mesh.visible = visible && !hero.isDowned;
      if (hero?.shieldDomeMesh) {
        hero.shieldDomeMesh.visible = visible && !hero.isDowned && hero.shieldTimer > 0;
      }
      if (bar?.container) bar.container.style.display = visible && !hero?.isDowned ? 'block' : 'none';
    });

    if (!visible && this.leaderMarker) {
      this.leaderMarker.visible = false;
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
      if (this.onSquadDefeated) this.onSquadDefeated();
      return;
    }

    if (heroId === this.activeHeroId) {
      const fallback = this.members[nextAliveId];
      this.activeHeroId = nextAliveId;
      this.setActiveHero(nextAliveId, {
        x: hero.mesh.position.x,
        z: hero.mesh.position.z
      });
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

  _getFormationOffset(heroId, leaderId, forwardX, forwardZ) {
    const rightX = -forwardZ;
    const rightZ = forwardX;

    if (leaderId === 'warrior') {
      if (heroId === 'warrior') return { x: 0, z: 0 };
      if (heroId === 'archer') {
        return {
          x: forwardX * (-2.4) + rightX * (-2.5),
          z: forwardZ * (-2.4) + rightZ * (-2.5) + 1.1
        };
      }
      return {
        x: forwardX * (-3.2) + rightX * 2.5,
        z: forwardZ * (-3.2) + rightZ * 2.5 - 1.1
      };
    }

    if (heroId === 'warrior') {
      return {
        x: forwardX * 3.3,
        z: forwardZ * 3.3 - 0.8
      };
    }

    const isArcher = heroId === 'archer';
    const side = isArcher ? -2.6 : 2.6;
    const back = isArcher ? -1.4 : -3.1;
    const zBias = isArcher ? 1.2 : -1.2;

    return {
      x: forwardX * back + rightX * side,
      z: forwardZ * back + rightZ * side + zBias
    };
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

    const leader = this.getLeader();
    if (!leader) return;

    leader.setJoystickInput(joystickState.x, joystickState.y, joystickState.force);
    leader.update(dt, this.scene, mobs);
    if (leader.hp <= 0 && !leader.isDowned) {
      this._handleHeroDowned(this.activeHeroId);
    }

    const activeLeader = this.getLeader();
    if (!activeLeader || activeLeader.isDowned) {
      this._updateLeaderMarker(dt, null);
      return;
    }

    this._updateLeaderMarker(dt, activeLeader);

    const moveLen = Math.hypot(joystickState.x, joystickState.y);
    if (moveLen > 0.15) {
      const desiredYaw = Math.atan2(joystickState.x, joystickState.y);
      const turnSpeed = this.activeHeroId === 'warrior' ? 9.5 : 7.0;
      this.formationYaw = this._lerpAngle(this.formationYaw, desiredYaw, dt * turnSpeed);
    }

    const fx = Math.sin(this.formationYaw);
    const fz = Math.cos(this.formationYaw);

    const limitX = ARENA_SIZE.width / 2 - 0.9;
    const limitZ = ARENA_SIZE.depth / 2 - 0.9;

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!hero) return;

      let isHeroMoving = false;

      if (heroId === this.activeHeroId && !hero.isDowned) {
        isHeroMoving = moveLen > 0.15;
      } else if (heroId !== this.activeHeroId && !hero.isDowned) {
        if (typeof hero._updateShieldDome === 'function') {
          hero._updateShieldDome(dt, this.scene);
        }

        if (hero.hasteTimer > 0) {
          hero.hasteTimer = Math.max(0, hero.hasteTimer - dt);
          if (hero.hasteTimer === 0) {
            hero.hasteMult = 1;
          }
        }
        const effectiveSpeed = typeof hero.getEffectiveSpeed === 'function' ? hero.getEffectiveSpeed() : hero.speed;
        hero.speed = effectiveSpeed;

        const offset = this._getFormationOffset(heroId, this.activeHeroId, fx, fz);
        const targetX = THREE.MathUtils.clamp(activeLeader.mesh.position.x + offset.x, -limitX, limitX);
        const targetZ = THREE.MathUtils.clamp(activeLeader.mesh.position.z + offset.z, -limitZ, limitZ);

        const dx = targetX - hero.mesh.position.x;
        const dz = targetZ - hero.mesh.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.22) {
          isHeroMoving = true;
          const catchUpMult = heroId === 'warrior' ? 1.65 : 1.35;
          const moveSpeed = Math.min(effectiveSpeed * catchUpMult, Math.max(effectiveSpeed * 0.9, dist * 8.5));
          hero.mesh.position.x += (dx / dist) * moveSpeed * dt;
          hero.mesh.position.z += (dz / dist) * moveSpeed * dt;

          const angle = Math.atan2(dx, dz);
          hero.mesh.rotation.y = this._lerpAngle(hero.mesh.rotation.y, angle, dt * 12);
        }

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
        hero.mesh.userData.rig.update(dt, this.rigElapsed, isHeroMoving);
      }

      if (bar) {
        bar.container.style.display = hero.isDowned ? 'none' : 'block';
        bar.setRatio(hero.hp, hero.maxHp);
        bar.updatePosition(hero.mesh.position, this.scene.userData?.camera ?? null);
      }
    });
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
  }

  destroy() {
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
