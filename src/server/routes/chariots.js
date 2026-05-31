const { Router } = require('express');
const { getDb } = require('../utils/database');
const { validateRequest } = require('../middleware');
const logger = require('../utils/logger');

const router = Router();
const db = getDb();

router.get('/', (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  const offset = (page - 1) * pageSize;

  const chariots = db.prepare(`
    SELECT c.*, cm.name as model_name, cm.origin, cm.era
    FROM chariots c
    LEFT JOIN chariot_models cm ON c.model_id = cm.id
    ORDER BY c.created_at DESC
    LIMIT ? OFFSET ?
  `).all(parseInt(pageSize), offset);

  const total = db.prepare('SELECT COUNT(*) as cnt FROM chariots').get().cnt;

  res.sendPaginated(chariots, parseInt(page), parseInt(pageSize), total);
});

router.get('/:id', (req, res) => {
  const chariot = db.prepare(`
    SELECT c.*, cm.name as model_name, cm.origin, cm.era, cm.description as model_description
    FROM chariots c
    LEFT JOIN chariot_models cm ON c.model_id = cm.id
    WHERE c.id = ?
  `).get(req.params.id);

  if (!chariot) return res.sendError(404, 'NOT_FOUND', '战车不存在');
  res.sendSuccess(chariot);
});

router.post('/', validateRequest({
  body: {
    name: { type: 'string' },
    mass: { type: 'number', min: 200, max: 2000 },
    armor: { type: 'number', min: 0, max: 200 }
  }
}), (req, res) => {
  const { model_id, name, mass, armor, speed_max, weapon_power, blade_length,
          weapon_angle, wheel_radius, commander_name, campaign } = req.body;

  let params;
  if (model_id) {
    const model = db.prepare('SELECT * FROM chariot_models WHERE id = ?').get(model_id);
    if (!model) return res.sendError(400, 'INVALID_MODEL', '战车型号不存在');
    params = [
      model_id, name || model.name, mass || model.base_mass, armor || model.base_armor,
      speed_max || model.base_speed_max, weapon_angle || 0, weapon_power || model.base_weapon_power,
      wheel_radius || 0.5, blade_length || model.base_blade_length, commander_name || null, campaign || null
    ];
  } else {
    params = [
      null, name || '战车', mass || 500, armor || 50,
      speed_max || 12, weapon_angle || 0, weapon_power || 30,
      wheel_radius || 0.5, blade_length || 1.2, commander_name || null, campaign || null
    ];
  }

  const result = db.prepare(`
    INSERT INTO chariots
    (model_id, name, mass, armor, speed_max, weapon_angle, weapon_power, wheel_radius, blade_length,
     commander_name, campaign)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(...params);

  logger.info('创建战车', { id: result.lastInsertRowid, name: params[1], mass: params[2] });
  res.sendSuccess({ id: result.lastInsertRowid }, '战车创建成功');
});

router.put('/:id', validateRequest({
  body: {
    mass: { type: 'number', min: 200, max: 2000 },
    armor: { type: 'number', min: 0, max: 200 }
  }
}), (req, res) => {
  const chariot = db.prepare('SELECT * FROM chariots WHERE id = ?').get(req.params.id);
  if (!chariot) return res.sendError(404, 'NOT_FOUND', '战车不存在');

  const { mass, armor, speed_max, weapon_power, blade_length, weapon_angle,
          name, commander_name, campaign } = req.body;

  db.prepare(`
    UPDATE chariots SET
      mass = COALESCE(?, mass),
      armor = COALESCE(?, armor),
      speed_max = COALESCE(?, speed_max),
      weapon_power = COALESCE(?, weapon_power),
      blade_length = COALESCE(?, blade_length),
      weapon_angle = COALESCE(?, weapon_angle),
      name = COALESCE(?, name),
      commander_name = COALESCE(?, commander_name),
      campaign = COALESCE(?, campaign)
    WHERE id = ?
  `).run(
    mass, armor, speed_max, weapon_power, blade_length, weapon_angle,
    name, commander_name, campaign, req.params.id
  );

  logger.info('更新战车', { id: req.params.id });
  res.sendSuccess({ id: req.params.id }, '战车更新成功');
});

module.exports = router;
