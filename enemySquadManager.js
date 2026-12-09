import * as THREE from 'three';
import { ARENA_SIZE } from './scene.js';
import { HERO_CLASSES } from './heroes.js';
import { Player } from './player.js';
import { HealthBar } from './healthBar.js';

const TRIANGLE_OFFSETS = {
  warrior: { x: 0.0, z: 1.75 },
  archer:  { x: -2.05, z: -1.25 },
  mage:    { x: 2.05, z: -1.25 }
};

const FORMATION_RADIUS = 3.25;
const ARCHER_MAX_SIDE_OFFSET = 3.0;
const MAGE_CIRCLE_RADIUS = 1.65;
const DEV_RESPAWN_SECONDS = 5.0;
const ENEMY_HP_BAR_COLOR = '#ef4444';
const BASIC_ATTACK_DIVISOR = 5; // Делим базовый урон на 5

// Единая дальность автоатаки для союзников и врагов
export const AUTO_ATTACK_RANGE = {
  warrior: 2.4, // Практически впритык
  archer: 7.5,
  mage: 7.5
};

export class EnemySquadManager {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.order = ['warrior', 'archer', 'mage'];
    this.onEnemyHeroDowned = options.onEnemyHeroDowned ?? null;
    this.onEnemySquadDefeated = options.onEnemySquadDefeated ?? null;

    this.members = {};
    this.hpBars = {};
    this.enemyProjectiles = [];
    this.hitRings = [];

    this.spawnBasePos = { x: 4.5, z: -2.0 };
    this.squadCenter = { x: 4.5, z: -2.0 };
    this.enemyYaw = Math.PI;
    this.warriorCorpsePos = null;

    this.respawnTimer = 0;
    this.isRespawning = false;
    this._isVisible = false;
    this.rigElapsed = 0;

    this.archerSideOffset = 0;
    this.archerSideDir = 1;
    this.archerStrafeTimer = 1.1;

    this.mageFreeOffset = { x: 0, z: 0 };
    this.mageAngle = 0;

