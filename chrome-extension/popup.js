const DEFAULT_API_BASE_URL = '__DEFAULT_API_BASE_URL__'.startsWith('http')
  ? '__DEFAULT_API_BASE_URL__'
  : 'http://localhost:3000';

const profileSummaryEl = document.getElementById('profile-summary');
const apiUrlInput = document.getElementById('api-url-input');
const saveUrlBtn = document.getElementById('save-url-btn');
const resetUrlBtn = document.getElementById('reset-url-btn');
const testConnBtn = document.getElementById('test-conn-btn');
const analyzeTabBtn = document.getElementById('analyze-tab-btn');
const openDashboardLink = document.getElementById('open-dashboard-link');
const feedbackMsg = document.getElementById('feedback-msg');

async function loadStatus(apiBase) {
  openDashboardLink.href = apiBase;
  profileSummaryEl.textContent = 'Checking connection...';
  chrome.runtime.sendMessage({ type: 'REENTRY_GET_PROFILE', apiBase }, (res) => {
    if (chrome.runtime.lastError || !res) {
      profileSummaryEl.textContent = 'Extension service restarting — click Test connection.';
      return;
    }
    if (!res.ok) {
      profileSummaryEl.textContent = res.error || 'Open ReEntry AI Dashboard in Chrome, then click Test connection.';
      return;
    }
    const data = res.data || {};
    const skillCount = data.profile && data.profile.skills ? data.profile.skills.length : 0;
    const modeLabel = res.via === 'bridge' ? 'Connected via Dashboard tab' : 'Connected';
    if (skillCount > 0) {
      profileSummaryEl.textContent = `${modeLabel} · ${data.profile.fullName || 'Skill Profile Ready'} · ${skillCount} skills (${data.completion}% complete)`;
    } else {
      profileSummaryEl.textContent = `${modeLabel} — upload your CV in the ReEntry AI Dashboard to begin matching.`;
    }
  });
}

async function init() {
  const stored = await chrome.storage.sync.get(['reentryApiBaseUrl']);
  let apiBase = (stored.reentryApiBaseUrl || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '');
  if (apiBase === 'http://localhost:3000' && DEFAULT_API_BASE_URL.startsWith('https://')) {
    apiBase = DEFAULT_API_BASE_URL;
    await chrome.storage.sync.set({ reentryApiBaseUrl: apiBase });
  }
  apiUrlInput.value = apiBase;
  await loadStatus(apiBase);
}

saveUrlBtn.addEventListener('click', async () => {
  const raw = apiUrlInput.value.trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Invalid protocol');
    }
    await chrome.storage.sync.set({ reentryApiBaseUrl: parsed.origin });
    apiUrlInput.value = parsed.origin;
    feedbackMsg.textContent = 'Backend URL saved.';
    await loadStatus(parsed.origin);
  } catch {
    feedbackMsg.textContent = 'Enter a valid http:// or https:// URL.';
  }
});

resetUrlBtn.addEventListener('click', async () => {
  await chrome.storage.sync.set({ reentryApiBaseUrl: DEFAULT_API_BASE_URL });
  apiUrlInput.value = DEFAULT_API_BASE_URL;
  feedbackMsg.textContent = 'Reset to default ReEntry AI URL.';
  await loadStatus(DEFAULT_API_BASE_URL);
});

testConnBtn.addEventListener('click', async () => {
  feedbackMsg.textContent = '';
  const raw = apiUrlInput.value.trim().replace(/\/+$/, '') || DEFAULT_API_BASE_URL;
  await loadStatus(raw);
});

analyzeTabBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    feedbackMsg.textContent = 'No active tab detected.';
    return;
  }
  chrome.tabs.sendMessage(tab.id, { type: 'REENTRY_TRIGGER_ANALYSIS' }, () => {
    if (chrome.runtime.lastError) {
      feedbackMsg.textContent = 'Visit a job listing on LinkedIn, Naukri, or Indeed to analyze.';
      return;
    }
    window.close();
  });
});

init();
