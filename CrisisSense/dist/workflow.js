import { areas, teams } from './directory.js';
import { assign, types, levels } from './triage.js';
import { mask, mapped, needs } from './engine.js';

const specialty = {
  Flood: 'Water rescue',
  Fire: 'Fire service',
  Collision: 'Medical support',
  Medical: 'Medical support',
  Infrastructure: 'Infrastructure',
  Relief: 'Relief supplies',
};
export function byPriority(a, b) {
  return levels.indexOf(a.priority) - levels.indexOf(b.priority) || b.time - a.time || a.id - b.id;
}

// A proposed team appears at most once. Previewing never reserves a team.
export function responsePlan(incidents) {
  const open = incidents.filter((i) => !['Resolved', 'Rejected'].includes(i.status));
  const busy = new Set(open.map((i) => i.team).filter(Boolean));
  return open.sort(byPriority).map((item) => {
    if (needs(item)) return { item, action: 'Verify report first' };
    if (!mapped(item)) return { item, action: 'Verify location first' };
    if (item.team) return { item, action: 'Assigned · ' + item.team };
    const kind = specialty[item.type];
    if (!kind) return { item, action: 'Review category' };
    const available = teams.find(([name, role]) => role === kind && !busy.has(name));
    if (!available) return { item, action: 'No free ' + kind.toLowerCase() + ' team' };
    const [team] = available;
    busy.add(team);
    return { item, team, action: 'Suggested · ' + team };
  });
}

// Validate the complete edit before replacing the current snapshot.
export function review(incidents, id, data, confirm) {
  const current = incidents.find((i) => i.id === id);
  if (!current) throw Error('Report no longer available.');
  const area = data.area || null;
  const people = data.people === '' ? null : Number(data.people);
  if (area && !Object.hasOwn(areas, area)) throw Error('Choose a listed location.');
  if (people !== null && (!Number.isInteger(people) || people < 0 || people > 99999))
    throw Error('Enter a whole headcount from 0 to 99999.');
  if (!types.includes(data.type) || !levels.includes(data.priority))
    throw Error('Check category and priority.');
  if (!['', 'Reported', 'None reported'].includes(data.injuries))
    throw Error('Check injury status.');
  if (data.team && !teams.some(([name]) => name === data.team))
    throw Error('Choose a listed team.');
  const working = ['Assigned', 'On scene'].includes(data.status);
  if (working && !area) throw Error('Verify a location before assigning a team.');
  if (!confirm && (working || data.status === 'Resolved'))
    throw Error('Use Confirm to assign or resolve. Select Pending to save for review.');
  const resources = [
    ...new Set(
      mask(data.resources)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  const next = assign(incidents, id, data.team, data.status);
  const item = next.find((i) => i.id === id);
  if (current.area !== area) item.locationSource = 'Operator';
  if (current.priority !== data.priority)
    item.reason = 'Operator priority override · ' + data.priority;
  if (current.type !== data.type) item.title = data.type + ' · #' + id;
  Object.assign(item, {
    area,
    people,
    injuries: data.injuries || null,
    resources,
    verified: Boolean(area) && confirm,
    reviewed: confirm,
    type: data.type,
    priority: data.priority,
    location: area,
    urgency: data.priority,
  });
  return next;
}
