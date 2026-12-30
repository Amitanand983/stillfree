// Visitor count, on every page. A browser is counted once: afterwards it keeps a plain "counted" mark in its
// own storage (no ID), and only asks for the number where the footer shows it. Automated browsers never add.
// The footer line stays hidden if the counter is down.
import { automated } from '../lib/automated';

const KEY = 'stillfree-counted';
const el = document.querySelector<HTMLElement>('[data-visits]');
let counted = false;
try { counted = localStorage.getItem(KEY) === '1'; } catch { /* Storage may be blocked. */ }
const add = !counted && !navigator.webdriver && !automated(navigator.userAgent);

if (add || el) {
  // keepalive: still counted if the visitor leaves before the answer arrives.
  fetch('/api/visits', { method: add ? 'POST' : 'GET', keepalive: add })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then(({ n }: { n: number }) => {
      if (add) try { localStorage.setItem(KEY, '1'); } catch { /* The daily limit still holds. */ }
      if (!el) return;
      el.querySelector('[data-visits-n]')!.textContent = n.toLocaleString('en-US');
      if (n === 1) el.querySelector('[data-visits-word]')!.textContent = 'visitor';
      el.hidden = false;
    })
    .catch(() => {});
}
