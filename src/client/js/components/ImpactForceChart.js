class ImpactForceChart {
  constructor(canvasId, options = {}) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.width = options.width || this.canvas.width || 260;
    this.height = options.height || this.canvas.height || 120;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    this.dataPoints = [];
    this.maxPoints = options.maxPoints || 60;
    this.maxForce = options.maxForce || 200;
    this.minForce = 0;
    this.autoRange = options.autoRange !== false;

    this.colors = {
      background: 'rgba(26, 10, 0, 0.6)',
      grid: 'rgba(107, 58, 27, 0.3)',
      line: '#ffd700',
      lineGlow: 'rgba(255, 215, 0, 0.3)',
      fill: 'rgba(255, 215, 0, 0.15)',
      killMarker: '#ff4444',
      text: '#d4a574',
      axis: '#6b3a1b'
    };

    this.showMarkers = options.showMarkers !== false;
    this.animFrame = 0;
  }

  addPoint(force, isKill = false, terrain = '') {
    this.dataPoints.push({
      force,
      isKill,
      terrain,
      time: Date.now(),
      animOffset: 0
    });

    if (this.dataPoints.length > this.maxPoints) {
      this.dataPoints.shift();
    }

    if (this.autoRange && this.dataPoints.length > 0) {
      const maxForceInData = Math.max(...this.dataPoints.map(d => d.force));
      this.maxForce = Math.max(this.maxForce, maxForceInData * 1.2);
    }

    this.render();
  }

  setData(data) {
    this.dataPoints = data.slice(-this.maxPoints);
    if (this.autoRange && this.dataPoints.length > 0) {
      const maxForceInData = Math.max(...this.dataPoints.map(d => d.force));
      this.maxForce = Math.max(100, maxForceInData * 1.2);
    }
    this.render();
  }

  clear() {
    this.dataPoints = [];
    this.maxForce = 100;
    this.render();
  }

  render() {
    if (!this.ctx) return;

    const { ctx, width, height } = this;
    const padding = { top: 15, right: 10, bottom: 20, left: 35 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    ctx.fillStyle = this.colors.background;
    ctx.fillRect(0, 0, width, height);

    this._drawGrid(ctx, padding, chartWidth, chartHeight);
    this._drawAxis(ctx, padding, chartWidth, chartHeight);

    if (this.dataPoints.length > 1) {
      this._drawLine(ctx, padding, chartWidth, chartHeight);
    }

    if (this.showMarkers && this.dataPoints.length > 0) {
      this._drawMarkers(ctx, padding, chartWidth, chartHeight);
    }

    this._drawLabels(ctx, padding, chartWidth, chartHeight);
  }

  _drawGrid(ctx, padding, chartWidth, chartHeight) {
    ctx.strokeStyle = this.colors.grid;
    ctx.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (chartHeight / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + chartWidth, y);
      ctx.stroke();
    }

    for (let i = 0; i <= 5; i++) {
      const x = padding.left + (chartWidth / 5) * i;
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + chartHeight);
      ctx.stroke();
    }
  }

  _drawAxis(ctx, padding, chartWidth, chartHeight) {
    ctx.strokeStyle = this.colors.axis;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top);
    ctx.lineTo(padding.left, padding.top + chartHeight);
    ctx.lineTo(padding.left + chartWidth, padding.top + chartHeight);
    ctx.stroke();
  }

  _drawLine(ctx, padding, chartWidth, chartHeight) {
    const points = this.dataPoints;
    const xStep = chartWidth / (this.maxPoints - 1);
    const forceRange = this.maxForce - this.minForce;

    const getY = (force) => {
      const normalized = (force - this.minForce) / forceRange;
      return padding.top + chartHeight * (1 - normalized);
    };

    const getX = (index) => {
      const offset = Math.max(0, this.maxPoints - points.length);
      return padding.left + (index + offset) * xStep;
    };

    ctx.fillStyle = this.colors.fill;
    ctx.beginPath();
    ctx.moveTo(getX(0), padding.top + chartHeight);
    points.forEach((p, i) => {
      const x = getX(i);
      const y = getY(Math.min(p.force, this.maxForce));
      if (i === 0) ctx.lineTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(getX(points.length - 1), padding.top + chartHeight);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = this.colors.lineGlow;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = getX(i);
      const y = getY(Math.min(p.force, this.maxForce));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = this.colors.line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = getX(i);
      const y = getY(Math.min(p.force, this.maxForce));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  _drawMarkers(ctx, padding, chartWidth, chartHeight) {
    const points = this.dataPoints;
    const xStep = chartWidth / (this.maxPoints - 1);
    const forceRange = this.maxForce - this.minForce;

    const getY = (force) => {
      const normalized = (force - this.minForce) / forceRange;
      return padding.top + chartHeight * (1 - normalized);
    };

    const getX = (index) => {
      const offset = Math.max(0, this.maxPoints - points.length);
      return padding.left + (index + offset) * xStep;
    };

    points.forEach((p, i) => {
      if (p.isKill) {
        const x = getX(i);
        const y = getY(Math.min(p.force, this.maxForce));
        ctx.fillStyle = this.colors.killMarker;
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x + 5, y + 3);
        ctx.lineTo(x - 5, y + 3);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  _drawLabels(ctx, padding, chartWidth, chartHeight) {
    const width = this.width;
    const height = this.height;
    ctx.fillStyle = this.colors.text;
    ctx.font = '10px SimSun, serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const labels = 5;
    for (let i = 0; i <= labels; i++) {
      const value = this.minForce + (this.maxForce - this.minForce) * (i / labels);
      const y = padding.top + chartHeight * (1 - i / labels);
      ctx.fillText(Math.round(value).toString(), padding.left - 5, y);
    }

    ctx.textAlign = 'center';
    ctx.fillText('冲击力', width / 2, height - 5);

    if (this.dataPoints.length > 0) {
      const current = this.dataPoints[this.dataPoints.length - 1];
      ctx.fillStyle = this.colors.line;
      ctx.font = 'bold 12px SimSun, serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(current.force)}`, width - padding.right, padding.top + 10);
    }
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.render();
  }
}

if (typeof window !== 'undefined') {
  window.ImpactForceChart = ImpactForceChart;
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = ImpactForceChart;
}
