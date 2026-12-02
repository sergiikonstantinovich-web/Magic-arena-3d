export class DynamicJoystick {
  constructor(options = {}) {
    this.maxRadius = options.maxRadius ?? 56;
    this.deadzone = options.deadzone ?? 0.12;
    this.leftZoneRatio = options.leftZoneRatio ?? 0.5; // Левые 50% ширины экрана
    this.edgePadding = options.edgePadding ?? 16;      // Отступ от края экрана сверх радиуса
    this.onMove = options.onMove ?? null;
    this.enabled = true;

    this.activeTouchId = null;
    this.originX = 0;
    this.originY = 0;

    this.state = {
      active: false,
      x: 0,
      y: 0,
      worldX: 0,
      worldZ: 0,
      angle: 0,
      force: 0
    };

    this._createDom();
    this._bindEvents();
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    if (!this.enabled) {
      this._reset();
    }
  }

  _createDom() {
    this.root = document.createElement('div');
    this.root.id = 'dynamic-joystick-layer';
    Object.assign(this.root.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '999',
      userSelect: 'none',
      webkitUserSelect: 'none',
      touchAction: 'none'
    });

    const baseSize = this.maxRadius * 2;
    this.base = document.createElement('div');
    Object.assign(this.base.style, {
      position: 'fixed',
      width: `${baseSize}px`,
      height: `${baseSize}px`,
      marginLeft: `${-this.maxRadius}px`,
      marginTop: `${-this.maxRadius}px`,
      borderRadius: '50%',
      background: 'rgba(255, 255, 255, 0.08)',
      border: '2px solid rgba(120, 210, 255, 0.45)',
      boxShadow: '0 0 18px rgba(80, 180, 255, 0.2)',
      display: 'none',
      pointerEvents: 'none',
      transform: 'translate3d(0, 0, 0)'
    });

    const knobSize = Math.round(this.maxRadius * 0.85);
    this.knobRadius = knobSize / 2;
    this.knob = document.createElement('div');
    Object.assign(this.knob.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: `${knobSize}px`,
      height: `${knobSize}px`,
      marginLeft: `${-this.knobRadius}px`,
      marginTop: `${-this.knobRadius}px`,
      borderRadius: '50%',
      background: 'radial-gradient(circle at 35% 35%, rgba(190, 240, 255, 0.9), rgba(60, 150, 255, 0.7))',
      border: '2px solid rgba(255, 255, 255, 0.7)',
      boxShadow: '0 4px 14px rgba(0, 0, 0, 0.4)',
      transform: 'translate3d(0, 0, 0)'
    });

    this.base.appendChild(this.knob);
    this.root.appendChild(this.base);
    document.body.appendChild(this.root);
  }

  _clampOrigin(x, y) {
    const pad = this.maxRadius + this.edgePadding;
    const maxLeftZoneX = window.innerWidth * this.leftZoneRatio - pad;
    const minX = pad;
    const maxX = Math.max(minX, maxLeftZoneX);

    const minY = pad;
    const maxY = Math.max(minY, window.innerHeight - pad);

    return {
      x: Math.min(Math.max(x, minX), maxX),
      y: Math.min(Math.max(y, minY), maxY)
    };
  }

  _bindEvents() {
    window.addEventListener('touchstart', this._handleTouchStart, { passive: false });
    window.addEventListener('touchmove', this._handleTouchMove, { passive: false });
    window.addEventListener('touchend', this._handleTouchEnd, { passive: false });
    window.addEventListener('touchcancel', this._handleTouchEnd, { passive: false });
  }

  _isInLeftZone(clientX) {
    return clientX <= window.innerWidth * this.leftZoneRatio;
  }

  _handleTouchStart = (e) => {
    if (!this.enabled || this.activeTouchId !== null) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (this._isInLeftZone(touch.clientX)) {
        e.preventDefault();
        this.activeTouchId = touch.identifier;

        const clamped = this._clampOrigin(touch.clientX, touch.clientY);
        this.originX = clamped.x;
        this.originY = clamped.y;

        this.base.style.left = `${this.originX}px`;
        this.base.style.top = `${this.originY}px`;
        this.base.style.display = 'block';
        this.knob.style.transform = 'translate3d(0px, 0px, 0)';

        this._updateState(0, 0);
        break;
      }
    }
  };

  _handleTouchMove = (e) => {
    if (this.activeTouchId === null) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.activeTouchId) {
        e.preventDefault();
        const dx = touch.clientX - this.originX;
        const dy = touch.clientY - this.originY;
        const dist = Math.hypot(dx, dy);
        const clampedDist = Math.min(dist, this.maxRadius);
        const angle = Math.atan2(dy, dx);

        const knobX = Math.cos(angle) * clampedDist;
        const knobY = Math.sin(angle) * clampedDist;
        this.knob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;

        let force = dist / this.maxRadius;
        if (force > 1) force = 1;

        if (force < this.deadzone) {
          this._updateState(0, 0, angle, 0);
        } else {
          const scaledForce = (force - this.deadzone) / (1 - this.deadzone);
          const nx = Math.cos(angle) * scaledForce;
          const ny = Math.sin(angle) * scaledForce;
          this._updateState(nx, ny, angle, scaledForce);
        }
        break;
      }
    }
  };

  _handleTouchEnd = (e) => {
    if (this.activeTouchId === null) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.activeTouchId) {
        e.preventDefault();
        this._reset();
        break;
      }
    }
  };

  _updateState(x, y, angle = 0, force = 0) {
    this.state.active = true;
    this.state.x = x;
    this.state.y = y;
    this.state.worldX = x;
    this.state.worldZ = y;
    this.state.angle = angle;
    this.state.force = force;

    if (this.onMove) {
      this.onMove(this.state);
    }
  }

  _reset() {
    this.activeTouchId = null;
    this.base.style.display = 'none';
    this.knob.style.transform = 'translate3d(0px, 0px, 0)';

    this.state.active = false;
    this.state.x = 0;
    this.state.y = 0;
    this.state.worldX = 0;
    this.state.worldZ = 0;
    this.state.force = 0;

    if (this.onMove) {
      this.onMove(this.state);
    }
  }

  destroy() {
    window.removeEventListener('touchstart', this._handleTouchStart);
    window.removeEventListener('touchmove', this._handleTouchMove);
    window.removeEventListener('touchend', this._handleTouchEnd);
    window.removeEventListener('touchcancel', this._handleTouchEnd);
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
