import * as THREE from 'three';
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

    this._initMembers();
  }

  _initMembers() {
    this.order.forEach((heroId, idx) => {
      const cfg = HERO_CLASSES[heroId] ?? HERO_CLASSES.warrior;
      const hero = new Player(this.scene, cfg);
      hero.mesh.position.set(-4 - (idx % 2) * 1.4, 0, 1 + (idx - 1) * 1.8);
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

  setActiveHero(heroId, spawnPos = null) {
    const target = this.members[heroId];
    if (!target || target.isDowned || target.hp <= 0) return false;
    if (this.switchCooldown > 0 && heroId !== this.activeHeroId) return false;

    const prev = this.getLeader();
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
    this.order.forEach((heroId, idx) => {
      const hero = this.members[heroId];
      if (!hero) return;
      hero.clearProjectiles(this.scene);
      hero.hp = hero.maxHp;
      hero.isDowned = false;
      hero.botAttackTimer = 0.35 + idx * 0.2;
      hero.setJoystickInput(0, 0, 0);
      hero.keyInput = { x: 0, z: 0 };
      hero.mesh.position.set(basePos.x - idx * 0.9, 0, basePos.z + (idx - 1) * 1.5);
      hero.mesh.visible = true;
    });

    this.activeHeroId = HERO_CLASSES[startHeroId] ? startHeroId : 'warrior';
    this.setActiveHero(this.activeHeroId, basePos);
  }

  setVisible(visible) {
    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (hero?.mesh) hero.mesh.visible = visible;
      if (bar?.container) bar.container.style.display = visible ? 'block' : 'none';
    });
  }

  _handleHeroDowned(heroId) {
    const hero = this.members[heroId];
    if (!hero) return;
    hero.hp = 0;
    hero.isDowned = true;
    hero.mesh.visible = false;

    const nextAliveId = this.order.find((id) => {
      const m = this.members[id];
      return m && !m.isDowned && m.hp > 0;
    });

    if (!nextAliveId) {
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
    leader.hp = Math.max(0, leader.hp - amount);
    if (leader.hp <= 0) {
      this._handleHeroDowned(this.activeHeroId);
    }
  }

  _getFormationOffset(heroId, leaderId, forwardX, forwardZ) {
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const isWarriorLeading = leaderId === 'warrior';

    if (heroId === 'warrior') {
      // Если лидер не воин — воин выходит вперёд прикрывать
      const forwardDist = isWarriorLeading ? 0 : 2.1;
      return {
        x: forwardX * forwardDist,
        z: forwardZ * forwardDist
      };
    }

    if (heroId === 'archer') {
      const backDist = isWarriorLeading ? -2.4 : -1.8;
      const sideDist = -1.6;
      return {
        x: forwardX * backDist + rightX * sideDist,
        z: forwardZ * backDist + rightZ * sideDist
      };
    }

    // mage
    const backDist = isWarriorLeading ? -2.6 : -2.0;
    const sideDist = 1.6;
    return {
      x: forwardX * backDist + rightX * sideDist,
      z: forwardZ * backDist + rightZ * sideDist
    };
  }

  update(dt, joystickState, mobs, onHitCallback) {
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
    if (!activeLeader || activeLeader.isDowned) return;

    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(activeLeader.mesh.quaternion);
    const fLen = Math.hypot(fwd.x, fwd.z) || 1;
    const fx = fwd.x / fLen;
    const fz = fwd.z / fLen;

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!hero) return;

      if (heroId !== this.activeHeroId && !hero.isDowned) {
        const offset = this._getFormationOffset(heroId, this.activeHeroId, fx, fz);
        const targetX = activeLeader.mesh.position.x + offset.x;
        const targetZ = activeLeader.mesh.position.z + offset.z;

        const dx = targetX - hero.mesh.position.x;
        const dz = targetZ - hero.mesh.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.35) {
          const moveSpeed = Math.min(hero.speed * 1.15, dist * 5);
          hero.mesh.position.x += (dx / dist) * moveSpeed * dt;
          hero.mesh.position.z += (dz / dist) * moveSpeed * dt;
          const angle = Math.atan2(dx, dz);
          hero.mesh.rotation.y = angle;
        }

        hero.updateProjectiles(dt, this.scene, mobs);

        // Автоатака ведомого по ближайшему мобу в радиусе
        hero.botAttackTimer -= dt;
        if (hero.botAttackTimer <= 0 && Array.isArray(mobs) && mobs.length > 0) {
          const nearest = hero._findNearestMob(mobs, Math.max(7, hero.attackRadius * 2.3));
          if (nearest) {
            hero.performAttack(this.scene, onHitCallback, mobs);
            hero.botAttackTimer = HERO_CLASSES[heroId]?.attackCooldown ?? 0.85;
          } else {
            hero.botAttackTimer = 0.25;
          }
        }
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
    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (hero) {
        hero.clearProjectiles(this.scene);
        if (hero.mesh) this.scene.remove(hero.mesh);
      }
      if (bar) bar.destroy();
    });
  }
}
