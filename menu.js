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

const RANK_LADDER = [
  { id: 'slave',    name: 'Раб',       color: '#94a3b8', icon: '⛓️', pts: '0' },
  { id: 'fighter',  name: 'Боец',     color: '#38bdf8', icon: '🥊', pts: '200' },
  { id: 'gladiator',name: 'Гладиатор', color: '#4ade80', icon: '🗡️', pts: '500' },
  { id: 'champion', name: 'Чемпион',  color: '#c084fc', icon: '🏆', pts: '900' },
  { id: 'king',     name: 'Король',    color: '#fb923c', icon: '👑', pts: '1400' },
  { id: 'emperor',  name: 'Император', color: '#facc15', icon: '🔱', pts: '2000' }
];

export class MainMenu {
  constructor(options = {}) {
    this.selectedId = options.defaultHeroId ?? 'warrior';
    this.currentRankId = options.defaultRankId ?? 'slave';
    this.onStart = options.onStart ?? null;
    this.onResume = options.onResume ?? null;
    this.backgroundUrl = options.backgroundUrl ?? '';
    this.canResume = false;

    this.heroCards = new Map();
    this._createDom();
    this.setBackground(this.backgroundUrl);
    this._selectHero(this.selectedId);
    this._showMainView();
    this._syncButtons();
  }

  setBackground(url = '') {
    this.backgroundUrl = url || '';
    const darkGrad =
      'linear-gradient(180deg, rgba(9, 13, 26, 0.92) 0%, rgba(15, 23, 42, 0.88) 55%, rgba(2, 6, 23, 0.96) 100%)';

    if (this.backgroundUrl) {
      this.overlay.style.backgroundImage = `${darkGrad}, url("${this.backgroundUrl}")`;
      this.overlay.style.backgroundSize = 'cover';
      this.overlay.style.backgroundPosition = 'center';
      this.overlay.style.backgroundRepeat = 'no-repeat';
    } else {
      this.overlay.style.background = darkGrad;
    }
  }

  _getCardBackground(hero, active) {
    const accent = hero?.color || '#facc15';
    const baseGrad = active
      ? `linear-gradient(180deg, rgba(15, 23, 42, 0.45) 0%, rgba(15, 23, 42, 0.92) 72%, ${accent}26 100%)`
      : 'linear-gradient(180deg, rgba(15, 23, 42, 0.58) 0%, rgba(15, 23, 42, 0.94) 75%, rgba(2, 6, 23, 0.98) 100%)';

    const artUrl = hero?.portrait || hero?.image || '';
    if (artUrl) {
      return `${baseGrad}, url("${artUrl}")`;
    }

    return active
      ? 'linear-gradient(180deg, rgba(30, 41, 59, 0.98) 0%, rgba(15, 23, 42, 0.98) 100%)'
      : 'rgba(15, 23, 42, 0.9)';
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

    this._buildMainView();
    this._buildRanksView();

    this.overlay.appendChild(this.mainView);
    this.overlay.appendChild(this.ranksView);
    document.body.appendChild(this.overlay);
  }

