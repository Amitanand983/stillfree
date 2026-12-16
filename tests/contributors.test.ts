import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { credits, editUrl, reportUrl, withContributors, START, END } from '../src/lib/github.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const schema = JSON.parse(read('schema/entry.schema.json'));

test('added_by takes GitHub usernames only', () => {
  const inSchema = new RegExp(schema.properties.added_by.pattern);
  for (const ok of ['a', 'octocat', 'Amitanand983', 'a-b-c', 'x'.repeat(39)]) assert.match(ok, inSchema);
  for (const bad of ['', '@octocat', '-a', 'a-', 'a--b', 'a b', 'a/b', '"><script>', 'x'.repeat(40), 'https://github.com/a']) assert.doesNotMatch(bad, inSchema);
  assert.ok(!schema.required.includes('added_by'));
});

test('credits count each person once, most entries first', () => {
  assert.deepEqual(credits([{ added_by: 'zed' }, {}, { added_by: 'Amy' }, { added_by: 'amy' }, { added_by: 'bob' }]),
    [{ handle: 'Amy', entries: 2 }, { handle: 'bob', entries: 1 }, { handle: 'zed', entries: 1 }]);
});

test('the README table changes only between its markers and can be run again', () => {
  const doc = `before\n${START}\nold\n${END}\nafter\n`;
  const once = withContributors(doc, [{ handle: 'octocat', entries: 1 }, { handle: 'amitanand983', entries: 9 }]);
  assert.ok(once.startsWith('before\n') && once.endsWith(`${END}\nafter\n`) && !once.includes('old'));
  assert.match(once, /octocat<\/b>.*1 entry/);
  assert.equal(once.match(/maintainer/g)?.length, 1);
  assert.ok(!once.includes('9 entries')); // the maintainer is listed once, as maintainer
  assert.equal(withContributors(once, [{ handle: 'octocat', entries: 1 }, { handle: 'amitanand983', entries: 9 }]), once);
  assert.throws(() => withContributors('no markers', []));
  assert.ok(read('README.md').includes(START) && read('README.md').includes(END));
});

test('entry links open the right file and a filled-in report', () => {
  const e = { id: 'groq', category: 'llm-apis', name: 'Groq & co' };
  assert.equal(editUrl(e), 'https://github.com/Amitanand983/stillfree/edit/main/data/llm-apis/groq.json');
  const u = new URL(reportUrl(e));
  assert.equal(u.searchParams.get('template'), 'report-change.yml');
  assert.equal(u.searchParams.get('title'), 'Outdated: Groq & co');
  assert.equal(u.searchParams.get('entry'), 'https://stillfree.dev/llm-apis/groq/');
  assert.match(read('.github/ISSUE_TEMPLATE/report-change.yml'), /id: entry\b/); // the form field the link fills
});

test('the suggestion form offers every category', () => {
  const form = read('.github/ISSUE_TEMPLATE/suggest-provider.yml');
  for (const c of schema.properties.category.enum) assert.match(form, new RegExp(`^ +- ${c}$`, 'm'), c);
});
