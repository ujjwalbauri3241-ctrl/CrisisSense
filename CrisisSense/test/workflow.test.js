import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../dist/scenario.js';
import { review, responsePlan } from '../dist/workflow.js';
import { extract, audit, mapped, needs, validate, decorate } from '../dist/engine.js';
import { evaluate } from '../dist/evaluation.js';
import { linkReports, findMatches } from '../dist/triage.js';
import { briefing } from '../dist/briefing.js';

const now = 1700000000000;
const records = createState(now).incidents.map((i) =>
  decorate(i, extract(i.sources[0].text), true),
);
const [first, , other] = records;
const draft = {
  area: first.area,
  people: '0',
  injuries: '',
  resources: 'Boat, Boat',
  team: '',
  status: 'Pending',
  type: 'Flood',
  priority: 'Critical',
};
const assigned = { ...draft, team: 'Rescue 02', status: 'Assigned' };

test('A pending correction preserves zero and waits for human confirmation', () => {
  const changes = review(records, first.id, draft, false);
  assert.equal(changes[0].people, 0);
  assert.deepEqual(changes[0].resources, ['Boat']);
  assert.ok(needs(changes[0]));
  assert.ok(!mapped(changes[0]));
  assert.equal(first.people, 6);
  assert.equal(changes[0].sources[0].count, 6);
});
test('Unknown location stays off the map even after confirmation', () => {
  const [item] = review(records, first.id, { ...draft, area: '', people: '' }, true);
  assert.equal(item.people, null);
  assert.equal(item.location, null);
  assert.equal(mapped(item), false);
  assert.equal(responsePlan([item])[0].team, undefined);
});
test('Only confirmation with a known location can allocate a team', () => {
  const before = structuredClone(records);
  assert.throws(() => review(records, first.id, assigned, false), /Confirm/);
  assert.throws(() => review(records, first.id, { ...assigned, area: '' }, true), /location/);
  assert.throws(
    () => review(records, first.id, { ...assigned, team: 'Rescue 01' }, true),
    /already/,
  );
  assert.deepEqual(records, before);
  const [confirmed] = review(records, first.id, assigned, true);
  assert.equal(confirmed.team, 'Rescue 02');
  assert.ok(mapped(confirmed));
});
test('Reject invalid operator data before any mutation', () => {
  for (const patch of [
    { people: '-1' },
    { people: '1.2' },
    { people: '100000' },
    { area: 'constructor' },
    { priority: 'Other' },
    { type: 'Unknown' },
    { team: 'Rescue 99' },
    { injuries: 'unknown' },
  ])
    assert.throws(() => review(records, first.id, { ...draft, ...patch }, true));
});
test('Suggestions respect availability, priority and review status without reserving teams', () => {
  const low = { ...first, id: 2, priority: 'Low' };
  const pending = { ...first, id: 3, reviewed: false, verified: false };
  const input = [low, other, pending, first];
  const before = structuredClone(input);
  const plan = responsePlan(input);
  assert.equal(plan.find((p) => p.item === first).team, 'Rescue 02');
  assert.match(plan.find((p) => p.item === low).action, /No free/);
  assert.match(plan.find((p) => p.item === pending).action, /Verify/);
  assert.deepEqual(input, before);
});
test('Linking enforces the same eligibility as duplicate suggestions', () => {
  for (const patch of [
    { verified: undefined },
    { verified: false },
    { area: 'Unknown' },
    { type: 'Medical' },
    { status: 'Rejected' },
    { status: 'Resolved' },
    { time: NaN },
    { time: first.time - 2700001 },
    { id: first.id },
  ]) {
    const changed = { ...other, ...patch };
    assert.equal(findMatches([first, changed]).length, 0);
    assert.throws(() => linkReports(first, changed));
  }
  assert.equal(findMatches([first, { ...other, time: first.time - 2700000 }]).length, 1);
});
test('A merge preserves source conflicts, raises review and removes map eligibility', () => {
  const linked = linkReports(
    { ...first, injuries: 'Reported', resources: ['Boat'] },
    { ...other, injuries: 'None reported', resources: ['Boat', 'Food'] },
  );
  assert.equal(linked.people, null);
  assert.equal(linked.injuries, null);
  assert.deepEqual(linked.resources, ['Boat', 'Food']);
  assert.equal(linked.team, 'Rescue 01');
  assert.ok(needs(linked));
  assert.ok(!mapped(linked));
  assert.deepEqual(
    linked.sources.map((s) => s.count),
    [6, 8],
  );
});
test('Briefing distinguishes operator corrections and original source counts', () => {
  const [confirmed] = review(records, first.id, draft, true);
  const output = briefing([confirmed], [], now);
  assert.match(output, /People 0/);
  assert.match(output, /people: 6/);
  assert.match(output, /Requested Boat/);
  assert.match(output, /Reviewed/);
});
for (const [text, people, priority] of [
  ['Durgachak 5 people, 2 injured', 5, 'High'],
  ['Ranichak 3 injured', null, 'High'],
  ['दुर्गाचक ३ लोग फंसी', 3, 'Critical'],
  ['রানিচক ৪ জন নিখোঁজ', 4, 'Critical'],
  ['2 jon trappd near school', 2, 'Critical'],
  ['4-6 people stranded', null, 'Critical'],
  ['123456 people trapped', null, 'Critical'],
  ['2.5 people trapped', null, 'Critical'],
  ['water entering ground floors', null, 'High'],
  ['Unresponsive passenger', null, 'Critical'],
  ['3 people or 5 people trapped', null, 'Critical'],
])
  test('Dashboard extraction · ' + text, () => {
    const result = extract(text);
    assert.equal(result.people, people);
    assert.equal(result.urgency, priority);
    assert.ok(result.reason);
  });
test('Gemini disagreement cannot silently downgrade urgency or substitute unsupported facts', () => {
  const text = 'Durgachak 4 people trapped in flood need boat';
  const { engine, ...base } = extract(text);
  const candidate = {
    ...base,
    people: 7,
    location: 'Ranichak',
    type: 'Fire',
    resources: ['Food'],
    reason: 'people',
    urgency: 'Low',
  };
  const result = audit(text, candidate);
  assert.equal(result.people, null);
  assert.equal(result.location, null);
  assert.equal(result.type, 'Flood');
  assert.deepEqual(result.resources, ['Boat']);
  assert.equal(result.urgency, 'Critical');
  assert.ok(result.unclear && result.confidence <= 0.45);
  assert.throws(() => validate({ ...candidate, resources: ['Food', 'Food'] }));
});
test('All original regression labels are checked, including missing fields', () => {
  for (const row of evaluate().rows) assert.ok(row.correct && row.location && row.people, row.text);
});
