import { HERO_CLASSES } from './heroes.js';

export class RightCombatHUD {
  constructor(options = {}) {
    this.attackButton = options.attackButton;
    this.onSwitchHero = options.onSwitchHero ?? null;
    this.onSkill = options.onSkill ?? null;

    this.skillCooldowns = [0, 0, 0, 0];
    this.skillMaxCooldowns = [3.0, 4.0, 5.0, 8.0];
    this.skillButtons = [];
    this.heroButtons = {};
    this.order = ['warrior', 'archer', 'mage'];

    this._createDom();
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

    // Кнопку атаки ставим в правый нижний угол контейнера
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

    // 4 кнопки скиллов/ульты полукругом вокруг кнопки атаки (центр атаки: right 63, bottom 63)
    const skillConfigs = [
      { label: 'S1', angleDeg: 185, radius: 92, size: 46 },
      { label: 'S2', angleDeg: 155, radius: 96, size: 46 },
      { label: 'S3', angleDeg: 125, radius: 96, size: 46 },
      { label: 'ULT', angleDeg: 95, radius: 92, size: 52 }
    ];

    const centerX = 260 - 63; // от левого края контейнера (260px)
    const centerY = 220 - 63; // от верхнего края контейнера (220px)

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
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)'
      });

      const handleSkillPress = (e) => {
        if (e.type === 'pointerdown' || e.type === 'touchstart') {
          e.preventDefault();
          e.stopPropagation();
        }

        // Визуальный отклик нажатия, чтобы сразу видеть, что клик дошёл до кнопки
        btn.style.transform = 'scale(0.88)';
        setTimeout(() => {
          if (btn) btn.style.transform = 'scale(1)';
        }, 90);

        if (this.skillCooldowns[idx] > 0) {
          return;
        }

        if (this.onSkill) {
          const usedCd = this.onSkill(idx, slotName);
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

    // 3 кнопки переключения героев отряда рядом (левее блока атаки)
    const squadRow = document.createElement('div');
    Object.assign(squadRow.style, {
      position: 'fixed',
      right: '175px',
      bottom: '22px',
      display: 'flex',
      flexDirection: 'column',
      gap: '6px',
      pointerEvents: 'auto',
      zIndex: '1100'
    });

    this.order.forEach((heroId) => {
      const cfg = HERO_CLASSES[heroId];
      if (!cfg) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      Object.assign(btn.style, {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '6px',
        width: '92px',
        padding: '5px 8px',
        borderRadius: '10px',
        border: '1.5px solid rgba(148, 163, 184, 0.5)',
        background: 'rgba(15, 23, 42, 0.86)',
        color: '#f8fafc',
        fontSize: '11px',
        fontWeight: '700',
        cursor: 'pointer',
        touchAction: 'none'
      });
      btn.innerHTML = `<span>${cfg.icon} ${cfg.name}</span><span class="hp-txt">${cfg.maxHp}</span>`;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.onSwitchHero) this.onSwitchHero(heroId);
      });

      this.heroButtons[heroId] = btn;
      squadRow.appendChild(btn);
    });

    this.squadRow = squadRow;
    document.body.appendChild(this.container);
    document.body.appendChild(this.squadRow);
  }



  update(dt, squad, activeHeroId) {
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

    if (!squad?.members) return;

    this.order.forEach((heroId) => {
      const btn = this.heroButtons[heroId];
      const hero = squad.members[heroId];
      if (!btn || !hero) return;

      const isActive = heroId === activeHeroId;
      const isDead = hero.isDowned || hero.hp <= 0;
      const hpEl = btn.querySelector('.hp-txt');
      if (hpEl) {
        hpEl.textContent = isDead ? '💀' : `${Math.ceil(hero.hp)}`;
        hpEl.style.color = isDead ? '#f87171' : '#86efac';
      }

      btn.disabled = isDead;
      btn.style.opacity = isDead ? '0.4' : '1';
      btn.style.borderColor = isActive ? '#facc15' : 'rgba(148, 163, 184, 0.5)';
      btn.style.transform = isActive ? 'translateX(-4px) scale(1.04)' : 'none';
    });
  }

  show() {
    this.container.style.display = 'block';
    this.squadRow.style.display = 'flex';
  }

  hide() {
    this.container.style.display = 'none';
    this.squadRow.style.display = 'none';
  }
}
