class PerformanceMonitor {
  constructor() {
    this.frameCount = 0;
    this.lastFpsUpdate = 0;
    this.currentFps = 0;
    this.fpsHistory = [];
    this.maxHistory = 60;

    this.frameTimes = [];
    this.lastFrameTime = performance.now();

    this.particleCounts = [];
    this.enemyCounts = [];
    this.impactCounts = [];

    this.throttling = false;
    this.throttleFactor = 1;
    this.frameSkipCounter = 0;

    this.lowFpsFrames = 0;
    this.warnings = [];
  }

  beginFrame() {
    const now = performance.now();
    const delta = now - this.lastFrameTime;
    this.lastFrameTime = now;

    this.frameTimes.push(delta);
    if (this.frameTimes.length > 60) this.frameTimes.shift();

    this.frameCount++;
    if (now - this.lastFpsUpdate >= 1000) {
      this.currentFps = this.frameCount;
      this.frameCount = 0;
      this.lastFpsUpdate = now;
      this.fpsHistory.push(this.currentFps);
      if (this.fpsHistory.length > this.maxHistory) this.fpsHistory.shift();
      this._checkPerformance();
    }

    if (this.throttleFactor > 1) {
      this.frameSkipCounter++;
      if (this.frameSkipCounter < this.throttleFactor) {
        return { skip: true, delta };
      }
      this.frameSkipCounter = 0;
    }

    return { skip: false, delta };
  }

  endFrame(metrics = {}) {
    if (metrics.particleCount !== undefined) {
      this.particleCounts.push(metrics.particleCount);
      if (this.particleCounts.length > 30) this.particleCounts.shift();
    }
    if (metrics.enemyCount !== undefined) {
      this.enemyCounts.push(metrics.enemyCount);
      if (this.enemyCounts.length > 30) this.enemyCounts.shift();
    }
  }

  _checkPerformance() {
    if (this.currentFps < 30) {
      this.lowFpsFrames++;
      if (this.lowFpsFrames >= 2 && !this.throttling) {
        this._engageThrottling();
        this.warnings.push({
          type: 'low_fps',
          fps: this.currentFps,
          throttleFactor: this.throttleFactor,
          timestamp: Date.now()
        });
      }
    } else if (this.currentFps > 50 && this.throttling) {
      this._disengageThrottling();
    } else if (this.currentFps >= 40) {
      this.lowFpsFrames = Math.max(0, this.lowFpsFrames - 1);
    }
  }

  _engageThrottling() {
    this.throttling = true;
    this.throttleFactor = Math.min(3, this.throttleFactor + 1);
    console.warn(`[Performance] FPS降至${this.currentFps}，启动${this.throttleFactor}倍降帧`);
  }

  _disengageThrottling() {
    if (this.throttleFactor > 1) {
      this.throttleFactor--;
      console.log(`[Performance] FPS恢复至${this.currentFps}，降帧系数调整为${this.throttleFactor}`);
    }
    if (this.throttleFactor === 1) {
      this.throttling = false;
      console.log('[Performance] 性能恢复正常');
    }
  }

  getStats() {
    const avgFrameTime = this.frameTimes.length > 0
      ? this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length
      : 0;
    const avgParticles = this.particleCounts.length > 0
      ? this.particleCounts.reduce((a, b) => a + b, 0) / this.particleCounts.length
      : 0;
    const avgEnemies = this.enemyCounts.length > 0
      ? this.enemyCounts.reduce((a, b) => a + b, 0) / this.enemyCounts.length
      : 0;

    return {
      fps: this.currentFps,
      avgFrameTime: Math.round(avgFrameTime * 10) / 10,
      throttling: this.throttling,
      throttleFactor: this.throttleFactor,
      avgParticles: Math.round(avgParticles),
      avgEnemies: Math.round(avgEnemies),
      quality: this._getQualityRating(),
      recentWarnings: this.warnings.slice(-5)
    };
  }

  _getQualityRating() {
    if (this.currentFps >= 55) return { level: 'excellent', label: '极佳', color: '#44cc44' };
    if (this.currentFps >= 45) return { level: 'good', label: '良好', color: '#88cc44' };
    if (this.currentFps >= 30) return { level: 'fair', label: '一般', color: '#ccaa44' };
    if (this.currentFps >= 20) return { level: 'poor', label: '较差', color: '#cc6644' };
    return { level: 'critical', label: '极低', color: '#cc4444' };
  }

  reset() {
    this.frameCount = 0;
    this.lastFpsUpdate = performance.now();
    this.currentFps = 0;
    this.fpsHistory = [];
    this.frameTimes = [];
    this.throttling = false;
    this.throttleFactor = 1;
    this.frameSkipCounter = 0;
    this.lowFpsFrames = 0;
    this.warnings = [];
  }
}

if (typeof window !== 'undefined') {
  window.PerformanceMonitor = PerformanceMonitor;
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = PerformanceMonitor;
}
