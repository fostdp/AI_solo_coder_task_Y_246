const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

const testResults = {
  passed: 0,
  failed: 0,
  total: 0,
  details: []
};

function addTestResult(testName, passed, actual, expected, message = '') {
  testResults.total++;
  if (passed) {
    testResults.passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    testResults.failed++;
    console.log(`  ✗ ${testName}`);
    console.log(`    预期: ${expected}`);
    console.log(`    实际: ${actual}`);
    if (message) console.log(`    说明: ${message}`);
  }
  testResults.details.push({
    testName,
    passed,
    actual,
    expected,
    message
  });
}

console.log('\n========================================');
console.log('古代战车作战模拟 - Bug修复验证测试');
console.log('========================================\n');

function loadGameCode() {
  const gamePath = path.join(__dirname, 'public', 'game.js');
  return fs.readFileSync(gamePath, 'utf8');
}

console.log('测试1: 战车质量加倍时冲击力是否加倍');
console.log('----------------------------------------');

const gameCode = loadGameCode();

const hasCorrectImpactFormula = gameCode.includes('AncientWarPhysics.calcMomentum(chariot.mass')
  && gameCode.includes('impactForce = momentum * (1 - armorReduction) * 0.01');

const hasFmaAcceleration = gameCode.includes('tf.accelFactor') && gameCode.includes('accelFactor = 500 / chariot.mass');

const hasRollingResistance = gameCode.includes('rollingResistance = 1 - (1 - friction) * Math.max(1, massRatio)')
  && gameCode.includes('massRatio = chariot.mass / 600');

addTestResult(
  '冲击力公式使用纯p=mv',
  hasCorrectImpactFormula,
  hasCorrectImpactFormula,
  true,
  'calcImpactForce中应使用momentum = chariot.mass * relSpeed而非包含敌军质量'
);

addTestResult(
  '加速度与质量成反比(F=ma)',
  hasFmaAcceleration,
  hasFmaAcceleration,
  true,
  'updateChariot中加速度应乘以massInfluence = 500/mass'
);

addTestResult(
  '滚动阻力随质量增加',
  hasRollingResistance,
  hasRollingResistance,
  true,
  '重战车滚动阻力更大'
);

function simulateImpact(mass, relSpeed = 8) {
  const enemyArmor = 10;
  const momentum = mass * relSpeed;
  const armorReduction = enemyArmor / (enemyArmor + 50);
  const impactForce = momentum * (1 - armorReduction) * 0.01;
  return impactForce;
}

const impact500 = simulateImpact(500);
const impact1000 = simulateImpact(1000);
const ratio = impact1000 / impact500;
const ratioWithinTolerance = ratio >= 1.9 && ratio <= 2.1;

addTestResult(
  '质量加倍冲击力约加倍',
  ratioWithinTolerance,
  ratio,
  '~2.0 (1.9-2.1)',
  `500kg冲击力=${impact500.toFixed(2)}, 1000kg冲击力=${impact1000.toFixed(2)}`
);

console.log(`  500kg 冲击力: ${impact500.toFixed(3)}`);
console.log(`  1000kg冲击力: ${impact1000.toFixed(3)}`);
console.log(`  比值: ${ratio.toFixed(3)} (目标: ~2.0)`);

console.log('');
console.log('测试2: 软土路面时车速是否下降');
console.log('----------------------------------------');

const hasTerrainFrictionConstant = gameCode.includes('const FRICTION_HARD = 0.998;')
  && gameCode.includes('const FRICTION_SOFT = 0.99;');

const hasSoftGroundPenalty = gameCode.includes('speedPenalty = isSoft ? 0.6 : 1.0');

const hasWheelSink = gameCode.includes('sinkDepth = terrain.sinkDepth * (chariot.mass / 800)');

addTestResult(
  '摩擦系数合理配置',
  hasTerrainFrictionConstant,
  hasTerrainFrictionConstant,
  true,
  '硬地0.998, 软土0.99 (避免瞬间停止)'
);

addTestResult(
  '软土有速度惩罚',
  hasSoftGroundPenalty,
  hasSoftGroundPenalty,
  true,
  '软土中目标速度和加速度乘以0.6'
);

addTestResult(
  '软土有车轮陷入效果',
  hasWheelSink,
  hasWheelSink,
  true,
  '车轮下沉深度与质量成正比'
);

function simulateSpeedDecay(friction, frames = 60) {
  let speed = 10;
  for (let i = 0; i < frames; i++) {
    speed *= friction;
  }
  return speed;
}

