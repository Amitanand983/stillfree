// "Checked 3 days ago" from the static date (the date stays as the fallback), and
// "Ends …" turning into "Ended …" once the last day has passed (end of that day, UTC).
// Runs on the whole page at load, and on any HTML added later (homepage previews).
const DAY = 86400000;
export function applyDates(root: ParentNode = document) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-checked]')) {
    const d = Math.floor((Date.now() - Date.parse(el.dataset.checked + 'T00:00:00Z')) / DAY);
    if (d < 0 || d > 60) continue;
    el.textContent = d === 0 ? 'Checked today' : d === 1 ? 'Checked yesterday' : `Checked ${d} days ago`;
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-ends]')) {
    if (el.dataset.ended === undefined && Date.now() > Date.parse(el.dataset.ends + 'T23:59:59Z')) { el.textContent = el.textContent!.replace(/^Ends/, 'Ended'); el.dataset.ended = ''; }
  }
}
