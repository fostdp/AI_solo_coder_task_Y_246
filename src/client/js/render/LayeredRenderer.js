class LayeredRenderer {
  constructor(canvas, layerConfig) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layers = [];
    this.dirtyRects = [];
    this.lastFrameData = null;

    layerConfig.forEach(config => {
      const offscreen = document.createElement('canvas');
      offscreen.width = canvas.width;
      offscreen.height = canvas.height;
      this.layers.push({
        id: config.id,
        name: config.name,
        canvas: offscreen,
        ctx: offscreen.getContext('2d'),
        zIndex: config.zIndex,
        dirty: true,
        drawFn: config.draw,
        scrollFactor: config.scrollFactor || 1
      });
    });

    this.layers.sort((a, b) => a.zIndex - b.zIndex);
  }

  markDirty(layerId) {
    const layer = this.layers.find(l => l.id === layerId);
    if (layer) layer.dirty = true;
  }

  markAllDirty() {
    this.layers.forEach(l => l.dirty = true);
  }

  addDirtyRect(x, y, w, h) {
    this.dirtyRects.push({ x, y, w, h });
  }

  clearDirtyRects() {
    this.dirtyRects = [];
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.layers.forEach(l => {
      l.canvas.width = width;
      l.canvas.height = height;
      l.dirty = true;
    });
  }

  render(cameraX, gameState) {
    this.layers.forEach(layer => {
      if (layer.dirty) {
        const lctx = layer.ctx;
        lctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        const scrollOffset = cameraX * (1 - layer.scrollFactor);
        layer.drawFn(lctx, gameState, cameraX, scrollOffset, layer.canvas.width, layer.canvas.height);
        layer.dirty = false;
      }
    });

    const { ctx } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.layers.forEach(layer => {
      const scrollOffset = cameraX * (1 - layer.scrollFactor);
      ctx.drawImage(layer.canvas, -scrollOffset, 0);
    });
  }

  getLayer(id) {
    return this.layers.find(l => l.id === id);
  }
}

if (typeof window !== 'undefined') {
  window.LayeredRenderer = LayeredRenderer;
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = LayeredRenderer;
}
