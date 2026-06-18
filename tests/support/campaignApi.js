const { expect } = require('@playwright/test');

class CampaignApi {
  constructor(request) {
    this.request = request;
  }

  async reset(options = {}) {
    const response = await this.request.post('/api/test-controls/reset', { data: options });
    expect(response.ok()).toBeTruthy();
    return response.json();
  }

  async list(params = {}) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') query.set(key, value);
    }
    const response = await this.request.get(`/api/campaigns${query.size ? `?${query}` : ''}`);
    expect(response.ok()).toBeTruthy();
    return response.json();
  }

  async get(campaignId) {
    const response = await this.request.get(`/api/campaigns/${campaignId}`);
    expect(response.ok()).toBeTruthy();
    return response.json();
  }

  async create(payload) {
    return this.request.post('/api/campaigns', { data: payload });
  }

  async estimate(payload) {
    return this.request.post('/api/audiences/estimate', { data: payload });
  }

  async launch(campaignId) {
    return this.request.post(`/api/campaigns/${campaignId}/launch`);
  }
}

module.exports = { CampaignApi };
