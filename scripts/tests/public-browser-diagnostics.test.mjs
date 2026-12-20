import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const require = createRequire(import.meta.url);
const runner = new URL('../../packaging/tests/release-browser/public-browser-complete.cjs', import.meta.url);
const { createDiagnostics, navigateWithAssetNetworkRecovery } = require(fileURLToPath(runner));
const base = 'http://127.0.0.1:8080';
const request = (url, method = 'GET', errorText = 'net::ERR_CONNECTION_RESET token=PRIVATE') => ({ url: () => url, method: () => method,
  failure: () => ({ errorText }),
  headers() { throw new Error('must never read credentials'); }, postData() { throw new Error('must never read input'); } });

function fixture(count = 1) {
  const order = [];
  const pages = Array.from({ length: count }, () => Object.assign(new EventEmitter(), {
    url: () => base + '/terminal?token=PRIVATE#PRIVATE',
    async evaluate() { order.push('capture'); return [{ selector: '.terminal-tab__close', count: 0, visible: 0 }]; },
  }));
  const context = Object.assign(new EventEmitter(), { pages: () => pages });
  return { context, pages, order };
}

test('diagnostics retain bounded recent endpoint metadata and pending ages without secrets or DOM text', async () => {
  const { context, pages } = fixture(8);
  const diagnostics = createDiagnostics(context, base);
  diagnostics.stage('terminal-first-navigation');
  for (let i = 0; i < 200; i++) {
    const r = request(base + '/api/v1/auth/session?token=PRIVATE');
    context.emit('request', r); context.emit('response', { request: () => r, status: () => 200 });
  }
  const failed = request(base + '/api/v1/terminal-sessions/PRIVATE/output?offset=PRIVATE');
  context.emit('requestfailed', failed);
  context.emit('response', { request: () => request('https://PRIVATE.invalid/PRIVATE?password=PRIVATE'), status: () => 502 });
  diagnostics.api('/settings/kpanel-release?channel=preview&token=PRIVATE', 'GET', 502);
  const result = await diagnostics.capture();
  assert.equal(diagnostics.data.events.length, 128);
  assert.equal(result.pending.length, 32);
  assert.equal(result.pages.length, 4);
  assert.equal(result.omittedPages, 4);
  assert.ok(diagnostics.data.droppedEvents > 0 && diagnostics.data.untrackedRequests > 0);
  assert.ok(result.pending.every(r => Number.isFinite(r.ageMs) && r.stage === 'terminal-first-navigation'));
  assert.equal(diagnostics.data.events.at(-1).status, 502);
  assert.equal(diagnostics.data.events.at(-3).route, '/api/v1/terminal-sessions/:id/output');
  assert.equal(diagnostics.data.events.at(-3).code, 'net::ERR_CONNECTION_RESET');
  assert.doesNotMatch(JSON.stringify({ data: diagnostics.data, result }), /PRIVATE|password=|token=|headers|cookie/i);
  // Dynamic future tabs are observed too; no page was created or navigated by the collector.
  const newPage = Object.assign(new EventEmitter(), { url: pages[0].url });
  context.emit('page', newPage); newPage.emit('pageerror', new Error('PRIVATE'));
  assert.equal(diagnostics.data.events.at(-1).kind, 'pageerror');
});

test('completed and failed requests leave the pending set; capture failures have a hard deadline', async () => {
  const { context, pages } = fixture();
  pages[0].evaluate = () => new Promise(() => {});
  const diagnostics = createDiagnostics(context, base, { captureTimeoutMs: 20 });
  const done = request(base + '/api/v1/cluster/hosts');
  const failed = request(base + '/assets/app.js?token=PRIVATE');
  context.emit('request', done); context.emit('request', failed);
  context.emit('requestfinished', done); context.emit('requestfailed', failed);
  const result = await diagnostics.capture();
  assert.equal(result.pending.length, 0);
  assert.equal(result.pages[0].status, 'unavailable');
  assert.equal(diagnostics.data.events[0].route, '/assets/*');
});

