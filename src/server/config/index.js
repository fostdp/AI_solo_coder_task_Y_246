module.exports = {
  server: {
    port: parseInt(process.env.PORT, 10) || 3000,
    host: process.env.HOST || 'localhost',
    env: process.env.NODE_ENV || 'development'
  },
  database: {
    path: process.env.DB_PATH || './data/chariot_war.db',
    journalMode: process.env.DB_JOURNAL_MODE || 'WAL',
    foreignKeys: process.env.DB_FOREIGN_KEYS || 'ON'
  },
  game: {
    maxWaves: parseInt(process.env.GAME_MAX_WAVES, 10) || 20,
    defaultChariotId: parseInt(process.env.GAME_DEFAULT_CHARIOT_ID, 10) || 1,
    impactHistorySize: parseInt(process.env.GAME_IMPACT_HISTORY_SIZE, 10) || 200
  },
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || './logs/server.log'
  },
  api: {
    version: 'v1',
    prefix: '/api/v1',
    rateLimit: {
      windowMs: 15 * 60 * 1000,
      max: 100
    }
  }
};
