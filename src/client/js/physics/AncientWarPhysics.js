const FRICTION_HARD = 0.998;
const FRICTION_SOFT = 0.99;
const CHARGE_BOOST = 1.8;

const TERRAIN_HARD = {
  name: '硬地',
  friction: FRICTION_HARD,
  sinkDepth: 0,
  dustRate: 3,
  color: '#6b4423'
};

const TERRAIN_SOFT = {
  name: '软土',
  friction: FRICTION_SOFT,
  sinkDepth: 8,
  dustRate: 1,
  color: '#8b7355'
};

class AncientWarPhysics {
  constructor(options = {}) {
    this.impactHistorySize = options.impactHistorySize || 200;
    this.impactRecords = [];
    this.totalImpactEnergy = 0;
    this.maxImpactForce = 0;
    this.totalKineticEnergyExpended = 0;
    this.softGroundFrames = 0;
    this.hardGroundFrames = 0;
    this.terrainPatches = [];
  }

  reset() {
    this.impactRecords = [];
    this.totalImpactEnergy = 0;
    this.maxImpactForce = 0;
    this.totalKineticEnergyExpended = 0;
    this.softGroundFrames = 0;
    this.hardGroundFrames = 0;
    this.terrainPatches = [];
  }

  static calcKineticEnergy(mass, vx, vy) {
    return 0.5 * mass * (vx * vx + vy * vy) * 0.001;
  }

  static calcMomentum(mass, relVx, relVy) {
    return mass * Math.sqrt(relVx * relVx + relVy * relVy);
  }

  calcImpact(chariot, enemy) {
    const relVx = chariot.vx - enemy.vx;
    const relVy = chariot.vy - enemy.vy;
    const relSpeed = Math.sqrt(relVx * relVx + relVy * relVy);
    const momentum = AncientWarPhysics.calcMomentum(chariot.mass, relVx, relVy);
    const armorReduction = enemy.armor / (enemy.armor + 50);
    const impactForce = momentum * (1 - armorReduction) * 0.01;
    const impactEnergy = AncientWarPhysics.calcKineticEnergy(chariot.mass, chariot.vx, chariot.vy);
    const bladeDamage = chariot.speed > 3 ? AncientWarPhysics.calcBladeDamage(chariot) : 0;
    const totalDamage = Math.max(0, impactForce) * 5 + bladeDamage;
    const selfDamage = enemy.mass * 0.002 * (1 - chariot.armor / chariot.maxArmor * 0.5);
    const selfArmorLoss = selfDamage * 0.3;
    const speedReduction = 1 - 0.05 * enemy.mass / 100;
    const knockbackStrength = Math.max(0, impactForce) * 2 + chariot.speed * 0.5;
    const knockbackVx = chariot.vx * 0.5 + (enemy.x > chariot.x ? knockbackStrength : -knockbackStrength);
    const knockbackVy = -knockbackStrength * 0.5;

    return {
      force: Math.max(0, impactForce),
      energy: impactEnergy,
      momentum,
      armorReduction,
      bladeDamage,
      totalDamage,
      selfDamage,
      selfArmorLoss,
      speedReduction,
      knockbackVx,
      knockbackVy,
      relSpeed,
      chariotMass: chariot.mass,
      enemyMass: enemy.mass,
      chariotSpeed: chariot.speed
    };
  }

  static calcBladeDamage(chariot) {
    const speedBonus = Math.abs(chariot.vx) / chariot.speedMax;
    const bladeMultiplier = chariot.bladeLength / 1.0;
    const momentumBonus = Math.sqrt(chariot.mass / 500);
    return chariot.weaponPower * bladeMultiplier * (0.5 + speedBonus * 0.5) * momentumBonus;
  }

  calcTerrainForces(chariot, terrain) {
    const friction = terrain.friction;
    const massRatio = chariot.mass / 600;
    const rollingResistance = 1 - (1 - friction) * Math.max(1, massRatio);
    const accelFactor = 500 / chariot.mass;
    const isSoft = terrain === TERRAIN_SOFT;
    const speedPenalty = isSoft ? 0.6 : 1.0;
    const sinkDepth = terrain.sinkDepth * (chariot.mass / 800);

    if (isSoft) {
      this.softGroundFrames++;
    } else {
      this.hardGroundFrames++;
    }

    return {
      rollingResistance,
      accelFactor,
      speedPenalty,
      sinkDepth,
      isSoft,
      friction,
      dustInterval: terrain.dustRate,
      dustCount: isSoft ? 2 : 1
    };
  }