test('only same-origin asset GET network changes qualify for the single navigation retry', () => {
  const { context } = fixture(0);
  const diagnostics = createDiagnostics(context, base);
  for (const r of [
    request(base + '/assets/app.js', 'GET', 'net::ERR_NETWORK_CHANGED'),
    request(base + '/assets/app.js', 'GET', 'net::ERR_CONNECTION_RESET'),
    request(base + '/assets/app.js', 'POST', 'net::ERR_NETWORK_CHANGED'),
    request('https://external.invalid/assets/app.js', 'GET', 'net::ERR_NETWORK_CHANGED'),
  ]) context.emit('requestfailed', r);
  assert.equal(diagnostics.data.assetNetworkChangeFailures, 1);
  assert.doesNotMatch(JSON.stringify(diagnostics.data), /external\.invalid|app\.js/);
});

test('navigation reloads exactly once after a measured static-asset network change', async () => {
  const diagnostics = { data: { assetNetworkChangeFailures: 0 } };
  const order = [];
  const page = {
    async goto(url) { order.push(['goto', url]); diagnostics.data.assetNetworkChangeFailures += 23; },
    async reload() { order.push(['reload']); diagnostics.data.assetNetworkChangeFailures++; },
  };
  let retryCount = 0;
  const failures = await navigateWithAssetNetworkRecovery(page, base + '/terminal', diagnostics, count => {
    retryCount = count;
    order.push(['retry', count]);
  });
  assert.equal(failures, 23);
  assert.equal(retryCount, 23);
  assert.deepEqual(order, [['goto', base + '/terminal'], ['retry', 23], ['reload']]);
});

test('navigation does not reload when no static-asset network change occurred', async () => {
  const diagnostics = { data: { assetNetworkChangeFailures: 0 } };
  const order = [];
  const page = { async goto() { order.push('goto'); }, async reload() { order.push('reload'); } };
  assert.equal(await navigateWithAssetNetworkRecovery(page, base + '/terminal', diagnostics), 0);
  assert.deepEqual(order, ['goto']);
});

test('API request is registered while pending and returns the exact response without interpreting its status', async () => {
  const { context } = fixture(0);
  const diagnostics = createDiagnostics(context, base);
  diagnostics.stage('release-info');
  let complete, calls = 0;
  const response = { status: () => 404 };
  const result = diagnostics.apiRequest('/terminal-sessions/PRIVATE/input?token=PRIVATE', 'POST', () => {
    calls++;
    return new Promise(resolve => { complete = resolve; });
  });
  const pending = (await diagnostics.capture()).pending;
  assert.equal(pending.length, 1);
  assert.equal(pending[0].route, '/api/v1/terminal-sessions/:id/input');
  assert.equal(pending[0].stage, 'release-info');
  assert.equal(diagnostics.data.events[0].kind, 'api-request');
  complete(response);
  assert.equal(await result, response);
  assert.equal(calls, 1);
  assert.equal((await diagnostics.capture()).pending.length, 0);
  assert.equal(diagnostics.data.events.at(-1).status, 404);
  assert.ok(diagnostics.data.events.at(-1).durationMs >= 0);
  assert.doesNotMatch(JSON.stringify(diagnostics.data), /PRIVATE/);
});

test('API transport exceptions record fixed failure classes, clean pending and rethrow the same error without retries', async () => {
  const { context } = fixture(0);
  const diagnostics = createDiagnostics(context, base);
  for (const [message, expected] of [
    ['apiRequestContext.fetch: Timeout 90000ms exceeded PRIVATE', 'timeout'],
    ['connect ECONNRESET PRIVATE', 'ECONNRESET'], ['arbitrary PRIVATE credentials', 'transport-error'],
  ]) {
    const original = new Error(message);
    let calls = 0;
    await assert.rejects(diagnostics.apiRequest('/settings/kpanel-release?token=PRIVATE', 'GET', () => {
      calls++;
      throw original;
    }), error => error === original);
    const failure = diagnostics.data.events.at(-1);
    assert.equal(failure.kind, 'api-requestfailed');
    assert.equal(failure.route, '/api/v1/settings/kpanel-release');
    assert.equal(failure.code, expected);
    assert.ok(failure.durationMs >= 0);
    assert.equal(calls, 1);
    assert.equal((await diagnostics.capture()).pending.length, 0);
  }
  assert.doesNotMatch(JSON.stringify(diagnostics.data), /PRIVATE/);
});

test('API requests share the existing pending cap and all complete without leaked entries', async () => {
  const { context } = fixture(0);
  const diagnostics = createDiagnostics(context, base), complete = [];
  const requests = Array.from({ length: 33 }, () => diagnostics.apiRequest('/auth/session', 'GET',
    () => new Promise(resolve => complete.push(resolve))));
  assert.equal((await diagnostics.capture()).pending.length, 32);
  assert.equal(diagnostics.data.untrackedRequests, 1);
  complete.forEach(resolve => resolve({ status: () => 200 }));
  await Promise.all(requests);
  assert.equal((await diagnostics.capture()).pending.length, 0);
});

