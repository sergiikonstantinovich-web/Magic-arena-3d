import { HERO_CLASSES } from './heroes.js';

export class RightCombatHUD {
  constructor(options = {}) {
    this.attackButton = options.attackButton;
    this.onSwitchHero = options.onSwitchHero ?? null;
    this.onSkill = options.onSkill ?? null;
    this.onSkillStart = options.onSkillStart ?? null;
    this.onSkillMove = options.onSkillMove ?? null;
    this.onSkillRelease = options.onSkillRelease ?? null;

    this.skillCooldowns = [0, 0, 0, 0];
    this.skillMaxCooldowns = [3.0, 4.0, 5.0, 8.0];
    this.skillButtons = [];
    this.order = ['warrior', 'archer', 'mage'];
    this.currentHeroId = 'warrior';
    this._latestSquad = null;

    this.activeHold = null;

    this._createDom();
    this._createAimJoystickDom();
    this._createHeroChargeBarDom();
    this._bindGlobalHoldEvents();
  }

  _supportsAimHoldForHero(heroId, idx) {
    if (heroId === 'warrior') {
      return idx === 2;
    }
    if (heroId === 'archer') {
      return idx === 2 || idx === 3;
    }
    if (heroId === 'mage') {
      return idx === 1 || idx === 2 || idx === 3;
    }
    return false;
  }

  _shouldShowChargeBar(heroId, idx) {
    return heroId === 'archer' && idx === 3;
  }

  _getNextAliveHeroId(squad) {
    const startIdx = Math.max(0, this.order.indexOf(this.currentHeroId));
    for (let step = 1; step <= this.order.length; step++) {
      const candidateId = this.order[(startIdx + step) % this.order.length];
      const member = squad?.members?.[candidateId];
      if (!member || (!member.isDowned && member.hp > 0)) {
        return candidateId;
      }
    }
    return null;
  }

