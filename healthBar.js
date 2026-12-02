import * as THREE from 'three';

export class HealthBar {
  constructor(options = {}) {
    this.offsetY = options.offsetY ?? 2.1;
    this.width = options.width ?? 54;
    this.height = options.height ?? 7;
    this.color = options.color ?? '#22c55e';
    this.bgColor = options.bgColor ?? 'rgba(15, 23, 42, 0.75)';
    this._projVec = new THREE.Vector3();

    this._createDom();
  }

  _createDom() {
    this.container = document.createElement('div');
    Object.assign(this.container.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: `${this.width}px`,
      height: `${this.height}px`,
      background: this.bgColor,
      border: '1px solid rgba(255, 255, 255, 0.35)',
      borderRadius: '999px',
      overflow: 'hidden',
      pointerEvents: 'none',
      zIndex: '900',
      transform: 'translate3d(-9999px, -9999px, 0)'
    });

    this.fill = document.createElement('div');
    Object.assign(this.fill.style, {
      width: '100%',
      height: '100%',
      background: this.color,
      transition: 'width 0.12s ease-out, background-color 0.15s ease'
    });

    this.container.appendChild(this.fill);
    document.body.appendChild(this.container);
  }

  setRatio(hp, maxHp) {
    const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
    this.fill.style.width = `${(ratio * 100).toFixed(1)}%`;

    if (ratio > 0.5) {
      this.fill.style.backgroundColor = this.color;
    } else if (ratio > 0.25) {
      this.fill.style.backgroundColor = '#eab308';
    } else {
      this.fill.style.backgroundColor = '#ef4444';
    }
  }

  updatePosition(worldPos, camera) {
    this._projVec.set(worldPos.x, worldPos.y + this.offsetY, worldPos.z);
    this._projVec.project(camera);

    // Если цель за камерой
    if (this._projVec.z > 1) {
      this.container.style.display = 'none';
      return;
    }

    this.container.style.display = 'block';
    const x = (this._projVec.x * 0.5 + 0.5) * window.innerWidth - this.width / 2;
    const y = (-this._projVec.y * 0.5 + 0.5) * window.innerHeight - this.height / 2;

    this.container.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }

  destroy() {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
  }
}
