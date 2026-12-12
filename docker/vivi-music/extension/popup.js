document.getElementById('open-app')?.addEventListener('click', async () => {
  await chrome.tabs.create({ url: 'https://vivi-ytm-expressive.vercel.app' });
});