  recordImpact(impactResult, enemyType, terrainName, gameTime) {
    const record = {
      time: gameTime,
      force: Math.round(impactResult.force * 100),
      energy: Math.round(impactResult.energy * 10) / 10,
      damage: Math.round(impactResult.totalDamage),
      bladeDamage: Math.round(impactResult.bladeDamage),
      selfDamage: Math.round(impactResult.selfDamage * 10) / 10,
      enemyType,
      enemyMass: impactResult.enemyMass,
      chariotMass: impactResult.chariotMass,
      speed: Math.round(impactResult.chariotSpeed * 10) / 10,
      momentum: Math.round(impactResult.momentum),
      terrain: terrainName,
      killed: false
    };

    this.totalImpactEnergy += impactResult.energy;
    if (impactResult.force > this.maxImpactForce) {
      this.maxImpactForce = impactResult.force;
    }
    this.totalKineticEnergyExpended += impactResult.energy;

    this.impactRecords.push(record);
    if (this.impactRecords.length > this.impactHistorySize) {
      this.impactRecords.shift();
    }

    return record;
  }

  getTerrainAt(x) {
    for (const patch of this.terrainPatches) {
      if (x >= patch.startX && x <= patch.endX) {
        return patch.terrain;
      }
    }
    return TERRAIN_HARD;
  }

  generateTerrain(worldWidth = 20000) {
    this.terrainPatches = [];
    let x = 0;
    while (x < worldWidth) {
      const isSoft = Math.random() < 0.25;
      const length = isSoft ? 150 + Math.random() * 200 : 200 + Math.random() * 400;
      if (isSoft) {
        this.terrainPatches.push({
          startX: x,
          endX: x + length,
          terrain: TERRAIN_SOFT
        });
      }
      x += length;
    }
    return this.terrainPatches;
  }

  getSoftGroundRatio() {
    const total = this.softGroundFrames + this.hardGroundFrames;
    return total > 0 ? this.softGroundFrames / total : 0;
  }

  getAvgImpactForce() {
    if (this.impactRecords.length === 0) return 0;
    return this.impactRecords.reduce((sum, r) => sum + r.force, 0) / this.impactRecords.length;
  }

  getImpactForceSeries() {
    return this.impactRecords.map(r => ({
      t: r.time,
      f: r.force,
      e: r.energy,
      killed: r.killed
    }));
  }

  getSummary() {
    return {
      totalImpactEnergy: Math.round(this.totalImpactEnergy * 10) / 10,
      maxImpactForce: Math.round(this.maxImpactForce * 100),
      avgImpactForce: Math.round(this.getAvgImpactForce()),
      totalImpactCount: this.impactRecords.length,
      totalKineticEnergyExpended: Math.round(this.totalKineticEnergyExpended * 10) / 10,
      softGroundRatio: Math.round(this.getSoftGroundRatio() * 100),
      recentImpacts: this.impactRecords.slice(-20)
    };
  }

  toStoragePayload() {
    return {
      totalImpactEnergy: Math.round(this.totalImpactEnergy * 10) / 10,
      maxImpactForce: Math.round(this.maxImpactForce * 100),
      avgImpactForce: Math.round(this.getAvgImpactForce()),
      totalImpactCount: this.impactRecords.length,
      softGroundRatio: Math.round(this.getSoftGroundRatio() * 100),
      softGroundFrames: this.softGroundFrames,
      hardGroundFrames: this.hardGroundFrames,
      impactRecords: this.impactRecords.slice(-50)
    };
  }
}

if (typeof window !== 'undefined') {
  window.AncientWarPhysics = AncientWarPhysics;
  window.TERRAIN_HARD = TERRAIN_HARD;
  window.TERRAIN_SOFT = TERRAIN_SOFT;
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AncientWarPhysics, TERRAIN_HARD, TERRAIN_SOFT };
}