  _createDom() {
    this.container = document.createElement('div');
    this.container.id = 'right-combat-hud';
    Object.assign(this.container.style, {
      position: 'fixed',
      right: '0',
      bottom: '0',
      width: '260px',
      height: '220px',
      pointerEvents: 'none',
      zIndex: '1100',
      display: 'none',
      userSelect: 'none',
      webkitUserSelect: 'none'
    });

    if (this.attackButton?.btn) {
      Object.assign(this.attackButton.btn.style, {
        position: 'absolute',
        right: '24px',
        bottom: '24px',
        width: '78px',
        height: '78px',
        pointerEvents: 'auto'
      });
      this.container.appendChild(this.attackButton.btn);
    }

    const skillConfigs = [
      { label: 'S1', angleDeg: 185, radius: 92, size: 46 },
      { label: 'S2', angleDeg: 155, radius: 96, size: 46 },
      { label: 'S3', angleDeg: 125, radius: 96, size: 46 },
      { label: 'ULT', angleDeg: 95, radius: 92, size: 52 }
    ];

    const centerX = 260 - 63;
    const centerY = 220 - 63;

    skillConfigs.forEach((cfg, idx) => {
      const rad = (cfg.angleDeg * Math.PI) / 180;
      const x = centerX + Math.cos(rad) * cfg.radius - cfg.size / 2;
      const y = centerY - Math.sin(rad) * cfg.radius - cfg.size / 2;
      const slotName = idx === 3 ? 'ULT' : `S${idx + 1}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = cfg.label;
      Object.assign(btn.style, {
        position: 'absolute',
        left: `${Math.round(x)}px`,
        top: `${Math.round(y)}px`,
        width: `${cfg.size}px`,
        height: `${cfg.size}px`,
        borderRadius: '50%',
        border: idx === 3 ? '2px solid #facc15' : '1.5px solid rgba(148, 163, 184, 0.7)',
        background: idx === 3
          ? 'radial-gradient(circle at 35% 30%, rgba(250, 204, 21, 0.45), rgba(124, 45, 18, 0.85))'
          : 'rgba(15, 23, 42, 0.85)',
        color: '#f8fafc',
        fontSize: idx === 3 ? '11px' : '12px',
        fontWeight: '800',
        pointerEvents: 'auto',
        touchAction: 'none',
        cursor: 'pointer',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
        transition: 'transform 0.08s ease'
      });

      const handleSkillPress = (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (this.skillCooldowns[idx] > 0) return;

        try {
          if (typeof btn.setPointerCapture === 'function' && e.pointerId !== undefined) {
            btn.setPointerCapture(e.pointerId);
          }
        } catch (_) {}

        btn.style.transform = 'scale(0.88)';
        setTimeout(() => {
          if (btn && (!this.activeHold || this.activeHold.idx !== idx)) {
            btn.style.transform = 'scale(1)';
          }
        }, 90);

        const supportsAimHold = this._supportsAimHoldForHero(this.currentHeroId, idx);
        if (supportsAimHold && this.onSkillStart) {
          const rect = btn.getBoundingClientRect();
          const originX = rect.left + rect.width / 2;
          const originY = rect.top + rect.height / 2;
          const showCharge = this._shouldShowChargeBar(this.currentHeroId, idx);

          this.activeHold = {
            idx,
            slotName,
            btn,
            pointerId: e.pointerId,
            originX,
            originY,
            dx: 0,
            dy: 0,
            hasDragged: false,
            chargeTime: 0,
            showCharge
          };

          this._showAimJoystick(originX, originY, showCharge);
          this.onSkillStart(idx, slotName);
          return;
        }

        if (this.onSkill) {
          const usedCd = this.onSkill(idx, slotName, {
            aimX: 0,
            aimZ: 0,
            hasAim: false,
            chargeRatio: 0
          });
          if (typeof usedCd === 'number' && usedCd > 0) {
            this.skillCooldowns[idx] = usedCd;
            this.skillMaxCooldowns[idx] = usedCd;
          }
        }
      };

      btn.addEventListener('pointerdown', handleSkillPress);

      this.skillButtons.push(btn);
      this.container.appendChild(btn);
    });

    // Круглая кнопка переключения героя, сдвинута левее S1 и атаки
    const switchBtn = document.createElement('button');
    switchBtn.type = 'button';
    switchBtn.id = 'switch-hero-btn';
    Object.assign(switchBtn.style, {
      position: 'fixed',
      right: '182px',
      bottom: '24px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '1px',
      width: '50px',
      height: '50px',
      padding: '0',
      borderRadius: '50%',
      border: '2px solid rgba(250, 204, 21, 0.88)',
      background: 'radial-gradient(circle at 35% 30%, rgba(30, 41, 59, 0.96), rgba(15, 23, 42, 0.94))',
      color: '#f8fafc',
      lineHeight: '1.05',
      pointerEvents: 'auto',
      touchAction: 'none',
      cursor: 'pointer',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.45)',
      zIndex: '1100'
    });

    const initCfg = HERO_CLASSES[this.currentHeroId] ?? HERO_CLASSES.warrior;
    switchBtn.innerHTML = `<span class="hero-ico" style="font-size:15px">${initCfg.icon}</span><span class="hero-hp" style="font-size:10px;font-weight:900;color:#86efac">${initCfg.maxHp}</span>`;

    switchBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.cancelHold();

      const nextHeroId = this._getNextAliveHeroId(this._latestSquad);
      if (nextHeroId && nextHeroId !== this.currentHeroId && this.onSwitchHero) {
        this.onSwitchHero(nextHeroId);
      }
    });

    this.switchHeroBtn = switchBtn;
    document.body.appendChild(this.container);
    document.body.appendChild(this.switchHeroBtn);
  }

  _createAimJoystickDom() {
    this.aimPad = document.createElement('div');
    this.aimPad.id = 'skill-aim-joystick';
    Object.assign(this.aimPad.style, {
      position: 'fixed',
      width: '128px',
      height: '128px',
      marginLeft: '-64px',
      marginTop: '-64px',
      borderRadius: '50%',
      border: '2px dashed rgba(250, 204, 21, 0.85)',
      background: 'rgba(15, 23, 42, 0.45)',
      pointerEvents: 'none',
      zIndex: '1200',
      display: 'none',
      transform: 'translate3d(0, 0, 0)'
    });

    this.aimKnob = document.createElement('div');
    Object.assign(this.aimKnob.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: '36px',
      height: '36px',
      marginLeft: '-18px',
      marginTop: '-18px',
      borderRadius: '50%',
      background: 'radial-gradient(circle at 35% 30%, #fde047, #f59e0b)',
      boxShadow: '0 2px 10px rgba(0,0,0,0.5)',
      transform: 'translate3d(0, 0, 0)'
    });

    this.aimPad.appendChild(this.aimKnob);
    document.body.appendChild(this.aimPad);
  }

  _createHeroChargeBarDom() {
    this.heroChargeBarWrap = document.createElement('div');
    this.heroChargeBarWrap.id = 'archer-ult-charge-bar';
    Object.assign(this.heroChargeBarWrap.style, {
      position: 'fixed',
      left: '50%',
      top: '63%',
      width: '124px',
      height: '9px',
      marginLeft: '-62px',
      borderRadius: '999px',
      background: 'rgba(15, 23, 42, 0.88)',
      border: '1.5px solid rgba(250, 204, 21, 0.85)',
      overflow: 'hidden',
      pointerEvents: 'none',
      zIndex: '1200',
      display: 'none',
      boxShadow: '0 2px 10px rgba(0, 0, 0, 0.5)'
    });

    this.heroChargeBarFill = document.createElement('div');
    Object.assign(this.heroChargeBarFill.style, {
      width: '0%',
      height: '100%',
      background: 'linear-gradient(90deg, #4ade80, #facc15, #ef4444)',
      transition: 'width 0.04s linear'
    });

    this.heroChargeBarWrap.appendChild(this.heroChargeBarFill);
    document.body.appendChild(this.heroChargeBarWrap);
  }

  _showAimJoystick(x, y, showChargeBar) {
    if (this.aimPad) {
      this.aimPad.style.left = `${Math.round(x)}px`;
      this.aimPad.style.top = `${Math.round(y)}px`;
      this.aimPad.style.display = 'block';
    }
    if (this.aimKnob) {
      this.aimKnob.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (this.heroChargeBarWrap) {
      this.heroChargeBarWrap.style.display = showChargeBar ? 'block' : 'none';
    }
    if (this.heroChargeBarFill) {
      this.heroChargeBarFill.style.width = '0%';
    }
  }

  _hideAimJoystick() {
    if (this.aimPad) {
      this.aimPad.style.display = 'none';
    }
    if (this.heroChargeBarWrap) {
      this.heroChargeBarWrap.style.display = 'none';
    }
    if (this.heroChargeBarFill) {
      this.heroChargeBarFill.style.width = '0%';
    }
  }

  _bindGlobalHoldEvents() {
    const maxRadius = 46;

    window.addEventListener('pointermove', (e) => {
      if (!this.activeHold) return;
      if (this.activeHold.pointerId !== undefined && e.pointerId !== this.activeHold.pointerId) return;

      const rawDx = e.clientX - this.activeHold.originX;
      const rawDy = e.clientY - this.activeHold.originY;
      const dist = Math.hypot(rawDx, rawDy);

      if (dist > 12) {
        this.activeHold.hasDragged = true;
      }

      const clampedDist = Math.min(dist, maxRadius);
      const angle = Math.atan2(rawDy, rawDx);
      const knobX = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
      const knobY = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;

      this.activeHold.dx = knobX / maxRadius;
      this.activeHold.dy = knobY / maxRadius;

      if (this.aimKnob) {
        this.aimKnob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;
      }

      if (this.onSkillMove) {
        this.onSkillMove(this.activeHold.idx, this.activeHold.slotName, {
          aimX: this.activeHold.dx,
          aimZ: this.activeHold.dy,
          hasAim: this.activeHold.hasDragged,
          chargeRatio: this.activeHold.showCharge ? Math.min(1, this.activeHold.chargeTime / 1.2) : 0
        });
      }
    });

    const finishHold = (e) => {
      if (!this.activeHold) return;
      if (e && this.activeHold.pointerId !== undefined && e.pointerId !== this.activeHold.pointerId) return;

      const hold = this.activeHold;
      this.activeHold = null;
      this._hideAimJoystick();
      if (hold.btn) hold.btn.style.transform = 'scale(1)';

      const payload = {
        aimX: hold.dx,
        aimZ: hold.dy,
        hasAim: hold.hasDragged,
        chargeRatio: hold.showCharge ? Math.min(1, hold.chargeTime / 1.2) : 0
      };

      let usedCd = 0;
      if (this.onSkillRelease) {
        usedCd = this.onSkillRelease(hold.idx, hold.slotName, payload);
      } else if (this.onSkill) {
        usedCd = this.onSkill(hold.idx, hold.slotName, payload);
      }

      if (typeof usedCd === 'number' && usedCd > 0) {
        this.skillCooldowns[hold.idx] = usedCd;
        this.skillMaxCooldowns[hold.idx] = usedCd;
      }
    };

    window.addEventListener('pointerup', finishHold);
    window.addEventListener('pointercancel', finishHold);
  }

  cancelHold() {
    if (!this.activeHold) return;
    const hold = this.activeHold;
    this.activeHold = null;
    this._hideAimJoystick();
    if (hold.btn) hold.btn.style.transform = 'scale(1)';
  }

  update(dt, squad, activeHeroId) {
    if (squad) {
      this._latestSquad = squad;
    }
    if (activeHeroId) {
      this.currentHeroId = activeHeroId;
    }

    if (this.activeHold) {
      this.activeHold.chargeTime += dt;
      const chargeRatio = this.activeHold.showCharge ? Math.min(1, this.activeHold.chargeTime / 1.2) : 0;
      if (this.activeHold.showCharge && this.heroChargeBarFill) {
        this.heroChargeBarFill.style.width = `${Math.round(chargeRatio * 100)}%`;
      }
      if (this.onSkillMove) {
        this.onSkillMove(this.activeHold.idx, this.activeHold.slotName, {
          aimX: this.activeHold.dx,
          aimZ: this.activeHold.dy,
          hasAim: this.activeHold.hasDragged,
          chargeRatio
        });
      }
    }

    for (let i = 0; i < this.skillCooldowns.length; i++) {
      if (this.skillCooldowns[i] > 0) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
      }
      const btn = this.skillButtons[i];
      if (btn) {
        const cd = this.skillCooldowns[i];
        btn.style.opacity = cd > 0 ? '0.45' : '1';
        btn.textContent = cd > 0 ? cd.toFixed(1) : i === 3 ? 'ULT' : `S${i + 1}`;
      }
    }

    if (this.switchHeroBtn) {
      const cfg = HERO_CLASSES[this.currentHeroId] ?? HERO_CLASSES.warrior;
      const hero = squad?.members?.[this.currentHeroId];
      const isDead = hero ? (hero.isDowned || hero.hp <= 0) : false;
      const hpVal = hero ? (isDead ? '💀' : `${Math.ceil(hero.hp)}`) : `${cfg.maxHp}`;
      const hasOtherAlive = Boolean(this._getNextAliveHeroId(squad) && this._getNextAliveHeroId(squad) !== this.currentHeroId);

      this.switchHeroBtn.innerHTML = `<span class="hero-ico" style="font-size:15px">${cfg.icon}</span><span class="hero-hp" style="font-size:10px;font-weight:900;color:${isDead ? '#f87171' : '#86efac'}">${hpVal}</span>`;
      this.switchHeroBtn.style.opacity = hasOtherAlive ? '1' : '0.65';
    }
  }

  show() {
    this.container.style.display = 'block';
    if (this.switchHeroBtn) this.switchHeroBtn.style.display = 'flex';
  }

  hide() {
    this.cancelHold();
    this.container.style.display = 'none';
    if (this.switchHeroBtn) this.switchHeroBtn.style.display = 'none';
  }
}