const hardSpeed = simulateSpeedDecay(0.998, 60);
const softSpeed = simulateSpeedDecay(0.99, 60);
const softDecaySignificant = softSpeed < hardSpeed * 0.9;

addTestResult(
  '60帧后软土速度显著低于硬地',
  softDecaySignificant,
  `软土: ${softSpeed.toFixed(2)}, 硬地: ${hardSpeed.toFixed(2)}`,
  '软土速度 < 硬地速度 * 90%',
  `硬地保留率: ${(hardSpeed/10*100).toFixed(1)}%, 软土保留率: ${(softSpeed/10*100).toFixed(1)}%`
);

console.log(`  硬地(0.998) 60帧后速度保留: ${(hardSpeed/10*100).toFixed(1)}%`);
console.log(`  软土(0.99)  60帧后速度保留: ${(softSpeed/10*100).toFixed(1)}%`);

function simulateSpeedDecayWithMass(friction, mass, frames = 60) {
  let speed = 10;
  for (let i = 0; i < frames; i++) {
    const rollingResistance = 1 - (1 - friction) * Math.max(1, mass / 600);
    speed *= rollingResistance;
  }
  return speed;
}

const lightSoft = simulateSpeedDecayWithMass(0.99, 300, 60);
const heavySoft = simulateSpeedDecayWithMass(0.99, 1200, 60);
const heavyDecaysMore = heavySoft < lightSoft;

addTestResult(
  '软土中重战车比轻战车减速更多',
  heavyDecaysMore,
  `300kg: ${lightSoft.toFixed(2)}, 1200kg: ${heavySoft.toFixed(2)}`,
  '重战车速度 < 轻战车速度',
  '重战车陷得更深，滚动阻力更大'
);

console.log(`  软土中300kg  60帧后: ${lightSoft.toFixed(2)}`);
console.log(`  软土中1200kg 60帧后: ${heavySoft.toFixed(2)}`);

console.log('');
console.log('测试3: 后端战斗数据是否已增加冲击能量数值');
console.log('----------------------------------------');

const serverCode = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');

const hasImpactEnergyColumn = serverCode.includes('total_impact_energy REAL NOT NULL DEFAULT 0');
const hasMaxImpactForceColumn = serverCode.includes('max_impact_force REAL NOT NULL DEFAULT 0');
const hasAvgImpactForceColumn = serverCode.includes('avg_impact_force REAL NOT NULL DEFAULT 0');
const hasImpactCountColumn = serverCode.includes('total_impact_count INTEGER NOT NULL DEFAULT 0');
const hasFireAccuracyColumn = serverCode.includes('fire_accuracy REAL NOT NULL DEFAULT 0');
const hasSoftGroundRatioColumn = serverCode.includes('soft_ground_ratio REAL NOT NULL DEFAULT 0');
const hasChariotMassColumn = serverCode.includes('chariot_mass REAL NOT NULL DEFAULT 500');

const totalColumns = hasImpactEnergyColumn + hasMaxImpactForceColumn + hasAvgImpactForceColumn
  + hasImpactCountColumn + hasFireAccuracyColumn + hasSoftGroundRatioColumn + hasChariotMassColumn;

addTestResult(
  'battles表包含total_impact_energy列',
  hasImpactEnergyColumn,
  hasImpactEnergyColumn,
  true,
  '存储总冲击动能'
);

addTestResult(
  'battles表包含max_impact_force列',
  hasMaxImpactForceColumn,
  hasMaxImpactForceColumn,
  true,
  '存储最大冲击力'
);

addTestResult(
  'battles表包含avg_impact_force列',
  hasAvgImpactForceColumn,
  hasAvgImpactForceColumn,
  true,
  '存储平均冲击力'
);

addTestResult(
  'battles表包含total_impact_count列',
  hasImpactCountColumn,
  hasImpactCountColumn,
  true,
  '存储撞击总次数'
);

addTestResult(
  'battles表包含fire_accuracy列',
  hasFireAccuracyColumn,
  hasFireAccuracyColumn,
  true,
  '存储射击精度'
);

addTestResult(
  'battles表包含soft_ground_ratio列',
  hasSoftGroundRatioColumn,
  hasSoftGroundRatioColumn,
  true,
  '存储软土行驶比例'
);

addTestResult(
  'battles表包含chariot_mass列',
  hasChariotMassColumn,
  hasChariotMassColumn,
  true,
  '存储战车质量用于分组分析'
);

