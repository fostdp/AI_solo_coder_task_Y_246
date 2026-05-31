(function() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const $ = id => document.getElementById(id);
  const speedSlider = $('speed-slider');
  const angleSlider = $('angle-slider');
  const dirSlider = $('dir-slider');
  const massSlider = $('mass-slider');
  const bladeSlider = $('blade-slider');
  const wpnSlider = $('wpn-slider');

  let W, H, groundY;
  let impactChart = null;
  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    W = canvas.width = rect.width - 260;
    H = canvas.height = rect.height;
    groundY = H * 0.7;
    if (impactChart) {
      impactChart.resize(240, 120);
    }
  }
  window.addEventListener('resize', resize);

  const physics = new window.AncientWarPhysics();
  const perfMonitor = new window.PerformanceMonitor();
  const animationState = window.ChariotAnimation.createStateMachine();

  setTimeout(() => {
    impactChart = new window.ImpactForceChart('impact-chart', {
      maxPoints: 60,
      autoRange: true
    });
    resize();
  }, 100);

  const gameState = {
    phase: 'menu',
    chariot: null,
    enemies: [],
    projectiles: [],
    wave: 0,
    score: 0,
    kills: 0,
    totalDamageDealt: 0,
    totalDamageReceived: 0,
    cameraX: 0,
    time: 0,
    keys: {},
    charging: false,
    chargeCooldown: 0,
    fireCooldown: 0,
    waveDelay: 0,
    terrain: window.TERRAIN_HARD,
    fireHistory: [],
    chariotParams: {
      id: 1, name: '秦国战车', mass: 500, armor: 50,
      speed_max: 12, weapon_angle: 0, weapon_power: 30,
      wheel_radius: 0.5, blade_length: 1.2
    }
  };

  function createChariot() {
    const p = gameState.chariotParams;
    return {
      x: 200, y: 0, vx: 0, vy: 0,
      width: 90, height: 50,
      mass: p.mass, armor: p.armor, maxArmor: p.armor,
      hp: 100, maxHp: 100,
      speed: 0, targetSpeed: 0,
      speedMax: p.speed_max,
      weaponAngle: 0, weaponPower: p.weapon_power,
      bladeLength: p.blade_length,
      direction: 0,
      wheelAngle: 0,
      invincible: 0,
      suspensionOffset: 0,
      dustTimer: 0,
      wheelSink: 0
    };
  }

  function createEnemy(type, x, y) {
    const types = {
      infantry: { width: 20, height: 32, hp: 30, mass: 80, speed: 0.5, score: 10, color: '#aa3333', armor: 5 },
      shield: { width: 24, height: 34, hp: 60, mass: 100, speed: 0.3, score: 25, color: '#556688', armor: 20 },
      archer: { width: 18, height: 30, hp: 20, mass: 70, speed: 0.7, score: 15, color: '#338833', armor: 3 },
      cavalry: { width: 50, height: 40, hp: 50, mass: 300, speed: 1.2, score: 35, color: '#885533', armor: 10 },
      general: { width: 28, height: 38, hp: 100, mass: 120, speed: 0.4, score: 100, color: '#cc8800', armor: 30 }
    };
    const t = types[type] || types.infantry;
    return {
      x, y, vx: 0, vy: 0,
      width: t.width, height: t.height,
      hp: t.hp, maxHp: t.hp,
      mass: t.mass, speed: t.speed,
      score: t.score, color: t.color,
      armor: t.armor, type,
      alive: true,
      animFrame: 0, animTimer: 0,
      knockbackVx: 0, knockbackVy: 0,
      flashTimer: 0,
      attackCooldown: 0
    };
  }

  function createProjectile(x, y, angle, power) {
    return {
      x, y,
      vx: Math.cos(angle) * power * 0.8,
      vy: Math.sin(angle) * power * 0.8 - 3,
      life: 120,
      power: power,
      trail: []
    };
  }

  function addFloatingText(x, y, text, color, size) {
    const t = window.FloatingTextPool.acquire(x, y, text, color, size);
    gameState.floatingTexts.push(t);
  }

  function addLog(text, cls) {
    const log = $('battle-log');
    const entry = document.createElement('div');
    entry.className = 'log-entry ' + (cls || '');
    entry.textContent = text;
    log.insertBefore(entry, log.firstChild);
    if (log.children.length > 50) log.removeChild(log.lastChild);
  }

  function showToast(text) {
    const toast = $('toast');
    toast.textContent = text;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2000);
  }

  function spawnWave() {
    gameState.wave++;
    const numEnemies = 5 + gameState.wave * 3;
    const types = ['infantry', 'infantry', 'infantry', 'shield', 'archer'];
    if (gameState.wave >= 3) types.push('cavalry');
    if (gameState.wave >= 5) types.push('general');
    for (let i = 0; i < numEnemies; i++) {
      const type = types[Math.floor(Math.random() * types.length)];
      const x = 600 + Math.random() * 800 + gameState.wave * 100;
      const yOff = (Math.random() - 0.5) * 200;
      gameState.enemies.push(createEnemy(type, x + gameState.cameraX, groundY + yOff));
    }
    showToast('第 ' + gameState.wave + ' 波敌军来袭!');
    addLog('第 ' + gameState.wave + ' 波敌军出现', 'log-info');
    updateTacticalRecommendations();
  }

  function checkAllEnemiesDead() {
    return gameState.enemies.every(e => !e.alive);
  }

  function rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function updateChariot(c) {
    const keys = gameState.keys;
    c.mass = parseFloat(massSlider.value);
    c.bladeLength = parseFloat(bladeSlider.value);
    c.weaponPower = parseFloat(wpnSlider.value);
    gameState.chariotParams.mass = c.mass;
    gameState.chariotParams.blade_length = c.bladeLength;
    gameState.chariotParams.weapon_power = c.weaponPower;

    c.targetSpeed = parseFloat(speedSlider.value) / 100 * c.speedMax;
    c.weaponAngle = parseFloat(angleSlider.value) * Math.PI / 180;
    c.direction = parseFloat(dirSlider.value) * Math.PI / 180;

    const currentTerrain = physics.getTerrainAt(c.x);
    gameState.terrain = currentTerrain;
    const tf = physics.calcTerrainForces(c, currentTerrain);

    c.wheelSink += (tf.sinkDepth - c.wheelSink) * 0.1;

    let moveX = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) moveX = -1;
    if (keys['KeyD'] || keys['ArrowRight']) moveX = 1;
    let moveY = 0;
    if (keys['KeyW'] || keys['ArrowUp']) moveY = -1;
    if (keys['KeyS'] || keys['ArrowDown']) moveY = 1;

    const baseAccel = 0.15 * tf.accelFactor * tf.speedPenalty;
    if (moveX !== 0 || moveY !== 0) {
      const angle = Math.atan2(moveY, moveX);
      c.vx += Math.cos(angle + c.direction) * baseAccel * c.speedMax;
      c.vy += Math.sin(angle + c.direction) * baseAccel * c.speedMax * 0.3;
    }

    const targetVx = Math.cos(c.direction) * c.targetSpeed * (moveX !== 0 || moveY !== 0 ? 1 : 0.3) * tf.speedPenalty;
    c.vx += (targetVx - c.vx) * 0.02 * tf.accelFactor;

    c.vx *= tf.rollingResistance;
    c.vy *= 0.95;

    if (gameState.charging) {
      c.vx += Math.cos(c.direction) * 0.5 * tf.speedPenalty * tf.accelFactor;
    }

    const maxSpeed = c.speedMax * tf.speedPenalty;
    const spd = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
    if (spd > maxSpeed * 2) {
      c.vx = (c.vx / spd) * maxSpeed * 2;
      c.vy = (c.vy / spd) * maxSpeed * 2;
    }

    c.x += c.vx;
    c.y += c.vy;
    c.speed = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
    c.wheelAngle += c.vx * 0.1;
    c.suspensionOffset = Math.sin(gameState.time * 0.3) * Math.min(2, Math.abs(c.vx) * 0.3) - c.wheelSink * 0.5;

    if (c.invincible > 0) c.invincible--;
    if (gameState.chargeCooldown > 0) gameState.chargeCooldown--;
    if (gameState.fireCooldown > 0) gameState.fireCooldown--;

    c.dustTimer++;
    if (c.speed > 2 && c.dustTimer % tf.dustInterval === 0) {
      for (let i = 0; i < tf.dustCount; i++) {
        const p = window.ParticlePool.acquire(
          c.x - c.width / 2 + (Math.random() - 0.5) * 20,
          groundY + 10 + c.wheelSink,
          'dust'
        );
        gameState.particles.push(p);
      }
    }
  }

  function updateEnemies(enemies, chariot) {
    for (const e of enemies) {
      if (!e.alive) continue;
      e.animTimer++;
      if (e.animTimer > 15) { e.animFrame = (e.animFrame + 1) % 4; e.animTimer = 0; }
      const dx = chariot.x - e.x;
      const dy = chariot.y - e.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 40) {
        e.vx = (dx / dist) * e.speed;
        e.vy = (dy / dist) * e.speed * 0.3;
      } else {
        e.vx *= 0.9;
        e.vy *= 0.9;
      }
      if (e.knockbackVx !== 0 || e.knockbackVy !== 0) {
        e.vx += e.knockbackVx;
        e.vy += e.knockbackVy;
        e.knockbackVx *= 0.85;
        e.knockbackVy *= 0.85;
        if (Math.abs(e.knockbackVx) < 0.1) e.knockbackVx = 0;
        if (Math.abs(e.knockbackVy) < 0.1) e.knockbackVy = 0;
      }
      e.x += e.vx;
      e.y += e.vy;
      e.y = Math.max(groundY - 120, Math.min(groundY + 80, e.y));
      if (e.flashTimer > 0) e.flashTimer--;
      if (e.attackCooldown > 0) e.attackCooldown--;
      if (dist < 50 && e.attackCooldown <= 0 && e.type !== 'archer') {
        const dmg = 3 + (e.type === 'cavalry' ? 5 : e.type === 'general' ? 8 : 2);
        if (chariot.invincible <= 0) {
          chariot.hp -= dmg;
          chariot.armor -= dmg * 0.2;
          gameState.totalDamageReceived += dmg;
          chariot.invincible = 15;
          addFloatingText(chariot.x, chariot.y - 40, '-' + dmg, '#ff4444', 16);
          ChariotAnimation.setState(animationState, ChariotAnimation.STATES.DAMAGED);
        }
        e.attackCooldown = 60;
      }
      if (e.type === 'archer' && dist < 400 && dist > 80 && e.attackCooldown <= 0) {
        const arrowAngle = Math.atan2(dy, dx);
        gameState.projectiles.push({
          x: e.x, y: e.y - 10,
          vx: Math.cos(arrowAngle) * 5, vy: Math.sin(arrowAngle) * 5,
          life: 80, power: 8, fromEnemy: true, trail: []
        });
        e.attackCooldown = 90;
      }
    }
  }

  function updateProjectiles() {
    const chariot = gameState.chariot;
    for (let i = gameState.projectiles.length - 1; i >= 0; i--) {
      const p = gameState.projectiles[i];
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 8) p.trail.shift();
      p.vy += 0.15 * 0.5;
      p.x += p.vx;
      p.y += p.vy;
      p.life--;
      if (p.fromEnemy) {
        const cx = chariot.x - chariot.width / 2;
        const cy = chariot.y - chariot.height;
        if (rectOverlap(p.x - 3, p.y - 3, 6, 6, cx, cy, chariot.width, chariot.height)) {
          if (chariot.invincible <= 0) {
            chariot.hp -= p.power;
            gameState.totalDamageReceived += p.power;
            chariot.invincible = 10;
            addFloatingText(chariot.x, chariot.y - 40, '-' + Math.round(p.power), '#ff4444', 14);
            ChariotAnimation.setState(animationState, ChariotAnimation.STATES.DAMAGED);
          }
          p.life = 0;
        }
      } else {
        for (const e of gameState.enemies) {
          if (!e.alive) continue;
          const ex = e.x - e.width / 2;
          const ey = e.y - e.height;
          if (rectOverlap(p.x - 3, p.y - 3, 6, 6, ex, ey, e.width, e.height)) {
            const dmg = p.power * 0.8;
            e.hp -= dmg;
            e.flashTimer = 8;
            e.knockbackVx = p.vx * 0.3;
            e.knockbackVy = p.vy * 0.3;
            gameState.totalDamageDealt += dmg;
            addFloatingText(e.x, e.y - e.height - 10, '-' + Math.round(dmg), '#ffaa00', 14);
            for (let k = 0; k < 3; k++) {
              gameState.particles.push(window.ParticlePool.acquire(p.x, p.y, 'blood'));
            }
            p.life = 0;
            for (let fi = gameState.fireHistory.length - 1; fi >= 0; fi--) {
              if (!gameState.fireHistory[fi].hit) {
                gameState.fireHistory[fi].hit = true;
                gameState.fireHistory[fi].damage = Math.round(dmg);
                gameState.fireHistory[fi].enemyType = e.type;
                break;
              }
            }
            break;
          }
        }
      }
      if (p.life <= 0 || p.y > groundY + 50) gameState.projectiles.splice(i, 1);
    }
  }

  function checkCollisions() {
    const c = gameState.chariot;
    const cx = c.x - c.width / 2;
    const cy = c.y - c.height + c.suspensionOffset;
    const bladeExt = c.bladeLength * 20;

    for (const e of gameState.enemies) {
      if (!e.alive) continue;
      const ex = e.x - e.width / 2;
      const ey = e.y - e.height;

      if (rectOverlap(cx - bladeExt, cy, c.width + bladeExt * 2, c.height, ex, ey, e.width, e.height)) {
        const impact = physics.calcImpact(c, e);

        if (impact.totalDamage > 0.5) {
          e.hp -= impact.totalDamage;
          e.flashTimer = 10;
          gameState.totalDamageDealt += impact.totalDamage;
          addFloatingText(e.x, e.y - e.height - 10, '-' + Math.round(impact.totalDamage), '#ffaa00', 16);

          e.knockbackVx = impact.knockbackVx;
          e.knockbackVy = impact.knockbackVy;

          for (let k = 0; k < 5; k++) {
            gameState.particles.push(window.ParticlePool.acquire(e.x, e.y - e.height / 2, 'spark'));
          }
          for (let k = 0; k < 3; k++) {
            gameState.particles.push(window.ParticlePool.acquire(e.x, e.y - e.height / 2, 'blood'));
          }
          for (let k = 0; k < 2; k++) {
            gameState.particles.push(window.ParticlePool.acquire(e.x, e.y, 'debris'));
          }

          const record = physics.recordImpact(impact, e.type, gameState.terrain.name, gameState.time);
          if (e.hp <= 0) record.killed = true;

          if (impactChart) {
            impactChart.addPoint(Math.round(impact.force * 100), record.killed, gameState.terrain.name);
          }

          const impactDisplay = Math.round(impact.force * 100);
          addLog('冲击! 力=' + impactDisplay + ' 能量=' + record.energy + ' 伤害=' + Math.round(impact.totalDamage), 'log-impact');
          $('impact-num').textContent = impactDisplay;
          $('energy-num').textContent = Math.round(physics.totalImpactEnergy);

          if (c.invincible <= 0) {
            c.hp -= impact.selfDamage;
            c.armor -= impact.selfArmorLoss;
            gameState.totalDamageReceived += impact.selfDamage;
            if (impact.selfDamage > 1) {
              addFloatingText(c.x, c.y - 50, '-' + Math.round(impact.selfDamage), '#ff6644', 12);
            }
          }

          c.vx *= impact.speedReduction;
          ChariotAnimation.setState(animationState, ChariotAnimation.STATES.IMPACT);
        }
      }
    }
  }

  function checkEnemyDeaths() {
    for (const e of gameState.enemies) {
      if (e.alive && e.hp <= 0) {
        e.alive = false;
        gameState.kills++;
        gameState.score += e.score;
        addFloatingText(e.x, e.y - e.height - 20, '+' + e.score, '#ffd700', 18);
        addLog('击杀 ' + e.type + '! +' + e.score + '分', 'log-kill');
        for (let k = 0; k < 10; k++) {
          gameState.particles.push(window.ParticlePool.acquire(e.x, e.y - e.height / 2, 'blood'));
        }
        for (let k = 0; k < 5; k++) {
          gameState.particles.push(window.ParticlePool.acquire(e.x, e.y - e.height / 2, 'debris'));
        }
      }
    }
  }

  function updateParticles() {
    for (let i = gameState.particles.length - 1; i >= 0; i--) {
      const p = gameState.particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.08; p.life--;
      if (p.rotSpeed !== undefined) p.rotation += p.rotSpeed;
      if (p.life <= 0) {
        window.ParticlePool.release(p);
        gameState.particles.splice(i, 1);
      }
    }
  }

  function updateFloatingTexts() {
    for (let i = gameState.floatingTexts.length - 1; i >= 0; i--) {
      const t = gameState.floatingTexts[i];
      t.y += t.vy; t.life--;
      if (t.life <= 0) {
        window.FloatingTextPool.release(t);
        gameState.floatingTexts.splice(i, 1);
      }
    }
  }

  function updateTacticalRecommendations() {
    const c = gameState.chariot;
    if (!c || !window.MechanicsAPI) return;

    window.MechanicsAPI.getTacticalRecommendations({
      mass: c.mass,
      terrain: gameState.terrain.name,
      wave: gameState.wave
    }).then(data => {
      const list = $('tactics-list');
      if (data && data.data && data.data.recommendations) {
        const recs = data.data.recommendations.slice(0, 3);
        list.innerHTML = recs.map(r => `
          <div style="margin-bottom: 8px; padding: 6px; background: ${r.suitable ? 'rgba(107, 58, 27, 0.4)' : 'rgba(50, 30, 0, 0.3)'} ; border-radius: 4px; border-left: 3px solid ${r.suitable ? '#ffd700' : '#666'};">
            <div style="color: ${r.suitable ? '#ffd700' : '#a08060'}; font-weight: bold;">
              ${r.name} (${r.matchScore}%匹配)
            </div>
            <div style="color: #888; font-size: 11px; margin-top: 2px;">
              ${r.description}
            </div>
          </div>
        `).join('');
      } else {
        list.innerHTML = '<div style="color: #888;">战术数据加载中...</div>';
      }
    }).catch(err => {
      console.warn('战术推荐加载失败:', err);
    });
  }

  function updateUI() {
    const c = gameState.chariot;
    if (!c) return;

    $('wave-num').textContent = gameState.wave;
    $('score-num').textContent = gameState.score;
    $('kill-num').textContent = gameState.kills;
    $('speed-val').textContent = Math.round(c.targetSpeed * 10) / 10;
    $('angle-val').textContent = angleSlider.value + '°';
    $('dir-val').textContent = dirSlider.value + '°';
    $('hp-val').textContent = Math.max(0, Math.round(c.hp)) + '%';
    $('armor-val').textContent = Math.max(0, Math.round(c.armor / c.maxArmor * 100)) + '%';
    $('cur-speed-val').textContent = Math.round(c.speed * 10) / 10;
    $('mass-val').textContent = c.mass + 'kg';
    $('blade-val').textContent = c.bladeLength + 'm';
    $('wpn-val').textContent = c.weaponPower;
    $('terrain-num').textContent = gameState.terrain.name;
    $('energy-num').textContent = Math.round(physics.totalImpactEnergy);
    $('momentum-num').textContent = Math.round(AncientWarPhysics.calcMomentum(c.mass, c.vx, c.vy));

    const resistance = 1 - (1 - gameState.terrain.friction) * Math.max(1, c.mass / 600);
    $('resistance-num').textContent = resistance.toFixed(3);

    const hpPct = Math.max(0, c.hp / c.maxHp * 100);
    const hpBar = $('hp-bar');
    hpBar.style.width = hpPct + '%';
    hpBar.className = 'hp-bar ' + (hpPct > 60 ? 'healthy' : hpPct > 30 ? 'warning' : 'danger');

    const armorPct = Math.max(0, c.armor / c.maxArmor * 100);
    const armorBar = $('armor-bar');
    armorBar.style.width = armorPct + '%';
    armorBar.className = 'hp-bar ' + (armorPct > 60 ? 'healthy' : armorPct > 30 ? 'warning' : 'danger');

    const stats = perfMonitor.getStats();
    $('fps-num').textContent = stats.fps;
    $('fps-num').style.color = stats.quality.color;
    $('quality-num').textContent = stats.quality.label;
    $('quality-num').style.color = stats.quality.color;
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, groundY);
    grad.addColorStop(0, '#1a0a22'); grad.addColorStop(0.5, '#2a1520'); grad.addColorStop(1, '#3d2010');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, groundY);

    ctx.fillStyle = '#ffd700';
    ctx.beginPath(); ctx.arc(W - 80, 60, 25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,215,0,0.1)';
    ctx.beginPath(); ctx.arc(W - 80, 60, 50, 0, Math.PI * 2); ctx.fill();

    const mountains = [
      { x: 100, h: 80, w: 200 },
      { x: 400, h: 120, w: 300 },
      { x: 750, h: 90, w: 250 },
      { x: 1100, h: 140, w: 280 }
    ];
    ctx.fillStyle = '#1a0a05';
    for (const m of mountains) {
      const mx = ((m.x - gameState.cameraX * 0.1) % (W + 400)) - 100;
      ctx.beginPath();
      ctx.moveTo(mx - m.w / 2, groundY - 20);
      ctx.lineTo(mx, groundY - 20 - m.h);
      ctx.lineTo(mx + m.w / 2, groundY - 20);
      ctx.fill();
    }
  }

  function drawGround() {
    const grad = ctx.createLinearGradient(0, groundY - 10, 0, H);
    grad.addColorStop(0, '#6b4423'); grad.addColorStop(0.1, '#5a3a1a');
    grad.addColorStop(0.5, '#4a2a10'); grad.addColorStop(1, '#2a1505');
    ctx.fillStyle = grad;
    ctx.fillRect(0, groundY - 10, W, H - groundY + 10);

    for (const patch of physics.terrainPatches) {
      if (patch.terrain === window.TERRAIN_SOFT) {
        const sx = patch.startX - gameState.cameraX;
        const ex = patch.endX - gameState.cameraX;
        if (ex > -100 && sx < W + 100) {
          const patchGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 40);
          patchGrad.addColorStop(0, 'rgba(139, 115, 85, 0.6)');
          patchGrad.addColorStop(1, 'rgba(139, 115, 85, 0)');
          ctx.fillStyle = patchGrad;
          ctx.fillRect(Math.max(0, sx), groundY - 5, Math.min(W, ex) - Math.max(0, sx), 50);

          ctx.strokeStyle = 'rgba(100, 80, 50, 0.4)'; ctx.lineWidth = 1;
          for (let px = Math.ceil(Math.max(0, sx) / 20) * 20; px < Math.min(W, ex); px += 20) {
            const worldX = px + gameState.cameraX;
            ctx.beginPath();
            ctx.arc(px, groundY + 10, 3 + Math.sin(worldX * 0.1) * 2, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
    }

    ctx.strokeStyle = '#8b6914'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = groundY + i * 30;
      ctx.globalAlpha = 0.3 - i * 0.05;
      ctx.beginPath();
      for (let x = 0; x < W; x += 40) {
        ctx.moveTo(x, y + Math.sin(x * 0.05 + gameState.time * 0.02) * 2);
        ctx.lineTo(x + 20, y + Math.sin(x * 0.05 + gameState.time * 0.02 + 1) * 2);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawChariot(c) {
    const animFrame = ChariotAnimation.getAnimationFrame(c, animationState);
    const sx = c.x - gameState.cameraX + animFrame.shake.x;
    const sy = c.y + c.suspensionOffset + animFrame.shake.y;

    ctx.save();
    ctx.translate(sx, sy);
    if (c.invincible > 0 && Math.floor(c.invincible / 3) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    if (animFrame.glow) {
      ctx.shadowColor = animFrame.glow.color;
      ctx.shadowBlur = 20 * animFrame.glow.intensity;
    }

    ctx.fillStyle = '#6b4423'; ctx.strokeStyle = '#5a3a0a'; ctx.lineWidth = 2;
    const sink = c.wheelSink;
    ctx.beginPath(); ctx.ellipse(-35, 5 + sink, 14, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(35, 5 + sink, 14, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    if (sink > 1) {
      ctx.fillStyle = 'rgba(100, 80, 50, 0.5)';
      ctx.beginPath(); ctx.ellipse(-35, 15 + sink, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(35, 15 + sink, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = '#8b6914'; ctx.strokeStyle = '#5a3a0a';
    for (const wx of [-35, 35]) {
      ctx.save(); ctx.translate(wx, 5); ctx.rotate(c.wheelAngle);
      for (let a = 0; a < 8; a++) {
        const angle = (a / 8) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle) * 10, Math.sin(angle) * 10);
        ctx.strokeStyle = '#5a3a0a'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#5a3a0a'; ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = '#8b5a2b'; ctx.strokeStyle = '#5a3a0a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-40, -5); ctx.lineTo(-35, -30);
    ctx.lineTo(40, -30); ctx.lineTo(45, -5); ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#6b3a1b'; ctx.fillRect(-30, -28, 60, 3);

    ctx.fillStyle = '#cc2200';
    ctx.beginPath(); ctx.moveTo(-25, -28); ctx.lineTo(-20, -35); ctx.lineTo(-15, -28); ctx.fill();
    ctx.fillStyle = '#aa3333'; ctx.fillRect(-20, -32, 12, 4);

    ctx.save(); ctx.translate(0, -30); ctx.rotate(c.weaponAngle);
    ctx.fillStyle = '#666'; ctx.fillRect(-2, -25, 4, 25);
    ctx.fillStyle = '#888'; ctx.fillRect(-3, -28, 6, 5);
    ctx.fillStyle = '#cc2200';
    ctx.beginPath(); ctx.moveTo(-2, -28); ctx.lineTo(0, -35); ctx.lineTo(2, -28); ctx.fill();
    ctx.restore();

    if (c.bladeLength > 0) {
      ctx.fillStyle = '#aaa'; ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1;
      const bladePx = c.bladeLength * 20;
      ctx.beginPath();
      ctx.moveTo(45, -8); ctx.lineTo(45 + bladePx, -6);
      ctx.lineTo(45 + bladePx + 5, -4); ctx.lineTo(45 + bladePx, 0);
      ctx.lineTo(45 + bladePx + 5, 2); ctx.lineTo(45 + bladePx, 4);
      ctx.lineTo(45, 6); ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-45 - bladePx, -8); ctx.lineTo(-45, -8); ctx.lineTo(-45, 6);
      ctx.lineTo(-45 - bladePx, 4); ctx.lineTo(-45 - bladePx - 5, 2);
      ctx.lineTo(-45 - bladePx, 0); ctx.lineTo(-45 - bladePx - 5, -4);
      ctx.lineTo(-45 - bladePx, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    if (animFrame.speedLines > 0) {
      ctx.strokeStyle = 'rgba(255, 200, 100, 0.6)';
      ctx.lineWidth = 2;
      for (let i = 0; i < animFrame.speedLines; i++) {
        const yOffset = (Math.random() - 0.5) * 40;
        const length = 20 + Math.random() * 30;
        ctx.beginPath();
        ctx.moveTo(-45 - length - Math.random() * 20, yOffset);
        ctx.lineTo(-45, yOffset);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawEnemy(e) {
    if (!e.alive) return;
    const sx = e.x - gameState.cameraX;
    const sy = e.y;

    ctx.save(); ctx.translate(sx, sy);
    if (e.flashTimer > 0) {
      ctx.globalAlpha = 0.5 + Math.sin(e.flashTimer * 2) * 0.3;
    }

    const bob = Math.sin(e.animFrame * Math.PI / 2) * 2;

    if (e.type === 'infantry') {
      ctx.fillStyle = '#553322'; ctx.fillRect(-4, -28 + bob, 8, 16);
      ctx.fillStyle = e.color; ctx.fillRect(-6, -16 + bob, 12, 14);
      ctx.fillStyle = '#ddb88a'; ctx.beginPath(); ctx.arc(0, -32 + bob, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#333'; ctx.fillRect(-5, -38 + bob, 10, 4);
      ctx.fillStyle = '#666'; ctx.fillRect(6, -20 + bob, 3, 18);
    } else if (e.type === 'shield') {
      ctx.fillStyle = '#553322'; ctx.fillRect(-4, -30 + bob, 8, 16);
      ctx.fillStyle = e.color; ctx.fillRect(-7, -18 + bob, 14, 16);
      ctx.fillStyle = '#ddb88a'; ctx.beginPath(); ctx.arc(0, -34 + bob, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#889'; ctx.fillRect(-10, -20 + bob, 10, 14);
      ctx.strokeStyle = '#667'; ctx.lineWidth = 1; ctx.strokeRect(-10, -20 + bob, 10, 14);
    } else if (e.type === 'archer') {
      ctx.fillStyle = '#553322'; ctx.fillRect(-3, -26 + bob, 6, 14);
      ctx.fillStyle = e.color; ctx.fillRect(-5, -16 + bob, 10, 12);
      ctx.fillStyle = '#ddb88a'; ctx.beginPath(); ctx.arc(0, -30 + bob, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#884'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(5, -22 + bob, 10, -0.8, 0.8); ctx.stroke();
    } else if (e.type === 'cavalry') {
      ctx.fillStyle = '#6b4423'; ctx.beginPath();
      ctx.ellipse(0, -5, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#553322'; ctx.fillRect(-3, -28 + bob, 6, 14);
      ctx.fillStyle = e.color; ctx.fillRect(-5, -18 + bob, 10, 14);
      ctx.fillStyle = '#ddb88a'; ctx.beginPath(); ctx.arc(0, -32 + bob, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#666'; ctx.fillRect(6, -24 + bob, 3, 16);
      ctx.fillStyle = '#3a2a1a'; ctx.beginPath();
      ctx.ellipse(20, -5, 4, 3, 0, 0, Math.PI * 2); ctx.fill();
    } else if (e.type === 'general') {
      ctx.fillStyle = '#553322'; ctx.fillRect(-5, -32 + bob, 10, 16);
      ctx.fillStyle = e.color; ctx.fillRect(-8, -20 + bob, 16, 18);
      ctx.fillStyle = '#ddb88a'; ctx.beginPath(); ctx.arc(0, -36 + bob, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd700'; ctx.fillRect(-7, -44 + bob, 14, 5);
      ctx.fillRect(-3, -48 + bob, 6, 5);
      ctx.fillStyle = '#cc0000'; ctx.fillRect(-1, -48 + bob, 2, 8);
      ctx.fillRect(8, -26 + bob, 4, 22);
    }

    if (e.hp < e.maxHp) {
      const barW = e.width + 10;
      const hpPct = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = '#333'; ctx.fillRect(-barW / 2, -e.height - 8, barW, 3);
      ctx.fillStyle = hpPct > 0.5 ? '#44cc44' : hpPct > 0.25 ? '#ccaa00' : '#cc2222';
      ctx.fillRect(-barW / 2, -e.height - 8, barW * hpPct, 3);
    }

    ctx.restore();
  }

  function drawProjectiles() {
    for (const p of gameState.projectiles) {
      const sx = p.x - gameState.cameraX; const sy = p.y;

      if (p.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x - gameState.cameraX, p.trail[0].y);
        for (let i = 1; i < p.trail.length; i++) {
          ctx.lineTo(p.trail[i].x - gameState.cameraX, p.trail[i].y);
        }
        ctx.strokeStyle = p.fromEnemy ? 'rgba(255,100,100,0.4)' : 'rgba(255,200,100,0.4)';
        ctx.lineWidth = 2; ctx.stroke();
      }

      ctx.fillStyle = p.fromEnemy ? '#ff4444' : '#ffaa44';
      ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.fromEnemy ? 'rgba(255,100,100,0.3)' : 'rgba(255,200,100,0.3)';
      ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawParticles() {
    for (const p of gameState.particles) {
      const sx = p.x - gameState.cameraX;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);

      if (p.type === 'dust') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(sx, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'blood') {
        ctx.fillStyle = p.color;
        ctx.fillRect(sx - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.type === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(sx, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'debris') {
        ctx.save(); ctx.translate(sx, p.y);
        ctx.rotate(p.rotation || 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFloatingTexts() {
    for (const t of gameState.floatingTexts) {
      ctx.globalAlpha = Math.max(0, t.life / 60);
      ctx.fillStyle = t.color; ctx.font = 'bold ' + t.size + 'px SimSun, serif'; ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x - gameState.cameraX, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawChargeIndicator() {
    if (gameState.charging) {
      const c = gameState.chariot;
      const sx = c.x - gameState.cameraX;
      const sy = c.y;

      ctx.save(); ctx.translate(sx, sy); ctx.rotate(c.direction);
      const pulse = Math.sin(gameState.time * 0.3) * 0.3 + 0.7;
      ctx.strokeStyle = 'rgba(255,100,0,' + pulse * 0.6 + ')';
      ctx.lineWidth = 3; ctx.setLineDash([8, 4]);
      ctx.beginPath(); ctx.moveTo(50, 0); ctx.lineTo(120, 0); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,100,0,' + pulse * 0.8 + ')';
      ctx.beginPath(); ctx.moveTo(120, -6); ctx.lineTo(130, 0); ctx.lineTo(120, 6); ctx.fill();
      ctx.restore();
    }
  }

  function gameLoop() {
    if (gameState.phase !== 'playing') {
      requestAnimationFrame(gameLoop);
      return;
    }

    const perfResult = perfMonitor.beginFrame();
    if (perfResult.skip) {
      requestAnimationFrame(gameLoop);
      return;
    }

    gameState.time++;
    groundY = H * 0.7;

    const c = gameState.chariot;

    ChariotAnimation.update(animationState, c, gameState);
    updateChariot(c);
    updateEnemies(gameState.enemies, c);
    updateProjectiles();
    checkCollisions();
    checkEnemyDeaths();
    updateParticles();
    updateFloatingTexts();

    gameState.cameraX += (c.x - W / 3 - gameState.cameraX) * 0.05;

    if (c.hp <= 0) {
      gameState.phase = 'gameover';
      ChariotAnimation.setState(animationState, ChariotAnimation.STATES.DESTROYED);
      const overlay = $('overlay'); overlay.classList.remove('hidden');
      $('overlay-title').textContent = '战车损毁';

      let scoreDiv = overlay.querySelector('.score-display');
      if (!scoreDiv) {
        scoreDiv = document.createElement('div');
        scoreDiv.className = 'score-display';
        overlay.appendChild(scoreDiv);
      }

      const analysis = physics.getSummary();
      scoreDiv.innerHTML = `
        最终得分: ${gameState.score}<br>
        击杀: ${gameState.kills} | 波次: ${gameState.wave}<br>
        冲击能量: ${analysis.totalImpactEnergy} | 最大力: ${analysis.maxImpactForce}
      `;

      $('btn-start').textContent = '再战一次';
      addLog('战车被摧毁! 最终得分: ' + gameState.score, 'log-kill');
      saveBattleResult();
    }

    if (checkAllEnemiesDead() && gameState.enemies.length > 0) {
      gameState.waveDelay++;
      if (gameState.waveDelay > 90) {
        gameState.enemies = [];
        gameState.waveDelay = 0;
        spawnWave();
      }
    }

    if (gameState.enemies.length === 0 && gameState.wave === 0) {
      spawnWave();
    }

    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawGround();
    drawParticles();
    for (const e of gameState.enemies) drawEnemy(e);
    drawChariot(c);
    drawProjectiles();
    drawChargeIndicator();
    drawFloatingTexts();

    updateUI();

    perfMonitor.endFrame({
      particleCount: gameState.particles.length,
      enemyCount: gameState.enemies.filter(e => e.alive).length
    });

    requestAnimationFrame(gameLoop);
  }

  function startGame() {
    gameState.phase = 'playing';
    gameState.chariot = createChariot();
    gameState.enemies = [];
    gameState.projectiles = [];
    gameState.particles = [];
    gameState.floatingTexts = [];
    gameState.wave = 0;
    gameState.score = 0;
    gameState.kills = 0;
    gameState.totalDamageDealt = 0;
    gameState.totalDamageReceived = 0;
    gameState.cameraX = 0;
    gameState.time = 0;
    gameState.charging = false;
    gameState.chargeCooldown = 0;
    gameState.fireCooldown = 0;
    gameState.waveDelay = 0;
    gameState.terrain = window.TERRAIN_HARD;
    gameState.fireHistory = [];

    physics.reset();
    physics.generateTerrain();
    perfMonitor.reset();
    ChariotAnimation.setState(animationState, ChariotAnimation.STATES.IDLE);

    if (impactChart) impactChart.clear();
    window.ParticlePool.releaseAll();
    window.FloatingTextPool.releaseAll();

    $('overlay').classList.add('hidden');
    $('battle-log').innerHTML = '';
    addLog('战斗开始! 古代军事力学框架已激活', 'log-info');
    resize();
  }

  function doCharge() {
    if (gameState.chargeCooldown > 0) return;
    const c = gameState.chariot;
    gameState.charging = true;
    c.vx += Math.cos(c.direction) * c.speedMax * CHARGE_BOOST;
    c.vy += Math.sin(c.direction) * c.speedMax * CHARGE_BOOST * 0.3;
    gameState.chargeCooldown = 90;

    ChariotAnimation.setState(animationState, ChariotAnimation.STATES.CHARGING);

    addLog('发起冲锋! 动量=' + Math.round(AncientWarPhysics.calcMomentum(c.mass, c.vx, c.vy)), 'log-impact');

    for (let i = 0; i < 15; i++) {
      gameState.particles.push(window.ParticlePool.acquire(c.x - c.width / 2 - 20, c.y + 10, 'dust'));
    }

    setTimeout(() => {
      gameState.charging = false;
    }, 500);
  }

  function doFire() {
    if (gameState.fireCooldown > 0) return;
    const c = gameState.chariot;
    const fireAngle = c.weaponAngle - Math.PI / 2 + c.direction;
    const px = c.x + Math.cos(fireAngle) * 30;
    const py = c.y - 30 + Math.sin(fireAngle) * 30;

    gameState.projectiles.push(createProjectile(px, py, fireAngle, c.weaponPower));
    gameState.fireCooldown = 45;

    addLog('发射武器!', 'log-info');

    gameState.fireHistory.push({
      time: gameState.time,
      power: c.weaponPower,
      angle: Math.round(c.weaponAngle * 180 / Math.PI),
      speed: Math.round(c.speed * 10) / 10,
      terrain: gameState.terrain.name,
      hit: false
    });

    if (gameState.fireHistory.length > 100) {
      gameState.fireHistory.shift();
    }

    for (let i = 0; i < 5; i++) {
      gameState.particles.push(window.ParticlePool.acquire(px, py, 'spark'));
    }
  }

  async function saveBattleResult() {
    const c = gameState.chariot;
    if (!c) return;

    try {
      const ps = physics.toStoragePayload();
      const hits = gameState.fireHistory.filter(f => f.hit).length;
      const fireAccuracy = gameState.fireHistory.length > 0
        ? hits / gameState.fireHistory.length
        : 0;

      const snapshot = {
        chariot: {
          hp: c.hp,
          armor: c.armor,
          speed: c.speed,
          mass: c.mass,
          bladeLength: c.bladeLength,
          weaponPower: c.weaponPower
        },
        wave: gameState.wave,
        kills: gameState.kills,
        physics: ps,
        damage: {
          totalDealt: Math.round(gameState.totalDamageDealt),
          totalReceived: Math.round(gameState.totalDamageReceived),
          killBreakdown: physics.impactRecords
            .filter(i => i.killed)
            .reduce((acc, i) => {
              acc[i.enemyType] = (acc[i.enemyType] || 0) + 1;
              return acc;
            }, {})
        },
        score: gameState.score
      };

      if (window.BattlesAPI && window.BattlesAPI.save) {
        await window.BattlesAPI.save({
          chariot_id: gameState.chariotParams.id || 1,
          score: gameState.score,
          enemies_defeated: gameState.kills,
          damage_dealt: Math.round(gameState.totalDamageDealt),
          damage_received: Math.round(gameState.totalDamageReceived),
          chariot_health_remaining: Math.max(0, Math.round(c.hp)),
          wave_reached: gameState.wave,
          total_impact_energy: ps.totalImpactEnergy,
          max_impact_force: ps.maxImpactForce,
          avg_impact_force: ps.avgImpactForce,
          total_impact_count: ps.totalImpactCount,
          total_fire_count: gameState.fireHistory.length,
          fire_accuracy: Math.round(fireAccuracy * 100),
          soft_ground_ratio: ps.softGroundRatio,
          battle_duration: gameState.time,
          chariot_mass: c.mass,
          snapshot: snapshot
        });
      } else {
        await fetch('/api/battles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chariot_id: gameState.chariotParams.id || 1,
            score: gameState.score,
            enemies_defeated: gameState.kills,
            damage_dealt: Math.round(gameState.totalDamageDealt),
            damage_received: Math.round(gameState.totalDamageReceived),
            chariot_health_remaining: Math.max(0, Math.round(c.hp)),
            wave_reached: gameState.wave,
            total_impact_energy: ps.totalImpactEnergy,
            max_impact_force: ps.maxImpactForce,
            avg_impact_force: ps.avgImpactForce,
            total_impact_count: ps.totalImpactCount,
            total_fire_count: gameState.fireHistory.length,
            fire_accuracy: Math.round(fireAccuracy * 100),
            soft_ground_ratio: ps.softGroundRatio,
            battle_duration: gameState.time,
            chariot_mass: c.mass,
            snapshot: snapshot
          })
        });
      }

      showToast('战况已保存');
      addLog('力学快照已保存: 能量=' + ps.totalImpactEnergy +
        ' 最大力=' + ps.maxImpactForce, 'log-score');
    } catch (err) {
      console.error('保存失败:', err);
      showToast('保存失败: ' + err.message);
    }
  }

  async function loadChariotParams() {
    try {
      let data;
      if (window.ChariotsAPI && window.ChariotsAPI.getAll) {
        data = await window.ChariotsAPI.getAll({ pageSize: 1 });
      } else {
        const res = await fetch('/api/chariots');
        data = await res.json();
      }

      const chariots = data?.data || [];
      if (chariots.length > 0) {
        const chariot = chariots[0];
        gameState.chariotParams = chariot;
        massSlider.value = chariot.mass;
        bladeSlider.value = chariot.blade_length;
        wpnSlider.value = chariot.weapon_power;

        if (gameState.chariot) {
          gameState.chariot.mass = chariot.mass;
          gameState.chariot.bladeLength = chariot.blade_length;
          gameState.chariot.weaponPower = chariot.weapon_power;
        }

        showToast('已载入: ' + (chariot.name || '战车'));
        addLog('战车参数已更新: 质量=' + chariot.mass + 'kg', 'log-info');
      }
    } catch (err) {
      console.error('载入失败:', err);
    }
  }

  async function showLeaderboard() {
    const panel = $('leaderboard-panel');
    if (panel.style.display === 'block') {
      panel.style.display = 'none';
      return;
    }

    try {
      let data;
      if (window.LeaderboardAPI && window.LeaderboardAPI.getAll) {
        data = await window.LeaderboardAPI.getAll({ pageSize: 20 });
      } else {
        const res = await fetch('/api/leaderboard');
        data = await res.json();
      }

      const list = $('leaderboard-list');
      list.innerHTML = '';

      const records = data?.data || [];
      records.forEach((row, i) => {
        const div = document.createElement('div');
        div.className = 'lb-row';
        div.innerHTML = `
          <span class="lb-rank">${i + 1}</span>
          <span class="lb-name">${row.chariot_name || '未知'}</span>
          <span class="lb-score">${row.score}</span>
          <span class="lb-wave">波${row.wave_reached}</span>
        `;
        list.appendChild(div);
      });

      panel.style.display = 'block';
    } catch (err) {
      console.error('排行榜加载失败:', err);
    }
  }

  $('btn-start').addEventListener('click', startGame);
  $('btn-charge').addEventListener('click', doCharge);
  $('btn-brake').addEventListener('click', () => {
    if (gameState.chariot) {
      gameState.chariot.vx *= 0.3;
      gameState.chariot.vy *= 0.3;
      addLog('紧急制动!', 'log-info');
    }
  });
  $('btn-fire').addEventListener('click', doFire);
  $('btn-save').addEventListener('click', saveBattleResult);
  $('btn-load').addEventListener('click', loadChariotParams);
  $('btn-board').addEventListener('click', showLeaderboard);

  document.addEventListener('keydown', e => {
    gameState.keys[e.code] = true;

    if (e.code === 'Space') {
      e.preventDefault();
      if (gameState.phase === 'playing') doCharge();
    }
    if (e.code === 'KeyF') {
      if (gameState.phase === 'playing') doFire();
    }
    if (e.code === 'KeyR' && gameState.phase === 'gameover') {
      startGame();
    }
  });

  document.addEventListener('keyup', e => {
    gameState.keys[e.code] = false;
  });

  resize();
  requestAnimationFrame(gameLoop);
})();
