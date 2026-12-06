const DEFAULT_API_BASE_URL = '__DEFAULT_API_BASE_URL__'.startsWith('http')
  ? '__DEFAULT_API_BASE_URL__'
  : 'http://localhost:3000';

const REQUEST_TIMEOUT_MS = 28000;

async function getApiBaseUrl() {
  try {
    const stored = await chrome.storage.sync.get(['reentryApiBaseUrl']);
    let candidate = (stored.reentryApiBaseUrl || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '');
    if (candidate === 'http://localhost:3000' && DEFAULT_API_BASE_URL.startsWith('https://')) {
      candidate = DEFAULT_API_BASE_URL;
      await chrome.storage.sync.set({ reentryApiBaseUrl: candidate });
    }
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // fallback to default
  }
  return DEFAULT_API_BASE_URL;
}

async function saveBridgeTarget(target) {
  try {
    await chrome.storage.session.set({ reentryBridgeTarget: target });
  } catch {
    // ignore
  }
}

async function getBridgeTarget() {
  try {
    const res = await chrome.storage.session.get(['reentryBridgeTarget']);
    return res.reentryBridgeTarget || null;
  } catch {
    return null;
  }
}

function sendTabMessageWithTimeout(tabId, frameId, message, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('BRIDGE_TIMEOUT'));
    }, timeoutMs);

    const options = typeof frameId === 'number' ? { frameId } : undefined;
    chrome.tabs.sendMessage(tabId, message, options, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message || 'BRIDGE_UNREACHABLE'));
        return;
      }
      if (!response) {
        reject(new Error('BRIDGE_EMPTY'));
        return;
      }
      resolve(response);
    });
  });
}

async function findAndEnsureBridgeTarget(apiBase) {
  // 1. Check registered bridge target (works for both standalone tab and AI Studio preview iframe)
  const stored = await getBridgeTarget();
  if (stored && typeof stored.tabId === 'number') {
    try {
      const tab = await chrome.tabs.get(stored.tabId);
      if (tab && tab.id) {
        return stored;
      }
    } catch {
      // tab was closed; continue searching
    }
  }

  // 2. Search open tabs matching the configured apiBase (standalone ReEntry AI tab)
  try {
    const tabs = await chrome.tabs.query({ url: `${apiBase}/*` });
    const matchTab = tabs.find((t) => typeof t.id === 'number');
    if (matchTab && typeof matchTab.id === 'number') {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: matchTab.id, allFrames: false },
          files: ['bridge.js'],
        });
      } catch {
        // already injected or restricted
      }
      const target = { tabId: matchTab.id, frameId: 0, origin: apiBase };
      await saveBridgeTarget(target);
      return target;
    }
  } catch {
    // ignore query error
  }

  return null;
}