    this._initMembers();
    this.resetEnemySquad(this.spawnBasePos);
  }

  _initMembers() {
    this.order.forEach((heroId, idx) => {
      const baseCfg = HERO_CLASSES[heroId] ?? HERO_CLASSES.warrior;
      const enemyCfg = {
        ...baseCfg,
        id: `enemy_${heroId}`,
        name: `Враг ${baseCfg.name}`,
        maxHp: Math.round((baseCfg.maxHp ?? 100) * 0.85),
        speed: (baseCfg.speed ?? 4.2) * 0.72
      };

      const hero = new Player(this.scene, enemyCfg);
      hero.isEnemy = true;
      hero.roleId = heroId;
      hero.isDowned = false;
      hero.botAttackTimer = 0.7 + idx * 0.35;
      hero.botSkillTimer = 2.2 + idx * 1.1;
      hero.botSkillSlotIndex = 0;

      const bar = new HealthBar({
        offsetY: 2.2,
        width: 54,
        height: 6,
        color: ENEMY_HP_BAR_COLOR
      });
      if (bar?.container) {
        bar.container.style.display = 'none';
        bar.container.style.zIndex = '15';
      }

      this.members[heroId] = hero;
      this.hpBars[heroId] = bar;
    });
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
    return this.enemyYaw;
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
      return { x: base.x + this.archerSideOffset, z: base.z };
    }
    if (heroId === 'mage') {
      return { x: base.x + this.mageFreeOffset.x, z: base.z + this.mageFreeOffset.z };
    }
    return { x: base.x, z: base.z };
  }

  _clampCenter(cx, cz) {
    const limitX = ARENA_SIZE.width / 2 - FORMATION_RADIUS - 0.5;
    const limitZ = ARENA_SIZE.depth / 2 - FORMATION_RADIUS - 0.5;
    return {
      x: THREE.MathUtils.clamp(cx, -limitX, limitX),
      z: THREE.MathUtils.clamp(cz, -limitZ, limitZ)
    };
  }

  _lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, t);
  }

  _findClosestAllyToPos(pos, allyTargets, maxRadius = 1.1) {
    if (!pos || !Array.isArray(allyTargets) || allyTargets.length === 0) return null;
    let best = null;
    let bestDist = maxRadius;
    for (let i = 0; i < allyTargets.length; i++) {
      const ally = allyTargets[i];
      if (!ally || ally.isDowned || ally.hp <= 0 || !ally.mesh) continue;
      const d = Math.hypot(ally.mesh.position.x - pos.x, ally.mesh.position.z - pos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = ally;
      }
    }
    return best;
  }

  _clearEnemyProjectiles() {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      if (p?.mesh) {
        this.scene?.remove(p.mesh);
        p.mesh.geometry?.dispose();
        p.mesh.material?.dispose();
      }
    }
    this.enemyProjectiles.length = 0;

    for (let i = this.hitRings.length - 1; i >= 0; i--) {
      const r = this.hitRings[i];
      if (r?.mesh) {
        this.scene?.remove(r.mesh);
        r.mesh.geometry?.dispose();
        r.mesh.material?.dispose();
      }
    }
    this.hitRings.length = 0;
  }

  _spawnHitRing(pos, color = '#fb7185', radius = 0.9) {
    if (!this.scene || !pos) return;
    const geo = new THREE.RingGeometry(0.25, radius, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 0.09, pos.z);
    this.scene.add(mesh);
    this.hitRings.push({ mesh, life: 0.22, maxLife: 0.22 });
  }

  _spawnEnemyProjectile(heroId, fromPos, targetHero, damage) {
    if (!this.scene || !fromPos || !targetHero?.mesh) return;

    const isArrow = heroId === 'archer';
    const geo = isArrow
      ? new THREE.ConeGeometry(0.18, 1.05, 8)
      : new THREE.SphereGeometry(0.38, 14, 14);

    if (isArrow) {
      geo.rotateX(Math.PI / 2);
    }

    const mat = new THREE.MeshBasicMaterial({
      color: isArrow ? '#fde047' : '#e879f9'
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(fromPos.x, 1.15, fromPos.z);

    const dx = targetHero.mesh.position.x - fromPos.x;
    const dz = targetHero.mesh.position.z - fromPos.z;
    const len = Math.hypot(dx, dz) || 1;

    mesh.rotation.y = Math.atan2(dx / len, dz / len);
    this.scene.add(mesh);

    this.enemyProjectiles.push({
      heroId,
      mesh,
      targetHero,
      dirX: dx / len,
      dirZ: dz / len,
      speed: isArrow ? 17 : 12,
      life: 2.2,
      damage
    });
  }

  _updateEnemyProjectiles(dt, allyTargets, onDamageAlly) {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      p.life -= dt;

      let target = p.targetHero;
      if (!target || target.isDowned || target.hp <= 0 || !target.mesh) {
        target = this._findClosestAllyToPos(p.mesh.position, allyTargets, 999);
        p.targetHero = target || null;
      }

      if (target?.mesh) {
        const tx = target.mesh.position.x - p.mesh.position.x;
        const tz = target.mesh.position.z - p.mesh.position.z;
        const dist = Math.hypot(tx, tz);

        if (dist <= 0.85) {
          this._spawnHitRing(
            target.mesh.position,
            p.heroId === 'archer' ? '#fde047' : '#e879f9',
            0.85
          );
          onDamageAlly?.(p.damage, target);
          this.scene?.remove(p.mesh);
          p.mesh.geometry?.dispose();
          p.mesh.material?.dispose();
          this.enemyProjectiles.splice(i, 1);
          continue;
        }

        if (dist > 0.001) {
          p.dirX = tx / dist;
          p.dirZ = tz / dist;
          p.mesh.rotation.y = Math.atan2(p.dirX, p.dirZ);
        }
      }

      const hitByProximity = this._findClosestAllyToPos(p.mesh.position, allyTargets, 0.75);
      if (hitByProximity?.mesh) {
        this._spawnHitRing(
          hitByProximity.mesh.position,
          p.heroId === 'archer' ? '#fde047' : '#e879f9',
          0.85
        );
        onDamageAlly?.(p.damage, hitByProximity);
        this.scene?.remove(p.mesh);
        p.mesh.geometry?.dispose();
        p.mesh.material?.dispose();
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      p.mesh.position.x += p.dirX * p.speed * dt;
      p.mesh.position.z += p.dirZ * p.speed * dt;

      if (p.life <= 0) {
        this.scene?.remove(p.mesh);
        p.mesh.geometry?.dispose();
        p.mesh.material?.dispose();
        this.enemyProjectiles.splice(i, 1);
      }
    }

    for (let i = this.hitRings.length - 1; i >= 0; i--) {
      const r = this.hitRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene?.remove(r.mesh);
        r.mesh.geometry?.dispose();
        r.mesh.material?.dispose();
        this.hitRings.splice(i, 1);
      } else {
        const ratio = r.life / r.maxLife;
        r.mesh.material.opacity = ratio * 0.85;
        r.mesh.scale.setScalar(1 + (1 - ratio) * 0.35);
      }
    }
  }

  getAliveMembers() {
    if (this.isRespawning) return [];
    return this.order
      .map((id) => this.members[id])
      .filter((m) => m && !m.isDowned && m.hp > 0 && m.mesh?.visible);
  }

  resetEnemySquad(basePos = null) {
    this._clearEnemyProjectiles();

    if (basePos) {
      this.spawnBasePos = { x: basePos.x, z: basePos.z };
    }

    const clamped = this._clampCenter(this.spawnBasePos.x, this.spawnBasePos.z);
    this.squadCenter.x = clamped.x;
    this.squadCenter.z = clamped.z;
    this.enemyYaw = Math.PI;
    this.warriorCorpsePos = null;
    this.respawnTimer = 0;
    this.isRespawning = false;

    this.archerSideOffset = 0;
    this.archerSideDir = 1;
    this.archerStrafeTimer = 1.0;
    this.mageAngle = 0;
    this.mageFreeOffset = { x: 0, z: 0 };

    const yaw = this._getArrowYaw();

    this.order.forEach((heroId, idx) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!hero) return;

      hero.clearProjectiles?.(this.scene);
      hero.hp = hero.maxHp;
      hero.isDowned = false;
      hero.botAttackTimer = 0.65 + idx * 0.3;
      hero.botSkillTimer = 2.0 + idx * 1.0;
      hero.botSkillSlotIndex = 0;

      const rotOff = this._rotateOffset(this._getHeroLocalOffset(heroId), yaw);
      hero.mesh.position.set(this.squadCenter.x + rotOff.x, 0, this.squadCenter.z + rotOff.z);
      hero.mesh.rotation.y = yaw;
      hero.mesh.visible = this._isVisible;

      if (bar?.container) {
        bar.container.style.display = this._isVisible ? 'block' : 'none';
        bar.setRatio(hero.hp, hero.maxHp);
      }
    });
  }

  setVisible(visible) {
    this._isVisible = Boolean(visible);

    if (!this._isVisible) {
      this._clearEnemyProjectiles();
    }

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      const canShow = this._isVisible && !this.isRespawning && hero && !hero.isDowned;
      if (hero?.mesh) hero.mesh.visible = canShow;
      if (bar?.container) {
        bar.container.style.display = canShow ? 'block' : 'none';
      }
    });
  }

  _handleEnemyDowned(heroId) {
    const hero = this.members[heroId];
    if (!hero || hero.isDowned) return;

    if (heroId === 'warrior' && hero.mesh) {
      this.warriorCorpsePos = {
        x: hero.mesh.position.x,
        z: hero.mesh.position.z
      };
      this.enemyYaw = this._getArrowYaw();
    }

    hero.hp = 0;
    hero.isDowned = true;
    hero.mesh.visible = false;
    hero.clearProjectiles?.(this.scene);

    if (this.hpBars[heroId]?.container) {
      this.hpBars[heroId].container.style.display = 'none';
    }

    if (this.onEnemyHeroDowned) {
      this.onEnemyHeroDowned(heroId);
    }

    const aliveCount = this.order.filter((id) => {
      const m = this.members[id];
      return m && !m.isDowned && m.hp > 0;
    }).length;

    if (aliveCount === 0) {
      this.isRespawning = true;
      this.respawnTimer = DEV_RESPAWN_SECONDS;
      if (this.onEnemySquadDefeated) {
        this.onEnemySquadDefeated();
      }
    }
  }

  damageEnemyHero(heroId, amount) {
    if (this.isRespawning) return false;
    const hero = this.members[heroId];
    if (!hero || hero.isDowned || hero.hp <= 0) return false;

    hero.hp = Math.max(0, hero.hp - amount);
    if (hero.hp <= 0) {
      this._handleEnemyDowned(heroId);
      return true;
    }
    return false;
  }

  applyAreaDamage(center, radius, damage) {
    if (!center || this.isRespawning) return;
    for (let i = 0; i < this.order.length; i++) {
      const heroId = this.order[i];
      const hero = this.members[heroId];
      if (!hero || hero.isDowned || hero.hp <= 0 || !hero.mesh) continue;

      const dx = hero.mesh.position.x - center.x;
      const dz = hero.mesh.position.z - center.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= radius + 0.55) {
        if (dist > 0.001) {
          const push = this._clampCenter(
            hero.mesh.position.x + (dx / dist) * 0.45,
            hero.mesh.position.z + (dz / dist) * 0.45
          );
          hero.mesh.position.x = push.x;
          hero.mesh.position.z = push.z;
        }
        this.damageEnemyHero(heroId, damage);
      }
    }
  }

  applySingleTargetDamage(targetPos, damage) {
    if (!targetPos || this.isRespawning) return;

    let bestId = null;
    let bestDist = 1.45;

    for (let i = 0; i < this.order.length; i++) {
      const heroId = this.order[i];
      const hero = this.members[heroId];
      if (!hero || hero.isDowned || hero.hp <= 0 || !hero.mesh) continue;

      const dx = hero.mesh.position.x - targetPos.x;
      const dz = hero.mesh.position.z - targetPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= bestDist) {
        bestDist = dist;
        bestId = heroId;
      }
    }

    if (bestId) {
      const hero = this.members[bestId];
      const dx = hero.mesh.position.x - targetPos.x;
      const dz = hero.mesh.position.z - targetPos.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.001) {
        hero.mesh.position.x += (dx / len) * 0.35;
        hero.mesh.position.z += (dz / len) * 0.35;
      }
      this.damageEnemyHero(bestId, damage);
    }
  }

  _castEnemySkill(hero, heroId, target, allyTargets, onDamageAlly) {
    if (!hero || !target?.mesh) return;

    const dx = target.mesh.position.x - hero.mesh.position.x;
    const dz = target.mesh.position.z - hero.mesh.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > AUTO_ATTACK_RANGE[heroId] + 2.0) return;

    const slots = ['S1', 'S2', 'S3', 'ULT'];
    const slotName = slots[hero.botSkillSlotIndex % slots.length];
    hero.botSkillSlotIndex = (hero.botSkillSlotIndex + 1) % slots.length;

    const aimPayload = {
      aimX: dist > 0.001 ? dx / dist : 0,
      aimZ: dist > 0.001 ? dz / dist : 1,
      hasAim: true,
      chargeRatio: slotName === 'ULT' ? 0.75 : 0
    };

    const used = hero.useSkill?.(
      slotName,
      this.scene,
      allyTargets,
      (center, _radius, skillDmg) => {
        const dmg = typeof skillDmg === 'number' && skillDmg > 0 ? Math.round(skillDmg * 0.65) : 14;
        const hitAlly = this._findClosestAllyToPos(center, allyTargets, 5.5) ?? target;
        onDamageAlly?.(dmg, hitAlly);
      },
      this,
      aimPayload
    );

    if (!used?.used) {
      const fallbackDmg = slotName === 'ULT' ? 18 : 12;
      onDamageAlly?.(fallbackDmg, target);
      hero.mesh?.userData?.rig?.triggerAction?.();
    }
  }

  update(dt, allySquad, onDamageAlly) {
    this.rigElapsed += dt;

    if (this.isRespawning) {
      this._clearEnemyProjectiles();
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.resetEnemySquad(this.spawnBasePos);
        this.setVisible(this._isVisible);
      }
      return;
    }

    const allyTargets = allySquad?.getAliveMembers?.() ?? [];
    this._updateEnemyProjectiles(dt, allyTargets, onDamageAlly);

    const primaryTarget = allyTargets[0] ?? allySquad?.getLeader?.() ?? null;
    const allyCenter = allySquad?.squadCenter ?? primaryTarget?.mesh?.position ?? null;
    const warriorAlive = !this._isWarriorDowned();

    let squadMoving = false;

    // Отряд свободно движется к цели и может проходить сквозь отряд союзников
    if (warriorAlive && primaryTarget?.mesh) {
      const refX = allyCenter ? allyCenter.x : primaryTarget.mesh.position.x;
      const refZ = allyCenter ? allyCenter.z : primaryTarget.mesh.position.z;
      const toAllyX = refX - this.squadCenter.x;
      const toAllyZ = refZ - this.squadCenter.z;
      const distToAlly = Math.hypot(toAllyX, toAllyZ);

      if (distToAlly > 0.01) {
        const desiredYaw = Math.atan2(toAllyX, toAllyZ);
        this.enemyYaw = this._lerpAngle(this.enemyYaw, desiredYaw, dt * 3.2);
      }

      const desiredCombatDist = 3.2;
      if (distToAlly > desiredCombatDist) {
        squadMoving = true;
        const speed = (this.members.warrior?.speed ?? 3.1) * 0.72;
        const nx = toAllyX / distToAlly;
        const nz = toAllyZ / distToAlly;
        const nextCenter = this._clampCenter(
          this.squadCenter.x + nx * speed * dt,
          this.squadCenter.z + nz * speed * dt
        );
        this.squadCenter.x = nextCenter.x;
        this.squadCenter.z = nextCenter.z;
      }
    }

    this.archerStrafeTimer -= dt;
    if (this.archerStrafeTimer <= 0) {
      this.archerStrafeTimer = 1.1 + Math.random() * 0.9;
      this.archerSideDir *= -1;
    }
    this.archerSideOffset = THREE.MathUtils.clamp(
      this.archerSideOffset + this.archerSideDir * 1.4 * dt,
      -ARCHER_MAX_SIDE_OFFSET,
      ARCHER_MAX_SIDE_OFFSET
    );

    this.mageAngle += dt * 1.35;
    this.mageFreeOffset.x = Math.cos(this.mageAngle) * (MAGE_CIRCLE_RADIUS * 0.75);
    this.mageFreeOffset.z = Math.sin(this.mageAngle) * (MAGE_CIRCLE_RADIUS * 0.75);

    const arrowYaw = this._getArrowYaw();

    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (!hero || hero.isDowned || hero.hp <= 0) {
        if (bar?.container) bar.container.style.display = 'none';
        return;
      }

      const rotOff = this._rotateOffset(this._getHeroLocalOffset(heroId), arrowYaw);
      const hx = this.squadCenter.x + rotOff.x;
      const hz = this.squadCenter.z + rotOff.z;

      hero.mesh.position.set(hx, 0, hz);

      // Применение скиллов по откату
      hero.botSkillTimer -= dt;
      if (hero.botSkillTimer <= 0 && allyTargets.length > 0) {
        const closestForSkill = hero._findNearestMob?.(allyTargets, AUTO_ATTACK_RANGE[heroId] + 2.0) ?? allyTargets[0];
        this._castEnemySkill(hero, heroId, closestForSkill, allyTargets, onDamageAlly);
        hero.botSkillTimer = heroId === 'warrior' ? 3.2 : 3.8;
      }

      // Автоатака с единой дальностью: воин впритык (2.4), лучник и маг (7.5)
      let attackYaw = arrowYaw;
      hero.botAttackTimer -= dt;
      if (hero.botAttackTimer <= 0 && allyTargets.length > 0) {
        const attackRange = AUTO_ATTACK_RANGE[heroId] ?? 7.5;
        const nearestAlly = hero._findNearestMob?.(allyTargets, attackRange) ?? null;

        if (nearestAlly?.mesh) {
          const dx = nearestAlly.mesh.position.x - hero.mesh.position.x;
          const dz = nearestAlly.mesh.position.z - hero.mesh.position.z;
          if (Math.hypot(dx, dz) > 0.001) {
            attackYaw = Math.atan2(dx, dz);
          }

          const rawDmg = hero.attackDamage ?? (heroId === 'warrior' ? 12 : heroId === 'archer' ? 10 : 11);
          const dividedDmg = Math.max(1, Math.round(rawDmg / BASIC_ATTACK_DIVISOR));

          if (heroId === 'archer' || heroId === 'mage') {
            this._spawnEnemyProjectile(heroId, hero.mesh.position, nearestAlly, dividedDmg);
          } else {
            this._spawnHitRing(nearestAlly.mesh.position, '#fb7185', 0.9);
            onDamageAlly?.(dividedDmg, nearestAlly);
          }

          hero.mesh?.userData?.rig?.triggerAction?.();
          hero.botAttackTimer = hero.attackCooldown ?? HERO_CLASSES[heroId]?.attackCooldown ?? 0.9;
        } else {
          hero.botAttackTimer = 0.25;
        }
      }

      hero.mesh.rotation.y = this._lerpAngle(hero.mesh.rotation.y, attackYaw, dt * 10);

      const isMovingMember = heroId === 'warrior' ? squadMoving : !warriorAlive;
      if (hero.mesh?.userData?.rig) {
        hero.mesh.userData.rig.update(dt, this.rigElapsed, isMovingMember);
      }

      if (bar?.container) {
        bar.container.style.display = this._isVisible ? 'block' : 'none';
        bar.setRatio(hero.hp, hero.maxHp);
        bar.updatePosition(hero.mesh.position, this.scene.userData?.camera ?? null);
      }
    });
  }

  updateBarsCamera(camera) {
    if (this.isRespawning || !this._isVisible) return;
    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (hero && bar && !hero.isDowned && hero.hp > 0) {
        bar.setRatio(hero.hp, hero.maxHp);
        bar.updatePosition(hero.mesh.position, camera);
      }
    });
  }

  destroy() {
    this._clearEnemyProjectiles();
    this.order.forEach((heroId) => {
      const hero = this.members[heroId];
      const bar = this.hpBars[heroId];
      if (hero) {
        hero.clearAimPreview?.(this.scene);
        hero.clearProjectiles?.(this.scene);
        if (hero.mesh) this.scene.remove(hero.mesh);
      }
      if (bar) bar.destroy();
    });
  }
}
