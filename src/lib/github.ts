// GitHub links and contributor credit. Pure functions, so tests can import them.
export const REPO = 'https://github.com/Amitanand983/stillfree';
export const ISSUE = (template: string) => `${REPO}/issues/new?template=${template}.yml`;

type Ref = { id: string; category: string; name: string };
// Opens the file in GitHub's editor. Visitors without write access get a fork and a pull request.
export const editUrl = (e: Pick<Ref, 'id' | 'category'>) => `${REPO}/edit/main/data/${e.category}/${e.id}.json`;
// Opens the "report an outdated entry" form with this entry already filled in.
export const reportUrl = (e: Ref) => `${ISSUE('report-change')}&title=${encodeURIComponent(`Outdated: ${e.name}`)}&entry=${encodeURIComponent(`https://stillfree.dev/${e.category}/${e.id}/`)}`;

export const profileUrl = (handle: string) => `https://github.com/${handle}`;

export type Credit = { handle: string; entries: number };
// Who added entries, most entries first. Handles differ only in case on GitHub, so count them together.
export function credits(entries: { added_by?: string }[]): Credit[] {
  const by = new Map<string, Credit>();
  for (const { added_by: h } of entries) if (h) {
    const c = by.get(h.toLowerCase()) ?? { handle: h, entries: 0 };
    c.entries++; by.set(h.toLowerCase(), c);
  }
  return [...by.values()].sort((a, b) => b.entries - a.entries || a.handle.localeCompare(b.handle, 'en'));
}

export const START = '<!-- contributors:start (npm run contributors) -->', END = '<!-- contributors:end -->';
const MAINTAINER = 'Amitanand983';
// Replaces the block between the markers in the README; everything else stays as it is.
export function withContributors(readme: string, list: Credit[]): string {
  const a = readme.indexOf(START), b = readme.indexOf(END);
  if (a < 0 || b < a) throw new Error('README.md needs the contributors markers');
  const cell = (handle: string, role: string) => `<td align="center"><a href="${profileUrl(handle)}"><img src="${profileUrl(handle)}.png?size=64" width="64" height="64" alt=""><br><sub><b>${handle}</b></sub></a><br><sub>${role}</sub></td>`;
  const cells = [cell(MAINTAINER, 'maintainer'),
    ...list.filter((c) => c.handle.toLowerCase() !== MAINTAINER.toLowerCase()).map((c) => cell(c.handle, `${c.entries} ${c.entries === 1 ? 'entry' : 'entries'}`))];
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 6) rows.push(`<tr>${cells.slice(i, i + 6).join('')}</tr>`);
  return `${readme.slice(0, a)}${START}\n<table>\n${rows.join('\n')}\n</table>\n${readme.slice(b)}`;
}