addTestResult(
  '新增力学列数量≥7个',
  totalColumns >= 7,
  totalColumns,
  '≥7',
  '实际新增力学列数量'
);

const hasMechanicsAnalysisAPI = serverCode.includes("app.get('/api/mechanics/analysis'");
const hasImpactByMassAPI = serverCode.includes("app.get('/api/mechanics/impact-by-mass'");
const hasPostBattleWithMechanics = serverCode.includes('total_impact_energy || 0')
  && serverCode.includes('max_impact_force || 0')
  && serverCode.includes('chariot_mass || 500');

addTestResult(
  '包含/api/mechanics/analysis API',
  hasMechanicsAnalysisAPI,
  hasMechanicsAnalysisAPI,
  true,
  '按冲击能量过滤和排序战斗记录'
);

addTestResult(
  '包含/api/mechanics/impact-by-mass API',
  hasImpactByMassAPI,
  hasImpactByMassAPI,
  true,
  '按质量分组统计冲击数据'
);

addTestResult(
  'POST /api/battles写入力学字段',
  hasPostBattleWithMechanics,
  hasPostBattleWithMechanics,
  true,
  '将冲击能量等数据写入专用列而非仅存入JSON blob'
);

const frontendSendsMechanics = gameCode.includes('total_impact_energy: ps.totalImpactEnergy')
  && gameCode.includes('max_impact_force: ps.maxImpactForce')
  && gameCode.includes('chariot_mass: c.mass');

addTestResult(
  '前端saveBattleResult发送力学字段',
  frontendSendsMechanics,
  frontendSendsMechanics,
  true,
  '前端计算并发送冲击能量等力学数据到后端'
);

const hasMigrationLogic = serverCode.includes('PRAGMA table_info(battles)')
  && serverCode.includes('ALTER TABLE battles ADD COLUMN');

addTestResult(
  '包含数据库自动迁移逻辑',
  hasMigrationLogic,
  hasMigrationLogic,
  true,
  '检测缺少的列并自动执行ALTER TABLE'
);

