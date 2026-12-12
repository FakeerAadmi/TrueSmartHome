async function getYtmCookieString() {
  const cookies = await chrome.cookies.getAll({ url: 'https://music.youtube.com' });
  const hasSapisid = cookies.some(
    (c) => c.name === 'SAPISID' || c.name === '__Secure-3PAPISID',
  );
  if (!hasSapisid) return null;
  return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
}

function waitForYtmLogin(loginTabId) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      reject(new Error('Google sign-in timed out.'));
    }, 180000);

    async function onUpdated(tabId, changeInfo, tab) {
      if (tabId !== loginTabId) return;
      if (changeInfo.status === 'complete' && tab.url?.startsWith('https://music.youtube.com')) {
        const cookieStr = await getYtmCookieString();
        if (cookieStr) {
          clearTimeout(timeout);
          chrome.tabs.onUpdated.removeListener(onUpdated);
          chrome.tabs.onRemoved.removeListener(onRemoved);
          resolve(cookieStr);
        }
      }
    }

    function onRemoved(tabId) {
      if (tabId !== loginTabId) return;
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      reject(new Error('Sign-in tab was closed before completing.'));
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'VIVI_EXT_PING') {
    sendResponse({ installed: true, version: '1.0.0' });
    return false;
  }

  if (message?.type === 'VIVI_EXT_SILENT_SYNC') {
    (async () => {
      try {
        const cookieStr = await getYtmCookieString();
        sendResponse(cookieStr ? { ok: true, cookie: cookieStr } : { ok: false });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  if (message?.type === 'VIVI_EXT_SIGN_IN') {
    (async () => {
      try {
        // 1. Check if Chrome already has an active YouTube Music session
        let cookieStr = await getYtmCookieString();
        if (cookieStr) {
          sendResponse({ ok: true, cookie: cookieStr });
          return;
        }

        // 2. Otherwise open Google Sign-In -> music.youtube.com in a clean tab
        const loginTab = await chrome.tabs.create({
          url: 'https://accounts.google.com/ServiceLogin?continue=https://music.youtube.com',
          active: true,
        });

        cookieStr = await waitForYtmLogin(loginTab.id);

        // Close login tab and return focus to VIVI Music tab
        try {
          await chrome.tabs.remove(loginTab.id);
          if (sender.tab?.id) {
            await chrome.tabs.update(sender.tab.id, { active: true });
          }
        } catch {
          // ignore tab close errors
        }

        sendResponse({ ok: true, cookie: cookieStr });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Sign-in failed.',
        });
      }
    })();
    return true;
  }

  return false;
});
