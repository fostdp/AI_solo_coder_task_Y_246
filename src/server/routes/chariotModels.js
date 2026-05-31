const { Router } = require('express');
const { getDb } = require('../utils/database');
const { validateRequest } = require('../middleware');
const logger = require('../utils/logger');

const router = Router();
const db = getDb();

router.get('/', (req, res) => {
  const { page = 1, pageSize = 20, origin, era } = req.query;
  const offset = (page - 1) * pageSize;

  let where = [];
  let params = [];
  if (origin) { where.push('origin = ?'); params.push(origin); }
  if (era) { where.push('era = ?'); params.push(era); }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const models = db.prepare(`
    SELECT * FROM chariot_models ${whereSql}
    ORDER BY base_mass DESC
    LIMIT ? OFFSET ?
  `).all([...params, parseInt(pageSize), offset]);

  const total = db.prepare(`SELECT COUNT(*) as cnt FROM chariot_models ${whereSql}`).get(params).cnt;

  res.sendPaginated(models.map(m => ({
    ...m,
    historical_battles: JSON.parse(m.historical_battles || '[]')
  })), parseInt(page), parseInt(pageSize), total);
});

router.get('/:id', (req, res) => {
  const model = db.prepare('SELECT * FROM chariot_models WHERE id = ?').get(req.params.id);
  if (!model) return res.sendError(404, 'NOT_FOUND', '战车型号不存在');

  res.sendSuccess({
    ...model,
    historical_battles: JSON.parse(model.historical_battles || '[]')
  });
});

router.post('/', validateRequest({
  body: {
    name: { required: true, type: 'string' },
    origin: { required: true, type: 'string' },
    era: { required: true, type: 'string' },
    base_mass: { required: true, type: 'number', min: 200, max: 2000 }
  }
}), (req, res) => {
  const { name, origin, era, description, base_mass, base_armor, base_speed_max,
          base_weapon_power, base_blade_length, crew_count, horse_count } = req.body;

  const result = db.prepare(`
    INSERT INTO chariot_models
    (name, origin, era, description, base_mass, base_armor, base_speed_max,
     base_weapon_power, base_blade_length, crew_count, horse_count, historical_battles)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]')
  `).run(
    name, origin, era, description || '',
    base_mass || 500, base_armor || 50, base_speed_max || 12,
    base_weapon_power || 30, base_blade_length || 1.2,
    crew_count || 3, horse_count || 2
  );

  logger.info('创建战车型号', { id: result.lastInsertRowid, name });
  res.sendSuccess({ id: result.lastInsertRowid }, '战车型号创建成功');
});

module.exports = router;