test('DOM sampling exports only bounded marker counts even when page text contains secrets', async () => {
  const { context, pages } = fixture();
  pages[0].evaluate = callback => runInNewContext('(' + callback.toString() + ')()', { document: {
    querySelectorAll() { return Array.from({ length: 200 }, () => ({
      get innerText() { throw new Error('must not export page text'); },
      get value() { throw new Error('must not export form input'); },
      getClientRects: () => [1],
    })); },
  } });
  const result = await createDiagnostics(context, base).capture();
  assert.equal(result.pages[0].status, 'captured');
  assert.equal(result.pages[0].state.length, 7);
  assert.ok(result.pages[0].state.every(marker => marker.count === 32 && marker.visible === 32));
});

test('diagnostics identify the recovery card produced by the real bootstrap failure handler', async () => {
  const nodes = [];
  let showFailure;
  const document = {
    body: { append(node) { nodes.push(node); } },
    createElement() { return { style: {}, attributes: {},
      setAttribute(key, value) { this.attributes[key] = value; },
      append() {}, addEventListener() {}, getClientRects() { return [1]; },
    }; },
    querySelectorAll(selector) {
      if (selector.startsWith('#')) return nodes.filter(node => node.id === selector.slice(1));
      if (selector === '[role="alert"]') return nodes.filter(node => node.attributes.role === 'alert');
      return [];
    },
  };
  runInNewContext(readFileSync(new URL('../../web/public/bootstrap-recovery.js', import.meta.url), 'utf8'), {
    document, localStorage: { getItem: () => 'zh-CN' },
    window: { addEventListener(name, handler) { if (name === 'kpanel:boot-failed') showFailure = handler; }, removeEventListener() {} },
    setTimeout() { return 1; }, clearTimeout() {},
  });
  showFailure();
  const { context, pages } = fixture();
  pages[0].evaluate = callback => runInNewContext('(' + callback.toString() + ')()', { document });
  const result = await createDiagnostics(context, base).capture();
  const marker = result.pages[0].state.find(entry => entry.selector === '#bootstrap-recovery');
  assert.equal(marker?.count, 1);
  assert.equal(marker.visible, 1);
});

async function navigationFailure({ captureFails = false, closeFails = false, addInitScript = async () => {} } = {}) {
  const { context, pages, order } = fixture();
  if (captureFails) pages[0].evaluate = async () => { order.push('capture'); throw new Error('capture failed'); };
  let written;
  const secret = 'PRIVATE_BOOTSTRAP_TOKEN';
  const response = (status, body) => ({ status: () => status, ok: () => status < 400, json: async () => body });
  context.addInitScript = addInitScript;
  context.request = {
    post: async () => response(201, { csrfToken: secret }),
    async fetch(url) {
      if (new URL(url).pathname === '/api/v1/terminal-sessions') return response(200, { retained: true, sessionId: 'fixture-id' });
      if (new URL(url).pathname.endsWith('/output')) return response(200, { data: Buffer.from('__KPANEL_RC127_PTY__').toString('base64'), nextOffset: 1 });
      return response(200, {});
    },
  };
  context.newPage = async () => {
    context.emit('page', pages[0]);
    pages[0].goto = async () => {
      const r = request(base + '/api/v1/auth/session?token=' + secret);
      context.emit('response', { request: () => r, status: () => 503 });
      throw new Error('intentional first-navigation failure');
    };
    return pages[0];
  };
  const module = { exports: {} };
  const fakeRequire = name => {
    if (name === '/work/runtime/node_modules/playwright') return { chromium: { launch: async () => ({
      newContext: async () => context, close: async () => { order.push('close'); if (closeFails) throw new Error('close failed'); },
    }) } };
    if (name === 'node:fs') return { readFileSync: () => secret, writeFileSync(path, text) { written = JSON.parse(text); } };
    return require(name);
  };
  fakeRequire.main = module;
  const process = { argv: ['node', 'runner', '8080', 'published', 'sha256:fixture'], env: {
    EXPECTED_VERSION: '1.29.0-rc.5', EXPECTED_SHA: 'a'.repeat(40),
  } };
  await runInNewContext(readFileSync(runner, 'utf8'), {
    require: fakeRequire, module, process, Buffer, URL, setTimeout, clearTimeout, console: { log() {} },
  });
  assert.equal(process.exitCode, 1);
  assert.equal(written.status, 'failed');
  assert.equal(written.error, 'browser workflow failed');
  assert.equal(written.diagnostics.failure.stage, 'terminal-first-navigation');
  assert.equal(written.diagnostics.events.at(-1).status, 503);
  assert.equal(written.candidate, 'a'.repeat(40));
  assert.deepEqual(order, ['capture', 'close']);
  assert.doesNotMatch(JSON.stringify(written), /PRIVATE/);
  assert.ok(written.checks.includes('real PTY execution output marker'));
  return written;
}

