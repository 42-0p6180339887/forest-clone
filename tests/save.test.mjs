import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

// Run the shipped script against an in-memory page and an empty local store.
function app() {
  const element = () => ({ addEventListener() {}, appendChild() {}, classList: { toggle() {} } });
  const storage = new Map();
  const sandbox = {
    document: { getElementById: element, createElement: element, addEventListener() {}, querySelectorAll: () => [] },
    window: {},
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  };
  runInNewContext(source, sandbox, { timeout: 2000 });
  return sandbox;
}

function record(id, status = 'grown') {
  return { id, species: 'oak', status, plannedMin: 25, focusedSec: 1500, endedAt: new Date(id).toISOString() };
}

test('imports merge by ID and recompute the balance', () => {
  const client = app();
  const json = JSON.stringify({ coins: 999, sessions: [record(1000), record(2000, 'withered')] });
  assert.equal(client.importSaveText(json), 2);
  assert.equal(client.importSaveText(json), 0);
  assert.equal(client.buildSaveData().coins, 25);
});

test('a cleared record cannot return from an older device', () => {
  const client = app();
  client.mergeSaveData({ sessions: [record(1000), record(2000)] });
  client.mergeSaveData({ clearedAt: new Date(1000).toISOString(), sessions: [] });
  assert.equal(client.mergeSaveData({ sessions: [record(1000)] }), 0);
  assert.equal(client.buildSaveData().sessions[0].id, 2000);
  assert.equal(client.buildSaveData().coins, 25);
});

test('invalid imports leave the current export intact', () => {
  const client = app();
  client.mergeSaveData({ sessions: [record(1000)] });
  const before = JSON.stringify(client.buildSaveData().sessions);
  for (const text of ['{', '{}', '{"format":"other","sessions":[]}']) {
    assert.throws(() => client.importSaveText(text));
    assert.equal(JSON.stringify(client.buildSaveData().sessions), before);
  }
});
