import { createProject, addProvider, snapshotChanged, acknowledge, encodeShare, decodeShare,
  loadVersioned, saveVersioned, assessProvider, firstStackLimit, limitingEvidence, type Project } from '../lib/my-stack.ts';

const root = document.querySelector<HTMLElement>('#stack-app')!;
const data = JSON.parse(document.querySelector<HTMLElement>('#stack-data')!.dataset.stack!);
const { entries, needs, fit, presets } = data;
const byId = new Map<string, any>(entries.map((e: any) => [e.id, e]));
const fitById = new Map<string, any>(fit.map((e: any) => [e.id, e]));
const similar = new Map<string, string[]>(Object.entries(data.similar));
const needById = new Map<string, any>(needs.map((n: any) => [n.key, n]));
const catalogue = { providers: new Set(byId.keys()), needs: new Set(needById.keys()) };
const drafts = new Map<string, string>();
const labels = new Map(Object.entries({ fits: 'Fits entered needs', over: 'Over a free limit',
  partial: 'Partial: other limits or unknowns apply', once: 'One-off allowance; not recurring',
  unknown: 'Unknown: no comparable need or published limit', personal: 'Personal use only: not for commercial use',
  temporary: 'Temporary or application-based; ongoing fit not established' }));
let storage: Storage | null = null;
try { storage = window.localStorage; } catch { /* browser blocks storage */ }
const loaded = loadVersioned(storage);
let projects: Project[] = loaded.projects;
let version = loaded.version;
let persistent = loaded.available;
let conflict = false;
let showPresets = false;
let selected = projects[0]?.id ?? '';
let share = '';
let message = '';
let importCandidate = location.hash.startsWith('#stack=') ? decodeShare(location.hash.slice(7), catalogue) : null;
let invalidImport = location.hash.startsWith('#stack=') && !importCandidate;
const requested = new URLSearchParams(location.search).get('add') ?? '';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const button = 'rounded-lg border border-line bg-sheet px-3 py-2 text-sm font-medium hover:border-free hover:text-free';
const input = 'w-full min-w-0 rounded-lg border border-line bg-paper px-3 py-2 focus:border-free focus:outline-none';
const project = () => projects.find(p => p.id === selected);

