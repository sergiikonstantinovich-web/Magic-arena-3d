import { HERO_CLASSES } from './heroes.js';

const ROLE_META = {
  warrior: {
    tag: 'ФРОНТ · СТРОЙ 360°',
    desc: 'Крутит строй и задаёт угол команде'
  },
  archer: {
    tag: 'ФЛАНГ · ±3М ВБОК',
    desc: 'Уходит вбок от стрелки и бьёт с угла'
  },
  mage: {
    tag: 'ЗОНА · КРУГ',
    desc: 'Свободно маневрирует внутри своего круга'
  }
};

export class MainMenu {
  constructor(options = {}) {
    this.selectedId = options.defaultHeroId ?? 'warrior';
    this.onStart = options.onStart ?? null;
    this.onResume = options.onResume ?? null;
    this.canResume = false;

    this.heroCards = new Map();
    this._createDom();
    this._selectHero(this.selectedId);
    this._syncButtons();
  }

  _createDom() {
    this.overlay = document.createElement('div');
    this.overlay.id = 'main-menu';
    Object.assign(this.overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '3000',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '12px 18px 14px',
      background:
        'linear-gradient(180deg, rgba(9, 13, 26, 0.96) 0%, rgba(15, 23, 42, 0.94) 55%, rgba(2, 6, 23, 0.98) 100%)',
      color: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
      userSelect: 'none',
      webkitUserSelect: 'none',
      pointerEvents: 'auto',
      boxSizing: 'border-box'
    });

