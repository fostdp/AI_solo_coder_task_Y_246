const assert = require('assert');
const http = require('http');

const API_BASE = 'http://127.0.0.1:3000/api';

function request(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      API_BASE + path,
      {
        method,
        headers: data
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
          : {}
      },
      (res) => {
        let responseBody = '';
        res.on('data', (c) => (responseBody += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(responseBody) });
          } catch (e) {
            resolve({ status: res.statusCode, body: responseBody, parseError: e.message });
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

let testResults = { passed: 0, failed: 0, tests: [] };

function test(name, fn) {
  try {
    fn();
    testResults.passed++;
    testResults.tests.push({ name, passed: true });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    testResults.failed++;
    testResults.tests.push({ name, passed: false, error: e.message });
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${e.message}`);
  }
}

async function runTests() {
  console.log('\n========================================');
  console.log('API 契约测试');
  console.log('========================================\n');

  console.log('1. 统一响应格式测试');
  console.log('----------------------------------------');
  let res = await request('/chariot-models?pageSize=1');
  test('响应包含success字段', () => assert.strictEqual(res.body.success, true));
  test('响应包含data字段', () => assert.ok(res.body.data !== undefined));
  test('响应包含timestamp字段', () => assert.ok(res.body.timestamp !== undefined));
  if (res.body.pagination) {
    test('分页响应包含page', () => assert.strictEqual(res.body.pagination.page, 1));
    test('分页响应包含pageSize', () => assert.strictEqual(res.body.pagination.pageSize, 1));
    test('分页响应包含total', () => assert.ok(res.body.pagination.total >= 0));
    test('分页响应包含totalPages', () => assert.ok(res.body.pagination.totalPages >= 0));
  }

  console.log('\n2. 战车型号API测试');
  console.log('----------------------------------------');
  res = await request('/chariot-models?pageSize=5');
  test('GET /chariot-models 返回200', () => assert.strictEqual(res.status, 200));
  test('战车型号数据包含5个初始型号', () => assert.ok(res.body.pagination.total >= 5));
  test('返回数据包含origin字段', () => assert.ok(res.body.data[0].origin !== undefined));
  test('返回数据包含era字段', () => assert.ok(res.body.data[0].era !== undefined));
  test('返回数据包含base_mass字段', () => assert.ok(res.body.data[0].base_mass !== undefined));

  const firstModel = res.body.data[0];
  res = await request(`/chariot-models/${firstModel.id}`);
  test('GET /chariot-models/:id 返回200', () => assert.strictEqual(res.status, 200));
  test('型号详情包含historical_battles字段', () =>
    assert.ok(Array.isArray(res.body.data.historical_battles)));

  console.log('\n3. 战车API测试');
  console.log('----------------------------------------');
  res = await request('/chariots?pageSize=1');
  test('GET /chariots 返回200', () => assert.strictEqual(res.status, 200));

  const newChariot = {
    model_id: firstModel.id,
    name: '测试战车',
    mass: 600,
    armor: 60
  };
  res = await request('/chariots', 'POST', newChariot);
  test('POST /chariots 返回200', () => assert.strictEqual(res.status, 200));
  test('创建战车返回成功消息', () => assert.strictEqual(res.body.success, true));
  const createdId = res.body.data?.id;
  test('创建战车返回id', () => assert.ok(createdId > 0));

  res = await request(`/chariots/${createdId}`, 'PUT', { armor: 70 });
  test('PUT /chariots/:id 更新装甲成功', () => assert.strictEqual(res.status, 200));

  console.log('\n4. 战斗API测试');
  console.log('----------------------------------------');
  const battleData = {
    chariot_id: createdId,
    score: 300,
    enemies_defeated: 12,
    damage_dealt: 450,
    damage_received: 55,
    chariot_health_remaining: 45,
    wave_reached: 6,
    total_impact_energy: 58.5,
    max_impact_force: 210,
    avg_impact_force: 78,
    total_impact_count: 18,
    total_fire_count: 15,
    fire_accuracy: 62,
    soft_ground_ratio: 35,
    battle_duration: 4200,
    chariot_mass: 650,
    snapshot: { physics: { impactRecords: [
      { time: 100, force: 85, energy: 3.2, enemyType: 'infantry', terrain: '硬地', killed: true },
      { time: 250, force: 120, energy: 4.8, enemyType: 'cavalry', terrain: '软土', killed: false }
    ] } }
  };

  res = await request('/battles', 'POST', battleData);
  test('POST /battles 保存战斗记录成功', () => assert.strictEqual(res.status, 200));
  test('战斗记录返回total_impact_energy字段', () =>
    assert.strictEqual(res.body.data.total_impact_energy, 58.5));
  test('战斗记录返回max_impact_force字段', () =>
    assert.strictEqual(res.body.data.max_impact_force, 210));

  const battleId = res.body.data.id;
  test('战斗记录返回id', () => assert.ok(battleId > 0));

  res = await request(`/battles/${battleId}/impacts`);
  test('GET /battles/:id/impacts 返回冲击记录', () => assert.strictEqual(res.status, 200));
  test('冲击记录数量正确', () => assert.strictEqual(res.body.data.length, 2));

  res = await request(`/battles/${battleId}/force-curve`);
  test('GET /battles/:id/force-curve 返回力曲线数据', () => assert.strictEqual(res.status, 200));
  test('力曲线包含timeSeries数据', () => assert.ok(Array.isArray(res.body.data.timeSeries)));

  res = await request(`/battles/${battleId}/analysis`);
  test('GET /battles/:id/analysis 返回战术分析', () => assert.strictEqual(res.status, 200));
  test('战术分析包含performanceRating', () =>
    assert.ok(res.body.data.performanceRating !== undefined));
  test('战术分析包含recommendations', () =>
    assert.ok(Array.isArray(res.body.data.recommendations)));

  console.log('\n5. 力学分析API测试');
  console.log('----------------------------------------');
  res = await request('/mechanics/analysis');
  test('GET /mechanics/analysis 返回200', () => assert.strictEqual(res.status, 200));
  test('分析数据包含total_impact_energy字段', () =>
    assert.ok(res.body.data[0].total_impact_energy !== undefined));

  res = await request('/mechanics/impact-by-mass');
  test('GET /mechanics/impact-by-mass 返回200', () => assert.strictEqual(res.status, 200));
  test('返回数据为数组', () => assert.ok(Array.isArray(res.body.data)));

  res = await request('/mechanics/tactics/recommendations?mass=650&terrain=硬地&wave=3');
  test('GET /mechanics/tactics/recommendations 返回200', () =>
    assert.strictEqual(res.status, 200));
  test('战术推荐包含matchScore', () =>
    assert.ok(res.body.data.recommendations[0].matchScore !== undefined));

  res = await request('/mechanics/terrain-effectiveness');
  test('GET /mechanics/terrain-effectiveness 返回200', () =>
    assert.strictEqual(res.status, 200));

  res = await request('/mechanics/trends?days=7');
  test('GET /mechanics/trends 返回200', () => assert.strictEqual(res.status, 200));

  console.log('\n6. 排行榜API测试');
  console.log('----------------------------------------');
  res = await request('/leaderboard?pageSize=10');
  test('GET /leaderboard 返回200', () => assert.strictEqual(res.status, 200));

  res = await request('/leaderboard/by-origin');
  test('GET /leaderboard/by-origin 返回200', () => assert.strictEqual(res.status, 200));

  res = await request('/leaderboard/champions');
  test('GET /leaderboard/champions 返回200', () => assert.strictEqual(res.status, 200));
  test('冠军数据包含4个类别', () => assert.strictEqual(res.body.data.length, 4));

  console.log('\n7. 参数验证测试');
  console.log('----------------------------------------');
  res = await request('/chariots', 'POST', { name: '测试', mass: 50 });
  test('mass参数低于最小值返回400', () => assert.strictEqual(res.status, 400));

  res = await request('/chariots', 'POST', { name: '测试', mass: 3000 });
  test('mass参数高于最大值返回400', () => assert.strictEqual(res.status, 400));

  res = await request('/battles', 'POST', { score: 100 });
  test('缺少chariot_id返回400', () => assert.strictEqual(res.status, 400));

  res = await request('/chariots/999999');
  test('不存在的战车返回404', () => assert.strictEqual(res.status, 404));
  test('404响应包含error.code', () =>
    assert.strictEqual(res.body.error?.code, 'NOT_FOUND'));

  console.log('\n========================================');
  console.log('测试结果汇总');
  console.log('========================================');
  console.log(`  通过: ${testResults.passed}`);
  console.log(`  失败: ${testResults.failed}`);
  console.log(`  总数: ${testResults.passed + testResults.failed}`);
  console.log(`  通过率: ${((testResults.passed / (testResults.passed + testResults.failed)) * 100).toFixed(1)}%`);

  if (testResults.failed > 0) {
    console.log('\n失败用例:');
    testResults.tests
      .filter((t) => !t.passed)
      .forEach((t, i) => {
        console.log(`  ${i + 1}. ${t.name}`);
        console.log(`     ${t.error}`);
      });
  }

  console.log('');
  process.exit(testResults.failed > 0 ? 1 : 0);
}

runTests().catch((e) => {
  console.error('测试执行错误:', e);
  process.exit(1);
});
