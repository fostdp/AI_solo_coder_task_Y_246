const { Router } = require('express');
const TacticalAnalysisEngine = require('../utils/tacticalAnalysis');
const { getDb } = require('../utils/database');
const logger = require('../utils/logger');

const router = Router();
const analysisEngine = new TacticalAnalysisEngine();
const db = getDb();

router.get('/analysis', (req, res) => {
  const { min_energy = 0, min_force = 0 } = req.query;

  const analysis = db.prepare(`
    SELECT
      b.id, b.score, b.chariot_mass, b.total_impact_energy,
      b.max_impact_force, b.avg_impact_force, b.total_impact_count,
      b.total_fire_count, b.fire_accuracy, b.soft_ground_ratio,
      b.battle_duration, b.enemies_defeated, b.wave_reached,
      b.damage_dealt, b.damage_received,
      c.name as chariot_name, cm.name as model_name, cm.origin
    FROM battles b
    LEFT JOIN chariots c ON b.chariot_id = c.id
    LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    WHERE b.total_impact_energy >= ? AND b.max_impact_force >= ?
    ORDER BY b.total_impact_energy DESC
    LIMIT 50
  `).all(parseFloat(min_energy), parseFloat(min_force));

  res.sendSuccess(analysis);
});

router.get('/impact-by-mass', (req, res) => {
  const stats = analysisEngine.getMassImpactStats();
  res.sendSuccess(stats);
});

router.get('/energy-summary', (req, res) => {
  const summary = analysisEngine.getImpactForceCurve.analyzeBattlePerformance
    ? { error: '方法不存在' }
    : db.prepare(`
      SELECT
        COUNT(DISTINCT b.id) as total_battles,
        SUM(b.total_impact_energy) as total_energy,
        AVG(b.total_impact_energy) as avg_energy,
        MAX(b.total_impact_energy) as max_energy,
        SUM(b.total_impact_count) as total_impacts,
        AVG(b.avg_impact_force) as avg_force,
        MAX(b.max_impact_force) as max_force,
        SUM(CASE WHEN bi.killed = 1 THEN 1 ELSE 0 END) as total_kills_by_impact,
        AVG(bi.force) as avg_impact_force_per_hit,
        AVG(bi.energy) as avg_impact_energy_per_hit
      FROM battles b
      LEFT JOIN battle_impacts bi ON b.id = bi.battle_id
    `).get();

  res.sendSuccess(summary);
});

router.get('/tactics/recommendations', (req, res) => {
  const { mass, terrain = '硬地', wave = 1 } = req.query;
  if (!mass) return res.sendError(400, 'MISSING_PARAM', '请提供战车质量mass参数');

  const recommendations = analysisEngine.getTacticalRecommendations(
    parseFloat(mass), terrain, parseInt(wave)
  );

  res.sendSuccess({
    currentContext: { mass: parseFloat(mass), terrain, wave: parseInt(wave) },
    recommendations: recommendations.map(r => ({
      id: r.id,
      name: r.name,
      description: r.description,
      idealTerrain: r.ideal_terrain,
      preferredSpeed: r.preferred_speed,
      weaponAngleRange: r.weapon_angle_range,
      matchScore: Math.round(r.matchScore),
      suitable: r.suitable,
      effectivenessScore: r.effectiveness_score
    }))
  });
});

router.get('/battle/:id/force-curve', (req, res) => {
  const curve = analysisEngine.getImpactForceCurve(req.params.id);
  res.sendSuccess(curve);
});

router.get('/battle/:id/analysis', (req, res) => {
  const analysis = analysisEngine.analyzeBattlePerformance(req.params.id);
  if (!analysis) return res.sendError(404, 'NOT_FOUND', '战斗记录不存在');
  res.sendSuccess(analysis);
});

router.get('/battle/:id/impacts', (req, res) => {
  const impacts = db.prepare(`
    SELECT * FROM battle_impacts
    WHERE battle_id = ?
    ORDER BY impact_time
  `).all(req.params.id);

  res.sendSuccess(impacts);
});

router.get('/terrain-effectiveness', (req, res) => {
  const stats = db.prepare(`
    SELECT
      bi.terrain,
      COUNT(*) as impact_count,
      SUM(bi.killed) as total_kills,
      AVG(bi.force) as avg_force,
      AVG(bi.energy) as avg_energy,
      AVG(bi.damage) as avg_damage,
      SUM(bi.killed) * 100.0 / COUNT(*) as kill_rate,
      SUM(CASE WHEN b.soft_ground_ratio > 50 THEN 1 ELSE 0 END) as soft_ground_battles
    FROM battle_impacts bi
    LEFT JOIN battles b ON bi.battle_id = b.id
    WHERE bi.terrain != ''
    GROUP BY bi.terrain
    ORDER BY kill_rate DESC
  `).all();

  res.sendSuccess(stats);
});

router.get('/trends', (req, res) => {
  const { days = 7 } = req.query;

  const trends = db.prepare(`
    SELECT
      DATE(created_at) as battle_date,
      COUNT(*) as battles,
      AVG(score) as avg_score,
      AVG(total_impact_energy) as avg_energy,
      AVG(enemies_defeated) as avg_kills,
      AVG(wave_reached) as avg_wave
    FROM battles
    WHERE created_at >= DATE('now', '-' || ? || ' days')
    GROUP BY DATE(created_at)
    ORDER BY battle_date DESC
  `).all(parseInt(days));

  res.sendSuccess({ days: parseInt(days), trends });
});

module.exports = router;
