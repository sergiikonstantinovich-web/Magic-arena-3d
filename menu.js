import { HERO_CLASSES } from './heroes.js';

export class MainMenu {
  constructor(options = {}) {
    this.selectedId = options.defaultHeroId ?? 'warrior';
    this.onStart = options.onStart ?? null;
    this.onResume = options.onResume ?? null;
    this.canResume = false;
    this.pickerOpen = false;

    this.heroBtns = new Map();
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
      alignItems: 'center',
      justifyContent: 'center',
      gap: '12px',
      padding: '14px 20px',
      background: 'radial-gradient(circle at top, rgba(30, 41, 59, 0.94), rgba(2, 6, 23, 0.97))',
      color: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      userSelect: 'none',
      webkitUserSelect: 'none',
      pointerEvents: 'auto'
    });

    const title = document.createElement('h1');
    title.textContent = 'MAGIC ARENA 3D';
    Object.assign(title.style, {
      margin: '0',
      fontSize: '22px',
      letterSpacing: '2px',
      color: '#facc15',
      textShadow: '0 2px 12px rgba(250, 204, 21, 0.3)'
    });

    this.pickerRow = document.createElement('div');
    Object.assign(this.pickerRow.style, {
      display: 'none',
      gap: '8px',
      flexWrap: 'wrap',
      justifyContent: 'center',
      maxWidth: '620px'
    });

    Object.values(HERO_CLASSES).forEach((hero) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      Object.assign(btn.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '7px 12px',
        borderRadius: '10px',
        border: '1.5px solid rgba(148, 163, 184, 0.35)',
        background: 'rgba(15, 23, 42, 0.9)',
        color: '#f8fafc',
        fontSize: '12px',
        fontWeight: '600',
        cursor: 'pointer',
        transition: 'all 0.12s ease'
      });
      btn.innerHTML = `<span>${hero.icon}</span><span style="color:${hero.color}">${hero.name}</span><span style="color:#94a3b8;font-size:11px;">(${hero.maxHp} HP)</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._selectHero(hero.id);
        this.pickerOpen = false;
        this._syncButtons();
      });

      this.heroBtns.set(hero.id, btn);
      this.pickerRow.appendChild(btn);
    });

    const actionsRow = document.createElement('div');
    Object.assign(actionsRow.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '10px',
      flexWrap: 'wrap'
    });

    this.resumeBtn = document.createElement('button');
    this.resumeBtn.type = 'button';
    this.resumeBtn.textContent = 'ВЕРНУТЬСЯ В ИГРУ';
    Object.assign(this.resumeBtn.style, {
      padding: '10px 20px',
      fontSize: '13px',
      fontWeight: '700',
      borderRadius: '999px',
      border: 'none',
      background: 'linear-gradient(135deg, #22c55e, #16a34a)',
      color: '#fff',
      boxShadow: '0 4px 16px rgba(34, 197, 94, 0.35)',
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
    this.startBtn.textContent = 'НАЧАТЬ ИГРУ';
    Object.assign(this.startBtn.style, {
      padding: '10px 24px',
      fontSize: '14px',
      fontWeight: '800',
      letterSpacing: '0.5px',
      borderRadius: '999px',
      border: 'none',
      background: 'linear-gradient(135deg, #facc15, #f97316)',
      color: '#0f172a',
      boxShadow: '0 4px 18px rgba(249, 115, 22, 0.4)',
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

    this.heroPickerToggleBtn = document.createElement('button');
    this.heroPickerToggleBtn.type = 'button';
    Object.assign(this.heroPickerToggleBtn.style, {
      padding: '10px 16px',
      fontSize: '13px',
      fontWeight: '700',
      borderRadius: '999px',
      border: '1px solid rgba(148, 163, 184, 0.45)',
      background: 'rgba(15, 23, 42, 0.9)',
      color: '#f8fafc',
      cursor: 'pointer'
    });
    this.heroPickerToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pickerOpen = !this.pickerOpen;
      this._syncButtons();
    });

    actionsRow.appendChild(this.resumeBtn);
    actionsRow.appendChild(this.startBtn);
    actionsRow.appendChild(this.heroPickerToggleBtn);

    this.overlay.appendChild(title);
    this.overlay.appendChild(this.pickerRow);
    this.overlay.appendChild(actionsRow);
    document.body.appendChild(this.overlay);
  }

  _selectHero(id) {
    this.selectedId = id;
    const hero = HERO_CLASSES[id] ?? HERO_CLASSES.warrior;

    this.heroPickerToggleBtn.textContent = `Герой: ${hero.icon} ${hero.name} ▾`;
    this.heroPickerToggleBtn.style.borderColor = hero.color;

    this.heroBtns.forEach((btn, heroId) => {
      const active = heroId === id;
      const item = HERO_CLASSES[heroId];
      btn.style.borderColor = active ? item.color : 'rgba(148, 163, 184, 0.35)';
      btn.style.background = active ? 'rgba(30, 41, 59, 0.98)' : 'rgba(15, 23, 42, 0.9)';
    });
  }

  _syncButtons() {
    this.resumeBtn.style.display = this.canResume ? 'inline-block' : 'none';
    this.pickerRow.style.display = this.pickerOpen ? 'flex' : 'none';
  }

  setCanResume(value) {
    this.canResume = Boolean(value);
    this._syncButtons();
  }

  show(canResume = this.canResume) {
    this.canResume = Boolean(canResume);
    this.pickerOpen = false;
    this._syncButtons();
    this.overlay.style.display = 'flex';
  }

  hide() {
    this.pickerOpen = false;
    this._syncButtons();
    this.overlay.style.display = 'none';
  }
}