test('runner initializes the locale only on the panel origin and surfaces storage failures there', async () => {
  let initialize;
  await navigationFailure({ addInitScript(fn, arg) {
    initialize = (origin, storage) => runInNewContext(`(${fn})(arg)`, { arg, origin, localStorage: storage });
  } });
  const writes = [];
  const storage = { setItem: (...args) => writes.push(args) };
  initialize('null');
  initialize('http://127.0.0.1:8081', storage);
  initialize('https://127.0.0.1:8080', storage);
  assert.deepEqual(writes, []);
  initialize(base, storage);
  assert.deepEqual(writes, [['kejilion-panel-locale', 'zh-CN']]);
  assert.throws(() => initialize(base, { setItem() { throw Error('storage denied'); } }), /storage denied/);
});

test('runner navigation failure captures before close and preserves the original failure exit', () => navigationFailure());

test('diagnostic and browser-close failures preserve sanitized failure reporting', async () => {
  const report = await navigationFailure({ captureFails: true, closeFails: true });
  assert.equal(report.diagnostics.failure.pages[0].status, 'unavailable');
  assert.equal(report.browserCloseFailed, true);
});

for (const target of ['bootstrap', 'release-timeout', 'release-http-502']) {
  test('real runner records ' + target + ' failure without losing the original failure exit', async () => {
    const { context } = fixture(0);
    let written, calls = 0;
    const original = new Error('apiRequestContext: Timeout 90000ms exceeded PRIVATE');
    const response = (status, body) => ({ status: () => status, ok: () => status < 400, json: async () => body });
    context.addInitScript = async () => {};
    context.request = {
      async post() { if (target === 'bootstrap') { calls++; throw original; } return response(201, { csrfToken: 'PRIVATE' }); },
      async fetch() { calls++; if (target === 'release-timeout') throw original; return response(502, {}); },
    };
    const module = { exports: {} };
    const fakeRequire = name => {
      if (name === '/work/runtime/node_modules/playwright') return { chromium: { launch: async () => ({
        newContext: async () => context, close: async () => {},
      }) } };
      if (name === 'node:fs') return { readFileSync: () => 'PRIVATE', writeFileSync(path, text) { written = JSON.parse(text); } };
      return require(name);
    };
    fakeRequire.main = module;
    const process = { argv: ['node', 'runner', '8080', 'upgrade', 'sha256:fixture'], env: {
      EXPECTED_VERSION: '1.29.0-rc.5', EXPECTED_SHA: 'a'.repeat(40),
    } };
    await runInNewContext(readFileSync(runner, 'utf8'), {
      require: fakeRequire, module, process, Buffer, URL, setTimeout, clearTimeout, console: { log() {} },
    });
    assert.equal(process.exitCode, 1);
    assert.equal(written.status, 'failed');
    assert.equal(calls, 1);
    const failure = written.diagnostics.events.at(-1);
    assert.equal(failure.route, target === 'bootstrap' ? '/api/v1/auth/bootstrap' : '/api/v1/settings/kpanel-release');
    assert.equal(failure.method, target === 'bootstrap' ? 'POST' : 'GET');
    assert.ok(failure.durationMs >= 0);
    assert.equal(written.diagnostics.failure.pending.length, 0);
    if (target === 'release-http-502') {
      assert.equal(failure.kind, 'api-response'); assert.equal(failure.status, 502);
      assert.equal(written.error, 'browser workflow failed');
    } else {
      assert.equal(failure.kind, 'api-requestfailed'); assert.equal(failure.code, 'timeout');
      assert.equal(written.error, 'browser workflow failed');
    }
    assert.doesNotMatch(JSON.stringify(written), /PRIVATE/);
  });
}
