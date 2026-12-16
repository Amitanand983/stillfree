// Browser-local projects. Share payloads deliberately contain no project names or snapshots.
import { judgeEntry } from './fit-judge.ts';
type FitEntry = Parameters<typeof judgeEntry>[0];
type FitNeed = Parameters<typeof judgeEntry>[1][number] & { cats: string[] };
export function assessProvider(e: { category: string; free_type: string; use?: string }, fit: FitEntry | null, needs: FitNeed[], project: Project) {
  const active = needs.filter(n => n.cats.includes(e.category) && project.needs[n.key] > 0);
  const result = fit && active.length ? judgeEntry(fit, active, project.needs, project.commercial) : null;
  const state = project.commercial && e.use === 'personal' ? 'personal' : ['trial', 'free-credits', 'application'].includes(e.free_type) ? 'temporary' : result?.state ?? 'unknown';
  return { state, result };
}
export function limitingEvidence(result: ReturnType<typeof judgeEntry>) {
  const rates = result?.js.flatMap(j => j.rates) ?? [];
  return { first: result?.first?.limit?.l, rates: [...new Map(rates.map(r => [JSON.stringify(r), r])).values()] };
}
export function firstStackLimit<T extends { ratio?: number; state: string }>(rows: T[]): T | null {
  return rows.filter(row => !['personal', 'temporary'].includes(row.state) && typeof row.ratio === 'number' && Number.isFinite(row.ratio)).sort((a, b) => a.ratio! - b.ratio!)[0] ?? null;
}
export type StackEntry = { id: string; limits: any[] };
export type SavedProvider = { id: string; snapshot: string | null };
export type Project = { id: string; name: string; providers: SavedProvider[]; needs: Record<string, number>; commercial: boolean };
const KEY = 'stillfree-my-stack-v1';
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{1,100}$/.test(id);
export function createProject(name: string): Project {
  return { id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: name.trim().slice(0, 100) || 'Untitled project', providers: [], needs: {}, commercial: false };
}
export function snapshot(e: StackEntry): string {
  return JSON.stringify(e.limits.filter(l => !l.kind || l.kind === 'limit').map(l => JSON.stringify({ what: l.what, value: l.value, n: l.n ?? null })).sort());
}
export function addProvider(p: Project, e: StackEntry) { if (!p.providers.some(x => x.id === e.id)) p.providers.push({ id: e.id, snapshot: snapshot(e) }); }
export function snapshotChanged(p: SavedProvider, e: StackEntry) {
  if (p.snapshot === null) return false;
  try {
    const old = JSON.parse(p.snapshot);
    return (Array.isArray(old) && old.some(item => item && typeof item === 'object') ? snapshot({ id: e.id, limits: old }) : p.snapshot) !== snapshot(e);
  } catch { return true; }
}
export function acknowledge(p: SavedProvider, e: StackEntry) { p.snapshot = snapshot(e); }
export function encodeShare(p: Project) {
  return encodeURIComponent(JSON.stringify({ v: 1, providers: p.providers.map(x => x.id), needs: p.needs, commercial: p.commercial }));
}
export function decodeShare(encoded: string, catalogue: { providers: Set<string>; needs: Set<string> }): Project | null {
  try {
    if (encoded.length > 12000) return null;
    const x = JSON.parse(decodeURIComponent(encoded));
    if (x.v !== 1 || !Array.isArray(x.providers) || x.providers.length > 200 || !x.providers.every((id: unknown) => validId(id) && catalogue.providers.has(id)) || !x.needs || typeof x.needs !== 'object' || Array.isArray(x.needs) || typeof x.commercial !== 'boolean') return null;
    const pairs = Object.entries(x.needs);
    if (!pairs.every(([key, value]) => catalogue.needs.has(key) && typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1e15)) return null;
    const p = createProject('Imported stack');
    p.providers = [...new Set<string>(x.providers)].map(id => ({ id, snapshot: null }));
    p.needs = Object.fromEntries(pairs) as Record<string, number>;
    p.commercial = x.commercial;
    return p;
  } catch { return null; }
}
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
function validProject(x: any): x is Project {
  return x && typeof x.id === 'string' && typeof x.name === 'string' && Array.isArray(x.providers) && x.providers.every((p: any) => p && validId(p.id) && (p.snapshot === null || typeof p.snapshot === 'string')) && x.needs && typeof x.needs === 'object' && !Array.isArray(x.needs) && Object.values(x.needs).every(v => typeof v === 'number' && Number.isFinite(v) && v > 0) && typeof x.commercial === 'boolean';
}
export function loadProjects(storage: StorageLike | null): { projects: Project[]; available: boolean } {
  try {
    if (!storage) throw Error('unavailable');
    const raw = storage.getItem(KEY);
    if (!raw) return { projects: [], available: true };
    const projects = JSON.parse(raw);
    if (!Array.isArray(projects) || !projects.every(validProject)) throw Error('invalid');
    return { projects, available: true };
  } catch { return { projects: [], available: false }; }
}
export function loadVersioned(storage: StorageLike | null) {
  try {
    if (!storage) throw Error('unavailable');
    const version = storage.getItem(KEY);
    const result = loadProjects({ getItem: () => version, setItem: () => {} });
    return { ...result, version };
  } catch { return { projects: [] as Project[], available: false, version: null }; }
}
export function saveVersioned(storage: StorageLike | null, projects: Project[], expected: string | null): { status: 'saved' | 'conflict' | 'unavailable'; version?: string } {
  try {
    if (!storage) return { status: 'unavailable' };
    if (storage.getItem(KEY) !== expected) return { status: 'conflict' };
    const version = JSON.stringify(projects);
    storage.setItem(KEY, version);
    return { status: 'saved', version };
  } catch { return { status: 'unavailable' }; }
}
export function saveProjects(storage: StorageLike | null, projects: Project[]) {
  try { if (!storage) return false; storage.setItem(KEY, JSON.stringify(projects)); return true; } catch { return false; }
}
