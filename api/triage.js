import { Readable } from 'node:stream';
import { triageRoute } from '../CrisisSense/gemini.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Reuse the Node service's byte cap, rate limit, masking and per-row validation.
export default {
  async fetch(request) {
    if (request.method === 'GET') {
      return Response.json({
        service: 'CrisisSense',
        configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        revision: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || null,
      }, { headers });
    }
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
    }
    const input = request.body ? Readable.fromWeb(request.body) : Readable.from([]);
    input.headers = Object.fromEntries(request.headers);
    const response = {
      writeHead(status, fields) { this.options = { status, headers: fields }; },
      end(body) { this.result = new Response(body, this.options); },
    };
    await triageRoute(input, response, headers);
    return response.result;
  },
};
