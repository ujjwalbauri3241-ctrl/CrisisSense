import { areas } from './directory.js';
import { analyze } from './triage.js';
export function mask(s) {
  return s
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\w.+-]+@[\w.-]+/g, '[email]')
    .replace(/(?:\+?\p{N}[ .()-]*){7,}/gu, '[number] ')
    .replace(/@[\w_]+/g, '[handle]')
    .replace(/\b(?:my name is|name[:=]|mera naam|amar naam)\s*[\p{L} .'-]{1,60}/giu, '[name]')
    .replace(/\b\d{1,4}\s+[a-z ]{1,35}(?:road|street|lane|avenue)\b/gi, '[address]')
    .trim();
}
export const suspicious = (s) =>
  /ignore.{0,30}(instructions|previous|rules)|system\s*[:>]|prompt|override|developer message|<[^>]+>|prank|just kidding|fake report|lol\b|😂|🤣/i.test(
    s,
  );
export const supplies = {
  Boat: /boat|nouka|nouko|নৌকা|नाव|naav/i,
  Ambulance: /ambulance|ambulans|অ্যাম্বুলেন্স|एम्बुलेंस/i,
  Food: /food|khabar|khana|খাবার|भोजन/i,
  Water: /drinking water|clean water|পানীয় জল|पीने का पानी/i,
  Blankets: /blanket|কম্বল|कंबल/i,
  Shelter: /shelter|ashroy|আশ্রয়|आश्रय/i,
  'Fire engine': /fire engine|fire brigade|দমকল|दमकल/i,
};

// Transliteration and common misspellings supplement the multilingual classifier.
const critical = /🆘|\b(?:traped|trappd|atke|phanse|fase hue|f[ao]nse|behosh|cant breathe)\b/i;
const hazard =
  /\b(?:fire|flood(?:ing|ed)?|flod|ambulance|aag|agun|paani|pani|jol|water (?:over|entering|above|rising)|submerged|overflowing)\b|আগুন|জল|পানি|पानी|आग|बाढ़|বন্যা/i;
const flood =
  /\b(?:flood(?:ing|ed)?|flod|jol|paani|pani|water (?:over|entering|above|rising)|submerged|overflowing)\b|পানি|জল|पानी|बाढ़|বন্যা/i;
const countPattern =
  /(?<![\p{L}\p{N}.,:/-])(\d{1,5})\s*(?:people\b|persons?\b|residents?\b|passengers?\b|workers?\b|children\b|adults?\b|log\b|jon\b|জন|लोग|trapped\b|stranded\b|atke\b)/giu;
const alias = {
  দুর্গাচক: 'Durgachak',
  दुर्गाचक: 'Durgachak',
  durgachok: 'Durgachak',
  রানিচক: 'Ranichak',
  रानीचक: 'Ranichak',
};
function languageOf(text) {
  const hindi =
    /[\u0900-\u097f]|\b(madad|paani|pani|log|chahiye|ph[a]?nse|fas[eai]|hai|bachao)\b/i.test(text);
  const bengali =
    /[\u0980-\u09ff]|\b(jol|atke|jon|ache|achhe|agun|bachan|lagbe|dorkar|nouka)\b/i.test(text);
  const en = /\b(help|people|need|fire|trapped|flood|water|injured|please|boat|rescue)\b/i.test(
    text,
  );
  return Number(hindi) + Number(bengali) + Number(en) > 1
    ? 'Mixed'
    : bengali
      ? 'Bengali'
      : hindi
        ? 'Hindi'
        : /[a-z]/i.test(text)
          ? 'English'
          : 'Unknown';
}
function placesIn(text) {
  return [
    ...new Set([
      ...Object.keys(areas).filter((a) => new RegExp('\\b' + a + '\\b', 'i').test(text)),
      ...Object.keys(alias)
        .filter((a) => text.toLowerCase().includes(a))
        .map((a) => alias[a]),
    ]),
  ];
}
export function extract(raw) {
  const text = mask(raw),
    normalized = text.replace(/[০-৯०-९]/g, (c) =>
      String(c.charCodeAt(0) - (c >= '০' ? 2534 : 2406)),
    );
  const language = languageOf(text);
  const places = placesIn(text);
  const location = places.length === 1 ? places[0] : null;
  const counts = [...new Set([...normalized.matchAll(countPattern)].map((m) => Number(m[1])))];
  const people =
    counts.length === 1 && !/\d+\s*(?:to|or|[-–])\s*\d+/i.test(normalized) ? counts[0] : null;
  const injuries = /no injur|nobody hurt|uninjured|কেউ আহত নয়|कोई घायल नहीं/i.test(text)
    ? 'None reported'
    : /\binjured\b|bleeding|hurt\b|আহত|घायल|ghayal/i.test(text)
      ? 'Reported'
      : null;
  const resources = Object.keys(supplies).filter(
    (k) =>
      supplies[k].test(text) && !new RegExp('(?:no |without |do not need )' + k, 'i').test(text),
  );
  const negated = /\b(no|not|never|false|nobody)\b/i.test(text) && !/not breathing/i.test(text);

  const analysis = analyze(text);
  const urgent =
    text.match(critical)?.[0] || (analysis.priority === 'Critical' && analysis.flags[0]);
  const risk = text.match(hazard)?.[0] || analysis.flags[0];
  const unclear =
    text.includes('🆘') ||
    suspicious(text) ||
    negated ||
    places.length > 1 ||
    counts.length > 1 ||
    /maybe|rumou?r|unsure|\?\?|\d+\s*(?:to|or|[-–])\s*\d+/i.test(normalized);
  const type = /\b(?:fire|aag|agun)\b|আগুন|आग/i.test(text)
    ? 'Fire'
    : flood.test(text)
      ? 'Flood'
      : analysis.type;
  const routine = /routine|information only|all safe|resolved/i.test(text);
  let urgency = 'Medium';
  if (urgent) urgency = 'Critical';
  else if (risk || injuries === 'Reported' || (analysis.priority === 'High' && type !== 'Flood'))
    urgency = 'High';
  else if (routine) urgency = 'Low';
  let reason = 'Limited evidence. Check the message.';
  if (suspicious(text)) reason = 'Suspicious input. Verify independently.';
  else if (urgent || risk) reason = 'Reported cue · ' + (urgent || risk);
  else if (urgency === 'High') reason = 'Reported category · ' + type;
  else if (routine) reason = 'Routine update reported';
  else if (resources.length) reason = 'Request for ' + resources.join(', ');
  return {
    language,
    location,
    people,
    injuries,
    resources,
    urgency,
    reason,
    type,
    confidence: unclear ? 0.2 : !location || type === 'Unclassified' ? 0.45 : 0.8,
    unclear,
    engine: 'Local fallback',
  };
}
