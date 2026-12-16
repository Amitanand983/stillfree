(() => {
  let choice;
  try { choice = localStorage.getItem('sf-theme'); } catch { /* Storage may be blocked. */ }
  // Light unless the visitor picked otherwise; only an explicit "system" follows the device.
  document.documentElement.dataset.theme = choice === 'dark' || (choice === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    ? 'dark' : 'light';
})();
