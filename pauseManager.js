export class PauseManager {
  constructor(options = {}) {
    this.isPaused = false;
    this.isInMenu = true;
    this.onResume = options.onResume ?? null;
    this.onExitToMenu = options.onExitToMenu ?? null;

    this._createDom();
    this._bindEvents();
  }

  _createDom() {
    // Кнопка паузы во время боя
    this.pauseBtn = document.createElement('button');
    this.pauseBtn.type = 'button';
    this.pauseBtn.textContent = '⏸';
    Object.assign(this.pauseBtn.style, {
      position: 'fixed',
      top: '14px',
      right: '14px',
      width: '44px',
      height: '44px',
      borderRadius: '50%',
      border: '1px solid rgba(255, 255, 255, 0.35)',
      background: 'rgba(15, 23, 42, 0.75)',
      color: '#f8fafc',
      fontSize: '18px',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: '1200',
      cursor: 'pointer',
      userSelect: 'none',
      webkitUserSelect: 'none'
    });

    // Оверлей паузы
    this.overlay = document.createElement('div');
    Object.assign(this.overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '1900',
      display: 'none',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '16px',
      background: 'rgba(2, 6, 23, 0.78)',
      backdropFilter: 'blur(3px)',
      color: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    });

    const title = document.createElement('h2');
    title.textContent = 'ПАУЗА';
    Object.assign(title.style, {
      margin: '0 0 6px 0',
      fontSize: '26px',
      letterSpacing: '2px',
      color: '#facc15'
    });

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.textContent = 'ПРОДОЛЖИТЬ';
    Object.assign(resumeBtn.style, {
      padding: '11px 28px',
      fontSize: '15px',
      fontWeight: '700',
      borderRadius: '999px',
      border: 'none',
      background: 'linear-gradient(135deg, #38bdf8, #2563eb)',
      color: '#fff',
      cursor: 'pointer'
    });

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.textContent = 'В ГЛАВНОЕ МЕНЮ';
    Object.assign(menuBtn.style, {
      padding: '10px 24px',
      fontSize: '14px',
      fontWeight: '600',
      borderRadius: '999px',
      border: '1px solid rgba(148, 163, 184, 0.5)',
      background: 'rgba(15, 23, 42, 0.9)',
      color: '#e2e8f0',
      cursor: 'pointer'
    });

    resumeBtn.addEventListener('click', () => this.resume());
    menuBtn.addEventListener('click', () => this.exitToMenu());

    this.overlay.appendChild(title);
    this.overlay.appendChild(resumeBtn);
    this.overlay.appendChild(menuBtn);

    document.body.appendChild(this.pauseBtn);
    document.body.appendChild(this.overlay);
  }

  _bindEvents() {
    this.pauseBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.pause(true);
    });

    // Пауза при сворачивании вкладки/приложения
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.isInMenu) {
        this.pause(true);
      }
    });

    window.addEventListener('blur', () => {
      if (!this.isInMenu) {
        this.pause(true);
      }
    });
  }

  // Вызывается при старте уровня из главного меню
  enterGame() {
    this.isInMenu = false;
    this.isPaused = false;
    this.overlay.style.display = 'none';
    this.pauseBtn.style.display = 'flex';
  }

  // Вызывается при открытии главного меню (симуляция на паузе)
  enterMenu() {
    this.isInMenu = true;
    this.isPaused = true;
    this.overlay.style.display = 'none';
    this.pauseBtn.style.display = 'none';
  }

  pause(showOverlay = true) {
    if (this.isInMenu) return;
    this.isPaused = true;
    if (showOverlay) {
      this.overlay.style.display = 'flex';
    }
  }

  resume() {
    if (this.isInMenu) return;
    this.isPaused = false;
    this.overlay.style.display = 'none';
    if (this.onResume) {
      this.onResume();
    }
  }

  exitToMenu() {
    this.overlay.style.display = 'none';
    this.pauseBtn.style.display = 'none';
    this.isInMenu = true;
    this.isPaused = true;
    if (this.onExitToMenu) {
      this.onExitToMenu();
    }
  }

  // Активна ли именно игровая симуляция (не меню и не пауза)
  get isGameplayActive() {
    return !this.isInMenu && !this.isPaused;
  }
}
