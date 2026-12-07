import { areas } from './directory.js';
// Each line is a synthetic training example for a multinomial Naive Bayes model.
// We model incident type separately from the human-editable review priority.
const training = {
  Flood: [
    'flood flooding flooded water submerged river rising overflow waterlogged waterlogging inundation boat',
    'flood storm water rain stranded rooftop canal embankment rescue',
    'জল পানি জলমগ্ন বন্যা ডুবে নদী বৃষ্টি নৌকা জল উঠছে',
    'बाढ़ पानी जलभराव डूब नदी बारिश नाव पानी भरा',
  ],
  Fire: [
    'fire burning smoke flames blaze building burning black smoke',
    'warehouse fire factory smoke explosion kitchen gas leak fire',
    'আগুন ধোঁয়া ধোঁয়া জ্বলছে গ্যাস বিস্ফোরণ আগুন',
    'आग धुआं धुआँ जल रही गैस विस्फोट आग',
  ],
  Medical: [
    'medical unconscious chest pain breathing injured ambulance bleeding collapsed injury emergency',
    'patient fainted sick fever breath breathless heart seizure unresponsive hospital ambulance',
    'অসুস্থ অ্যাম্বুলেন্স শ্বাস অজ্ঞান আঘাত আহত রক্তপাত বুকে ব্যথা',
    'घायल बेहोश सांस साँस एम्बुलेंस खून दर्द बीमार मरीज',
  ],
  Collision: [
    'accident crash collision traffic bus car truck motorcycle vehicle overturned',
    'road accident pileup bike crash van vehicles collided highway collision',
    'দুর্ঘটনা গাড়ি বাস ট্রাক ধাক্কা সংঘর্ষ দুর্ঘটনায়',
    'दुर्घटना हादसा टक्कर बस ट्रक गाड़ी कार',
  ],
  Infrastructure: [
    'outage electricity power line fallen tree road blocked pole cable',
    'bridge damaged building damage transformer grid blackout debris landslide obstruction trees',
    'গাছ বিদ্যুৎ রাস্তা বন্ধ ভেঙে সেতু ক্ষতি',
    'बिजली पेड़ रास्ता बंद सड़क पुल क्षति',
  ],
  Relief: [
    'shelter displaced families blankets food supplies drinking relief camp shortage',
    'relief shelter food distribution clothes supplies meals evacuation center',
    'আশ্রয় আশ্রয় ত্রাণ খাবার কম্বল খাদ্য শিবির',
    'राहत आश्रय भोजन खाना कंबल शिविर राशन',
  ],
};
const words = (text) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) || [];
const vocab = new Set();
const model = Object.entries(training).map(([type, lines]) => {
  const tokens = words(lines.join(' '));
  const freq = new Map();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) || 0) + 1);
    vocab.add(token);
  }
  return { type, freq, total: tokens.length };
});
export const types = [...Object.keys(training), 'Unclassified'];
export const levels = ['Critical', 'High', 'Medium', 'Low'];
const urgent = [
  'trapped',
  'stranded',
  'unconscious',
  'not breathing',
  'cannot breathe',
  'can’t breathe',
  "can't breathe",
  'missing',
  'unresponsive',
  'heavy bleeding',
  'chest pain',
  'people inside',
  'আটকে',
  'নিখোঁজ',
  'অজ্ঞান',
  'শ্বাসকষ্ট',
  'শ্বাস নিতে পারছে না',
  'ফেঁসে',
  'ফাঁদে',
  'फंसे',
  'फँसे',
  'फंसा',
  'फंसी',
  'फँसी',
  'बेहोश',
  'लापता',
  'सांस नहीं',
  'साँस नहीं',
];
const elevated = [
  'rising',
  'injured',
  'smoke',
  'burning',
  'blocked',
  'live wire',
  'collapsed',
  'আহত',
  'ধোঁয়া',
  'বাড়ছে',
  'घायल',
  'धुआं',
  'बढ़',
];
export function analyze(text) {
  const tokens = words(text).filter((t) => vocab.has(t));
  const ranked = model
    .map(({ type, freq, total }) => ({
      type,
      score: tokens.reduce(
        (sum, t) => sum + Math.log(((freq.get(t) || 0) + 1) / (total + vocab.size)),
        0,
      ),
      evidence: [...new Set(tokens.filter((t) => freq.has(t)))],
    }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const type = tokens.length && best.score - ranked[1].score > 0.1 ? best.type : 'Unclassified';
  const normalized = words(text).join(' ');
  const matches = (list) =>
    list.filter((s) => (' ' + normalized + ' ').includes(' ' + words(s).join(' ') + ' '));
  const critical = matches(urgent);
  const high = matches(elevated);
  let priority = 'Medium';
  if (critical.length) priority = 'Critical';
  else if (high.length || ['Medical', 'Collision', 'Fire', 'Flood'].includes(type))
    priority = 'High';
  else if (type !== 'Unclassified') priority = 'Medium';
  return {
    type,
    priority,
    evidence: type === 'Unclassified' ? [] : best.evidence,
    flags: [...critical, ...high],
    language: /[\u0980-\u09ff]/.test(text)
      ? 'Bengali'
      : /[\u0900-\u097f]/.test(text)
        ? 'Hindi'
        : 'English / other',
  };
}

const windowMs = 45 * 60 * 1000;
function eligible(i) {
  return (
    i.verified === true &&
    Object.hasOwn(areas, i.area) &&
    types.includes(i.type) &&
    i.type !== 'Unclassified' &&
    ['Pending', 'Assigned', 'On scene'].includes(i.status) &&
    Number.isFinite(i.time) &&
    levels.includes(i.priority)
  );
}
function compatible(a, b) {
  return (
    a.id !== b.id && a.area === b.area && a.type === b.type && Math.abs(a.time - b.time) <= windowMs
  );
}
function estimates(sources) {
  return new Set(sources.map((s) => s.count).filter((n) => n != null));
}
export function findMatches(incidents, dismissed = []) {
  const groups = new Map(),
    pairs = [],
    ignored = new Set(dismissed);
  for (const item of incidents) {
    if (!eligible(item)) continue;
    const key = item.area + '/' + item.type;
    const group = groups.get(key) || [];
    for (const other of group) {
      if (!compatible(item, other)) continue;
      const id = [item.id, other.id].sort().join('-');
      if (ignored.has(id)) continue;
      const conflict = estimates([...item.sources, ...other.sources]).size > 1;
      pairs.push({ id, a: other, b: item, conflict });
    }
    group.push(item);
    groups.set(key, group);
  }
  return pairs.sort((a, b) => Number(b.conflict) - Number(a.conflict));
}

// Check again on the write path, even when the UI has already suggested a match.
export function linkReports(a, b) {
  if (!eligible(a) || !eligible(b) || !compatible(a, b))
    throw Error('Reports are no longer a verified match.');
  if (a.team && b.team) throw Error('Review the team assignments first.');
  const owner = a.team ? a : b.team ? b : a.time <= b.time ? a : b;
  const lead = levels.indexOf(a.priority) <= levels.indexOf(b.priority) ? a : b;
  const sources = [...a.sources, ...b.sources].sort((x, y) => y.time - x.time);
  const counts = estimates(sources);
  const injuries = new Set([a.injuries, b.injuries].filter(Boolean));
  return {
    ...owner,
    sources,
    priority: lead.priority,
    urgency: lead.priority,
    location: owner.area,
    time: Math.max(a.time, b.time),
    verified: false,
    reviewed: false,
    unclear: true,
    engine: 'Linked reports',
    language: a.language === b.language ? a.language : 'Mixed',
    confidence: Math.min(a.confidence ?? 0, b.confidence ?? 0, 0.45),
    people: counts.size === 1 ? [...counts][0] : null,
    injuries: injuries.size === 1 ? [...injuries][0] : null,
    resources: [...new Set([...(a.resources || []), ...(b.resources || [])])],
    reason: 'Linked reports · ' + (lead.reason || lead.priority),
  };
}
export function assign(incidents, id, team, status) {
  if (!['Pending', 'Assigned', 'On scene', 'Resolved'].includes(status))
    throw Error('Unknown status.');
  if (['Assigned', 'On scene'].includes(status) && !team) throw Error('Choose an available team.');
  if (team && incidents.some((i) => i.id !== id && i.team === team))
    throw Error('Team already assigned.');
  return incidents.map((i) =>
    i.id === id ? { ...i, status, team: ['Pending', 'Resolved'].includes(status) ? '' : team } : i,
  );
}
