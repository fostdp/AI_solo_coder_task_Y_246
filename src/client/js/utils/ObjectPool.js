class ObjectPool {
  constructor(createFn, resetFn, initialSize = 50) {
    this.createFn = createFn;
    this.resetFn = resetFn;
    this.pool = [];
    this.active = [];

    for (let i = 0; i < initialSize; i++) {
      this.pool.push(this.createFn());
    }
  }

  acquire(...args) {
    let obj = this.pool.pop();
    if (!obj) {
      obj = this.createFn();
    }
    this.active.push(obj);
    if (this.resetFn) {
      this.resetFn(obj, ...args);
    }
    return obj;
  }

  release(obj) {
    const index = this.active.indexOf(obj);
    if (index > -1) {
      this.active.splice(index, 1);
      this.pool.push(obj);
    }
  }

  releaseAll() {
    while (this.active.length > 0) {
      this.pool.push(this.active.pop());
    }
  }

  clear() {
    this.pool = [];
    this.active = [];
  }

  get totalSize() {
    return this.pool.length + this.active.length;
  }
}

const ParticlePool = new ObjectPool(
  () => ({
    x: 0, y: 0, vx: 0, vy: 0,
    life: 0, maxLife: 60,
    size: 3, color: '#fff', type: 'dust',
    rotation: 0, rotSpeed: 0
  }),
  (p, x, y, type) => {
    p.x = x; p.y = y; p.type = type;
    p.life = 30 + Math.random() * 30;
    p.maxLife = p.life;
    p.vx = (Math.random() - 0.5) * 4;
    p.vy = -Math.random() * 3 - 1;

    switch (type) {
      case 'dust':
        p.life = 20 + Math.random() * 20; p.maxLife = p.life;
        p.vx = (Math.random() - 0.5) * 2; p.vy = -Math.random() * 1.5;
        p.size = 3 + Math.random() * 5; p.color = '#8b7355';
        break;
      case 'blood':
        p.vx = (Math.random() - 0.5) * 6; p.vy = -Math.random() * 5 - 2;
        p.size = 2 + Math.random() * 3; p.color = '#cc2222';
        break;
      case 'spark':
        p.life = 10 + Math.random() * 15; p.maxLife = p.life;
        p.vx = (Math.random() - 0.5) * 8; p.vy = -Math.random() * 6;
        p.size = 1 + Math.random() * 2; p.color = '#ffaa00';
        break;
      case 'debris':
        p.vx = (Math.random() - 0.5) * 5; p.vy = -Math.random() * 4 - 1;
        p.size = 2 + Math.random() * 4; p.color = '#8b6914';
        p.rotation = Math.random() * Math.PI * 2;
        p.rotSpeed = (Math.random() - 0.5) * 0.3;
        break;
    }
  },
  100
);

const FloatingTextPool = new ObjectPool(
  () => ({ x: 0, y: 0, text: '', color: '#fff', size: 14, life: 60, vy: -1.5 }),
  (t, x, y, text, color, size) => {
    t.x = x; t.y = y; t.text = text; t.color = color || '#fff';
    t.size = size || 14; t.life = 60; t.vy = -1.5;
  },
  30
);

if (typeof window !== 'undefined') {
  window.ObjectPool = ObjectPool;
  window.ParticlePool = ParticlePool;
  window.FloatingTextPool = FloatingTextPool;
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ObjectPool, ParticlePool, FloatingTextPool };
}
