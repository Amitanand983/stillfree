import { test } from 'node:test';
import { strict as assert } from 'node:assert';

test('editing a need preserves the shell and draft name; sharing does not write storage', async () => {
  const handlers = new Map<string, Function>();
  const windowHandlers = new Map<string, Function>();
  const status = { textContent: '', hidden: true };
  const output = { innerHTML: '' };
  const results = { innerHTML: '', contains: () => false };
  let html = '', redraws = 0, writes = 0, stored: string | null = null;
  const root = {
    set innerHTML(v: string) { html = v; redraws++; }, get innerHTML() { return html; },
    addEventListener(type: string, fn: Function) { handlers.set(type, fn); },
    querySelector(selector: string) {
      if (selector === '[data-status]') return status;
      if (selector === '[data-share-output]') return output;
      if (selector === '[data-results]') return results;
      return null;
    },
    querySelectorAll() { return []; },
  };
  const data = { entries: [], fit: [], similar: {}, presets: [
    { id: 'side', label: 'Side project', v: { bw: 20 } },
    { id: 'chat', label: 'AI chat app', v: { bw: 50 } },
    { id: 'saas', label: 'SaaS launch', v: { bw: 100 } },
  ], needs: [{ key: 'bw', label: 'Bandwidth', suffix: 'GB', unit: ['gb_transfer'], cats: ['hosting'], per: 'month' }] };
  const storage = { getItem() { return stored; }, setItem(_k: string, v: string) { stored = v; writes++; } };
  Object.assign(globalThis, {
    document: { activeElement: null, querySelector(s: string) { return s === '#stack-app' ? root : { dataset: { stack: JSON.stringify(data) } }; } },
    window: { localStorage: storage, addEventListener(type: string, fn: Function) { windowHandlers.set(type, fn); }, setTimeout(fn: Function) { fn(); } },
    location: { hash: `#stack=${encodeURIComponent(JSON.stringify({ v: 1, providers: [], needs: {}, commercial: false }))}`, search: '', origin: 'https://example.com', pathname: '/my-stack' },
    history: { replaceState() {} },
  });
  await import('../src/scripts/my-stack.ts');
  const click = (action: string, id?: string) => handlers.get('click')!({ target: { matches: () => false, closest: () => ({ dataset: { action, id } }) } });
  assert.match(html, /Pick providers, enter what you need/);
  assert.match(html, /see which limit runs out first/i);
  assert.match(html, /Start from a preset/);
  assert.doesNotMatch(html, /AI chat app/);
  click('presets');
  for (const preset of data.presets) assert.match(html, new RegExp(preset.label));
  assert.equal(writes, 0, 'opening presets must not save');
  click('preset', 'chat');
  assert.match(html, /AI chat app/);
  assert.equal(JSON.parse(stored!)[0].needs.bw, 50);
  assert.equal(JSON.parse(stored!)[0].name, 'AI chat app');
  const beforeDismiss = writes;
  click('dismiss');
  assert.equal(writes, beforeDismiss, 'dismissing an import must not write');
  click('create');
  assert.equal(JSON.parse(stored!).length, 2, 'blank start adds rather than overwrites');
  handlers.get('input')!({ target: { matches: (s: string) => s === '[data-name]', value: 'Draft name' } });
  const before = redraws;
  handlers.get('change')!({ target: { matches: () => false, dataset: { need: 'bw' }, value: '12' } });
  assert.equal(redraws, before, 'changing needs must not replace the project form or its focus');
  const beforeShare = writes;
  click('share');
  assert.equal(writes, beforeShare);
  assert.match(output.innerHTML, /Copy this link/);
  click('rename');
  assert.match(html, /Draft name/);
  const beforeConflict = writes;
  windowHandlers.get('storage')!({ key: 'stillfree-my-stack-v1', newValue: 'another tab' });
  click('create');
  assert.equal(writes, beforeConflict, 'conflicted edits must not overwrite storage');
  assert.match(status.textContent, /changed in another tab/);
});
