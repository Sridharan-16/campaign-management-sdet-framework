const state = { campaigns: [], filters: { search: '', status: '', channel: '' } };
const audienceLabels = { 'trial-users': 'Trial users', 'dormant-users': 'Dormant users', 'premium-users': 'Premium customers', 'all-users': 'All opted-in users' };
const form = document.querySelector('#campaignForm');
const formAlert = document.querySelector('#formAlert');
const list = document.querySelector('#campaignList');
const estimateValue = document.querySelector('#estimateValue');
const scheduleField = document.querySelector('#scheduleField');
const scheduledAt = document.querySelector('#scheduledAt');
function formatNumber(value) { return Number(value).toLocaleString('en-US'); }
function showAlert(message, success = false) { formAlert.textContent = message; formAlert.classList.toggle('success', success); formAlert.hidden = false; }
function hideAlert() { formAlert.hidden = true; formAlert.textContent = ''; formAlert.classList.remove('success'); }
async function requestJson(url, options = {}) {
  const response = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options });
  const body = await response.json();
  if (!response.ok) { const error = new Error(body.message || 'Request failed'); error.response = body; throw error; }
  return body;
}
function filterQuery() {
  const params = new URLSearchParams();
  if (state.filters.search) params.set('search', state.filters.search);
  if (state.filters.status) params.set('status', state.filters.status);
  if (state.filters.channel) params.set('channel', state.filters.channel);
  return params.toString();
}
async function loadCampaigns() {
  const query = filterQuery();
  const result = await requestJson(`/api/campaigns${query ? `?${query}` : ''}`);
  state.campaigns = result.data;
  renderSummary(result.summary);
  renderCampaigns(result.data);
}
function renderSummary(summary) {
  document.querySelector('#metric-total').textContent = summary.total;
  document.querySelector('#metric-draft').textContent = summary.draft;
  document.querySelector('#metric-scheduled').textContent = summary.scheduled;
  document.querySelector('#metric-queued').textContent = summary.queued;
  document.querySelector('#metric-sent').textContent = summary.sent;
  document.querySelector('#metric-failed').textContent = summary.failed;
}
function renderCampaigns(campaigns) {
  list.innerHTML = '';
  if (!campaigns.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No campaigns match the current filters.';
    list.append(empty);
    return;
  }
  for (const campaign of campaigns) {
    const card = document.createElement('article');
    card.className = 'campaign-card';
    card.dataset.campaignId = campaign.id;
    const info = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = campaign.name;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.innerHTML = `<span>${campaign.channel}</span><span>${audienceLabels[campaign.audienceSegment]}</span><span>${formatNumber(campaign.estimatedAudience)} recipients</span><span>${campaign.sendMode === 'scheduled' ? campaign.scheduledAt : 'Send now'}</span>`;
    info.append(title, meta);
    const actions = document.createElement('div');
    actions.className = 'card-actions';
    const badge = document.createElement('span');
    badge.className = `badge ${campaign.status}`;
    badge.textContent = campaign.status;
    const launch = document.createElement('button');
    launch.type = 'button';
    launch.textContent = 'Launch';
    launch.disabled = ['Queued', 'Sent', 'Failed'].includes(campaign.status);
    launch.addEventListener('click', () => launchCampaign(campaign.id));
    actions.append(badge, launch);
    card.append(info, actions);
    list.append(card);
  }
}
async function updateEstimate() {
  const payload = { audienceSegment: document.querySelector('#audienceSegment').value, channel: document.querySelector('#channel').value };
  try {
    const result = await requestJson('/api/audiences/estimate', { method: 'POST', body: JSON.stringify(payload) });
    estimateValue.textContent = formatNumber(result.estimatedAudience);
  } catch { estimateValue.textContent = 'Unavailable'; }
}
async function launchCampaign(id) {
  hideAlert();
  try { await requestJson(`/api/campaigns/${id}/launch`, { method: 'POST', body: '{}' }); await loadCampaigns(); }
  catch (error) { showAlert(error.response?.message || error.message); }
}
function selectedSendMode() { return new FormData(form).get('sendMode'); }
function syncScheduleVisibility() {
  const scheduled = selectedSendMode() === 'scheduled';
  scheduleField.hidden = !scheduled;
  scheduledAt.required = scheduled;
  if (!scheduled) scheduledAt.value = '';
}
function clientValidation(payload) {
  const problems = [];
  if (payload.name.length < 3 || payload.name.length > 80) problems.push('Campaign name must be 3-80 characters.');
  if (payload.message.length < 10 || payload.message.length > 240) problems.push('Message must be 10-240 characters.');
  if (payload.sendMode === 'scheduled' && !payload.scheduledAt) problems.push('Scheduled campaigns need a future date and time.');
  return problems;
}
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hideAlert();
  const data = new FormData(form);
  const payload = { name: String(data.get('name') || '').trim(), channel: String(data.get('channel') || ''), audienceSegment: String(data.get('audienceSegment') || ''), sendMode: String(data.get('sendMode') || ''), scheduledAt: selectedSendMode() === 'scheduled' ? String(data.get('scheduledAt') || '') : '', message: String(data.get('message') || '').trim() };
  const problems = clientValidation(payload);
  if (problems.length) return showAlert(problems.join(' '));
  try {
    const created = await requestJson('/api/campaigns', { method: 'POST', body: JSON.stringify(payload) });
    form.reset();
    syncScheduleVisibility();
    await updateEstimate();
    await loadCampaigns();
    showAlert(`${created.name} created as ${created.status}.`, true);
  } catch (error) {
    const details = error.response?.details?.map((detail) => `${detail.field}: ${detail.issue}`).join(' ');
    showAlert(details || error.response?.message || error.message);
  }
});
document.querySelector('#channel').addEventListener('change', updateEstimate);
document.querySelector('#audienceSegment').addEventListener('change', updateEstimate);
document.querySelectorAll('input[name="sendMode"]').forEach((input) => input.addEventListener('change', syncScheduleVisibility));
document.querySelector('#search').addEventListener('input', (event) => { state.filters.search = event.target.value; loadCampaigns(); });
document.querySelector('#statusFilter').addEventListener('change', (event) => { state.filters.status = event.target.value; loadCampaigns(); });
document.querySelector('#channelFilter').addEventListener('change', (event) => { state.filters.channel = event.target.value; loadCampaigns(); });
document.querySelector('#resetButton').addEventListener('click', async () => { await requestJson('/api/test-controls/reset', { method: 'POST', body: '{}' }); await updateEstimate(); await loadCampaigns(); });
syncScheduleVisibility();
updateEstimate();
loadCampaigns();
