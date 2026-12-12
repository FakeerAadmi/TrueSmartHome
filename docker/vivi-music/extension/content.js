// Bridge between VIVI Music web app and VIVI YTM Connect extension
window.postMessage({ type: 'VIVI_EXT_READY', version: '1.0.0' }, '*');

window.addEventListener('message', async (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'VIVI_CHECK_EXTENSION') {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'VIVI_EXT_PING' });
      window.postMessage({ type: 'VIVI_EXT_STATUS', installed: Boolean(res?.installed) }, '*');
    } catch {
      window.postMessage({ type: 'VIVI_EXT_STATUS', installed: false }, '*');
    }
  }

  if (data.type === 'VIVI_SILENT_SYNC') {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'VIVI_EXT_SILENT_SYNC' });
      window.postMessage({ type: 'VIVI_SILENT_SYNC_RESULT', ...res }, '*');
    } catch {
      window.postMessage({ type: 'VIVI_SILENT_SYNC_RESULT', ok: false }, '*');
    }
  }

  if (data.type === 'VIVI_GOOGLE_SIGN_IN') {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'VIVI_EXT_SIGN_IN' });
      window.postMessage({ type: 'VIVI_GOOGLE_SIGN_IN_RESULT', ...res }, '*');
    } catch (err) {
      window.postMessage(
        {
          type: 'VIVI_GOOGLE_SIGN_IN_RESULT',
          ok: false,
          error: err instanceof Error ? err.message : 'Extension communication failed.',
        },
        '*',
      );
    }
  }
});
