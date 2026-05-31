const { Router } = require('express');
const { getDb } = require('../utils/database');
const { validateRequest } = require('../middleware');
const logger = require('../utils/logger');
const TacticalAnalysisEngine = require('../utils/tacticalAnalysis');

const router = Router();
const db = getDb();
const analysisEngine = new TacticalAnalysisEngine();

router.get('/', (req, res) => {
  const { page = 1, pageSize = 20, chariot_id, min_energy, max_force } = req.query;
  const offset = (page - 1) * pageSize;

  let where = [];
  let params = [];
  if (chariot_id) { where.push('chariot_id = ?'); params.push(chariot_id); }
  if (min_energy) { where.push('total_impact_energy >= ?'); params.push(parseFloat(min_energy)); }
  if (max_force) { where.push('max_impact_force >= ?'); params.push(parseFloat(max_force)); }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const battles = db.prepare(`
    SELECT b.*, c.name as chariot_name, cm.name as model_name
    FROM battles b
    LEFT JOIN chariots c ON b.chariot_id = c.id
    LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    ${whereSql}
    ORDER BY b.score DESC
    LIMIT ? OFFSET ?
  `).all([...params, parseInt(pageSize), offset]);

  const total = db.prepare(`SELECT COUNT(*) as cnt FROM battles ${whereSql}`).get(params).cnt;

  res.sendPaginated(battles, parseInt(page), parseInt(pageSize), total);
});

router.get('/:id', (req, res) => {
  const battle = db.prepare(`
    SELECT b.*, c.name as chariot_name, cm.name as model_name, cm.origin
    FROM battles b
    LEFT JOIN chariots c ON b.chariot_id = c.id
    LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    WHERE b.id = ?
  `).get(req.params.id);

  if (!battle) return res.sendError(404, 'NOT_FOUND', '战斗记录不存在');

  battle.snapshot = JSON.parse(battle.snapshot || '{}');
  res.sendSuccess(battle);
});

router.get('/:id/impacts', (req, res) => {
  const impacts = db.prepare(`
    SELECT * FROM battle_impacts
    WHERE battle_id = ?
    ORDER BY impact_time
  `).all(req.params.id);

  res.sendSuccess(impacts);
});

router.get('/:id/force-curve', (req, res) => {
  const curve = analysisEngine.getImpactForceCurve(req.params.id);
  res.sendSuccess(curve);
});

router.get('/:id/analysis', (req, res) => {
  const analysis = analysisEngine.analyzeBattlePerformance(req.params.id);
  if (!analysis) return res.sendError(404, 'NOT_FOUND', '战斗记录不存在');
  res.sendSuccess(analysis);
});

router.post('/', validateRequest({
  body: {
    chariot_id: { required: true, type: 'integer', min: 1 },
    score: { type: 'integer', min: 0 }
  }
}), (req, res) => {
  const {
    chariot_id, score, enemies_defeated, damage_dealt, damage_received,
    chariot_health_remaining, wave_reached, snapshot,
    total_impact_energy, max_impact_force, avg_impact_force, total_impact_count,
    total_fire_count, fire_accuracy, soft_ground_ratio, battle_duration, chariot_mass,
    chariot_model_id, tactics_used, terrain_effectiveness
  } = req.body;

  const chariot = db.prepare('SELECT model_id FROM chariots WHERE id = ?').get(chariot_id);
  if (!chariot) return res.sendError(400, 'INVALID_CHARIOT', '战车不存在');

  const result = db.prepare(`
    INSERT INTO battles (
      chariot_id, chariot_model_id, score, enemies_defeated, damage_dealt, damage_received,
      chariot_health_remaining, wave_reached,
      total_impact_energy, max_impact_force, avg_impact_force, total_impact_count,
      total_fire_count, fire_accuracy, soft_ground_ratio, battle_duration, chariot_mass,
      tactics_used, terrain_effectiveness, snapshot
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    chariot_id,
    chariot_model_id || chariot.model_id || null,
    score || 0, enemies_defeated || 0, damage_dealt || 0, damage_received || 0,
    chariot_health_remaining || 0, wave_reached || 0,
    total_impact_energy || 0, max_impact_force || 0, avg_impact_force || 0, total_impact_count || 0,
    total_fire_count || 0, fire_accuracy || 0, soft_ground_ratio || 0, battle_duration || 0, chariot_mass || 500,
    JSON.stringify(tactics_used || []),
    terrain_effectiveness || 0,
    JSON.stringify(snapshot || {})
  );

  const impactRecords = (snapshot && snapshot.physics && snapshot.physics.impactRecords) || [];
  if (impactRecords.length > 0) {
    const insertImpact = db.prepare(`
      INSERT INTO battle_impacts
      (battle_id, impact_time, force, energy, momentum, damage, blade_damage, self_damage,
       enemy_type, enemy_mass, chariot_mass, chariot_speed, terrain, killed)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMany = db.transaction((records) => {
      for (const r of records) {
        insertImpact.run(
          result.lastInsertRowid,
          r.time || 0, r.force || 0, r.energy || 0, r.momentum || 0,
          r.damage || 0, r.bladeDamage || 0, r.selfDamage || 0,
          r.enemyType || '', r.enemyMass || 0, r.chariotMass || 500,
          r.speed || 0, r.terrain || '', r.killed ? 1 : 0
        );
      }
    });
    insertMany(impactRecords);
  }

  const battle = db.prepare('SELECT * FROM battles WHERE id = ?').get(result.lastInsertRowid);
  logger.info('保存战斗记录', { id: result.lastInsertRowid, score });

  res.sendSuccess(battle, '战斗记录保存成功');
});

module.exports = router;
