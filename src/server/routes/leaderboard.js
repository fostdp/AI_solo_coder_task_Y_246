const { Router } = require('express');
const { getDb } = require('../utils/database');

const router = Router();
const db = getDb();

router.get('/', (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  const offset = (page - 1) * pageSize;

  const leaderboard = db.prepare(`
    SELECT
      b.id, b.score, b.enemies_defeated, b.wave_reached,
      b.total_impact_energy, b.max_impact_force, b.chariot_mass,
      c.name as chariot_name, cm.name as model_name, cm.origin,
      b.created_at
    FROM battles b
    LEFT JOIN chariots c ON b.chariot_id = c.id
    LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    ORDER BY b.score DESC
    LIMIT ? OFFSET ?
  `).all(parseInt(pageSize), offset);

  const total = db.prepare('SELECT COUNT(*) as cnt FROM battles').get().cnt;

  res.sendPaginated(leaderboard, parseInt(page), parseInt(pageSize), total);
});

router.get('/by-origin', (req, res) => {
  const stats = db.prepare(`
    SELECT
      cm.origin,
      COUNT(*) as battles,
      AVG(b.score) as avg_score,
      AVG(b.enemies_defeated) as avg_kills,
      AVG(b.total_impact_energy) as avg_energy,
      MAX(b.score) as best_score
    FROM battles b
    LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    WHERE cm.origin IS NOT NULL
    GROUP BY cm.origin
    ORDER BY avg_score DESC
  `).all();

  res.sendSuccess(stats);
});

router.get('/by-era', (req, res) => {
  const stats = db.prepare(`
    SELECT
      cm.era,
      COUNT(*) as battles,
      AVG(b.score) as avg_score,
      AVG(b.enemies_defeated) as avg_kills
    FROM battles b
    LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    WHERE cm.era IS NOT NULL
    GROUP BY cm.era
    ORDER BY avg_score DESC
  `).all();

  res.sendSuccess(stats);
});

router.get('/by-model', (req, res) => {
  const stats = db.prepare(`
    SELECT
      cm.id, cm.name, cm.origin, cm.era,
      COUNT(*) as battles,
      AVG(b.score) as avg_score,
      AVG(b.enemies_defeated) as avg_kills,
      MAX(b.score) as best_score,
      AVG(b.total_impact_energy) as avg_energy
    FROM battles b
    LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    GROUP BY cm.id
    HAVING battles > 0
    ORDER BY avg_score DESC
  `).all();

  res.sendSuccess(stats);
});

router.get('/champions', (req, res) => {
  try {
    const baseSql = `
      SELECT
        ? as category,
        b.id, b.score, b.enemies_defeated, b.wave_reached,
        c.name as chariot_name, cm.name as model_name,
        b.created_at
      FROM battles b
      LEFT JOIN chariots c ON b.chariot_id = c.id
      LEFT JOIN chariot_models cm ON b.chariot_model_id = cm.id
    `;

    const champions = [
      { name: '最高得分', sql: baseSql + ' ORDER BY b.score DESC LIMIT 1' },
      { name: '最强冲击', sql: baseSql + ' ORDER BY b.max_impact_force DESC LIMIT 1' },
      { name: '最多击杀', sql: baseSql + ' ORDER BY b.enemies_defeated DESC LIMIT 1' },
      { name: '最高冲击能量', sql: baseSql + ' ORDER BY b.total_impact_energy DESC LIMIT 1' }
    ].map(cat => db.prepare(cat.sql).get(cat.name));

    res.sendSuccess(champions.filter(c => c.id !== null));
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'DB_ERROR', message: err.message },
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
