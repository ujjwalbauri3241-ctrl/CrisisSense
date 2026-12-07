import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestSuggestions, prepareReports, validMessages } from '../dist/intake.js';

test('Local mode never transmits messages', async () => {
  let called = false;
  const result = await requestSuggestions(['fictional report'], false, () => {
    called = true;
  });
  assert.equal(called, false);
  assert.deepEqual(result, []);
});
test('Discard truncated model arrays to avoid cross-report contamination', async () => {
  const mock = async () => ({ ok: true, json: async () => ({ results: [{}] }) });
  assert.deepEqual(await requestSuggestions(['one', 'two'], true, mock), []);
});
test('Masked source reports keep stable ids and wait for human review', () => {
  const reports = prepareReports(['Durgachak 2 people trapped, call 9876543210', 'help'], [], 42);
  assert.deepEqual(
    reports.map((r) => r.id),
    [42, 43],
  );
  assert.equal(reports[0].people, 2);
  assert.equal(reports[1].area, null);
  assert.doesNotMatch(JSON.stringify(reports), /9876543210/);
  assert.ok(reports.every((r) => !r.verified && !r.reviewed));
});
test('Shared message limits accept the maximum batch and reject extra lines', () => {
  const input = Array(20).fill('x'.repeat(800));
  assert.ok(validMessages(input));
  assert.ok(!validMessages([...input, 'extra']));
});
