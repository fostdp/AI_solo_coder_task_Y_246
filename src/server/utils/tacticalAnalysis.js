const { getDb } = require('../utils/database');
const logger = require('../utils/logger');

class TacticalAnalysisEngine {
  constructor() {
    this.db = getDb();
  }

  analyzeBattlePerformance(battleId) {
    const battle = this.db.prepare(`
      SELECT b.*, c.name as chariot_name, cm.name as model_name,
             cm.origin as chariot_origin
      FROM battles b
      LEFT JOIN chariots c ON b.chariot_id = c.id
      LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
      WHERE b.id = ?
    `).get(battleId);

    if (!battle) return null;

    const impacts = this.db.prepare(`
      SELECT * FROM battle_impacts WHERE battle_id = ? ORDER BY impact_time
    `).all(battleId);

    const analysis = {
      battle,
      impactSummary: this.summarizeImpacts(impacts),
      tacticalMetrics: this.calculateTacticalMetrics(battle, impacts),
      terrainAnalysis: this.analyzeTerrainEffectiveness(battle, impacts),
      recommendations: this.generateRecommendations(battle, impacts),
      performanceRating: this.calculatePerformanceRating(battle, impacts),
      historicalComparison: this.compareToHistorical(battle)
    };

    return analysis;
  }

  summarizeImpacts(impacts) {
    if (impacts.length === 0) {
      return { total: 0, kills: 0, avgForce: 0, avgEnergy: 0, forceDistribution: {} };
    }

    const kills = impacts.filter(i => i.killed === 1).length;
    const avgForce = impacts.reduce((s, i) => s + i.force, 0) / impacts.length;
    const avgEnergy = impacts.reduce((s, i) => s + i.energy, 0) / impacts.length;

    const forceDistribution = {
      weak: impacts.filter(i => i.force < 30).length,
      medium: impacts.filter(i => i.force >= 30 && i.force < 80).length,
      strong: impacts.filter(i => i.force >= 80 && i.force < 150).length,
      devastating: impacts.filter(i => i.force >= 150).length
    };

    return { total: impacts.length, kills, avgForce, avgEnergy, forceDistribution };
  }

  calculateTacticalMetrics(battle, impacts) {
    const killEfficiency = battle.enemies_defeated > 0
      ? battle.score / battle.enemies_defeated
      : 0;

    const damageEfficiency = battle.damage_dealt > 0
      ? battle.damage_received / battle.damage_dealt
      : 0;

    const energyEfficiency = battle.total_impact_energy > 0
      ? battle.enemies_defeated / battle.total_impact_energy * 100
      : 0;

    const fireEfficiency = battle.total_fire_count > 0
      ? battle.fire_accuracy
      : 0;

    const terrainAdaptation = battle.soft_ground_ratio > 50
      ? (100 - battle.soft_ground_ratio) / battle.soft_ground_ratio
      : 1;

    const waveSurvival = battle.wave_reached;

    const overallEffectiveness = (
      killEfficiency * 0.25 +
      (1 - Math.min(1, damageEfficiency)) * 0.2 +
      Math.min(100, energyEfficiency) * 0.15 +
      fireEfficiency * 0.15 +
      Math.min(1, terrainAdaptation) * 0.1 +
      Math.min(1, waveSurvival / 10) * 0.15
    ) * 100;

    return {
      killEfficiency: Math.round(killEfficiency * 10) / 10,
      damageEfficiency: Math.round((1 - Math.min(1, damageEfficiency)) * 100),
      energyEfficiency: Math.round(energyEfficiency * 10) / 10,
      fireEfficiency: Math.round(fireEfficiency),
      terrainAdaptation: Math.round(Math.min(100, terrainAdaptation * 100)),
      waveSurvival,
      overallEffectiveness: Math.round(overallEffectiveness)
    };
  }

