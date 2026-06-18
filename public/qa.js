const runButton = document.querySelector('#runTests');
const refreshButton = document.querySelector('#refreshScenarios');
const scenarioList = document.querySelector('#scenarioList');
const runOutput = document.querySelector('#runOutput');
const runBadge = document.querySelector('#runBadge');
const statusLabel = document.querySelector('#statusLabel');
const passedCount = document.querySelector('#passedCount');
const failedCount = document.querySelector('#failedCount');
const duration = document.querySelector('#duration');
const lastRunTime = document.querySelector('#lastRunTime');
const viewReportBtn = document.querySelector('#viewReportBtn');
const downloadLogsBtn = document.querySelector('#downloadLogsBtn');

function setBadge(state, text) {
  runBadge.className = `badge ${state}`;
  runBadge.textContent = text;
  statusLabel.textContent = text;
}

function formatDuration(ms) {
  if (!Number.isFinite(ms)) return '-';
  return `${(ms / 1000).toFixed(1)}s`;
}

async function loadScenarios() {
  scenarioList.innerHTML = '<div class="scenario">Loading coverage...</div>';
  const response = await fetch('/api/qa/scenarios');
  const body = await response.json();
  if (body.lastExecutionTime) {
    lastRunTime.textContent = 'Last run: ' + new Date(body.lastExecutionTime).toLocaleString();
    viewReportBtn.hidden = false;
    downloadLogsBtn.hidden = false;
  }
  scenarioList.innerHTML = '';
  for (const scenario of body.scenarios) {
    const card = document.createElement('article');
    card.className = 'scenario';
    card.innerHTML = `<span class="tag">${scenario.area}</span><strong>${scenario.name}</strong><p>${scenario.coverage}</p>`;
    scenarioList.append(card);
  }
}

function summarizeSuites(suites, lines = []) {
  for (const suite of suites || []) {
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        const result = test.results?.[0];
        const mark = test.status === 'expected' ? 'PASS' : 'FAIL';
        lines.push(`${mark}  ${spec.title}`);
        if (result?.error?.message) lines.push(`      ${result.error.message.split('\n')[0]}`);
      }
    }
    summarizeSuites(suite.suites, lines);
  }
  return lines;
}

async function runTests() {
  runButton.disabled = true;
  setBadge('running', 'Running');
  passedCount.textContent = '-';
  failedCount.textContent = '-';
  duration.textContent = '-';
  runOutput.textContent = 'Running Playwright tests...';

  try {
    const response = await fetch('/api/qa/run-tests', { method: 'POST' });
    const result = await response.json();
    if (result.lastExecutionTime) {
      lastRunTime.textContent = 'Last run: ' + new Date(result.lastExecutionTime).toLocaleString();
      viewReportBtn.hidden = false;
      downloadLogsBtn.hidden = false;
    }
    const lines = summarizeSuites(result.suites);
    const passed = result.stats.expected || 0;
    const failed = result.stats.unexpected || 0;

    passedCount.textContent = passed;
    failedCount.textContent = failed;
    duration.textContent = formatDuration(result.durationMs);
    setBadge(result.ok ? 'passed' : 'failed', result.ok ? 'Passed' : 'Failed');
    runOutput.textContent = [
      `Result: ${result.ok ? 'PASSED' : 'FAILED'}`,
      `Passed: ${passed}`,
      `Failed: ${failed}`,
      `Skipped: ${result.stats.skipped || 0}`,
      `Duration: ${formatDuration(result.durationMs)}`,
      '',
      ...lines,
      result.stderr ? `\nstderr:\n${result.stderr}` : '',
      result.stdout ? `\nstdout:\n${result.stdout}` : ''
    ].filter(Boolean).join('\n');
  } catch (error) {
    setBadge('failed', 'Failed');
    failedCount.textContent = '1';
    runOutput.textContent = `Unable to run tests: ${error.message}`;
  } finally {
    runButton.disabled = false;
  }
}

refreshButton.addEventListener('click', loadScenarios);
runButton.addEventListener('click', runTests);
downloadLogsBtn.addEventListener('click', () => {
  const blob = new Blob([runOutput.textContent], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `test-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
  a.click();
  URL.revokeObjectURL(url);
});
loadScenarios();