    // Верхняя строка: название + бейдж режима 3v3
    const topBar = document.createElement('div');
    Object.assign(topBar.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '12px',
      width: '100%',
      maxWidth: '760px',
      margin: '0 auto'
    });

    const titleWrap = document.createElement('div');
    Object.assign(titleWrap.style, {
      display: 'flex',
      alignItems: 'baseline',
      gap: '10px'
    });

    const title = document.createElement('h1');
    title.textContent = 'MAGIC ARENA 3D';
    Object.assign(title.style, {
      margin: '0',
      fontSize: '19px',
      fontWeight: '900',
      letterSpacing: '1.5px',
      color: '#f8fafc',
      textTransform: 'uppercase'
    });

    const modeBadge = document.createElement('span');
    modeBadge.textContent = '3V3 SQUAD';
    Object.assign(modeBadge.style, {
      fontSize: '10px',
      fontWeight: '800',
      letterSpacing: '1px',
      padding: '2px 7px',
      borderRadius: '4px',
      color: '#facc15',
      background: 'rgba(250, 204, 21, 0.14)',
      border: '1px solid rgba(250, 204, 21, 0.4)'
    });

    titleWrap.appendChild(title);
    titleWrap.appendChild(modeBadge);

    const statusHint = document.createElement('div');
    statusHint.textContent = 'ВЫБОР РОЛИ НА МАТЧ';
    Object.assign(statusHint.style, {
      fontSize: '10px',
      fontWeight: '700',
      letterSpacing: '0.8px',
      color: '#94a3b8'
    });

    topBar.appendChild(titleWrap);
    topBar.appendChild(statusHint);

    // Центральный ряд: 3 карточки ролей в MOBA-стиле
    this.cardsRow = document.createElement('div');
    Object.assign(this.cardsRow.style, {
      display: 'grid',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gap: '10px',
      width: '100%',
      maxWidth: '760px',
      margin: '0 auto'
    });

    const orderedIds = ['warrior', 'archer', 'mage'].filter((id) => Boolean(HERO_CLASSES[id]));
    const extraIds = Object.keys(HERO_CLASSES).filter((id) => !orderedIds.includes(id));
    const listIds = [...orderedIds, ...extraIds];

    listIds.forEach((heroId) => {
      const hero = HERO_CLASSES[heroId];
      const meta = ROLE_META[heroId] ?? {
        tag: 'РОЛЬ 3V3',
        desc: 'Командный боец'
      };
      const accent = hero.color || '#facc15';

      const card = document.createElement('button');
      card.type = 'button';
      Object.assign(card.style, {
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '6px',
        padding: '10px 12px',
        borderRadius: '8px',
        border: '1.5px solid rgba(148, 163, 184, 0.25)',
        borderTop: `3px solid ${accent}`,
        background: 'rgba(15, 23, 42, 0.9)',
        color: '#f8fafc',
        textAlign: 'left',
        cursor: 'pointer',
        transition: 'border-color 0.12s ease, background 0.12s ease, transform 0.12s ease'
      });

      const head = document.createElement('div');
      Object.assign(head.style, {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '6px'
      });

      const nameBlock = document.createElement('div');
      Object.assign(nameBlock.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        fontSize: '14px',
        fontWeight: '800',
        color: accent
      });
      nameBlock.innerHTML = `<span>${hero.icon || '⚔️'}</span><span>${hero.name}</span>`;

      const hpEl = document.createElement('span');
      hpEl.textContent = `${hero.maxHp} HP`;
      Object.assign(hpEl.style, {
        fontSize: '10px',
        fontWeight: '800',
        color: '#e2e8f0',
        padding: '2px 6px',
        borderRadius: '4px',
        background: 'rgba(30, 41, 59, 0.95)'
      });

      head.appendChild(nameBlock);
      head.appendChild(hpEl);

      const tagEl = document.createElement('div');
      tagEl.textContent = meta.tag;
      Object.assign(tagEl.style, {
        fontSize: '9.5px',
        fontWeight: '800',
        letterSpacing: '0.6px',
        color: '#cbd5e1'
      });

      const descEl = document.createElement('div');
      descEl.textContent = meta.desc;
      Object.assign(descEl.style, {
        fontSize: '10.5px',
        lineHeight: '1.25',
        color: '#94a3b8'
      });

      card.appendChild(head);
      card.appendChild(tagEl);
      card.appendChild(descEl);

      card.addEventListener('click', (e) => {
        e.stopPropagation();
        this._selectHero(hero.id);
      });

      this.heroCards.set(hero.id, card);
      this.cardsRow.appendChild(card);
    });

    // Нижняя панель: выбранная роль слева + крупные кнопки В БОЙ / ВЕРНУТЬСЯ В ИГРУ справа
    const bottomBar = document.createElement('div');
    Object.assign(bottomBar.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '12px',
      width: '100%',
      maxWidth: '760px',
      margin: '0 auto'
    });

    this.selectedSummary = document.createElement('div');
    Object.assign(this.selectedSummary.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      fontSize: '12px',
      fontWeight: '700',
      color: '#cbd5e1'
    });

    const btnGroup = document.createElement('div');
    Object.assign(btnGroup.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '10px'
    });

    this.resumeBtn = document.createElement('button');
    this.resumeBtn.type = 'button';
    this.resumeBtn.textContent = 'ПРОДОЛЖИТЬ';
    Object.assign(this.resumeBtn.style, {
      padding: '10px 18px',
      fontSize: '12px',
      fontWeight: '800',
      letterSpacing: '0.6px',
      borderRadius: '6px',
      border: '1px solid rgba(34, 197, 94, 0.6)',
      background: 'rgba(22, 163, 74, 0.22)',
      color: '#86efac',
      cursor: 'pointer',
      display: 'none'
    });
    this.resumeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hide();
      if (this.onResume) {
        this.onResume();
      }
    });

    this.startBtn = document.createElement('button');
    this.startBtn.type = 'button';
    this.startBtn.textContent = 'В БОЙ';
    Object.assign(this.startBtn.style, {
      padding: '11px 28px',
      fontSize: '14px',
      fontWeight: '900',
      letterSpacing: '1px',
      borderRadius: '6px',
      border: 'none',
      background: 'linear-gradient(135deg, #facc15 0%, #f97316 100%)',
      color: '#090d1a',
      boxShadow: '0 4px 16px rgba(249, 115, 22, 0.35)',
      cursor: 'pointer'
    });

    const handleStart = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.hide();
      if (this.onStart) {
        this.onStart(this.selectedId);
      }
    };

    this.startBtn.addEventListener('click', handleStart);

    btnGroup.appendChild(this.resumeBtn);
    btnGroup.appendChild(this.startBtn);

    bottomBar.appendChild(this.selectedSummary);
    bottomBar.appendChild(btnGroup);

    this.overlay.appendChild(topBar);
    this.overlay.appendChild(this.cardsRow);
    this.overlay.appendChild(bottomBar);
    document.body.appendChild(this.overlay);
  }

  _selectHero(id) {
    this.selectedId = HERO_CLASSES[id] ? id : 'warrior';
    const selectedHero = HERO_CLASSES[this.selectedId];
    const selectedAccent = selectedHero?.color || '#facc15';

    this.heroCards.forEach((card, heroId) => {
      const item = HERO_CLASSES[heroId];
      const active = heroId === this.selectedId;
      const accent = item?.color || '#facc15';

      card.style.borderColor = active ? accent : 'rgba(148, 163, 184, 0.25)';
      card.style.borderTop = `3px solid ${accent}`;
      card.style.background = active
        ? 'linear-gradient(180deg, rgba(30, 41, 59, 0.98) 0%, rgba(15, 23, 42, 0.98) 100%)'
        : 'rgba(15, 23, 42, 0.88)';
      card.style.transform = active ? 'translateY(-2px)' : 'translateY(0)';
      card.style.boxShadow = active ? `0 6px 16px ${accent}24` : 'none';
    });

    if (this.selectedSummary && selectedHero) {
      this.selectedSummary.innerHTML =
        `<span style="color:#94a3b8;">РОЛЬ:</span>` +
        `<span style="color:${selectedAccent};font-weight:800;">${selectedHero.icon || ''} ${selectedHero.name}</span>`;
    }
  }

  _syncButtons() {
    this.resumeBtn.style.display = this.canResume ? 'inline-block' : 'none';
  }

  setCanResume(value) {
    this.canResume = Boolean(value);
    this._syncButtons();
  }

  show(canResume = this.canResume) {
    this.canResume = Boolean(canResume);
    this._syncButtons();
    this.overlay.style.display = 'flex';
  }

  hide() {
    this.overlay.style.display = 'none';
  }
}