  _buildMainView() {
    this.mainView = document.createElement('div');
    Object.assign(this.mainView.style, {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: '100%',
      height: '100%',
      boxSizing: 'border-box'
    });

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

    this.ranksBtn = document.createElement('button');
    this.ranksBtn.type = 'button';
    this.ranksBtn.textContent = '🏅 РАНГИ';
    Object.assign(this.ranksBtn.style, {
      padding: '6px 12px',
      fontSize: '11px',
      fontWeight: '800',
      letterSpacing: '0.6px',
      borderRadius: '6px',
      border: '1px solid rgba(250, 204, 21, 0.45)',
      background: 'rgba(15, 23, 42, 0.92)',
      color: '#fde047',
      cursor: 'pointer'
    });
    this.ranksBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._showRanksView();
    });

    topBar.appendChild(titleWrap);
    topBar.appendChild(this.ranksBtn);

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
      const hasArt = Boolean(hero?.portrait || hero?.image);

      const card = document.createElement('button');
      card.type = 'button';
      Object.assign(card.style, {
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        minHeight: hasArt ? '124px' : 'auto',
        gap: '6px',
        padding: '10px 12px',
        borderRadius: '8px',
        border: '1.5px solid rgba(148, 163, 184, 0.25)',
        borderTop: `3px solid ${accent}`,
        background: 'rgba(15, 23, 42, 0.9)',
        backgroundSize: hasArt ? 'cover, cover' : 'auto',
        backgroundPosition: hasArt ? 'center, center top' : 'initial',
        backgroundRepeat: hasArt ? 'no-repeat, no-repeat' : 'initial',
        color: '#f8fafc',
        textAlign: 'left',
        cursor: 'pointer',
        overflow: 'hidden',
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
        color: accent,
        textShadow: '0 1px 4px rgba(0, 0, 0, 0.85)'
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
        background: 'rgba(15, 23, 42, 0.85)'
      });

      head.appendChild(nameBlock);
      head.appendChild(hpEl);

      const bottomInfo = document.createElement('div');
      Object.assign(bottomInfo.style, {
        display: 'flex',
        flexDirection: 'column',
        gap: '3px'
      });

      const tagEl = document.createElement('div');
      tagEl.textContent = meta.tag;
      Object.assign(tagEl.style, {
        fontSize: '9.5px',
        fontWeight: '800',
        letterSpacing: '0.6px',
        color: '#e2e8f0',
        textShadow: '0 1px 4px rgba(0, 0, 0, 0.85)'
      });

      const descEl = document.createElement('div');
      descEl.textContent = meta.desc;
      Object.assign(descEl.style, {
        fontSize: '10.5px',
        lineHeight: '1.25',
        color: '#cbd5e1',
        textShadow: '0 1px 4px rgba(0, 0, 0, 0.85)'
      });

      bottomInfo.appendChild(tagEl);
      bottomInfo.appendChild(descEl);

      card.appendChild(head);
      card.appendChild(bottomInfo);

      card.addEventListener('click', (e) => {
        e.stopPropagation();
        this._selectHero(hero.id);
      });

      this.heroCards.set(hero.id, card);
      this.cardsRow.appendChild(card);
    });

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

    this.mainView.appendChild(topBar);
    this.mainView.appendChild(this.cardsRow);
    this.mainView.appendChild(bottomBar);
  }

  _buildRanksView() {
    this.ranksView = document.createElement('div');
    Object.assign(this.ranksView.style, {
      display: 'none',
      flexDirection: 'column',
      justifyContent: 'space-between',
      gap: '10px',
      width: '100%',
      maxWidth: '760px',
      height: '100%',
      margin: '0 auto',
      boxSizing: 'border-box'
    });

    const topBar = document.createElement('div');
    Object.assign(topBar.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '12px'
    });

    const leftGroup = document.createElement('div');
    Object.assign(leftGroup.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '10px'
    });

    const backArrowBtn = document.createElement('button');
    backArrowBtn.type = 'button';
    backArrowBtn.textContent = '←';
    backArrowBtn.title = 'Назад в главное меню';
    Object.assign(backArrowBtn.style, {
      width: '34px',
      height: '34px',
      borderRadius: '6px',
      border: '1px solid rgba(148, 163, 184, 0.4)',
      background: 'rgba(15, 23, 42, 0.92)',
      color: '#f8fafc',
      fontSize: '18px',
      fontWeight: '800',
      lineHeight: '1',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer'
    });
    backArrowBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._showMainView();
    });

    const ranksTitle = document.createElement('h2');
    ranksTitle.textContent = 'РЕЙТИНГОВЫЕ ЗВАНИЯ';
    Object.assign(ranksTitle.style, {
      margin: '0',
      fontSize: '17px',
      fontWeight: '900',
      letterSpacing: '1.2px',
      color: '#facc15',
      textTransform: 'uppercase'
    });

    leftGroup.appendChild(backArrowBtn);
    leftGroup.appendChild(ranksTitle);

    const subtitle = document.createElement('div');
    subtitle.textContent = 'ЛЕСТНИЦА 3V3';
    Object.assign(subtitle.style, {
      fontSize: '10px',
      fontWeight: '800',
      letterSpacing: '0.8px',
      color: '#94a3b8'
    });

    topBar.appendChild(leftGroup);
    topBar.appendChild(subtitle);

    const grid = document.createElement('div');
    Object.assign(grid.style, {
      display: 'grid',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gap: '8px',
      width: '100%'
    });

    RANK_LADDER.forEach((rank, idx) => {
      const isCurrent = rank.id === this.currentRankId;
      const item = document.createElement('div');
      Object.assign(item.style, {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '4px',
        padding: '9px 11px',
        borderRadius: '8px',
        border: isCurrent
          ? `1.5px solid ${rank.color}`
          : '1px solid rgba(148, 163, 184, 0.22)',
        borderLeft: `3px solid ${rank.color}`,
        background: isCurrent
          ? 'rgba(30, 41, 59, 0.96)'
          : 'rgba(15, 23, 42, 0.88)'
      });

      const rowTop = document.createElement('div');
      Object.assign(rowTop.style, {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '6px'
      });

      const titleSpan = document.createElement('span');
      Object.assign(titleSpan.style, {
        fontSize: '13px',
        fontWeight: '800',
        color: rank.color
      });
      titleSpan.textContent = `${idx + 1}. ${rank.icon} ${rank.name}`;

      const ptsSpan = document.createElement('span');
      Object.assign(ptsSpan.style, {
        fontSize: '10px',
        fontWeight: '700',
        color: '#cbd5e1',
        background: 'rgba(2, 6, 23, 0.75)',
        padding: '2px 6px',
        borderRadius: '4px'
      });
      ptsSpan.textContent = `${rank.pts} PTS`;

      rowTop.appendChild(titleSpan);
      rowTop.appendChild(ptsSpan);

      item.appendChild(rowTop);
      grid.appendChild(item);
    });

    const footerHint = document.createElement('div');
    footerHint.textContent = 'Раб → Боец → Гладиатор → Чемпион → Король → Император';
    Object.assign(footerHint.style, {
      fontSize: '11px',
      fontWeight: '700',
      color: '#94a3b8',
      textAlign: 'center'
    });

    this.ranksView.appendChild(topBar);
    this.ranksView.appendChild(grid);
    this.ranksView.appendChild(footerHint);
  }

  _showMainView() {
    this.mainView.style.display = 'flex';
    this.ranksView.style.display = 'none';
  }

  _showRanksView() {
    this.mainView.style.display = 'none';
    this.ranksView.style.display = 'flex';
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
      card.style.background = this._getCardBackground(item, active);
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
    this._showMainView();
    this._syncButtons();
    this.overlay.style.display = 'flex';
  }

  hide() {
    this._showMainView();
    this.overlay.style.display = 'none';
  }
}
