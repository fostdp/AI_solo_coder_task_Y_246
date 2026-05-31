require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');

const config = require('./config');
const logger = require('./utils/logger');
const { initDatabase } = require('./utils/database');
const {
  errorHandler,
  notFoundHandler,
  responseHandler,
  corsHandler
} = require('./middleware');

const chariotModelsRouter = require('./routes/chariotModels');
const chariotsRouter = require('./routes/chariots');
const battlesRouter = require('./routes/battles');
const mechanicsRouter = require('./routes/mechanics');
const leaderboardRouter = require('./routes/leaderboard');

const app = express();

const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const logsDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

initDatabase();

app.use(corsHandler);
app.use(responseHandler);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, '../../public')));
app.use('/assets', express.static(path.join(__dirname, '../../src/client')));

app.use('/health', (req, res) => {
  res.sendSuccess({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: config.server.env,
    version: '1.0.0'
  });
});

const apiPrefix = '/api';
app.use(`${apiPrefix}/chariot-models`, chariotModelsRouter);
app.use(`${apiPrefix}/chariots`, chariotsRouter);
app.use(`${apiPrefix}/battles`, battlesRouter);
app.use(`${apiPrefix}/mechanics`, mechanicsRouter);
app.use(`${apiPrefix}/leaderboard`, leaderboardRouter);

app.get(`${apiPrefix}`, (req, res) => {
  res.sendSuccess({
    name: '古代战车作战模拟 API',
    version: '1.0.0',
    endpoints: {
      '/chariot-models': '战车型号管理',
      '/chariots': '战车实例管理',
      '/battles': '战斗记录管理',
      '/mechanics': '力学分析',
      '/leaderboard': '排行榜'
    },
    documentation: '见 /docs 目录'
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = config.server.port;
app.listen(PORT, () => {
  logger.info(`古代战车作战模拟服务器启动`, {
    port: PORT,
    env: config.server.env,
    url: `http://${config.server.host}:${PORT}`
  });
  console.log(`⚔️  古代战车作战模拟服务器运行在 http://localhost:${PORT}`);
  console.log(`📊 API 文档: http://localhost:${PORT}/api`);
});

module.exports = app;
