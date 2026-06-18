const audienceCounts = {
  trialUsers: 1840,
  dormantUsers: 1240,
  premiumUsers: 620,
  allUsers: 4100
};

const seededCampaigns = {
  draftDormantSms: 'cmp-1001',
  scheduledTrialEmail: 'cmp-1002',
  sentPremiumPush: 'cmp-1003'
};

function futureLocalDateTime(daysFromNow = 7) {
  const date = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const validScheduledCampaign = () => ({
  name: `Renewal Nudge June ${Date.now()}`,
  channel: 'Email',
  audienceSegment: 'trial-users',
  sendMode: 'scheduled',
  scheduledAt: futureLocalDateTime(),
  message: 'Your trial ends soon. Upgrade today and keep your workspace active.'
});

const invalidCampaign = {
  name: 'No',
  channel: 'Fax',
  audienceSegment: 'trial-users',
  sendMode: 'now',
  message: 'short'
};

const boundaries = {
  names: {
    empty: '',
    tooShort: 'Ab',
    tooLong: 'A'.repeat(81),
    validMin: 'Abc',
    validMax: 'A'.repeat(80),
    invalidPattern: '@Invalid'
  },
  messages: {
    empty: '',
    tooShort: 'Short',
    tooLong: 'M'.repeat(241),
    validMin: 'Valid Msg 10',
    validMax: 'M'.repeat(240)
  },
  schedules: {
    past: '2020-01-01T12:00',
    invalidFormat: 'invalid-date'
  },
  channels: {
    invalid: 'Fax',
    unallowedForSegment: {
      segment: 'premium-users', // allowed: Email, Push
      channel: 'SMS'
    }
  },
  audiences: {
    unknown: 'non-existent-segment'
  }
};

module.exports = {
  audienceCounts,
  seededCampaigns,
  futureLocalDateTime,
  validScheduledCampaign,
  invalidCampaign,
  boundaries
};
