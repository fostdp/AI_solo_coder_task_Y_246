const path = require('path');
const Database = require('better-sqlite3');
const config = require('../config');
const logger = require('../utils/logger');

let db = null;

function getDbPath() {
  return path.resolve(__dirname, '../../../', config.database.path);
}

function initDatabase() {
  if (db) return db;

  const dbPath = getDbPath();
  logger.info('初始化数据库', { path: dbPath });

  db = new Database(dbPath);
  db.pragma(`journal_mode = ${config.database.journalMode}`);
  db.pragma(`foreign_keys = ${config.database.foreignKeys}`);

  createTables();
  runMigrations();
  seedInitialData();

  return db;
}

function createTables() {
  const tables = [
    `CREATE TABLE IF NOT EXISTS chariot_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      origin TEXT NOT NULL,
      era TEXT NOT NULL,
      description TEXT,
      base_mass REAL NOT NULL DEFAULT 500,
      base_armor REAL NOT NULL DEFAULT 50,
      base_speed_max REAL NOT NULL DEFAULT 12,
      base_weapon_power REAL NOT NULL DEFAULT 30,
      base_blade_length REAL NOT NULL DEFAULT 1.2,
      crew_count INTEGER NOT NULL DEFAULT 3,
      horse_count INTEGER NOT NULL DEFAULT 2,
      historical_battles TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    `CREATE TABLE IF NOT EXISTS chariots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_id INTEGER,
      name TEXT NOT NULL DEFAULT '战车',
      mass REAL NOT NULL DEFAULT 500,
      armor REAL NOT NULL DEFAULT 50,
      speed_max REAL NOT NULL DEFAULT 12,
      weapon_angle REAL NOT NULL DEFAULT 0,
      weapon_power REAL NOT NULL DEFAULT 30,
      wheel_radius REAL NOT NULL DEFAULT 0.5,
      blade_length REAL NOT NULL DEFAULT 1.2,
      commander_name TEXT,
      campaign TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (model_id) REFERENCES chariot_models(id)
    )`,

    `CREATE TABLE IF NOT EXISTS battles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chariot_id INTEGER NOT NULL,
      chariot_model_id INTEGER,
      score INTEGER NOT NULL DEFAULT 0,
      enemies_defeated INTEGER NOT NULL DEFAULT 0,
      damage_dealt REAL NOT NULL DEFAULT 0,
      damage_received REAL NOT NULL DEFAULT 0,
      chariot_health_remaining REAL NOT NULL DEFAULT 0,
      wave_reached INTEGER NOT NULL DEFAULT 0,
      total_impact_energy REAL NOT NULL DEFAULT 0,
      max_impact_force REAL NOT NULL DEFAULT 0,
      avg_impact_force REAL NOT NULL DEFAULT 0,
      total_impact_count INTEGER NOT NULL DEFAULT 0,
      total_fire_count INTEGER NOT NULL DEFAULT 0,
      fire_accuracy REAL NOT NULL DEFAULT 0,
      soft_ground_ratio REAL NOT NULL DEFAULT 0,
      battle_duration INTEGER NOT NULL DEFAULT 0,
      chariot_mass REAL NOT NULL DEFAULT 500,
      tactics_used TEXT DEFAULT '[]',
      terrain_effectiveness REAL DEFAULT 0,
      snapshot TEXT NOT NULL DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (chariot_id) REFERENCES chariots(id),
      FOREIGN KEY (chariot_model_id) REFERENCES chariot_models(id)
    )`,

    `CREATE TABLE IF NOT EXISTS battle_impacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      battle_id INTEGER NOT NULL,
      impact_time INTEGER NOT NULL,
      force REAL NOT NULL DEFAULT 0,
      energy REAL NOT NULL DEFAULT 0,
      momentum REAL NOT NULL DEFAULT 0,
      damage REAL NOT NULL DEFAULT 0,
      blade_damage REAL NOT NULL DEFAULT 0,
      self_damage REAL NOT NULL DEFAULT 0,
      enemy_type TEXT NOT NULL DEFAULT '',
      enemy_mass REAL NOT NULL DEFAULT 0,
      chariot_mass REAL NOT NULL DEFAULT 500,
      chariot_speed REAL NOT NULL DEFAULT 0,
      terrain TEXT NOT NULL DEFAULT '',
      killed INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (battle_id) REFERENCES battles(id)
    )`,

    `CREATE TABLE IF NOT EXISTS battle_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      battle_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      event_data TEXT NOT NULL DEFAULT '{}',
      timestamp REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (battle_id) REFERENCES battles(id)
    )`,

    `CREATE TABLE IF NOT EXISTS tactics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      ideal_terrain TEXT,
      min_mass REAL,
      max_mass REAL,
      preferred_speed REAL,
      weapon_angle_range TEXT DEFAULT '[]',
      effectiveness_score REAL DEFAULT 0,
      historical_usage INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ];

  tables.forEach(sql => db.exec(sql));
  logger.info('数据库表创建完成');
}