  analyzeTerrainEffectiveness(battle, impacts) {
    const byTerrain = {};
    impacts.forEach(i => {
      if (!byTerrain[i.terrain]) {
        byTerrain[i.terrain] = { count: 0, totalForce: 0, totalDamage: 0, kills: 0 };
      }
      byTerrain[i.terrain].count++;
      byTerrain[i.terrain].totalForce += i.force;
      byTerrain[i.terrain].totalDamage += i.damage;
      if (i.killed) byTerrain[i.terrain].kills++;
    });

    Object.keys(byTerrain).forEach(terrain => {
      const t = byTerrain[terrain];
      t.avgForce = t.count > 0 ? t.totalForce / t.count : 0;
      t.avgDamage = t.count > 0 ? t.totalDamage / t.count : 0;
      t.effectiveness = t.count > 0 ? t.kills / t.count * 100 : 0;
    });

    return {
      byTerrain,
      bestTerrain: this.findBestTerrain(byTerrain),
      weakTerrain: this.findWeakTerrain(byTerrain),
      softGroundRatio: battle.soft_ground_ratio
    };
  }

  findBestTerrain(byTerrain) {
    let best = null;
    let bestScore = -1;
    Object.entries(byTerrain).forEach(([terrain, data]) => {
      const score = data.effectiveness * 0.5 + data.avgForce * 0.3 + data.avgDamage * 0.2;
      if (score > bestScore) { bestScore = score; best = { terrain, score, ...data }; }
    });
    return best;
  }

  findWeakTerrain(byTerrain) {
    let weak = null;
    let weakScore = Infinity;
    Object.entries(byTerrain).forEach(([terrain, data]) => {
      const score = data.effectiveness * 0.5 + data.avgForce * 0.3 + data.avgDamage * 0.2;
      if (score < weakScore && data.count > 2) { weakScore = score; weak = { terrain, score, ...data }; }
    });
    return weak;
  }

