export class AttackButton {
  constructor(options = {}) {
    this.cooldown = options.cooldown ?? 0.65; // секунд между атаками
    this.onAttack = options.onAttack ?? null;
    this.remainingCooldown = 0;

    this._createDom();
    this._bindEvents();
  }

  _createDom() {
    this.btn = document.createElement('button');
    this.btn.id = 'attack-btn';
    this.btn.type = 'button';
    this.btn.textContent = '⚔️';

    Object.assign(this.btn.style, {
      position: 'fixed',
      right: '28px',
      bottom: '28px',
      width: '78px',
      height: '78px',
      borderRadius: '50%',
      border: '2px solid rgba(250, 204, 21, 0.85)',
      background: 'radial-gradient(circle at 35% 30%, rgba(251, 191, 36, 0.45), rgba(185, 28, 28, 0.65))',
      color: '#fff',
      fontSize: '30px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
      zIndex: '1000',
      userSelect: 'none',
      webkitUserSelect: 'none',
      touchAction: 'none',
      cursor: 'pointer',
      transition: 'transform 0.08s ease, opacity 0.15s ease'
    });

    document.body.appendChild(this.btn);
  }

  _bindEvents() {
    this.btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.tryTrigger();
    });
  }

  tryTrigger() {
    if (this.remainingCooldown > 0) return false;
    this.remainingCooldown = this.cooldown;
    this.btn.style.transform = 'scale(0.9)';
    setTimeout(() => {
      if (this.btn) this.btn.style.transform = 'scale(1)';
    }, 90);

    if (this.onAttack) {
      this.onAttack();
    }
    return true;
  }

  update(dt) {
    if (this.remainingCooldown > 0) {
      this.remainingCooldown = Math.max(0, this.remainingCooldown - dt);
      const ratio = this.remainingCooldown / this.cooldown;
      this.btn.style.opacity = ratio > 0 ? String(0.45 + 0.55 * (1 - ratio)) : '1';
    } else {
      this.btn.style.opacity = '1';
    }
  }

  destroy() {
    if (this.btn && this.btn.parentNode) {
      this.btn.parentNode.removeChild(this.btn);
    }
  }
}
