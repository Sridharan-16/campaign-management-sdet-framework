class CampaignsPage {
  static SELECTORS = {
    form: '#campaignForm',
    nameInput: '#name',
    channelSelect: '#channel',
    segmentSelect: '#audienceSegment',
    sendModeRadioNow: 'input[name="sendMode"][value="now"]',
    sendModeRadioScheduled: 'input[name="sendMode"][value="scheduled"]',
    scheduledAtInput: '#scheduledAt',
    messageInput: '#message',
    submitButton: 'button[type="submit"]',
    estimateValue: '#estimateValue',
    alert: '#formAlert',
    statusFilter: '#statusFilter',
    channelFilter: '#channelFilter',
    searchInput: '#search',
    resetButton: '#resetButton'
  };

  constructor(page) {
    this.page = page;
    this.form = page.locator(CampaignsPage.SELECTORS.form);
    this.estimateValue = page.locator(CampaignsPage.SELECTORS.estimateValue);
    this.alert = page.locator(CampaignsPage.SELECTORS.alert);
  }

  async goto() {
    await this.page.goto('/');
  }

  async fillCampaignForm(campaign) {
    if (campaign.name !== undefined) {
      await this.form.locator(CampaignsPage.SELECTORS.nameInput).fill(campaign.name);
    }
    if (campaign.channel !== undefined) {
      await this.form.locator(CampaignsPage.SELECTORS.channelSelect).selectOption(campaign.channel);
    }
    if (campaign.audienceSegment !== undefined) {
      await this.form.locator(CampaignsPage.SELECTORS.segmentSelect).selectOption(campaign.audienceSegment);
    }
    if (campaign.sendMode !== undefined) {
      if (campaign.sendMode === 'scheduled') {
        await this.page.locator(CampaignsPage.SELECTORS.sendModeRadioScheduled).check();
        if (campaign.scheduledAt !== undefined) {
          await this.form.locator(CampaignsPage.SELECTORS.scheduledAtInput).fill(campaign.scheduledAt);
        }
      } else {
        await this.page.locator(CampaignsPage.SELECTORS.sendModeRadioNow).check();
      }
    }
    if (campaign.message !== undefined) {
      await this.form.locator(CampaignsPage.SELECTORS.messageInput).fill(campaign.message);
    }
  }

  async submitCampaign() {
    const createResponse = this.page.waitForResponse(
      (response) => response.url().endsWith('/api/campaigns') && response.request().method() === 'POST'
    );
    await this.form.locator(CampaignsPage.SELECTORS.submitButton).click();
    return (await createResponse).json();
  }

  campaignCard(campaignId) {
    return this.page.locator(`[data-campaign-id="${campaignId}"]`);
  }

  campaignStatus(campaignId) {
    return this.campaignCard(campaignId).locator('.badge');
  }

  async launchCampaign(campaignId) {
    const response = this.page.waitForResponse(`/api/campaigns/${campaignId}/launch`);
    await this.campaignCard(campaignId).getByRole('button', { name: 'Launch' }).click();
    return (await response).json();
  }

  async filterByStatus(status) {
    await this.page.locator(CampaignsPage.SELECTORS.statusFilter).selectOption(status);
  }

  async filterByChannel(channel) {
    await this.page.locator(CampaignsPage.SELECTORS.channelFilter).selectOption(channel);
  }

  async searchCampaigns(query) {
    await this.page.locator(CampaignsPage.SELECTORS.searchInput).fill(query);
  }

  async clickReset() {
    const response = this.page.waitForResponse('/api/test-controls/reset');
    await this.page.locator(CampaignsPage.SELECTORS.resetButton).click();
    await response;
  }
}

module.exports = { CampaignsPage };
