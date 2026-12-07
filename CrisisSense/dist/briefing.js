import { byPriority } from './workflow.js';
export const format = (time, options) =>
  new Date(time).toLocaleString('en-IN', { ...options, timeZone: 'Asia/Kolkata' });
export const clock = (time) => format(time, { hour: '2-digit', minute: '2-digit', hour12: false });
export function briefing(incidents, pairs, now = Date.now()) {
  const data = [
    'CrisisSense | Haldia simulation · ' +
      format(now, { dateStyle: 'medium', timeStyle: 'short' }) +
      ' IST',
    'Training only. No services contacted. All people counts are unverified.',
    'Active: ' +
      incidents.filter((i) => !['Rejected', 'Resolved'].includes(i.status)).length +
      ' | Pending Echo Check pairs: ' +
      pairs.length,
    '',
  ];
  for (const item of [...incidents].sort(byPriority)) {
    data.push(
      `#${item.id} · ${item.title} · ${item.area || 'Unknown location'} · ${item.type} · ${item.priority} · ${item.status} · ${item.team || 'No team'}`,
    );
    data.push(
      `  ${item.reviewed ? 'Reviewed' : 'Unverified'} · ${item.engine} · ${item.reason}`,
      `  People ${item.people ?? 'unknown'} · Injuries ${item.injuries || 'unknown'} · Requested ${item.resources.join(', ') || 'unknown'}`,
    );
    for (const s of item.sources)
      data.push(
        `  #${s.id} [${s.channel}, ${clock(s.time)} IST, people: ${s.count ?? 'unknown'}] ${s.text.replace(/\s+/g, ' ')}`,
      );
    data.push('');
  }
  data.push(
    'Pairs to verify',
    ...pairs.map((p) => p.id + (p.conflict ? ' · conflicting counts' : '')),
  );
  return data.join('\n');
}
export function exportBriefing(incidents, pairs) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([briefing(incidents, pairs)], { type: 'text/plain;charset=utf-8' }),
  );
  link.download = 'CrisisSense-briefing.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
