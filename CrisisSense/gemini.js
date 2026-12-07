import { schema, mask, suspicious, validate } from './dist/engine.js';
import { areas } from './dist/directory.js';
import { validMessages } from './dist/intake.js';
import { policies } from './prompts.js';
export async function batch(messages, key, send = fetch) {
  if (!validMessages(messages)) throw Error('Invalid input');
  const inputs = messages.map(mask),
    results = inputs.map(() => null);
  const ids = inputs.map((_, i) => i).filter((i) => !suspicious(inputs[i]));
  if (!key || !ids.length) return results;
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) +
    ':generateContent';
  const system =
    Object.values(policies).join('\n') + '\nDistricts: ' + Object.keys(areas).join(', ');
  try {
    const res = await send(url, {
      method: 'POST',
      signal: AbortSignal.timeout(24000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(ids.map((i) => inputs[i])) }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseJsonSchema: { type: 'array', items: schema },
        },
      }),
    });
    if (!res.ok) return results;
    const rows = JSON.parse((await res.json()).candidates[0].content.parts[0].text);
    if (!Array.isArray(rows) || rows.length !== ids.length) return results;
    rows.forEach((row, j) => {
      try {
        const text = inputs[ids[j]];
        validate(row);

        if (!text.toLowerCase().includes(row.reason.toLowerCase())) return;
        results[ids[j]] = row;
      } catch {
        /* Preserve null for a single failed schema check. */
      }
    });
  } catch {
    /* Network failures, malformed output and timeouts all use local extraction. */
  }
  return results;
}

let credits = 60,
  reset = Date.now() + 60000;
export async function triageRoute(req, res, headers) {
  const reply = (status, obj) => {
    res.writeHead(status, {
      ...headers,
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
    });
    res.end(JSON.stringify(obj));
  };
  if (
    req.headers['sec-fetch-site'] === 'cross-site' ||
    req.headers['content-type']?.split(';')[0] !== 'application/json'
  )
    return reply(403, {});
  try {
    let length = 0;
    const chunks = [];
    for await (const part of req) {
      length += part.length;
      if (length > 65536) return reply(413, {});
      chunks.push(part);
    }
    const { messages } = JSON.parse(Buffer.concat(chunks).toString());
    if (Date.now() >= reset) {
      credits = 60;
      reset = Date.now() + 60000;
    }
    if (!validMessages(messages)) return reply(400, {});
    if (messages.length > credits) return reply(429, {});
    credits -= messages.length;
    return reply(200, { results: await batch(messages, process.env.GEMINI_API_KEY) });
  } catch {
    return reply(400, {});
  }
}
