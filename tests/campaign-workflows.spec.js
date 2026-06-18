const { test, expect } = require('./support/fixtures');
const { CampaignsPage } = require('./pages/CampaignsPage');
const { audienceCounts, seededCampaigns, validScheduledCampaign, boundaries } = require('./data/campaignData');

test.describe('Campaign creation and audience estimate UI flows @ui @regression', () => {
  test('creates a scheduled email campaign from the UI and verifies backend state', async ({ page, campaignApi }) => {
    const campaignsPage = new CampaignsPage(page);
    const campaign = validScheduledCampaign();

    await campaignsPage.goto();
    await campaignsPage.fillCampaignForm(campaign);
    await expect(campaignsPage.estimateValue).toHaveText(audienceCounts.trialUsers.toLocaleString('en-US'));

    const created = await campaignsPage.submitCampaign();

    await expect(campaignsPage.alert).toContainText('created as Scheduled');
    await expect(campaignsPage.campaignCard(created.id)).toContainText(campaign.name);
    await expect(campaignsPage.campaignStatus(created.id)).toHaveText('Scheduled');

    const apiCampaign = await campaignApi.get(created.id);
    expect(apiCampaign).toMatchObject({
      name: campaign.name,
      channel: campaign.channel,
      audienceSegment: campaign.audienceSegment,
      estimatedAudience: audienceCounts.trialUsers,
      status: 'Scheduled'
    });
  });

  test('shows client-side validation errors for boundary conditions', async ({ page }) => {
    const campaignsPage = new CampaignsPage(page);
    await campaignsPage.goto();

    // Empty fields
    await campaignsPage.form.locator(CampaignsPage.SELECTORS.submitButton).click();
    await expect(campaignsPage.alert).toBeVisible();
    await expect(campaignsPage.alert).toContainText('Campaign name must be 3-80 characters.');
    await expect(campaignsPage.alert).toContainText('Message must be 10-240 characters.');

    // Too short fields
    await campaignsPage.fillCampaignForm({
      name: boundaries.names.tooShort,
      message: boundaries.messages.tooShort
    });
    await campaignsPage.form.locator(CampaignsPage.SELECTORS.submitButton).click();
    await expect(campaignsPage.alert).toContainText('Campaign name must be 3-80 characters.');
    await expect(campaignsPage.alert).toContainText('Message must be 10-240 characters.');

    // Past schedule date
    await campaignsPage.fillCampaignForm({
      name: boundaries.names.validMin,
      message: boundaries.messages.validMin,
      sendMode: 'scheduled',
      scheduledAt: boundaries.schedules.past
    });
    await campaignsPage.form.locator(CampaignsPage.SELECTORS.submitButton).click();
    await expect(campaignsPage.alert).toContainText('must be in the future');
  });

  test('shows validation feedback and rejects invalid payloads through the API', async ({ page, campaignApi }) => {
    const campaignsPage = new CampaignsPage(page);
    await campaignsPage.goto();

    const response = await campaignApi.create({
      name: 'No',
      channel: 'Fax',
      audienceSegment: 'trial-users',
      sendMode: 'now',
      message: 'short'
    });
    expect(response.status()).toBe(400);
    const error = await response.json();
    expect(error.details.map((detail) => detail.field)).toEqual(expect.arrayContaining(['name', 'channel', 'message']));
  });

  test('displays the same audience estimate returned by the API', async ({ page, campaignApi }) => {
    const estimateResponse = await campaignApi.estimate({ audienceSegment: 'dormant-users', channel: 'SMS' });
    expect(estimateResponse.status()).toBe(200);
    expect(await estimateResponse.json()).toMatchObject({ estimatedAudience: audienceCounts.dormantUsers, allowedChannels: ['Email', 'SMS'] });

    const campaignsPage = new CampaignsPage(page);
    await campaignsPage.goto();
    await campaignsPage.form.locator(CampaignsPage.SELECTORS.channelSelect).selectOption('SMS');
    await campaignsPage.form.locator(CampaignsPage.SELECTORS.segmentSelect).selectOption('dormant-users');
    await expect(campaignsPage.estimateValue).toHaveText(audienceCounts.dormantUsers.toLocaleString('en-US'));
  });
});

test.describe('Campaign launch and status verification @ui @regression', () => {
  test('launches a draft campaign and verifies queued state in UI, filters, and API', async ({ page, campaignApi }) => {
    const campaignsPage = new CampaignsPage(page);
    await campaignsPage.goto();

    await expect(campaignsPage.campaignStatus(seededCampaigns.draftDormantSms)).toHaveText('Draft');

    const launched = await campaignsPage.launchCampaign(seededCampaigns.draftDormantSms);
    expect(launched).toMatchObject({
      id: seededCampaigns.draftDormantSms,
      status: 'Queued',
      delivery: { accepted: audienceCounts.dormantUsers }
    });

    await expect(campaignsPage.campaignStatus(seededCampaigns.draftDormantSms)).toHaveText('Queued');
    await campaignsPage.filterByStatus('Queued');
    await expect(campaignsPage.campaignCard(seededCampaigns.draftDormantSms)).toBeVisible();
    await expect(campaignsPage.campaignCard(seededCampaigns.scheduledTrialEmail)).toHaveCount(0);

    const apiCampaign = await campaignApi.get(seededCampaigns.draftDormantSms);
    expect(apiCampaign.status).toBe('Queued');
    expect(apiCampaign.delivery.accepted).toBe(audienceCounts.dormantUsers);
  });

  test('prevents launch for already sent campaigns', async ({ page, campaignApi }) => {
    const response = await campaignApi.launch(seededCampaigns.sentPremiumPush);
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ message: 'Campaign is not launchable in its current state.' });

    const campaignsPage = new CampaignsPage(page);
    await campaignsPage.goto();
    await expect(campaignsPage.campaignStatus(seededCampaigns.sentPremiumPush)).toHaveText('Sent');
    await expect(campaignsPage.campaignCard(seededCampaigns.sentPremiumPush).getByRole('button', { name: 'Launch' })).toBeDisabled();
  });
});
