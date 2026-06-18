const { test: base, expect } = require('@playwright/test');
const { CampaignApi } = require('./campaignApi');

const test = base.extend({
  campaignApi: async ({ request }, use) => {
    await use(new CampaignApi(request));
  }
});

test.beforeEach(async ({ campaignApi }) => {
  await campaignApi.reset();
});

module.exports = { test, expect };