function runMigrations() {
  const migrations = [
    { table: 'chariot_models', column: 'historical_battles', type: 'TEXT DEFAULT \'[]\'' },
    { table: 'battles', column: 'total_impact_energy', type: 'REAL NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'max_impact_force', type: 'REAL NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'avg_impact_force', type: 'REAL NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'total_impact_count', type: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'total_fire_count', type: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'fire_accuracy', type: 'REAL NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'soft_ground_ratio', type: 'REAL NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'battle_duration', type: 'INTEGER NOT NULL DEFAULT 0' },
    { table: 'battles', column: 'chariot_mass', type: 'REAL NOT NULL DEFAULT 500' },
    { table: 'battles', column: 'chariot_model_id', type: 'INTEGER' },
    { table: 'battles', column: 'tactics_used', type: 'TEXT DEFAULT \'[]\'' },
    { table: 'battles', column: 'terrain_effectiveness', type: 'REAL DEFAULT 0' },
    { table: 'chariots', column: 'model_id', type: 'INTEGER' },
    { table: 'chariots', column: 'commander_name', type: 'TEXT' },
    { table: 'chariots', column: 'campaign', type: 'TEXT' }
  ];

  migrations.forEach(m => {
    try {
      const cols = db.prepare(`PRAGMA table_info(${m.table})`).all();
      if (!cols.some(c => c.name === m.column)) {
        db.exec(`ALTER TABLE ${m.table} ADD COLUMN ${m.column} ${m.type}`);
        logger.debug('迁移列', { table: m.table, column: m.column });
      }
    } catch (e) {
      logger.warn('迁移跳过', { table: m.table, column: m.column, error: e.message });
    }
  });

  logger.info('数据库迁移完成');
}

function seedInitialData() {
  const count = db.prepare('SELECT COUNT(*) as cnt FROM chariot_models').get().cnt;
  if (count > 0) return;

  const models = [
    {
      name: '秦国战车',
      origin: '秦国',
      era: '战国',
      description: '战国时期秦国标准战车，机动性强，适合冲锋陷阵',
      base_mass: 500, base_armor: 50, base_speed_max: 12,
      base_weapon_power: 30, base_blade_length: 1.2,
      crew_count: 3, horse_count: 2,
      historical_battles: JSON.stringify(['长平之战', '邯郸之战'])
    },
    {
      name: '魏国重装战车',
      origin: '魏国',
      era: '战国',
      description: '魏国重装甲战车，防御极强，适合阵地战',
      base_mass: 750, base_armor: 85, base_speed_max: 9,
      base_weapon_power: 45, base_blade_length: 1.5,
      crew_count: 4, horse_count: 3,
      historical_battles: JSON.stringify(['桂陵之战', '马陵之战'])
    },
    {
      name: '楚国轻战车',
      origin: '楚国',
      era: '战国',
      description: '楚国轻型战车，速度极快，适合迂回包抄',
      base_mass: 350, base_armor: 30, base_speed_max: 15,
      base_weapon_power: 25, base_blade_length: 1.0,
      crew_count: 2, horse_count: 2,
      historical_battles: JSON.stringify(['城濮之战', '邲之战'])
    },
    {
      name: '齐国战车',
      origin: '齐国',
      era: '春秋',
      description: '春秋时期齐国标准战车，平衡性能',
      base_mass: 450, base_armor: 45, base_speed_max: 11,
      base_weapon_power: 35, base_blade_length: 1.3,
      crew_count: 3, horse_count: 2,
      historical_battles: JSON.stringify(['长勺之战', '鞍之战'])
    },
    {
      name: '晋国战车',
      origin: '晋国',
      era: '春秋',
      description: '春秋时期晋国主力战车，综合性能优秀',
      base_mass: 550, base_armor: 60, base_speed_max: 10,
      base_weapon_power: 40, base_blade_length: 1.4,
      crew_count: 3, horse_count: 4,
      historical_battles: JSON.stringify(['城濮之战', '崤之战'])
    }
  ];

  const insertModel = db.prepare(`
    INSERT INTO chariot_models
    (name, origin, era, description, base_mass, base_armor, base_speed_max,
     base_weapon_power, base_blade_length, crew_count, horse_count, historical_battles)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  models.forEach(m => {
    insertModel.run(
      m.name, m.origin, m.era, m.description,
      m.base_mass, m.base_armor, m.base_speed_max,
      m.base_weapon_power, m.base_blade_length,
      m.crew_count, m.horse_count, m.historical_battles
    );
  });

  const insertChariot = db.prepare(`
    INSERT INTO chariots (model_id, name, mass, armor, speed_max, weapon_power, blade_length)
    VALUES (1, '秦国战车', 500, 50, 12, 30, 1.2)
  `);
  insertChariot.run();

  const tactics = [
    {
      name: '中央突破',
      description: '集中力量从敌军中央突破，分割敌阵',
      ideal_terrain: '硬地',
      min_mass: 400, max_mass: 800,
      preferred_speed: 10,
      weapon_angle_range: JSON.stringify([-15, 15]),
      effectiveness_score: 85, historical_usage: 37
    },
    {
      name: '两翼包抄',
      description: '从两侧迂回包围，适合开阔地形',
      ideal_terrain: '平原',
      min_mass: 300, max_mass: 500,
      preferred_speed: 14,
      weapon_angle_range: JSON.stringify([-45, 45]),
      effectiveness_score: 78, historical_usage: 42
    },
    {
      name: '诱敌深入',
      description: '佯装败退，引诱敌军进入伏击圈',
      ideal_terrain: '软土',
      min_mass: 350, max_mass: 600,
      preferred_speed: 12,
      weapon_angle_range: JSON.stringify([0, 30]),
      effectiveness_score: 92, historical_usage: 28
    },
    {
      name: '重锤碾压',
      description: '重型战车正面冲锋，碾压一切阻挡',
      ideal_terrain: '硬地',
      min_mass: 600, max_mass: 1200,
      preferred_speed: 8,
      weapon_angle_range: JSON.stringify([-10, 10]),
      effectiveness_score: 88, historical_usage: 19
    }
  ];

  const insertTactic = db.prepare(`
    INSERT INTO tactics
    (name, description, ideal_terrain, min_mass, max_mass, preferred_speed,
     weapon_angle_range, effectiveness_score, historical_usage)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  tactics.forEach(t => {
    insertTactic.run(
      t.name, t.description, t.ideal_terrain,
      t.min_mass, t.max_mass, t.preferred_speed,
      t.weapon_angle_range, t.effectiveness_score, t.historical_usage
    );
  });

  logger.info('初始数据填充完成', { models: models.length, tactics: tactics.length });
}

function getDb() {
  if (!db) initDatabase();
  return db;
}

module.exports = { initDatabase, getDb };