async function callApiViaBridgeOrDirect(apiBase, path, method, body) {
  // Keep MV3 service worker alive while waiting for Gemini API
  const keepAliveId = setInterval(() => {
    try {
      chrome.runtime.getPlatformInfo(() => {});
    } catch {
      // ignore
    }
  }, 15000);

  try {
    // Prefer same-origin Bridge inside the open ReEntry AI Dashboard tab/iframe
    // (bypasses hosted Cloud Run auth proxy CORS & cookie partitioning completely)
    const bridgeTarget = await findAndEnsureBridgeTarget(apiBase);
    if (bridgeTarget) {
      try {
        const bridgeRes = await sendTabMessageWithTimeout(
          bridgeTarget.tabId,
          bridgeTarget.frameId,
          { type: 'REENTRY_BRIDGE_FETCH', path, method, body },
          REQUEST_TIMEOUT_MS
        );
        if (bridgeRes.ok) {
          return { data: bridgeRes.data, via: 'bridge' };
        }
        // Genuine backend error (e.g. 400 "Please upload your CV first") — surface directly!
        if (bridgeRes.status && bridgeRes.status >= 400 && bridgeRes.status < 600) {
          throw new Error(bridgeRes.error || `Server error (${bridgeRes.status})`);
        }
      } catch (bridgeErr) {
        const msg = bridgeErr instanceof Error ? bridgeErr.message : '';
        // If this was a real API error from the backend, propagate immediately
        if (
          msg &&
          msg !== 'BRIDGE_TIMEOUT' &&
          msg !== 'BRIDGE_UNREACHABLE' &&
          msg !== 'BRIDGE_EMPTY' &&
          !msg.includes('Receiving end does not exist') &&
          !msg.includes('Could not establish connection')
        ) {
          throw bridgeErr;
        }
      }
    }

    // Fallback: direct fetch (works seamlessly for localhost:3000 or public unauthenticated deployments)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const hasBody = body !== undefined && method !== 'GET';
      const response = await fetch(`${apiBase}${path}`, {
        method,
        credentials: 'include',
        signal: controller.signal,
        headers: hasBody
          ? { 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'application/json' }
          : { Accept: 'application/json' },
        body: hasBody ? JSON.stringify(body) : undefined,
      });

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        throw new Error(
          'BRIDGE_NEEDED: Open the ReEntry AI Dashboard in a Chrome tab (click "Open Dashboard" below) and keep it open, then click Try Again.'
        );
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }
      return { data, via: 'direct' };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('The analysis timed out. Ensure your ReEntry AI Dashboard tab is open and try again.');
      }
      if (err instanceof Error && err.message.startsWith('BRIDGE_NEEDED:')) {
        throw err;
      }
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      throw new Error(
        'BRIDGE_NEEDED: Open your ReEntry AI Dashboard tab in Chrome (click "Open Dashboard" below, or refresh your existing ReEntry AI tab once) and keep it open while analyzing jobs, then click Try Again.'
      );
    } finally {
      clearTimeout(timeoutId);
    }
  } finally {
    clearInterval(keepAliveId);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === 'REENTRY_BRIDGE_REGISTER') {
    if (sender && sender.tab && typeof sender.tab.id === 'number') {
      saveBridgeTarget({
        tabId: sender.tab.id,
        frameId: typeof sender.frameId === 'number' ? sender.frameId : 0,
        origin: message.origin || DEFAULT_API_BASE_URL,
      });
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'REENTRY_GET_PROFILE') {
    (async () => {
      const apiBase = message.apiBase || (await getApiBaseUrl());
      try {
        const { data, via } = await callApiViaBridgeOrDirect(apiBase, '/api/profile', 'GET');
        sendResponse({ ok: true, data, via, apiBase });
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Unable to connect.';
        sendResponse({
          ok: false,
          apiBase,
          error: raw.replace(/^BRIDGE_NEEDED:\s*/, ''),
        });
      }
    })();
    return true;
  }

  if (message.type === 'REENTRY_ANALYZE_JOB') {
    (async () => {
      const apiBase = await getApiBaseUrl();
      try {
        const { data, via } = await callApiViaBridgeOrDirect(
          apiBase,
          '/api/jobs/analyze',
          'POST',
          message.payload
        );
        sendResponse({ ok: true, analysis: data.analysis, apiBase, via });
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Job match analysis failed.';
        sendResponse({
          ok: false,
          apiBase,
          error: raw.replace(/^BRIDGE_NEEDED:\s*/, ''),
        });
      }
    })();
    return true;
  }

  if (message.type === 'REENTRY_SAVE_TRACKER') {
    (async () => {
      const apiBase = await getApiBaseUrl();
      try {
        const { data } = await callApiViaBridgeOrDirect(
          apiBase,
          `/api/jobs/${encodeURIComponent(message.jobId)}/tracker`,
          'PATCH',
          { savedToTracker: true, applicationStatus: 'saved' }
        );
        sendResponse({ ok: true, analysis: data.analysis });
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Network error while saving job to tracker.';
        sendResponse({
          ok: false,
          error: raw.replace(/^BRIDGE_NEEDED:\s*/, ''),
        });
      }
    })();
    return true;
  }

  if (message.type === 'REENTRY_GET_DASHBOARD_URL') {
    (async () => {
      const apiBase = await getApiBaseUrl();
      sendResponse({ ok: true, apiBase });
    })();
    return true;
  }

  return false;
});