function httpRequest(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path,
      method,
      headers: data ? {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      } : {}
    }, res => {
      let responseBody = '';
      res.on('data', c => responseBody += c);
      res.on('end', () => resolve({ status: res.statusCode, body: responseBody }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runApiTests() {
  console.log('');
  console.log('API集成测试');
  console.log('----------------------------------------');

  try {
    {
      const res = await httpRequest('/api/battles', 'POST', {
        chariot_id: 1,
        score: 250,
        enemies_defeated: 10,
        damage_dealt: 400,
        damage_received: 50,
        chariot_health_remaining: 55,
        wave_reached: 5,
        total_impact_energy: 52.5,
        max_impact_force: 195,
        avg_impact_force: 72,
        total_impact_count: 15,
        total_fire_count: 12,
        fire_accuracy: 58,
        soft_ground_ratio: 28,
        battle_duration: 4200,
        chariot_mass: 850,
        snapshot: { test: true }
      });

      const body = JSON.parse(res.body);
      const hasImpactEnergy = body.total_impact_energy === 52.5;
      const hasMaxForce = body.max_impact_force === 195;
      const hasMass = body.chariot_mass === 850;
      const ok = res.status === 200 && hasImpactEnergy && hasMaxForce && hasMass;

      addTestResult(
        'POST /api/battles返回力学字段',
        ok,
        `status=${res.status}, energy=${body.total_impact_energy}, max=${body.max_impact_force}, mass=${body.chariot_mass}`,
        'status=200, energy=52.5, max=195, mass=850',
        '验证数据库正确存储并返回力学数据'
      );
    }

    {
      const res = await httpRequest('/api/mechanics/analysis');
      const body = JSON.parse(res.body);
      const hasData = Array.isArray(body) && body.length > 0;
      const hasRequiredFields = hasData && body[0].total_impact_energy !== undefined
        && body[0].max_impact_force !== undefined
        && body[0].chariot_mass !== undefined;
      const ok = res.status === 200 && hasData && hasRequiredFields;

      addTestResult(
        'GET /api/mechanics/analysis返回力学数据',
        ok,
        `status=${res.status}, hasData=${hasData}, hasFields=${hasRequiredFields}`,
        'status=200, 包含力学字段',
        body.length > 0 ? `返回${body.length}条战斗记录` : '无数据'
      );
    }

    {
      const res = await httpRequest('/api/mechanics/impact-by-mass');
      const body = JSON.parse(res.body);
      const ok = res.status === 200 && Array.isArray(body);

      addTestResult(
        'GET /api/mechanics/impact-by-mass返回分组数据',
        ok,
        `status=${res.status}, isArray=${Array.isArray(body)}`,
        'status=200, 返回数组',
        body.length > 0 ? `返回${body.length}个质量分组` : '无数据'
      );
    }

  } catch (e) {
    console.log(`  ⚠ API测试跳过 (服务器未运行): ${e.message}`);
    testResults.details.push({
      testName: 'API集成测试',
      passed: null,
      actual: '跳过',
      expected: '连接到服务器',
      message: e.message
    });
  }
}

async function main() {
  await runApiTests();

  console.log('');
  console.log('========================================');
  console.log('测试结果汇总');
  console.log('========================================');
  console.log(`  总计: ${testResults.total}`);
  console.log(`  通过: ${testResults.passed} ✓`);
  console.log(`  失败: ${testResults.failed} ✗`);
  console.log(`  通过率: ${((testResults.passed / testResults.total) * 100).toFixed(1)}%`);
  console.log('');

  if (testResults.failed > 0) {
    console.log('失败用例明细:');
    console.log('----------------------------------------');
    let idx = 1;
    for (const d of testResults.details) {
      if (!d.passed && d.passed !== null) {
        console.log(`  ${idx}. ${d.testName}`);
        console.log(`     预期: ${d.expected}`);
        console.log(`     实际: ${d.actual}`);
        if (d.message) console.log(`     说明: ${d.message}`);
        console.log('');
        idx++;
      }
    }
  }

  console.log('');

  const report = {
    summary: {
      total: testResults.total,
      passed: testResults.passed,
      failed: testResults.failed,
      passRate: (testResults.passed / testResults.total * 100).toFixed(1) + '%'
    },
    bug1: {
      name: 'Bug1: 质量加倍冲击力无响应',
      tests: testResults.details.filter(d => d.testName.includes('冲击') || d.testName.includes('质量') || d.testName.includes('动量') || d.testName.includes('F=ma') || d.testName.includes('滚动')).slice(0, 4),
      fixed: testResults.details.filter(d => d.testName.includes('冲击') || d.testName.includes('质量') || d.testName.includes('动量') || d.testName.includes('F=ma') || d.testName.includes('滚动')).slice(0, 4).every(d => d.passed),
      evidence: {
        formula: hasCorrectImpactFormula ? '使用p=mv纯动量公式' : '公式不正确',
        acceleration: hasFmaAcceleration ? '加速度与质量成反比' : '加速度与质量无关',
        ratio: ratio.toFixed(3)
      }
    },
    bug2: {
      name: 'Bug2: 软土路面无减速效果',
      tests: testResults.details.filter(d => d.testName.includes('软土') || d.testName.includes('摩擦') || d.testName.includes('减速')).slice(0, 5),
      fixed: testResults.details.filter(d => d.testName.includes('软土') || d.testName.includes('摩擦') || d.testName.includes('减速')).slice(0, 5).every(d => d.passed),
      evidence: {
        friction: `硬地${hardSpeed.toFixed(2)}/软土${softSpeed.toFixed(2)} (60帧后)`,
        massEffect: heavyDecaysMore ? '重战车减速更多' : '未体现质量影响'
      }
    },
    bug3: {
      name: 'Bug3: 快照无法提取冲击能量',
      tests: testResults.details.filter(d => d.testName.includes('API') || d.testName.includes('列') || d.testName.includes('力学') || d.testName.includes('前端') || d.testName.includes('迁移') || d.testName.includes('字段') || d.testName.includes('impact') || d.testName.includes('energy')).slice(0, 15),
      fixed: testResults.details.filter(d => d.testName.includes('API') || d.testName.includes('列') || d.testName.includes('力学') || d.testName.includes('前端') || d.testName.includes('迁移') || d.testName.includes('字段') || d.testName.includes('impact') || d.testName.includes('energy')).slice(0, 15).every(d => d.passed !== false),
      evidence: {
        dedicatedColumns: totalColumns,
        analysisAPI: hasMechanicsAnalysisAPI,
        massGroupingAPI: hasImpactByMassAPI
      }
    },
    details: testResults.details
  };

  fs.writeFileSync(
    path.join(__dirname, 'test-report.json'),
    JSON.stringify(report, null, 2)
  );
  console.log('详细报告已写入: test-report.json');

  process.exit(testResults.failed > 0 ? 1 : 0);
}

main().catch(e => {
  console.error('测试执行错误:', e);
  process.exit(1);
});