function persist() {
  if (!persistent || conflict) return;
  const result = saveVersioned(storage, projects, version);
  if (result.status === 'conflict') conflict = true;
  else if (result.status === 'unavailable') persistent = false;
  else version = result.version!;
}
function status() {
  const el = root.querySelector<HTMLElement>('[data-status]');
  if (!el) return;
  el.textContent = conflict ? 'This stack changed in another tab. Edits here are unsaved and will not overwrite it. Copy any needed details, then reload to see the saved version.'
    : !persistent ? 'Browser storage is unavailable or unreadable. Changes are session-only and will be lost when you leave; existing unreadable data was not overwritten.' : message;
  el.hidden = !el.textContent;
}
function importSection() {
  if (invalidImport) return '<p class="mt-4 text-sm" role="alert">This shared link is invalid or unsupported. No project was changed.</p>';
  if (!importCandidate) return '';
  return `<section class="mt-5 rounded-2xl border border-free bg-free-soft p-4">
    <h2 class="font-semibold">Shared stack ready to import</h2>
    <p class="mt-1 text-sm">${importCandidate.providers.length} providers and estimated needs. Import creates a new project and never replaces one of yours.</p>
    <button data-action="import" class="${button} mt-3">Import as new project</button>
    <button data-action="dismiss" class="${button} mt-3">Dismiss</button>
  </section>`;
}
function projectSection(p: Project | undefined) {
  if (!projects.length) return `<section class="mt-5 rounded-2xl border border-line bg-sheet p-5 sm:p-6">
    <h2 class="text-xl font-semibold">Start your stack</h2>
    <p class="mt-2 text-muted">Pick providers, enter what you need,<br>see which limit runs out first.</p>
    <div class="mt-5 flex flex-wrap gap-3">
      <button type="button" data-action="presets" aria-expanded="${showPresets}" aria-controls="stack-presets" class="${button}">Start from a preset</button>
      <button type="button" data-action="create" class="${button}">Start blank</button>
    </div>
    <div id="stack-presets" ${showPresets ? '' : 'hidden'}>
      ${showPresets ? `<p class="mt-5 text-sm text-muted">Choose a starting point. You can edit these estimates and add providers next.</p>
      <div class="mt-3 flex flex-wrap gap-3">${presets.map((preset: any) => `<button type="button" data-action="preset" data-id="${esc(preset.id)}" class="${button}">${esc(preset.label)}</button>`).join('')}</div>` : ''}
    </div>
  </section>`;
  return `<section class="mt-5 rounded-2xl border border-line bg-sheet p-5 sm:p-6">
    <div class="flex flex-wrap items-end gap-3">
      <label class="min-w-48 flex-1 text-sm font-medium">Project
        <select data-project class="${input} mt-1"><option value="">Choose a project</option>
          ${projects.map(x => `<option value="${esc(x.id)}" ${x.id === selected ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
        </select>
      </label>
      <button data-action="create" class="${button}">New project</button>
    </div>
    ${p ? `<div class="mt-4 flex flex-wrap items-end gap-3">
      <label class="min-w-48 flex-1 text-sm font-medium">Project name
        <input data-name class="${input} mt-1" maxlength="100" value="${esc(drafts.get(p.id) ?? p.name)}">
      </label>
      <button data-action="rename" class="${button}">Save name</button>
      <button data-action="delete" class="${button}">Delete project</button>
    </div>` : '<p class="mt-4 text-sm text-muted">Create a project to start building your stack.</p>'}
  </section>`;
}
function needsSection(p: Project) {
  return `<section class="h-fit rounded-2xl border border-line bg-sheet p-5">
    <h2 class="text-xl font-semibold">Estimated needs</h2>
    <p class="mt-2 text-sm text-muted">Leave blank to skip. Estimates use 30-day months; short-term rates are not counted. A fit does not confirm commercial eligibility, sign-up requirements or other terms.</p>
    <label class="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" data-commercial ${p.commercial ? 'checked' : ''}> Commercial project</label>
    <div class="mt-4 space-y-3">${needs.map((n: any) => `<label class="block text-sm">
      <span>${esc(n.label)}</span><span class="text-muted"> · ${esc(n.suffix)}</span>
      <input type="number" min="0" max="1000000000000000" step="any" data-need="${esc(n.key)}"
        value="${esc(p.needs[n.key] ?? '')}" class="${input} mt-1" placeholder="Not specified">
    </label>`).join('')}</div>
    <a class="mt-4 inline-block text-sm text-free underline underline-offset-4" href="/fit">Explore all tiers with Will it fit? →</a>
  </section>`;
}
function shareOutput() {
  return `<label class="mt-3 block text-sm">Copy this link<input readonly data-share-link value="${esc(share)}" class="${input} mt-1"></label>`;
}
function render() {
  const focused = document.activeElement as HTMLElement | null;
  const action = focused?.dataset.action, id = focused?.dataset.id;
  const p = project();
  root.innerHTML = `<p data-status role="status" class="mt-4 rounded-xl border border-line bg-paper p-4 text-sm" hidden></p>
    ${importSection()}${projectSection(p)}
    ${p ? `<div class="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="min-w-0 space-y-5">
        <section class="rounded-2xl border border-line bg-sheet p-5 sm:p-6">
          <h2 class="text-xl font-semibold">Providers</h2>
          <div class="mt-3 flex flex-wrap items-end gap-2">
            <label class="min-w-48 flex-1 text-sm">Choose a provider
              <select data-picker class="${input} mt-1"><option value="">Select a provider</option>
                ${entries.map((e: any) => `<option value="${esc(e.id)}" ${e.id === requested ? 'selected' : ''}>${esc(e.name)} · ${esc(e.category)}</option>`).join('')}
              </select>
            </label>
            <button data-action="add" class="${button}">Add to project</button>
          </div>
          <div data-results></div>
        </section>
        <section class="rounded-2xl border border-line bg-sheet p-5 sm:p-6">
          <h2 class="text-xl font-semibold">Share this stack</h2>
          <p class="mt-2 text-sm text-muted">The link contains provider IDs, needs and commercial setting, but not your project name or snapshots. Anyone with it can see those details. Import is explicit.</p>
          <button data-action="share" class="${button} mt-3">Create share link</button>
          <div data-share-output>${share ? shareOutput() : ''}</div>
        </section>
      </div>
      ${needsSection(p)}
    </div>` : ''}`;
  status(); refreshResults();
  if (action) [...root.querySelectorAll<HTMLElement>('[data-action]')].find(x => x.dataset.action === action && x.dataset.id === id)?.focus();
}
function fact(l: any) {
  if (!l) return '';
  let source = '';
  try {
    const url = new URL(l.s);
    if (url.protocol === 'https:' || url.protocol === 'http:') source = `<a href="${esc(url.href)}" target="_blank" rel="noopener" class="underline underline-offset-2">${esc(url.hostname)}</a>`;
  } catch { /* no safe source */ }
  return `<p class="mt-1 text-sm"><strong>${esc(l.w)}</strong>: ${esc(l.v)} (${esc(l.per)})
    ${l.q ? `<span class="block text-xs text-ink/70">${l.qc ? `${esc(l.qc)}: ` : ''}<span class="evidence">${esc(l.q)}</span>${source}</span>` : ''}
  </p>`;
}
function providerCard(saved: Project['providers'][number], p: Project) {
  const e = byId.get(saved.id);
  if (!e) return `<li class="rounded-xl border border-line p-4">Provider ${esc(saved.id)} is no longer in the directory; allowance unknown.
    <button data-action="remove" data-id="${esc(saved.id)}" class="${button} mt-2">Remove</button></li>`;
  const { state, result } = assessProvider(e, fitById.get(e.id) ?? null, needs, p);
  const evidence = limitingEvidence(result), first = result?.first;
  const alts = (similar.get(e.id) ?? []).map(id => byId.get(id)).filter(Boolean).slice(0, 3);
  return `<li class="rounded-xl border border-line p-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <a class="font-semibold text-free underline underline-offset-4" href="/${esc(e.category)}/${esc(e.id)}/">${esc(e.name)}</a>
      <span class="rounded-full bg-paper px-3 py-1 text-xs">${esc(labels.get(state) ?? state)}</span>
    </div>
    <p class="mt-2 text-sm text-muted">${esc(e.free_type)}${e.use === 'personal' ? ' · Personal or non-commercial use only' : ''} · checked ${esc(e.last_verified)}</p>
    ${first?.limit ? `<p class="mt-2 text-sm">First comparable limiting resource: <strong>${esc(needById.get(first.need.key)?.label ?? first.need.key)}</strong> · ${Number.isFinite(first.ratio) ? `${esc(Number(first.ratio!.toFixed(2)))}× estimated need` : 'Unlimited according to the provider'}.</p>${fact(evidence.first)}` : ''}
    ${evidence.rates.length ? `<div class="mt-2"><p class="text-xs font-medium">Short-term rate limits (not counted in fit)</p>${evidence.rates.map(fact).join('')}</div>` : ''}
    ${result?.js.some(j => j.state === 'unknown' || j.state === 'once' || j.state === 'partial') ? '<p class="mt-2 text-xs text-muted">Some needs have no comparable recurring limit or have other constraints. See the provider page.</p>' : ''}
    ${snapshotChanged(saved, e) ? `<p class="mt-3 text-sm font-medium">Saved allowance details changed. <a href="/${esc(e.category)}/${esc(e.id)}/" class="underline">Review current details</a>.</p>
      <button data-action="ack" data-id="${esc(e.id)}" class="${button} mt-2">Acknowledge current details</button>` : ''}
    <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <a class="text-free underline underline-offset-4" href="/compare?ids=${encodeURIComponent(e.id)}">Compare</a>
      ${alts.map(a => `<a class="text-free underline underline-offset-4" href="/compare?ids=${encodeURIComponent(e.id + ',' + a.id)}">Compare ${esc(a.name)}</a>`).join('')}
      <button data-action="remove" data-id="${esc(e.id)}" class="text-muted underline underline-offset-4">Remove</button>
    </div>
  </li>`;
}
function refreshResults() {
  const p = project(), out = root.querySelector<HTMLElement>('[data-results]');
  if (!p || !out) return;
  const candidates = p.providers.flatMap(saved => {
    const e = byId.get(saved.id);
    if (!e) return [];
    const assessment = assessProvider(e, fitById.get(e.id) ?? null, needs, p);
    const first = assessment.result?.first;
    return first ? [{ name: e.name, key: first.need.key, ratio: first.ratio, state: assessment.state }] : [];
  });
  const bottleneck = firstStackLimit(candidates);
  out.innerHTML = `${bottleneck ? `<p class="mt-4 rounded-xl bg-paper p-3 text-sm">First comparable limit across this stack:
    <strong>${esc(bottleneck.name)} · ${esc(needById.get(bottleneck.key)?.label ?? bottleneck.key)}</strong>
    (${esc(Number(bottleneck.ratio!.toFixed(2)))}× estimated need). Other limits may be unknown or excluded.</p>` : ''}
    ${p.providers.length ? `<ul class="mt-5 space-y-3">${p.providers.map(saved => providerCard(saved, p)).join('')}</ul>` : '<p class="mt-5 text-sm text-muted">No providers yet. Choose one above.</p>'}`;
}
root.addEventListener('input', event => {
  const el = event.target as HTMLInputElement, p = project();
  if (p && el.matches('[data-name]')) drafts.set(p.id, el.value);
});
root.addEventListener('change', event => {
  const el = event.target as HTMLInputElement, p = project();
  if (el.matches('[data-project]')) { selected = el.value; share = ''; render(); root.querySelector<HTMLElement>('[data-project]')?.focus(); return; }
  if (!p) return;
  if (el.matches('[data-commercial]')) p.commercial = el.checked;
  else if (el.dataset.need && needById.has(el.dataset.need)) {
    const v = Number(el.value);
    if (el.value && Number.isFinite(v) && v > 0 && v <= 1e15) p.needs[el.dataset.need] = v;
    else delete p.needs[el.dataset.need];
  } else return;
  share = '';
  const output = root.querySelector<HTMLElement>('[data-share-output]');
  if (output) output.innerHTML = '';
  persist(); status();
  // A blur/change can precede a click on a result. Update after that click has landed.
  window.setTimeout(() => {
    const focused = document.activeElement as HTMLElement | null;
    const result = root.querySelector<HTMLElement>('[data-results]');
    const inResults = !!focused && !!result?.contains(focused);
    const action = focused?.dataset.action, id = focused?.dataset.id;
    const href = focused?.getAttribute('href');
    refreshResults();
    if (inResults) {
      const choices = [...root.querySelectorAll<HTMLElement>('[data-results] a, [data-results] button')];
      choices.find(x => action ? x.dataset.action === action && x.dataset.id === id : !!href && x.getAttribute('href') === href)?.focus();
    }
  }, 0);
});
root.addEventListener('click', event => {
  const target = event.target as HTMLElement;
  if (target.matches('[data-share-link]')) (target as HTMLInputElement).select();
  const el = target.closest<HTMLElement>('[data-action]');
  if (!el) return;
  const action = el.dataset.action, p = project();
  message = '';
  if (action === 'share' && p) {
    share = `${location.origin}/my-stack#stack=${encodeShare(p)}`;
    root.querySelector<HTMLElement>('[data-share-output]')!.innerHTML = shareOutput();
    return;
  }
  if (action === 'dismiss') {
    importCandidate = null; invalidImport = false;
    history.replaceState(null, '', location.pathname + location.search);
    render(); return;
  }
  if (action === 'presets' && !projects.length) { showPresets = !showPresets; render(); return; }
  if (action === 'preset' && !projects.length) {
    const preset = presets.find((item: any) => item.id === el.dataset.id);
    if (!preset) return;
    const next = createProject(preset.label);
    next.needs = { ...preset.v };
    projects.push(next); selected = next.id; showPresets = false; share = '';
  }
  else if (action === 'create') { const next = createProject('Untitled project'); projects.push(next); selected = next.id; share = ''; }
  else if (action === 'import' && importCandidate) {
    for (const saved of importCandidate.providers) { const e = byId.get(saved.id); if (e) acknowledge(saved, e); }
    projects.push(importCandidate); selected = importCandidate.id; importCandidate = null;
    history.replaceState(null, '', location.pathname); message = 'Imported as a new project.'; share = '';
  }
  else if (p && action === 'rename') { p.name = (drafts.get(p.id) ?? p.name).trim().slice(0, 100) || 'Untitled project'; drafts.delete(p.id); }
  else if (p && action === 'delete') { if (!confirm(`Delete “${p.name}” from this browser?`)) return; projects = projects.filter(x => x.id !== p.id); drafts.delete(p.id); selected = projects[0]?.id ?? ''; share = ''; }
  else if (p && action === 'add') {
    const e = byId.get(root.querySelector<HTMLSelectElement>('[data-picker]')!.value);
    if (!e) return;
    addProvider(p, e); message = `${e.name} is in this project.`; share = '';
  }
  else if (p && action === 'remove') { p.providers = p.providers.filter(x => x.id !== el.dataset.id); share = ''; }
  else if (p && action === 'ack') { const saved = p.providers.find(x => x.id === el.dataset.id); const e = saved && byId.get(saved.id); if (saved && e) acknowledge(saved, e); }
  else return;
  persist(); render();
  if (action === 'preset' || action === 'create') root.querySelector<HTMLElement>('[data-name]')?.focus();
});
window.addEventListener('storage', event => {
  if (event.key === 'stillfree-my-stack-v1' && event.newValue !== version) { conflict = true; status(); }
});
render();
