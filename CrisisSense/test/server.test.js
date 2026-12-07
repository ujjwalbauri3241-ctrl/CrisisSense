import test from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../server.js';

// Direct request/response harness keeps tests deterministic without opening a port.
function request(url, method = 'GET') {
  const response = {
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers;
    },
    end(body) {
      this.body = body;
    },
  };
  handler({ url, method }, response);
  return response;
}
test('Homepage and health check are available', () => {
  assert.match(request('/').body.toString(), /CrisisSense/);
  assert.equal(request('/healthz').body.toString(), 'ok');
});
test('Serves all application modules and bundled fonts with the right MIME type', () => {
  for (const name of [
    'app',
    'briefing',
    'camera-controls',
    'directory',
    'engine',
    'evaluation',
    'extraction',
    'icons',
    'intake',
    'language',
    'live',
    'map',
    'scenario',
    'triage',
    'workflow',
  ])
    assert.match(request('/' + name + '.js?x=1').headers['Content-Type'], /javascript/);
  assert.equal(request('/assets/Regular.woff').headers['Content-Type'], 'font/woff');
});
test('Blocks paths outside static assets and dotfiles', () => {
  for (const path of [
    '/../server.js',
    '/%2e%2e/.env',
    '/.git/config',
    '/test/logic.test.js',
    '/package.json',
    '/unknown',
  ])
    assert.equal(request(path).status, 404);
});
test('Rejects writes and supports bodyless HEAD requests', () => {
  assert.equal(request('/', 'POST').status, 405);
  assert.equal(request('/', 'HEAD').body, undefined);
});
test('Blocks external scripts, external connections and framing', () => {
  const csp = request('/').headers['Content-Security-Policy'];
  for (const s of ["script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'"])
    assert.ok(csp.includes(s));
});
