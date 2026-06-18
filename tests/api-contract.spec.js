const { test, expect } = require('./support/fixtures');
const { audienceCounts, invalidCampaign, seededCampaigns, validScheduledCampaign } = require('./data/campaignData');

test.describe('Campaign API contract smoke coverage @api @smoke', () => {
  test('returns successful health check from /api/health', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      status: 'ok',
      service: 'campaign-management'
    });
  });

  test('returns 401 Unauthorized when forceUnauthorized query param is used', async ({ request }) => {
    const response = await request.get('/api/campaigns?forceUnauthorized=true');
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({
      code: 'CMP-4010',
      message: 'Authentication failed.'
    });
  });

  test('resets to known seeded campaigns before each test', async ({ campaignApi }) => {
    const result = await campaignApi.list();

    expect(result.summary).toMatchObject({ total: 3, draft: 1, scheduled: 1, queued: 0, sent: 1, failed: 0 });
    expect(result.data.map((campaign) => campaign.id)).toEqual([
      seededCampaigns.draftDormantSms,
      seededCampaigns.scheduledTrialEmail,
      seededCampaigns.sentPremiumPush
    ]);
  });

  test('creates a campaign through the API with calculated audience count', async ({ campaignApi }) => {
    const payload = validScheduledCampaign();
    const response = await campaignApi.create(payload);

    expect(response.status()).toBe(201);
    const created = await response.json();
    expect(created).toMatchObject({
      name: payload.name,
      channel: payload.channel,
      audienceSegment: payload.audienceSegment,
      status: 'Scheduled',
      estimatedAudience: audienceCounts.trialUsers
    });
    
    // Verify properties
    expect(created).toHaveProperty('id');
    expect(created).toHaveProperty('createdAt');
    expect(created).toHaveProperty('delivery');
  });

  test('returns field-level validation details for invalid campaign input', async ({ campaignApi }) => {
    const response = await campaignApi.create(invalidCampaign);

    expect(response.status()).toBe(400);
    const error = await response.json();
    expect(error.code).toBe('CMP-4001');
    expect(error.details.map((detail) => detail.field)).toEqual(expect.arrayContaining(['name', 'channel', 'message']));
  });

  test('supports controlled launch-provider failure setup', async ({ campaignApi }) => {
    await campaignApi.reset({ launchFailures: { [seededCampaigns.draftDormantSms]: 'provider_timeout' } });

    try {
      const response = await campaignApi.launch(seededCampaigns.draftDormantSms);
      expect(response.status()).toBe(500);
      expect(await response.json()).toMatchObject({ message: 'Launch provider failed: provider_timeout.' });
    } finally {
      await campaignApi.reset();
    }
  });
});
