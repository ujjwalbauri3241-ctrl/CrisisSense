import { areas } from './directory.js';
import { levels, types } from './triage.js';

import { mask, extract, supplies, suspicious } from './extraction.js';
export { mask, extract, supplies, suspicious };
export const fields = {
  language: { type: 'string', enum: ['English', 'Hindi', 'Bengali', 'Mixed', 'Unknown'] },
  location: { type: ['string', 'null'], enum: [...Object.keys(areas), null] },
  people: { type: ['integer', 'null'], minimum: 0, maximum: 99999 },
  injuries: { type: ['string', 'null'], enum: ['Reported', 'None reported', null] },
  resources: { type: 'array', items: { type: 'string', enum: Object.keys(supplies) } },
  urgency: { type: 'string', enum: levels },
  confidence: { type: 'number', minimum: 0, maximum: 1 },
  reason: { type: 'string' },
  type: { type: 'string', enum: types },
  unclear: { type: 'boolean' },
};
export const schema = {
  type: 'object',
  properties: fields,
  required: Object.keys(fields),
  additionalProperties: false,
};
export function validate(v) {
  if (!v || typeof v !== 'object' || Object.keys(v).length !== schema.required.length)
    throw Error('Invalid record');
  for (const [k, f] of Object.entries(fields)) {
    if (!Object.hasOwn(v, k)) throw Error(k);
    const val = v[k],
      kind = val === null ? 'null' : Array.isArray(val) ? 'array' : typeof val;
    if (![f.type].flat().includes(kind) && !(Number.isInteger(val) && f.type.includes('integer')))
      throw Error(k);
    if (f.enum && !f.enum.includes(val)) throw Error(k);
    if (kind === 'number' && (!Number.isFinite(val) || val < f.minimum || val > f.maximum))
      throw Error(k);
    if (
      kind === 'array' &&
      (new Set(val).size !== val.length ||
        val.length > Object.keys(supplies).length ||
        val.some((x) => !f.items.enum.includes(x)))
    )
      throw Error(k);
    if (kind === 'string' && (!val.trim() || val.length > 160)) throw Error(k);
  }
  return v;
}
export function audit(text, candidate) {
  const base = extract(text);
  if (!candidate || suspicious(text)) return base;
  try {
    const v = { ...validate(candidate) };
    let conflict = false;
    for (const k of ['location', 'people', 'injuries']) {
      if (v[k] !== base[k]) {
        v[k] = null;
        conflict = true;
      }
    }
    if (base.type !== 'Unclassified' && v.type !== base.type) {
      v.type = base.type;
      conflict = true;
    }
    v.resources = v.resources.filter((r) => base.resources.includes(r));
    if (
      v.resources.length !== candidate.resources.length ||
      v.resources.length !== base.resources.length
    ) {
      v.resources = base.resources;
      conflict = true;
    }
    if (!text.toLowerCase().includes(v.reason.toLowerCase())) {
      v.reason = base.reason;
      conflict = true;
    } else v.reason = 'Reported cue · ' + mask(v.reason);
    if (levels.indexOf(v.urgency) > levels.indexOf(base.urgency)) {
      v.urgency = base.urgency;
      v.reason = base.reason;
      conflict = true;
    }
    v.unclear ||= conflict || base.unclear || !v.location || v.confidence < 0.6;
    if (v.unclear) v.confidence = Math.min(v.confidence, 0.45);
    return { ...v, engine: 'Gemini' };
  } catch {
    return base;
  }
}
export function plan(i) {
  const teams = {
    Fire: 'Fire service',
    Flood: 'Water rescue',
    Medical: 'Medical support',
    Collision: 'Medical support',
    Infrastructure: 'Public works',
    Relief: 'Relief team',
  };
  return [teams[i.type] || 'Operator assessment', ...(i.resources || [])].join(' · ');
}
export function decorate(i, ai, seed = false) {
  const s = i.sources[0];
  return {
    ...i,
    ...ai,
    area: seed ? i.area : ai.location,
    priority: seed ? i.priority : ai.urgency,
    type: seed ? i.type : ai.type,
    verified: seed && !!i.area,
    reviewed: seed && !!i.area,
    engine: seed ? 'Drill fixture' : ai.engine,
    people: s.count,
  };
}
export const needs = (i) => !i.reviewed && !['Rejected', 'Resolved'].includes(i.status);
export const mapped = (i) =>
  i.verified === true &&
  i.reviewed === true &&
  Object.hasOwn(areas, i.area) &&
  !['Rejected', 'Resolved'].includes(i.status);
