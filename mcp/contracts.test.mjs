import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

test('invalid arguments are rejected before loading data', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, STILLFREE_BASE_URL: 'file:///nonexistent' } });
  const cases = [
    ['get_free_tier', {}], ['get_free_tier', { id: null }], ['get_free_tier', { id: 1 }],
    ['get_free_stack', { id: false }], ['list_categories', { extra: true }],
    ['list_categories', JSON.parse('{"__proto__":1}')], ['get_free_tier', { id: null, extra: null }],
    ['search_free_tiers', { no_card_needed: 'true' }], ['search_free_tiers', { free_type: 'bogus' }],
    ['search_free_tiers', { limit: 1.5 }], ['search_free_tiers', { limit: 0 }],
    ['search_free_tiers', { limit: 31 }], ['search_free_tiers', []],
  ];
  const responses = [];
  const done = new Promise((resolve, reject) => {
    createInterface({ input: child.stdout }).on('line', line => responses.push(JSON.parse(line)));
    child.on('error', reject); child.on('close', resolve);
  });
  cases.forEach(([name, args], id) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) + '\n'));
  child.stdin.end();
  await done;
  assert.equal(responses.length, cases.length);
  for (const r of responses) assert.equal(r.error?.code, -32602, JSON.stringify(r));
  console.log(`Broken MCP fixtures: ${responses.length} rejected with -32602`);
});

test('null optional arguments are treated as omitted', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, STILLFREE_BASE_URL: 'file:///nonexistent' } });
  const cases = [
    ['search_free_tiers', { query: null, category: null, free_type: null, no_card_needed: null, limit: null }],
    ['get_free_stack', { id: null }], ['list_categories', null], ['search_free_tiers', null],
  ];
  const responses = [];
  const done = new Promise((resolve, reject) => {
    createInterface({ input: child.stdout }).on('line', line => responses.push(JSON.parse(line)));
    child.on('error', reject); child.on('close', resolve);
  });
  cases.forEach(([name, args], id) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) + '\n'));
  child.stdin.end();
  await done;
  assert.equal(responses.length, cases.length);
  // Accepted calls reach the data loader, which fails here because the data URL doesn't exist.
  for (const r of responses) assert.ok(!r.error && r.result, JSON.stringify(r));
  console.log(`Null optional arguments: ${responses.length} accepted`);
});