  generateRecommendations(battle, impacts) {
    const recommendations = [];
    const metrics = this.calculateTacticalMetrics(battle, impacts);

    if (metrics.overallEffectiveness >= 80) {
      recommendations.push({ type: 'praise', priority: 'low', text: '战术执行优秀，继续保持！' });
    } else if (metrics.overallEffectiveness >= 60) {
      recommendations.push({ type: 'info', priority: 'medium', text: '战术执行良好，仍有提升空间' });
    } else {
      recommendations.push({ type: 'warning', priority: 'high', text: '战术效果不佳，建议调整战法' });
    }

    if (battle.chariot_mass < 400 && battle.wave_reached >= 5) {
      recommendations.push({ type: 'tactic', priority: 'high', text: '轻战车建议采用「两翼包抄」战术，利用速度优势迂回' });
    } else if (battle.chariot_mass >= 700 && battle.wave_reached >= 5) {
      recommendations.push({ type: 'tactic', priority: 'high', text: '重战车建议采用「重锤碾压」战术，利用质量优势正面突破' });
    }

    if (metrics.damageEfficiency < 50) {
      recommendations.push({ type: 'technical', priority: 'high', text: '战损比过高，建议增加战车装甲至60以上' });
    }

    if (battle.fire_accuracy < 30 && battle.total_fire_count > 5) {
      recommendations.push({ type: 'technical', priority: 'medium', text: '射击精度较低，建议武器角度保持在-15°至15°范围' });
    }

    if (battle.soft_ground_ratio > 40) {
      recommendations.push({ type: 'tactical', priority: 'high', text: '软土地形占比高，建议避免高速冲锋，改用中等速度冲击' });
    }

    if (battle.total_impact_count > 10) {
      const strongImpacts = impacts.filter(i => i.force >= 80).length;
      if (strongImpacts / battle.total_impact_count < 0.3) {
        recommendations.push({ type: 'technical', priority: 'medium', text: '冲击力不足，建议保持冲锋速度在8以上时发起攻击' });
      }
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }

  calculatePerformanceRating(battle, impacts) {
    const metrics = this.calculateTacticalMetrics(battle, impacts);
    const score = metrics.overallEffectiveness;

    let grade, description;
    if (score >= 90) { grade = 'S'; description = '传奇指挥，名垂青史'; }
    else if (score >= 80) { grade = 'A'; description = '优秀战术，战果辉煌'; }
    else if (score >= 70) { grade = 'B'; description = '良好表现，稳扎稳打'; }
    else if (score >= 60) { grade = 'C'; description = '中规中矩，尚可提升'; }
    else if (score >= 50) { grade = 'D'; description = '差强人意，需加磨练'; }
    else { grade = 'F'; description = '兵败如山，痛定思痛'; }

    return { score: Math.round(score), grade, description };
  }

  compareToHistorical(battle) {
    const avgStats = this.db.prepare(`
      SELECT
        AVG(score) as avg_score,
        AVG(enemies_defeated) as avg_kills,
        AVG(total_impact_energy) as avg_energy,
        AVG(wave_reached) as avg_wave,
        COUNT(*) as total_battles
      FROM battles
    `).get();

    return {
      percentileScore: avgStats.avg_score > 0
        ? Math.round(battle.score / avgStats.avg_score * 50)
        : 0,
      percentileKills: avgStats.avg_kills > 0
        ? Math.round(battle.enemies_defeated / avgStats.avg_kills * 50)
        : 0,
      percentileEnergy: avgStats.avg_energy > 0
        ? Math.round(battle.total_impact_energy / avgStats.avg_energy * 50)
        : 0,
      historicalTotal: avgStats.total_battles,
      avgScore: Math.round(avgStats.avg_score),
      avgKills: Math.round(avgStats.avg_kills),
      avgEnergy: Math.round(avgStats.avg_energy),
      avgWave: Math.round(avgStats.avg_wave)
    };
  }

  getTacticalRecommendations(chariotMass, terrain, currentWave) {
    const tactics = this.db.prepare(`
      SELECT * FROM tactics
      WHERE (? >= min_mass OR min_mass IS NULL)
        AND (? <= max_mass OR max_mass IS NULL)
      ORDER BY effectiveness_score DESC
    `).all(chariotMass, chariotMass);

    return tactics.map(t => {
      let matchScore = t.effectiveness_score;
      if (t.ideal_terrain === terrain) matchScore += 15;
      if (currentWave >= 5 && t.preferred_speed < 10) matchScore += 10;
      if (currentWave < 5 && t.preferred_speed >= 10) matchScore += 10;

      return {
        ...t,
        matchScore,
        weapon_angle_range: JSON.parse(t.weapon_angle_range),
        suitable: matchScore >= 80
      };
    }).sort((a, b) => b.matchScore - a.matchScore);
  }

  getImpactForceCurve(battleId) {
    const impacts = this.db.prepare(`
      SELECT impact_time, force, energy, terrain, killed
      FROM battle_impacts
      WHERE battle_id = ?
      ORDER BY impact_time
    `).all(battleId);

    return {
      battleId,
      totalPoints: impacts.length,
      timeSeries: impacts.map(i => ({
        t: i.impact_time,
        f: Math.round(i.force * 100) / 100,
        e: Math.round(i.energy * 10) / 10,
        terrain: i.terrain,
        killed: i.killed === 1
      })),
      stats: {
        maxForce: impacts.length > 0 ? Math.max(...impacts.map(i => i.force)) : 0,
        avgForce: impacts.length > 0 ? impacts.reduce((s, i) => s + i.force, 0) / impacts.length : 0,
        totalEnergy: impacts.reduce((s, i) => s + i.energy, 0)
      }
    };
  }

  getMassImpactStats() {
    return this.db.prepare(`
      SELECT
        CAST(chariot_mass / 100 AS INTEGER) * 100 as mass_range,
        COUNT(*) as battle_count,
        AVG(total_impact_energy) as avg_impact_energy,
        AVG(max_impact_force) as avg_max_force,
        AVG(score) as avg_score,
        AVG(enemies_defeated) as avg_kills,
        AVG(wave_reached) as avg_wave
      FROM battles
      GROUP BY CAST(chariot_mass / 100 AS INTEGER) * 100
      ORDER BY mass_range
    `).all();
  }
}

module.exports = TacticalAnalysisEngine;
