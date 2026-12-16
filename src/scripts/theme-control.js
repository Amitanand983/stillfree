// `group` holds three radio inputs (system, light, dark). Radios give arrow-key movement and a checked state for free.
export function setupTheme(root, group, media, storage) {
  let choice;
  try { choice = storage?.getItem('sf-theme'); } catch { /* Storage may be blocked. */ }
  choice = choice === 'system' || choice === 'dark' ? choice : 'light';
  const inputs = group ? [...group.querySelectorAll('input[type=radio]')] : [];
  const show = () => inputs.forEach((i) => { i.checked = i.value === choice; });
  show();
  const apply = () => { root.dataset.theme = choice === 'system' ? (media.matches ? 'dark' : 'light') : choice; };
  group?.addEventListener('change', (ev) => {
    const v = ev.target?.value;
    if (v !== 'system' && v !== 'light' && v !== 'dark') return;
    choice = v;
    try {
      storage?.setItem('sf-theme', choice);
    } catch { /* The choice still works for this page. */ }
    apply();
  });
  media.addEventListener('change', () => { if (choice === 'system') apply(); });
  apply();
}
