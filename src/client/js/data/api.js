const API_BASE = '/api';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error?.message || `请求失败: ${response.status}`);
  }

  return data;
}

const ChariotModelsAPI = {
  getAll(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/chariot-models${query ? `?${query}` : ''}`);
  },

  getById(id) {
    return request(`/chariot-models/${id}`);
  },

  create(data) {
    return request('/chariot-models', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }
};

const ChariotsAPI = {
  getAll(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/chariots${query ? `?${query}` : ''}`);
  },

  getById(id) {
    return request(`/chariots/${id}`);
  },

  create(data) {
    return request('/chariots', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  update(id, data) {
    return request(`/chariots/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }
};

const BattlesAPI = {
  getAll(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/battles${query ? `?${query}` : ''}`);
  },

  getById(id) {
    return request(`/battles/${id}`);
  },

  getImpacts(id) {
    return request(`/battles/${id}/impacts`);
  },

  getForceCurve(id) {
    return request(`/battles/${id}/force-curve`);
  },

  getAnalysis(id) {
    return request(`/battles/${id}/analysis`);
  },

  save(data) {
    return request('/battles', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }
};

const MechanicsAPI = {
  getAnalysis(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/mechanics/analysis${query ? `?${query}` : ''}`);
  },

  getImpactByMass() {
    return request('/mechanics/impact-by-mass');
  },

  getEnergySummary() {
    return request('/mechanics/energy-summary');
  },

  getTacticalRecommendations(params) {
    const query = new URLSearchParams(params).toString();
    return request(`/mechanics/tactics/recommendations${query ? `?${query}` : ''}`);
  },

  getBattleForceCurve(id) {
    return request(`/mechanics/battle/${id}/force-curve`);
  },

  getBattleAnalysis(id) {
    return request(`/mechanics/battle/${id}/analysis`);
  },

  getTerrainEffectiveness() {
    return request('/mechanics/terrain-effectiveness');
  },

  getTrends(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/mechanics/trends${query ? `?${query}` : ''}`);
  }
};

const LeaderboardAPI = {
  getAll(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/leaderboard${query ? `?${query}` : ''}`);
  },

  getByOrigin() {
    return request('/leaderboard/by-origin');
  },

  getByEra() {
    return request('/leaderboard/by-era');
  },

  getByModel() {
    return request('/leaderboard/by-model');
  },

  getChampions() {
    return request('/leaderboard/champions');
  }
};

if (typeof window !== 'undefined') {
  window.ChariotModelsAPI = ChariotModelsAPI;
  window.ChariotsAPI = ChariotsAPI;
  window.BattlesAPI = BattlesAPI;
  window.MechanicsAPI = MechanicsAPI;
  window.LeaderboardAPI = LeaderboardAPI;
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ChariotModelsAPI,
    ChariotsAPI,
    BattlesAPI,
    MechanicsAPI,
    LeaderboardAPI
  };
}
