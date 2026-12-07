import { audit, decorate, mask } from './engine.js';
import { report } from './scenario.js';

export const maxMessages = 20;
export const maxLength = 800;
export const maxCases = 150;

export function validMessages(messages) {
  return (
    Array.isArray(messages) &&
    messages.length > 0 &&
    messages.length <= maxMessages &&
    messages.every((text) => {
      if (typeof text !== 'string' || text.length > maxLength) return false;
      const cleaned = mask(text);
      return cleaned.length > 0 && cleaned.length <= maxLength;
    })
  );
}

// Preserve positional correspondence. A partial array could shift evidence between cases.
export async function requestSuggestions(lines, enabled, send = fetch) {
  if (!enabled) return [];
  try {
    const res = await send('./api/triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: lines }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return [];
    const { results } = await res.json();
    return Array.isArray(results) && results.length === lines.length ? results : [];
  } catch {
    return [];
  }
}
export function prepareReports(lines, results, firstId) {
  return lines.map((line, k) => {
    const text = mask(line);
    const ai = audit(text, results[k]);
    const id = firstId + k;
    const item = report(
      {
        id,
        text,
        area: ai.location,
        count: ai.people,
        title: ai.type + ' · #' + id,
        channel: 'Web',
      },
      ai,
    );
    return decorate(item, ai);
  });
}
