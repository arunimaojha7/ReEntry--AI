(() => {
  if (window.__reentryAiBridgeLoaded) return;

  // Only activate on ReEntry AI pages (standalone tab or preview iframe)
  const isReentryPage = () => {
    const title = (document.title || '').toLowerCase();
    return title.includes('reentry ai');
  };

  function registerBridge() {
    if (!isReentryPage()) return;
    window.__reentryAiBridgeLoaded = true;
    try {
      chrome.runtime.sendMessage({
        type: 'REENTRY_BRIDGE_REGISTER',
        origin: window.location.origin,
      });
    } catch {
      // ignore if extension context is reloading
    }
  }

  registerBridge();
  // Also re-check after hydration in case title updates slightly after load
  setTimeout(registerBridge, 800);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== 'REENTRY_BRIDGE_FETCH') {
      return false;
    }

    if (!isReentryPage()) {
      return false;
    }

    const path = typeof message.path === 'string' ? message.path : '';
    // Strictly confine bridge requests to same-origin /api/ routes
    if (!path.startsWith('/api/')) {
      sendResponse({ ok: false, error: 'Invalid API path.' });
      return false;
    }

    const method = message.method || 'GET';
    const hasBody = message.body !== undefined && method !== 'GET';

    (async () => {
      try {
        const res = await fetch(path, {
          method,
          credentials: 'same-origin',
          headers: hasBody
            ? { 'Content-Type': 'application/json', Accept: 'application/json' }
            : { Accept: 'application/json' },
          body: hasBody ? JSON.stringify(message.body) : undefined,
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('application/json')) {
          sendResponse({
            ok: false,
            status: res.status,
            error: `Unexpected non-JSON response (HTTP ${res.status}).`,
          });
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          sendResponse({
            ok: false,
            status: res.status,
            error: data.error || `Server error (${res.status})`,
          });
          return;
        }

        sendResponse({ ok: true, status: res.status, data });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Same-origin dashboard fetch failed.',
        });
      }
    })();

    return true;
  });
})();
