import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { runPlan } from '../run-source-checks.mjs';
import { resolveBash } from '../run-repo-bash.mjs';
import { scanReceiptReader } from '../torrent-backport-baseline.mjs';
import { appendScanSummary, assertScanCheckoutClean, baselineMod, firstPartySources, loadTrustedScanObservationReceipt, moduleEnvironment, normalizeScanAnnotations, parseModuleJSON, productionClosure, productionTargets, scanObservationReceiptSha256, scanScopeInputsSha256, scanScopeObservationBindingSha256, scannerManifest, trustedIndependentReview, validateBackport, validateScanScope, verifyModuleDeclarations, verifyModuleGraphs, verifyScanReport } from '../torrent-backport-baseline.mjs';

const repo = resolve(import.meta.dirname, '../..');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'kpanel-source-plan-'));
  return { root, run: (lanes, options = {}) => runPlan({ lanes, cwd: root, evidenceDir: join(root, 'evidence'), ...options }),
    cleanup: () => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) };
}
const lane = (id, code) => ({ id, argv: [process.execPath, '-e', code] });

const torrentVersion = 'v1.61.1-0.20260911233437-76452a2c8a2f';
test('torrent baseline requires the exact upstream version and rejects local replacements', () => {
  const source = `module example.test/panel\n\ngo 1.27.4\nrequire github.com/anacrolix/torrent ${torrentVersion}\n`;
  assert.equal(baselineMod(source), source);
  assert.throws(() => baselineMod(source.replace(torrentVersion, 'v1.61.0')), /exact unmodified/);
  assert.throws(() => baselineMod(source + `replace github.com/anacrolix/torrent ${torrentVersion} => ./third_party/torrent\n`), /exact unmodified/);
});

function moduleDeclarations() {
  // Shape observed from the fixed Go 1.27.4 `go mod edit -json`: empty Replace is omitted.
  const baseline = { Module: { Path: 'example.test/panel' }, Go: '1.27.4',
    Require: [{ Path: 'github.com/anacrolix/torrent', Version: torrentVersion }, { Path: 'example.test/other', Version: 'v1.0.0', Indirect: true }] };
  return { baseline, actual: structuredClone(baseline) };
}

test('torrent declaration comparison accepts only equivalent empty Replace representations', () => {
  const { actual, baseline } = moduleDeclarations();
  for (const empty of [baseline, { ...baseline, Replace: null }, { ...baseline, Replace: [] }]) {
    assert.doesNotThrow(() => verifyModuleDeclarations(actual, empty));
  }
  assert.equal(Object.hasOwn(baseline, 'Replace'), false, 'comparison must not mutate input');
  assert.equal(Object.hasOwn(actual, 'Replace'), false);
  for (const Replace of ['', {}, false, 0]) {
    assert.throws(() => verifyModuleDeclarations(actual, { ...baseline, Replace }), /Invalid replacement declarations/);
  }
});

test('torrent declaration comparison preserves every other field and replacement exactly', () => {
  const { actual, baseline } = moduleDeclarations();
  const otherReplacement = { Old: { Path: 'example.test/other', Version: 'v1.0.0' }, New: { Path: 'example.test/fork', Version: 'v1.0.1' } };
  assert.throws(() => verifyModuleDeclarations({ ...actual, Replace: [otherReplacement] }, baseline), /Unexpected torrent module declaration/);
  for (const key of ['Module', 'Go', 'Toolchain', 'Require', 'Exclude', 'Retract', 'Tool', 'Godebug', 'FutureField']) {
    const changed = { ...structuredClone(baseline), [key]: { changed: true } };
    assert.throws(() => verifyModuleDeclarations(actual, changed), /changed other module declarations/, key);
  }
  const changedPin = structuredClone(baseline); changedPin.Require[1].Version = 'v1.0.1';
  assert.throws(() => verifyModuleDeclarations(actual, changedPin), /changed other module declarations/);
  // Even another field's null/empty/omitted distinction remains strict.
  assert.throws(() => verifyModuleDeclarations({ ...actual, Exclude: [] }, baseline), /changed other module declarations/);
  assert.throws(() => verifyModuleDeclarations({ ...actual, Exclude: null }, { ...baseline, Exclude: [] }), /changed other module declarations/);
});

test('torrent declaration comparison rejects missing, duplicate and changed torrent identities', () => {
  const { actual, baseline } = moduleDeclarations();
  for (const Replace of [[{ Old: { Path: 'github.com/anacrolix/torrent', Version: torrentVersion }, New: { Path: './third_party/torrent' } }]]) {
    assert.throws(() => verifyModuleDeclarations({ ...actual, Replace }, baseline), /Unexpected torrent module declaration/);
  }
  for (const mutate of [
    value => { value.Require[0].Version = 'v1.62.0'; },
    value => { value.Require.shift(); },
    value => { value.Require.push(structuredClone(value.Require[0])); },
  ]) {
    const changed = structuredClone(actual); mutate(changed);
    assert.throws(() => verifyModuleDeclarations(changed, baseline), /Unexpected torrent module declaration/);
  }
  assert.doesNotThrow(() => verifyModuleDeclarations(actual, actual));
});

test('torrent graph qualification rejects missing identities, other dependency changes and malformed output', () => {
  const original = [{ Path: 'example.test/panel', Main: true }, { Path: 'github.com/anacrolix/torrent', Version: torrentVersion }, { Path: 'example.test/other', Version: 'v1.0.0' }];
  const actual = structuredClone(original);
  assert.match(verifyModuleGraphs(actual, original), /^[a-f0-9]{64}$/);
  assert.deepEqual(parseModuleJSON(original.map(x => JSON.stringify(x, null, 2)).join('\n')), original);
  assert.throws(() => verifyModuleGraphs(actual, []), /identity mismatch/);
  const changed = structuredClone(original); changed[2].Version = 'v1.0.1';
  assert.throws(() => verifyModuleGraphs(actual, changed), /changed the dependency graph/);
  changed[2] = { ...original[2], Replace: { Path: 'example.test/fork', Version: 'v1.0.0' } };
  assert.throws(() => verifyModuleGraphs(actual, changed), /Invalid module graph/);
  assert.throws(() => verifyModuleGraphs(actual, [...original, original[1]]), /Invalid module graph/);
  for (const malformed of ['', '{', '{}junk', '{"Path":"unfinished}', '}']) assert.throws(() => parseModuleJSON(malformed), /module graph/);
});

test('baseline Go flags quote the whole modfile argument and reject conflicting overrides', () => {
  const environment = moduleEnvironment('C:\\task directory\\baseline.mod', { GOFLAGS: '-tags=netgo' });
  assert.equal(environment.GOWORK, 'off');
  assert.equal(environment.GOFLAGS, '-tags=netgo -mod=readonly "-modfile=C:/task directory/baseline.mod"');
  for (const GOFLAGS of ['-mod=mod', '-modfile=other.mod', '"-modfile=with spaces.mod"', "'-mod=mod'"]) {
    assert.throws(() => moduleEnvironment('/tmp/baseline.mod', { GOFLAGS }), /Conflicting GOFLAGS/);
  }
  assert.throws(() => moduleEnvironment('/tmp/"bad/baseline.mod', {}), /Unsupported module-file path/);
});

test('torrent provenance and scanner inventory retain the upstream module identity', () => {
  const provenance = validateBackport(repo);
  assert.equal(provenance.source, 'unmodified-upstream');
  assert.equal(provenance.version, torrentVersion);
  assert.equal(provenance.sourceManifestSha256, createHash('sha256').update(`${provenance.module}@${provenance.version} ${provenance.moduleSum}`).digest('hex'));
  const makefile = readFileSync(join(repo, 'Makefile'), 'utf8');
  assert.match(makefile, /security-audit-go:\s+GOTOOLCHAIN=go1\.27\.5 \$\(GO\) run golang\.org\/x\/vuln\/cmd\/govulncheck@v1\.6\.0 \.\/\.\.\.\s+node scripts\/torrent-backport-baseline\.mjs govuln/);
  for (const workflow of ['ci.yml', 'release.yml']) {
    const source = readFileSync(join(repo, '.github/workflows', workflow), 'utf8');
    assert.match(source, /run: make security-audit-go/);
    assert.match(source, /- name: Scan source, dependencies, secrets, and configuration[\s\S]*?run: bash scripts\/security-scan\.sh source/);
    assert.doesNotMatch(source, /- name: Scan source, dependencies, secrets, and configuration\s+env:\s+GOVERNANCE_CI_TOKEN:/);
  }
  const release = readFileSync(join(repo, '.github/workflows/release.yml'), 'utf8');
  assert.doesNotMatch(release, /  release:\n[\s\S]{0,300}actions: read/);
  const scan = readFileSync(join(repo, 'scripts/security-scan.sh'), 'utf8');
  assert.match(scan, /--scanners secret/);
  assert.match(scan, /--scanners vuln,misconfig/);
  assert.match(scan, /--format json \\\s+--list-all-pkgs/);
  assert.match(scan, /torrent-backport-baseline\.mjs" check-report/);
  assert.match(scan, /baseline_root="\$repo_root\/\.codex-tmp"/);
  assert.match(scan, /mktemp -d "\$baseline_root\/torrent-baseline\.XXXXXXXX"/);
});

const hosted = {
  GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'kejilion/KPanel', GITHUB_REPOSITORY_ID: '1313704396',
  GITHUB_EVENT_NAME: 'workflow_dispatch', RUNNER_ENVIRONMENT: 'github-hosted',
  GITHUB_SERVER_URL: 'https://github.com', GITHUB_API_URL: 'https://api.github.com',
};

test('receipt reads require the official hosted context, fixed endpoints and a non-redirecting GET', async t => {
  const calls = [];
  const url = 'https://api.github.com/repos/kejilion/KPanel/actions/runs/123';
  const token = 'offline-canary';
  const transport = t.mock.method(globalThis, 'fetch', async (target, options) => {
    calls.push({ target, ...options });
    return Response.json({ id: 123 });
  });
  for (const event of ['push', 'workflow_dispatch', 'schedule']) {
    const env = { ...hosted, GITHUB_EVENT_NAME: event };
    assert.throws(() => scanReceiptReader(undefined, env), /valid read token/);
    const reader = scanReceiptReader(token, env);
    assert.deepEqual(await reader(url), { id: 123 });
    const request = calls.at(-1);
    assert.equal(request.target, url);
    assert.equal(request.method, 'GET');
    assert.equal(request.redirect, 'error');
    assert.ok(request.signal instanceof AbortSignal);
    assert.equal(request.headers.authorization, 'Bearer ' + token);
  }
  for (const env of [{}, { ...hosted, GITHUB_EVENT_NAME: 'pull_request' }]) {
    await scanReceiptReader(undefined, env)(url);
    assert.equal(calls.at(-1).headers.authorization, undefined);
    assert.throws(() => scanReceiptReader(token, env), /canonical hosted/);
  }
  for (const key of Object.keys(hosted)) assert.throws(() => scanReceiptReader(token, { ...hosted, [key]: 'other' }), /canonical hosted/);
  for (const bad of ['', 'a\nb', 'a'.repeat(2049)]) assert.throws(() => scanReceiptReader(bad, hosted), /valid read token/);
  const read = scanReceiptReader(token, hosted);
  const before = transport.mock.callCount();
  for (const address of [url.replace('https:', 'http:'), url.replace('api.', 'account@api.'), url.replace('.com/', '.com:443/'),
    url.replace('.com/', '.com.example/'), url.replace('kejilion', 'other'), url.replace('/actions/', '/x/../actions/'),
    url + '/logs', url + '?token=1', url + '#fragment', url + '/jobs?per_page=101', url + '\n']) {
    await assert.rejects(read(address), /Unexpected GitHub scan evidence endpoint/);
  }
  assert.equal(transport.mock.callCount(), before);
  for (const status of [302, 403, 404, 429, 500, 200, 'oversize', 'network']) {
    const count = transport.mock.callCount();
    transport.mock.mockImplementationOnce(async () => {
      if (status === 'network') throw new Error(token);
      if (status === 'oversize') return Response.json('x'.repeat(4 * 1024 * 1024));
      return new Response(token, { status });
    });
    await assert.rejects(read(url), error => !error.message.includes(token) && error.message.startsWith('GitHub scan evidence request'));
    assert.equal(transport.mock.callCount(), count + 1, 'no anonymous retry');
  }
});

test('only read jobs provide receipt credentials and publishing requires the exact source scan', () => {
  const workflow = name => readFileSync(join(repo, '.github/workflows', name + '.yml'), 'utf8').replaceAll('\r\n', '\n');
  const release = workflow('release');
  const scan = release.split('\n  source-scan:\n')[1].split('\n  release:\n')[0];
  const publish = release.split('\n  release:\n')[1].split('\n  public-acceptance:')[0];
  assert.match(scan, /ref: \$\{\{ inputs\.candidate \|\| github\.sha \}\}\s+fetch-depth: 0\s+persist-credentials: false/);
  assert.match(scan, /KPANEL_SCAN_OBSERVATION_MODE: strict/);
  assert.match(publish, /needs: \[l3, windows-node, source-scan\]\s+if: .*needs\.source-scan\.result == 'success'/);
  assert.doesNotMatch(publish, /KPANEL_SCAN_READ_TOKEN|security-scan\.sh source|checks: read|actions: read/);
  const ci = workflow('ci');
  assert.match(ci, /KPANEL_SCAN_READ_TOKEN: .*github\.event_name == 'push'.*github\.event_name == 'workflow_dispatch'.*steps\.scan_mode\.outputs\.mode == 'strict'/);
  // The separate main-CI credential cannot be a side channel for PR or observation jobs.
  const guard = ci.match(/GOVERNANCE_CI_TOKEN: \$\{\{ (.+) \}\}/g);
  assert.deepEqual(guard, ["GOVERNANCE_CI_TOKEN: ${{ github.repository_id == '1313704396' && (steps.scan_mode.outputs.mode == 'strict' || steps.scan_mode.outputs.first_main == 'true') && ((github.event_name == 'push' && github.ref == 'refs/heads/main') || (github.event_name == 'workflow_dispatch' && inputs.main-check)) && github.token || '' }}"]);
  assert.match(ci, /unset GOVERNANCE_CI_TOKEN[\s\S]+git log[\s\S]+GOVERNANCE_CI_TOKEN="\$main_token" make verify-change/);
  const l3 = workflow('release-l3');
  assert.doesNotMatch(l3, /GOVERNANCE_CI_TOKEN/);
  assert.ok(l3.indexOf('unset KPANEL_SCAN_READ_TOKEN') > 0 && l3.indexOf('unset KPANEL_SCAN_READ_TOKEN') < l3.indexOf('node scripts/run-release-l3.mjs'));
  for (const job of [scan, ci, l3, workflow('dependency-freshness').split('\n  security-advisories:\n')[1]]) {
    assert.doesNotMatch(job, /: write|continue-on-error: true|secrets\./);
    for (const permission of ['actions', 'checks', 'contents']) assert.ok(job.includes(permission + ': read'));
    assert.match(job, /KPANEL_SCAN_READ_TOKEN: \$\{\{ github\.repository_id == '1313704396' && .*github\.token \|\| '' \}\}/);
    assert.equal(job.match(/KPANEL_SCAN_READ_TOKEN:/g).length, 1);
  }
  assert.equal(workflow('preview-release').match(/checks: read/g).length, 2);
  const inputs = workflow('preview-release').split('\n  inputs:\n')[1].split('\n  candidate-ci:')[0];
  assert.match(inputs, /permissions:\s+contents: read\s+actions: read\s+runs-on:/);
  const callers = readdirSync(join(repo, '.github/workflows')).filter(name => /\.ya?ml$/.test(name))
    .filter(name => readFileSync(join(repo, '.github/workflows', name), 'utf8').includes('uses: ./.github/workflows/release-l3.yml')).sort();
  assert.deepEqual(callers, ['browser-image.yml', 'preview-release.yml', 'release.yml']);
  for (const name of ['release', 'preview-release']) assert.match(workflow(name), /\npermissions:\n  contents: (read|write)\n  actions: read\n  checks: read\n/);
  const browser = workflow('browser-image');
  assert.match(browser, /\n  l3:\n    if: github\.event_name == 'workflow_dispatch'\s+needs: qualify\s+permissions:\s+contents: read\s+actions: read\s+checks: read\s+uses: \.\/\.github\/workflows\/release-l3\.yml/);
  assert.equal(browser.match(/checks: read/g).length, 1);
  assert.doesNotMatch(workflow('scan-observation'), /KPANEL_SCAN_READ_TOKEN/);
});

test('production closure retains exact selected versions and rejects incomplete or missing entry points', () => {
  const main = { Path: 'github.com/kejilion/kejilion-panel', Main: true, Dir: '/repo' };
  const dependency = { Path: 'github.com/anacrolix/torrent', Version: torrentVersion };
  const selected = [main, dependency];
  const target = { goos: 'linux', goarch: 'amd64', targets: ['./cmd/paneld'] };
  const packages = [
    { ImportPath: main.Path + '/cmd/paneld', Name: 'main', Module: main, Dir: '/repo/cmd/paneld', GoFiles: ['main.go'] },
    { ImportPath: dependency.Path, Name: 'torrent', Module: dependency, GoFiles: ['torrent.go'] },
    { ImportPath: 'fmt', Name: 'fmt', Standard: true },
  ];
  const closure = productionClosure(packages, target, selected);
  assert.deepEqual(closure.modules, [{ Path: dependency.Path, Version: dependency.Version }]);
  assert.deepEqual(closure.row.packages[0], { path: 'fmt', module: 'stdlib', version: 'go1.27.4' });
  assert.deepEqual(productionClosure([...packages].reverse(), target, selected), closure);
  for (const bad of [[], packages.slice(1), [...packages, packages[0]], packages.map(p => ({ ...p, Incomplete: true })), packages.map(p => ({ ...p, DepsErrors: [{}] }))]) {
    assert.throws(() => productionClosure(bad, target, selected));
  }
  for (const change of [{ Version: 'v1.62.0' }, { Path: 'example.invalid/unselected' }, { Error: { Err: 'missing module' } }, { Replace: { Path: './elsewhere' } }]) {
    const changed = structuredClone(packages); changed[1].Module = { ...dependency, ...change };
    assert.throws(() => productionClosure(changed, target, selected), /outside the selected graph/);
  }
  const changed = structuredClone(packages); changed[0].Name = 'library';
  assert.throws(() => productionClosure(changed, target, selected), /entry point/);
  for (const patch of [{ GoFiles: undefined }, { GoFiles: ['generated.pb.go'] }, { GoFiles: ['../outside.go'] }, { Dir: '/repo/other' }, { Dir: '/outside/cmd/paneld' }]) {
    const changed = structuredClone(packages); Object.assign(changed[0], patch);
    assert.throws(() => productionClosure(changed, target, selected), /Generated-code|source directory/);
  }
});

const scopeIdentity = policy => Object.fromEntries(['sourceManifestSha256', 'selectedGraphSha256', 'buildTargetFilesSha256', 'closureSha256', 'firstPartySourceSha256'].map(key => [key, structuredClone(policy[key])]));
const scopePolicy = (source = JSON.parse(readFileSync(join(repo, 'scripts/torrent-backport-scan-scope.json'), 'utf8'))) => {
  const policy = structuredClone(source), observation = policy.review.scanObservation;
  observation.receiptVersion = 1;
  observation.receiptSha256 = scanReceipt(policy, 1).receiptSha256;
  observation.bindingSha256 = scanScopeObservationBindingSha256(policy, scopeIdentity(policy));
  return policy;
};
const scanAnnotationRows = records => records.map(record => ({ annotation_level: 'notice', path: 'scripts/torrent-backport-baseline.mjs', start_line: 1, end_line: 1,
  title: `kpanel-scan-observation-v1:${record.scope}`, message: Buffer.from(JSON.stringify(record)).toString('base64') }));
const scanAnnotationFixture = (policy, context = {}) => {
  const identity = scopeIdentity(policy);
  const records = ['production', 'selected', 'standalone'].map(scope => {
    const findingsRetained = policy.findings.filter(item => item.scope === scope)
      .map(({ kind, id, module, version, severity }) => ({ kind, id, module, version, severity }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    return { schemaVersion: 1, scope, candidateSha: context.candidateSha ?? 'a'.repeat(40),
      sourceWorkflowRunId: context.sourceWorkflowRunId ?? '123456789', controlSha: context.controlSha ?? 'b'.repeat(40),
      scanScopeInputsSha256: scanScopeInputsSha256(policy), identity,
      torrentScan: { scope, actualScannerExitCode: findingsRetained.length ? 1 : 0, packageCount: 1, findingsRetained,
        disposition: scope === 'production' ? 'production-scan-passed' : 'complete-inventory-with-reviewed-findings-retained' } };
  });
  return normalizeScanAnnotations(scanAnnotationRows(records), policy, identity, context);
};
const scanReceipt = (policy, receiptVersion = policy.review.scanObservation.receiptVersion ?? 1, scanAnnotations = []) => {
  const date = policy.observedAt;
  const observation = policy.review.scanObservation;
  const isTrustedObservation = receiptVersion === 2;
  const controlSha = observation.controlSha ?? observation.candidateSha;
  const receipt = {
    receiptVersion,
    workflowRunId: observation.workflowRunId,
    sourceWorkflowRunId: isTrustedObservation ? observation.sourceWorkflowRunId : undefined,
    controlSha: isTrustedObservation ? controlSha : undefined,
    workflowName: isTrustedObservation ? 'Trusted source scan' : 'CI',
    workflowId: isTrustedObservation ? 987654321 : 321313268,
    workflowPath: isTrustedObservation ? '.github/workflows/scan-observation.yml' : '.github/workflows/ci.yml',
    event: isTrustedObservation ? 'workflow_run' : 'push',
    runAttempt: 1,
    status: 'completed',
    conclusion: 'success',
    candidateSha: observation.candidateSha,
    createdAt: `${date}T03:49:45Z`,
    job: { id: observation.checkRunId ?? '148030425891', runId: observation.workflowRunId, headSha: isTrustedObservation ? controlSha : observation.candidateSha,
      name: isTrustedObservation ? 'observe' : 'verify', status: 'completed', conclusion: 'success' },
    scanStep: { name: isTrustedObservation ? 'Run trusted source scan' : 'Scan source, dependencies, secrets, and configuration', status: 'completed', conclusion: 'success', startedAt: `${date}T03:54:52Z`, completedAt: `${date}T03:55:26Z` },
    workflowFileSha256: observation.workflowFileSha256 ?? 'a'.repeat(64),
    scannedScopeSha256: scanScopeInputsSha256(policy, receiptVersion),
  };
  if (receiptVersion === 2) Object.assign(receipt, { checkRunId: observation.checkRunId, scanAnnotationsSha256: observation.scanAnnotationsSha256, scanAnnotations });
  receipt.receiptSha256 = scanObservationReceiptSha256(receipt);
  receipt.independentReview = { reviewer: 'codex', author: 'codex', result: 'PASS', fallback: 'provider-unavailable',
    bindingSha256: observation.bindingSha256, evidenceSha256: policy.review.evidenceSha256 };
  return receipt;
};
const validateScope = (policy, identity, now, receipt = scanReceipt(policy)) => validateScanScope(policy, identity, now, receipt);
const bindScanWindow = (policy, observedAt, expiresAt) => {
  policy.observedAt = observedAt;
  policy.expiresAt = expiresAt;
  policy.review.scanObservation.observedAt = observedAt;
  policy.review.scanObservation.expiresAt = expiresAt;
  policy.review.scanObservation.receiptSha256 = scanReceipt(policy).receiptSha256;
  policy.review.scanObservation.bindingSha256 = scanScopeObservationBindingSha256(policy, scopeIdentity(policy));
  return policy;
};

test('source scan annotations bind all exact scopes, inventory findings and reviewed identity', () => {
  const policy = scopePolicy(), normalized = scanAnnotationFixture(policy);
  assert.deepEqual(normalized.records.map(record => record.scope), ['production', 'selected', 'standalone']);
  for (const mutate of [
    records => records.pop(),
    records => { records[0].scanScopeInputsSha256 = '0'.repeat(64); },
    records => { records[1].identity.firstPartySourceSha256 = '0'.repeat(64); },
    records => { records[2].torrentScan.findingsRetained.push({ kind: 'vulnerability', id: 'CVE-2099-1', module: 'example.invalid/unknown', version: 'v1.0.0', severity: 'HIGH' }); },
    records => records.push(records[0]),
  ]) {
    const records = structuredClone(normalized.records); mutate(records);
    assert.throws(() => normalizeScanAnnotations(scanAnnotationRows(records), policy, scopeIdentity(policy)));
  }
  const resolved = structuredClone(normalized.records);
  resolved[1].torrentScan.findingsRetained.shift();
  resolved[1].torrentScan.actualScannerExitCode = resolved[1].torrentScan.findingsRetained.length ? 1 : 0;
  assert.doesNotThrow(() => normalizeScanAnnotations(scanAnnotationRows(resolved), policy, scopeIdentity(policy)),
    'a reviewed advisory that no longer appears in the live scanner database may disappear from the receipt');
  const clean = structuredClone(normalized.records);
  for (const record of clean) {
    record.torrentScan.findingsRetained = [];
    record.torrentScan.actualScannerExitCode = 0;
  }
  assert.doesNotThrow(() => normalizeScanAnnotations(scanAnnotationRows(clean), policy, scopeIdentity(policy)),
    'a fully clean live report is valid when every scanner exits successfully');
  const duplicate = structuredClone(normalized.records);
  duplicate[1].torrentScan.findingsRetained.push(structuredClone(duplicate[1].torrentScan.findingsRetained[0]));
  assert.throws(() => normalizeScanAnnotations(scanAnnotationRows(duplicate), policy, scopeIdentity(policy)), /duplicate or unreviewed/);
  const annotations = scanAnnotationRows(normalized.records);
  for (const mutate of [
    rows => { rows[0].annotation_level = 'warning'; },
    rows => { rows[0].path = '.github/workflows/ci.yml'; },
    rows => { rows[0].title = 'untrusted'; },
    rows => { rows[0].title = 'kpanel-scan-observation-v1:selected'; },
    rows => { rows[0].message = '!!'; },
  ]) {
    const changed = structuredClone(annotations); mutate(changed);
    assert.throws(() => normalizeScanAnnotations(changed, policy, scopeIdentity(policy)));
  }
  assert.throws(() => normalizeScanAnnotations(annotations, policy, scopeIdentity(policy), {
    candidateSha: 'f'.repeat(40), sourceWorkflowRunId: '123456789', controlSha: 'b'.repeat(40),
  }), /not bound to the trusted workflow candidate/);
});

test('trusted scan annotations are deferred to a runner-owned file inside the temporary directory', () => {
  const root = mkdtempSync(join(tmpdir(), 'kpanel-step-summary-'));
  const previous = { actions: process.env.GITHUB_ACTIONS, summary: process.env.GITHUB_STEP_SUMMARY, runner: process.env.RUNNER_TEMP,
    control: process.env.KPANEL_SCAN_TRUSTED_CONTROL_SHA, annotationOutput: process.env.KPANEL_SCAN_ANNOTATION_OUTPUT };
  try {
    const summaryPath = join(root, 'step_summary');
    writeFileSync(summaryPath, '');
    process.env.GITHUB_ACTIONS = 'true';
    process.env.GITHUB_STEP_SUMMARY = summaryPath;
    process.env.RUNNER_TEMP = root;
    process.env.KPANEL_SCAN_ANNOTATION_OUTPUT = join(root, 'source-scan-annotations.txt');
    const written = [];
    const originalWrite = process.stdout.write;
    process.stdout.write = function(chunk, ...args) { written.push(String(chunk)); return true; };
    try {
      appendScanSummary({ schemaVersion: 1, scope: 'selected', controlSha: '' });
      process.env.KPANEL_SCAN_TRUSTED_CONTROL_SHA = 'a'.repeat(40);
      appendScanSummary({ schemaVersion: 1, scope: 'selected', controlSha: 'a'.repeat(40) });
    }
    finally { process.stdout.write = originalWrite; }
    assert.match(readFileSync(summaryPath, 'utf8'), /kpanel-scan-observation:v1/);
    assert.equal(written.join(''), '', 'scanner output must not directly reach the GitHub workflow-command parser');
    assert.match(readFileSync(process.env.KPANEL_SCAN_ANNOTATION_OUTPUT, 'utf8'), /::notice file=scripts\/torrent-backport-baseline\.mjs,line=1,title=kpanel-scan-observation-v1:selected::[A-Za-z0-9+/=]+/);
    process.env.KPANEL_SCAN_ANNOTATION_OUTPUT = join(tmpdir(), 'outside-annotations');
    assert.throws(() => appendScanSummary({ schemaVersion: 1, scope: 'selected', controlSha: 'a'.repeat(40) }), /unsafe trusted scan annotation output path/);
    process.env.GITHUB_STEP_SUMMARY = join(tmpdir(), 'outside-summary');
    assert.throws(() => appendScanSummary({ test: 'record' }), /unsafe GitHub step summary path/);
  } finally {
    for (const [key, value] of [['GITHUB_ACTIONS', previous.actions], ['GITHUB_STEP_SUMMARY', previous.summary], ['RUNNER_TEMP', previous.runner],
      ['KPANEL_SCAN_TRUSTED_CONTROL_SHA', previous.control], ['KPANEL_SCAN_ANNOTATION_OUTPUT', previous.annotationOutput]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('version two scan receipt binds check-run annotations and exact workflow identity', () => {
  const policy = scopePolicy(), observation = policy.review.scanObservation;
  observation.receiptVersion = 2;
  observation.checkRunId = '148030425891';
  observation.sourceWorkflowRunId = '9876543210';
  observation.controlSha = 'c'.repeat(40);
  observation.workflowFileSha256 = 'b'.repeat(64);
  const annotations = scanAnnotationFixture(policy, { candidateSha: observation.candidateSha,
    sourceWorkflowRunId: observation.sourceWorkflowRunId, controlSha: observation.controlSha });
  observation.scanAnnotationsSha256 = annotations.sha256;
  const receipt = scanReceipt(policy, 2, annotations.records);
  observation.receiptSha256 = receipt.receiptSha256;
  observation.bindingSha256 = scanScopeObservationBindingSha256(policy, scopeIdentity(policy));
  receipt.independentReview.bindingSha256 = observation.bindingSha256;
  assert.doesNotThrow(() => validateScope(policy, scopeIdentity(policy), new Date(policy.observedAt + 'T12:00:00Z'), receipt));
  const changed = structuredClone(receipt);
  changed.scanAnnotations[0].scanScopeInputsSha256 = '0'.repeat(64);
  changed.scanAnnotationsSha256 = '0'.repeat(64);
  changed.receiptSha256 = scanObservationReceiptSha256(changed);
  assert.throws(() => validateScope(policy, scopeIdentity(policy), new Date(policy.observedAt + 'T12:00:00Z'), changed), /trusted successful CI receipt/);
});

test('source-check fixtures keep the legacy receipt pinned while following explicit v2 policy fixtures', () => {
  const sourcePolicy = JSON.parse(readFileSync(join(repo, 'scripts/torrent-backport-scan-scope.json'), 'utf8'));
  sourcePolicy.review.scanObservation.receiptVersion = 2;
  const legacy = scopePolicy(sourcePolicy);
  assert.equal(legacy.review.scanObservation.receiptVersion, 1);
  assert.equal(scanReceipt(legacy).receiptVersion, 1);
  legacy.review.scanObservation.receiptVersion = 2;
  assert.equal(scanReceipt(legacy).receiptVersion, 2);
});

test('independent review must point to the committed report whose bytes match the evidence digest', () => {
  const root = mkdtempSync(join(tmpdir(), 'kpanel-review-evidence-'));
  try {
    const git = (args, options = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', ...options }).trim();
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Review Fixture']);
    git(['config', 'user.email', 'review-fixture@example.invalid']);
    writeFileSync(join(root, 'candidate.txt'), 'candidate\n');
    git(['add', '.']); git(['commit', '-m', 'candidate']);
    const candidateSha = git(['rev-parse', 'HEAD']);
    const report = Buffer.from('Independent read-only review report\n');
    const evidenceSha256 = createHash('sha256').update(report).digest('hex');
    const bindingSha256 = 'c'.repeat(64);
    const evidencePath = join(root, '.governance', 'review-evidence', evidenceSha256 + '.md');
    mkdirSync(join(root, '.governance', 'review-evidence'), { recursive: true });
    writeFileSync(evidencePath, report);
    git(['add', '.']);
    git(['commit', '-m', 'Record independent review', '-m', `Independent-Review: reviewer=codex author=codex result=PASS fallback=provider-unavailable detail=Claude CLI unauthenticated\nScan-Scope-Review-Binding: sha256=${bindingSha256} evidence=${evidenceSha256}`]);
    const policy = { review: { evidenceSha256, scanObservation: { bindingSha256 } } };
    assert.equal(trustedIndependentReview(root, candidateSha, policy).evidenceSha256, evidenceSha256);
    assert.throws(() => trustedIndependentReview(root, candidateSha, { review: { evidenceSha256: '0'.repeat(64), scanObservation: { bindingSha256 } } }));
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test('independent review trailers must be unique and present in the report commit', () => {
  const root = mkdtempSync(join(tmpdir(), 'kpanel-review-trailer-'));
  try {
    const git = (args, options = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', ...options }).trim();
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Review Fixture']); git(['config', 'user.email', 'review-fixture@example.invalid']);
    writeFileSync(join(root, 'candidate.txt'), 'candidate\n');
    git(['add', '.']); git(['commit', '-m', 'candidate']);
    const candidateSha = git(['rev-parse', 'HEAD']);
    const report = Buffer.from('Independent read-only review report\n');
    const evidenceSha256 = createHash('sha256').update(report).digest('hex');
    const bindingSha256 = 'd'.repeat(64);
    const reviewTrailer = 'Independent-Review: reviewer=codex author=codex result=PASS fallback=provider-unavailable detail=Claude CLI unauthenticated';
    const bindingTrailer = `Scan-Scope-Review-Binding: sha256=${bindingSha256} evidence=${evidenceSha256}`;
    git(['commit', '--allow-empty', '-m', `Claim review before report\n${reviewTrailer}\n${bindingTrailer}`]);
    const evidencePath = join(root, '.governance', 'review-evidence', evidenceSha256 + '.md');
    mkdirSync(join(root, '.governance', 'review-evidence'), { recursive: true });
    writeFileSync(evidencePath, report);
    git(['add', '.']); git(['commit', '-m', 'Add report after review claim']);
    const policy = { review: { evidenceSha256, scanObservation: { bindingSha256 } } };
    assert.throws(() => trustedIndependentReview(root, candidateSha, policy), /no independent review commit/);
    git(['commit', '--allow-empty', '-m', `Duplicate review\n${reviewTrailer}\n${reviewTrailer}\n${bindingTrailer}`]);
    assert.throws(() => trustedIndependentReview(root, candidateSha, policy), /no independent review commit/);
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test('independent review commits must descend from the candidate', () => {
  const root = mkdtempSync(join(tmpdir(), 'kpanel-review-side-branch-'));
  try {
    const git = (args, options = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', ...options }).trim();
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Review Fixture']); git(['config', 'user.email', 'review-fixture@example.invalid']);
    writeFileSync(join(root, 'base.txt'), 'base\\n');
    git(['add', '.']); git(['commit', '-m', 'base']);
    const baseSha = git(['rev-parse', 'HEAD']);
    writeFileSync(join(root, 'candidate.txt'), 'candidate\\n');
    git(['add', '.']); git(['commit', '-m', 'candidate']);
    const candidateSha = git(['rev-parse', 'HEAD']);
    git(['checkout', '-b', 'review-side', baseSha]);
    const report = Buffer.from('Side branch review report\\n');
    const evidenceSha256 = createHash('sha256').update(report).digest('hex');
    const bindingSha256 = 'e'.repeat(64);
    const evidencePath = join(root, '.governance', 'review-evidence', evidenceSha256 + '.md');
    mkdirSync(join(root, '.governance', 'review-evidence'), { recursive: true });
    writeFileSync(evidencePath, report);
    git(['add', '.']);
    git(['commit', '-m', 'Record side review', '-m',
      'Independent-Review: reviewer=codex author=codex result=PASS fallback=provider-unavailable detail=Claude CLI unavailable\nScan-Scope-Review-Binding: sha256=' + bindingSha256 + ' evidence=' + evidenceSha256]);
    git(['checkout', 'main']);
    git(['merge', '--no-ff', 'review-side', '-m', 'Merge side review']);
    const sideReviewSha = git(['rev-parse', 'review-side']);
    const sideReviewMessage = git(['show', '-s', '--format=%B', sideReviewSha]);
    const sideReviewTrailers = execFileSync('git', ['interpret-trailers', '--parse'], { cwd: root, encoding: 'utf8', input: sideReviewMessage });
    assert.equal(sideReviewTrailers.split(/\r?\n/).filter(Boolean).length, 2);
    assert.equal(spawnSync('git', ['merge-base', '--is-ancestor', candidateSha, sideReviewSha], { cwd: root }).status, 1);
    execFileSync('git', ['cat-file', '-e', sideReviewSha + ':.governance/review-evidence/' + evidenceSha256 + '.md'], { cwd: root, stdio: 'ignore' });
    const policy = { review: { evidenceSha256, scanObservation: { bindingSha256 } } };
    assert.throws(() => trustedIndependentReview(root, candidateSha, policy), /no independent review commit/);
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test('trusted scan checkout binds Go manifests to exact committed blobs', () => {
  const root = mkdtempSync(join(tmpdir(), 'kpanel-trusted-checkout-'));
  try {
    const git = (args, options = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', ...options }).trim();
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Scan Fixture']); git(['config', 'user.email', 'scan-fixture@example.invalid']);
    writeFileSync(join(root, 'go.mod'), 'module example.invalid/panel\n');
    writeFileSync(join(root, 'go.sum'), 'example.invalid/module v1.0.0 h1:fixture\n');
    git(['add', '.']); git(['commit', '-m', 'candidate']);
    assert.doesNotThrow(() => assertScanCheckoutClean(root));
    writeFileSync(join(root, 'go.sum'), 'example.invalid/module v1.0.0 h1:changed\n');
    assert.throws(() => assertScanCheckoutClean(root), /uncommitted changes/);
    git(['checkout', '--', 'go.sum']);
    git(['update-index', '--assume-unchanged', 'go.sum']);
    writeFileSync(join(root, 'go.sum'), 'example.invalid/module v1.0.0 h1:hidden-change\n');
    assert.equal(git(['status', '--porcelain', '--untracked-files=all']), '');
    assert.throws(() => assertScanCheckoutClean(root), /does not match committed go\.sum/);
    git(['update-index', '--no-assume-unchanged', 'go.sum']);
    git(['checkout', '--', 'go.sum']);
    git(['rm', 'go.sum']);
    writeFileSync(join(root, '.gitignore'), 'go.sum\n');
    git(['add', '.gitignore']); git(['commit', '-m', 'ignore untracked sum']);
    writeFileSync(join(root, 'go.sum'), 'example.invalid/module v1.0.0 h1:ignored\n');
    assert.equal(git(['status', '--porcelain', '--untracked-files=all']), '');
    assert.throws(() => assertScanCheckoutClean(root), /commit is missing go\.sum/);
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test('trusted scan receipt reads public run, job and check-run evidence for the exact candidate', async t => {
  const root = mkdtempSync(join(tmpdir(), 'kpanel-ci-receipt-'));
  try {
    const git = (args, options = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', ...options }).trim();
    const workflow = readFileSync(join(repo, '.github/workflows/scan-observation.yml'), 'utf8');
    const policy = scopePolicy(), candidatePolicy = structuredClone(policy), observation = policy.review.scanObservation;
    mkdirSync(join(root, '.github', 'workflows'), { recursive: true });
    mkdirSync(join(root, 'scripts'), { recursive: true });
    writeFileSync(join(root, '.github/workflows/scan-observation.yml'), workflow);
    writeFileSync(join(root, 'scripts/torrent-backport-scan-scope.json'), JSON.stringify(candidatePolicy));
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Review Fixture']); git(['config', 'user.email', 'review-fixture@example.invalid']);
    git(['remote', 'add', 'origin', 'git@github.com:kejilion/KPanel.git']);
    writeFileSync(join(root, 'candidate.txt'), 'trusted control\n');
    git(['add', '.']); git(['commit', '-m', 'trusted control']);
    const controlSha = git(['rev-parse', 'HEAD']);
    writeFileSync(join(root, 'candidate.txt'), 'release candidate\n');
    git(['add', '.']); git(['commit', '-m', 'release candidate']);
    const candidateSha = git(['rev-parse', 'HEAD']);
    const workflowFileSha256 = createHash('sha256').update(workflow.replaceAll('\r\n', '\n')).digest('hex');
    const checkRunId = '456789123';
    observation.receiptVersion = 2;
    observation.candidateSha = candidateSha;
    observation.sourceWorkflowRunId = '9876543210';
    observation.controlSha = controlSha;
    observation.checkRunId = checkRunId;
    observation.workflowFileSha256 = workflowFileSha256;
    const scanAnnotations = scanAnnotationFixture(policy, { candidateSha, sourceWorkflowRunId: observation.sourceWorkflowRunId, controlSha: observation.controlSha });
    observation.scanAnnotationsSha256 = scanAnnotations.sha256;
    const receipt = scanReceipt(policy, 2, scanAnnotations.records);
    observation.receiptSha256 = receipt.receiptSha256;
    observation.bindingSha256 = scanScopeObservationBindingSha256(policy, scopeIdentity(policy));
    const report = Buffer.from('Independent review fixture report\n');
    policy.review.evidenceSha256 = createHash('sha256').update(report).digest('hex');
    receipt.independentReview.bindingSha256 = observation.bindingSha256;
    const evidencePath = join(root, '.governance', 'review-evidence', policy.review.evidenceSha256 + '.md');
    mkdirSync(join(root, '.governance', 'review-evidence'), { recursive: true });
    writeFileSync(evidencePath, report);
    git(['add', '.']);
    git(['commit', '-m', 'Record independent review', '-m', `Independent-Review: reviewer=codex author=codex result=PASS fallback=provider-unavailable detail=Claude CLI unauthenticated\nScan-Scope-Review-Binding: sha256=${observation.bindingSha256} evidence=${policy.review.evidenceSha256}`]);
    const runId = Number(observation.workflowRunId), date = policy.observedAt;
    const responses = {
      run: { id: runId, workflow_id: 987654321, name: 'Trusted source scan', path: '.github/workflows/scan-observation.yml', event: 'workflow_run', head_branch: 'main', status: 'completed', conclusion: 'success', head_sha: observation.controlSha, created_at: `${date}T03:49:45Z`, run_attempt: 1 },
      sourceRun: { id: Number(observation.sourceWorkflowRunId), workflow_id: 321313268, name: 'CI', path: '.github/workflows/ci.yml', event: 'push', head_branch: 'release/fixture', status: 'completed', conclusion: 'success', head_sha: candidateSha, created_at: `${date}T03:40:45Z`, run_attempt: 1 },
      workflowMetadata: { total_count: 1, workflows: [{ id: 987654321, name: 'Trusted source scan', path: '.github/workflows/scan-observation.yml', state: 'active' }] },
      jobs: { total_count: 1, jobs: [{ id: Number(checkRunId), run_id: runId, head_sha: observation.controlSha, name: 'observe', status: 'completed', conclusion: 'success', steps: [{ name: 'Run trusted source scan', status: 'completed', conclusion: 'success', started_at: `${date}T03:54:52Z`, completed_at: `${date}T03:55:26Z` }] }] },
      check: { id: Number(checkRunId), name: 'observe', head_sha: observation.controlSha, status: 'completed', conclusion: 'success' },
      annotations: scanAnnotationRows(scanAnnotations.records),
      annotationPageOne: Array.from({ length: 100 }, () => ({ title: 'Unrelated annotation' })),
    };
    const calls = [];
    const fetchJson = async url => {
      calls.push(url);
      if (url.endsWith(`/actions/runs/${observation.workflowRunId}`)) return structuredClone(responses.run);
      if (url.endsWith(`/actions/runs/${observation.workflowRunId}/jobs?per_page=100`)) return structuredClone(responses.jobs);
      if (url.endsWith(`/actions/runs/${observation.sourceWorkflowRunId}`)) return structuredClone(responses.sourceRun);
      if (url.endsWith('/actions/workflows?per_page=100')) return structuredClone(responses.workflowMetadata);
      if (url.endsWith(`/check-runs/${checkRunId}`)) return structuredClone(responses.check);
      if (url.endsWith(`/check-runs/${checkRunId}/annotations?per_page=100&page=1`)) return structuredClone(responses.annotationPageOne);
      if (url.endsWith(`/check-runs/${checkRunId}/annotations?per_page=100&page=2`)) return structuredClone(responses.annotations);
      throw new Error('unexpected URL');
    };
    const downgraded = structuredClone(policy);
    downgraded.review.scanObservation.receiptVersion = 1;
    downgraded.review.scanObservation.candidateSha = '0'.repeat(40);
    await assert.rejects(() => loadTrustedScanObservationReceipt(root, downgraded, { fetchJson: async () => assert.fail('legacy downgrade must stop before network access'), environment: {} }), /single reviewed bootstrap observation/);
    const trusted = await loadTrustedScanObservationReceipt(root, policy, { fetchJson, environment: {} });
    assert.equal(trusted.candidateSha, candidateSha);
    assert.equal(trusted.workflowFileSha256, workflowFileSha256);
    assert.equal(trusted.scanAnnotationsSha256, scanAnnotations.sha256);
    assert.equal(trusted.receiptSha256, observation.receiptSha256);
    assert.equal(trusted.independentReview.evidenceSha256, policy.review.evidenceSha256);
    assert.doesNotThrow(() => validateScope(policy, scopeIdentity(policy), new Date(date + 'T12:00:00Z'), trusted));
    assert.equal(calls.length, 7);
    const transport = t.mock.method(globalThis, 'fetch', async (url, options) => {
      assert.equal(options.headers.authorization, 'Bearer fixture');
      return Response.json(await fetchJson(url));
    });
    const authenticated = { fetchJson: scanReceiptReader('fixture', hosted), environment: hosted };
    assert.deepEqual(await loadTrustedScanObservationReceipt(root, policy, authenticated), trusted);
    assert.equal(transport.mock.callCount(), 7);
    const originalCheck = responses.check.head_sha;
    responses.check.head_sha = '0'.repeat(40);
    await assert.rejects(loadTrustedScanObservationReceipt(root, policy, authenticated), /check-run identity/);
    responses.check.head_sha = originalCheck;
    const previousDate = new Date(Date.parse(date + 'T00:00:00Z') - 1).toISOString().slice(0, 10);
    const crossMidnightFetch = async url => {
      const result = await fetchJson(url);
      if (url.endsWith('/actions/runs/' + observation.workflowRunId)) {
        result.created_at = previousDate + 'T23:59:45Z';
      }
      if (url.endsWith('/actions/runs/' + observation.sourceWorkflowRunId)) {
        result.created_at = previousDate + 'T23:58:30Z';
      }
      if (url.endsWith('/actions/runs/' + observation.workflowRunId + '/jobs?per_page=100')) {
        result.jobs[0].steps[0].started_at = date + 'T00:00:02Z';
        result.jobs[0].steps[0].completed_at = date + 'T00:00:26Z';
      }
      return result;
    };
    await assert.rejects(() => loadTrustedScanObservationReceipt(root, policy, { fetchJson: crossMidnightFetch, environment: {} }), /reviewed digest/);
    const expectedCrossMidnight = structuredClone(trusted);
    expectedCrossMidnight.createdAt = previousDate + 'T23:59:45Z';
    expectedCrossMidnight.scanStep.startedAt = date + 'T00:00:02Z';
    expectedCrossMidnight.scanStep.completedAt = date + 'T00:00:26Z';
    expectedCrossMidnight.receiptSha256 = scanObservationReceiptSha256(expectedCrossMidnight);
    const crossMidnightPolicy = structuredClone(policy);
    crossMidnightPolicy.review.scanObservation.receiptSha256 = expectedCrossMidnight.receiptSha256;
    crossMidnightPolicy.review.scanObservation.bindingSha256 = scanScopeObservationBindingSha256(crossMidnightPolicy, scopeIdentity(crossMidnightPolicy));
    const crossMidnightReport = Buffer.from('Independent cross-midnight review fixture report\n');
    crossMidnightPolicy.review.evidenceSha256 = createHash('sha256').update(crossMidnightReport).digest('hex');
    writeFileSync(join(root, 'scripts/torrent-backport-scan-scope.json'), JSON.stringify(crossMidnightPolicy, null, 2) + '\n');
    const crossMidnightEvidencePath = join(root, '.governance', 'review-evidence', crossMidnightPolicy.review.evidenceSha256 + '.md');
    mkdirSync(join(root, '.governance', 'review-evidence'), { recursive: true });
    writeFileSync(crossMidnightEvidencePath, crossMidnightReport);
    git(['add', '.']);
    git(['commit', '-m', 'Record cross-midnight independent review', '-m', `Independent-Review: reviewer=codex author=codex result=PASS fallback=provider-unavailable detail=Claude CLI unauthenticated\nScan-Scope-Review-Binding: sha256=${crossMidnightPolicy.review.scanObservation.bindingSha256} evidence=${crossMidnightPolicy.review.evidenceSha256}`]);
    const crossMidnight = await loadTrustedScanObservationReceipt(root, crossMidnightPolicy, { fetchJson: crossMidnightFetch, environment: {} });
    assert.equal(crossMidnight.scanStep.completedAt, date + 'T00:00:26Z');
    assert.equal(crossMidnight.receiptSha256, crossMidnightPolicy.review.scanObservation.receiptSha256);
    assert.equal(crossMidnight.independentReview.bindingSha256, crossMidnightPolicy.review.scanObservation.bindingSha256);
    assert.doesNotThrow(() => validateScope(crossMidnightPolicy, scopeIdentity(crossMidnightPolicy), new Date(date + 'T12:00:00Z'), crossMidnight));
    const invalidOrderReceipt = structuredClone(crossMidnight);
    invalidOrderReceipt.scanStep.completedAt = date + 'T00:00:01Z';
    invalidOrderReceipt.receiptSha256 = scanObservationReceiptSha256(invalidOrderReceipt);
    const invalidOrderPolicy = structuredClone(crossMidnightPolicy);
    invalidOrderPolicy.review.scanObservation.receiptSha256 = invalidOrderReceipt.receiptSha256;
    invalidOrderPolicy.review.scanObservation.bindingSha256 = scanScopeObservationBindingSha256(invalidOrderPolicy, scopeIdentity(invalidOrderPolicy));
    invalidOrderReceipt.independentReview.bindingSha256 = invalidOrderPolicy.review.scanObservation.bindingSha256;
    assert.throws(() => validateScope(invalidOrderPolicy, scopeIdentity(invalidOrderPolicy), new Date(date + 'T12:00:00Z'), invalidOrderReceipt), /trusted successful CI receipt/);
    await assert.rejects(() => loadTrustedScanObservationReceipt(root, policy, { fetchJson: async url => {
      const result = await crossMidnightFetch(url);
      return url.endsWith('/actions/runs/' + observation.workflowRunId)
        ? { ...result, created_at: date + 'T00:00:10Z' } : result;
    }, environment: {} }), /valid chronology/);
    await assert.rejects(() => loadTrustedScanObservationReceipt(root, policy, { fetchJson: async url => {
      const result = await crossMidnightFetch(url);
      if (url.endsWith('/actions/runs/' + observation.workflowRunId + '/jobs?per_page=100')) {
        result.jobs[0].steps[0].completed_at = date + 'T00:00:01Z';
      }
      return result;
    }, environment: {} }), /valid chronology/);
    await assert.rejects(() => loadTrustedScanObservationReceipt(root, policy, { fetchJson: async url => {
      const result = await fetchJson(url);
      return url.endsWith(`/actions/runs/${observation.workflowRunId}`) ? { ...result, path: '.github/workflows/release.yml' } : result;
    }, environment: {} }), /trusted source observation/i);
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test('bounded scan scope expires, binds source and targets, and requires exact independently reviewed findings', () => {
  const policy = scopePolicy(), identity = scopeIdentity(policy), observed = new Date(policy.observedAt + 'T12:00:00Z');
  const trustedReceipt = scanReceipt(policy);
  assert.doesNotThrow(() => validateScope(policy, identity, observed, trustedReceipt));
  assert.throws(() => validateScope(policy, identity, new Date(NaN)), /window/);
  const beforeStart = new Date(Date.parse(policy.observedAt + 'T00:00:00Z') - 1).toISOString();
  for (const date of [beforeStart, policy.expiresAt + 'T00:00:00Z']) assert.throws(() => validateScope(policy, identity, new Date(date)), /window/);
  const stale = { ...policy, observedAt: '2026-11-06', expiresAt: '2026-11-20' };
  assert.throws(() => validateScope(stale, identity, observed), /window/);
  for (const [observedAt, expiresAt] of [['2026-12-09', '2026-12-09'], ['2026-12-10', '2026-12-09']]) {
    assert.throws(() => validateScope({ ...policy, observedAt, expiresAt }, identity, new Date('2026-12-08T12:00:00Z')), /window/);
  }
  const overlongExpiration = new Date(Date.parse(policy.observedAt + 'T00:00:00Z') + 15 * 86400000).toISOString().slice(0, 10);
  const futureStart = new Date(Date.parse(policy.observedAt + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  for (const patch of [{ expiresAt: overlongExpiration }, { observedAt: futureStart }]) {
    assert.throws(() => validateScope({ ...policy, ...patch }, identity, observed), /window/);
  }
  const alternateWindow = bindScanWindow(structuredClone(policy), '2026-12-10', '2026-12-20');
  assert.doesNotThrow(() => validateScope(alternateWindow, identity, new Date('2026-12-10T00:00:00.000Z')));
  assert.doesNotThrow(() => validateScope(alternateWindow, identity, new Date('2026-12-19T23:59:59.999Z')));
  assert.throws(() => validateScope(alternateWindow, identity, new Date('2026-12-10T00:00:00.000Z'), trustedReceipt), /trusted successful CI receipt/);
  const renewedStart = futureStart;
  const renewedExpiry = new Date(Date.parse(policy.expiresAt + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  const renewalTime = new Date(renewedStart + 'T12:00:00Z');
  const renewedWithoutReview = { ...structuredClone(policy), observedAt: renewedStart, expiresAt: renewedExpiry };
  assert.throws(() => validateScope(renewedWithoutReview, identity, renewalTime), /independent review/);
  const renewedWithStaleBinding = bindScanWindow(structuredClone(policy), renewedStart, renewedExpiry);
  renewedWithStaleBinding.review.scanObservation.bindingSha256 = policy.review.scanObservation.bindingSha256;
  assert.throws(() => validateScope(renewedWithStaleBinding, identity, renewalTime), /independent review/);
  const replacedScanEvidence = structuredClone(policy);
  replacedScanEvidence.review.scanObservation.receiptSha256 = '0'.repeat(64);
  assert.throws(() => validateScope(replacedScanEvidence, identity, observed), /independent review/);
  for (const mutate of [p => { p.review.scanObservation.workflowRunId = '48223820573'; }, p => { p.review.scanObservation.candidateSha = '0'.repeat(40); }, p => { p.review.scanObservation.receiptSha256 = '0'.repeat(64); }]) {
    const changed = structuredClone(policy); mutate(changed);
    changed.review.scanObservation.bindingSha256 = scanScopeObservationBindingSha256(changed, scopeIdentity(changed));
    assert.throws(() => validateScope(changed, identity, observed, trustedReceipt), /independent review|trusted successful CI receipt/);
  }
  const failedStep = { ...trustedReceipt, scanStep: { ...trustedReceipt.scanStep, conclusion: 'failure' } };
  assert.throws(() => validateScope(policy, identity, observed, failedStep), /trusted successful CI receipt/);
  const staleReview = { ...trustedReceipt, independentReview: { ...trustedReceipt.independentReview, bindingSha256: '0'.repeat(64) } };
  assert.throws(() => validateScope(policy, identity, observed, staleReview), /trusted successful CI receipt/);
  const marchControl = bindScanWindow(structuredClone(policy), '2026-03-02', '2026-03-05');
  assert.doesNotThrow(() => validateScope(marchControl, scopeIdentity(marchControl), new Date('2026-03-03T00:00:00Z')));
  const impossibleCalendarDate = bindScanWindow(structuredClone(policy), '2026-02-30', '2026-03-05');
  assert.throws(() => validateScope(impossibleCalendarDate, scopeIdentity(impossibleCalendarDate), new Date('2026-03-03T00:00:00Z')), /window/);
  for (const key of ['sourceManifestSha256', 'selectedGraphSha256', 'closureSha256', 'buildTargetFilesSha256', 'firstPartySourceSha256']) {
    assert.throws(() => validateScope(policy, { ...identity, [key]: 'changed' }, observed), /changed/);
  }
  for (const mutate of [p => { p.review.state = 'pending'; }, p => { p.review.evidenceSha256 = ''; }, p => { p.findings[0].id = '*'; }, p => { p.findings[1] = p.findings[0]; }, p => { p.findings.push(p.findings[0]); }]) {
    const changed = structuredClone(policy); mutate(changed);
    assert.throws(() => validateScope(changed, identity, observed));
  }
  assert.equal(policy.findings.filter(f => f.scope === 'selected').length, 12);
  assert.equal(policy.findings.length, 47);
  assert.equal(policy.findings.filter(f => f.scope === 'standalone' && f.kind === 'vulnerability').length, 33);
  assert.equal(policy.findings.filter(f => f.scope === 'standalone' && f.kind === 'misconfiguration').length, 2);
  for (const id of ['CVE-2026-135388', 'CVE-2026-135389', 'CVE-2026-135390', 'CVE-2026-135392']) {
    const swapped = structuredClone(policy);
    swapped.findings.find(f => f.id === id).id = 'CVE-2026-999999';
    bindScanWindow(swapped, swapped.observedAt, swapped.expiresAt);
    swapped.review.scanObservation.bindingSha256 = scanScopeObservationBindingSha256(swapped, scopeIdentity(swapped));
    assert.throws(() => validateScope(swapped, identity, observed), /reviewed standalone Pion DTLS finding/);
  }
});

test('observation-only validation permits first-run scope rebinding but still checks its scan identity and findings', () => {
  const policy = structuredClone(scopePolicy()), identity = scopeIdentity(scopePolicy());
  const observedAt = new Date().toISOString().slice(0, 10);
  policy.observedAt = observedAt;
  policy.expiresAt = new Date(Date.parse(observedAt + 'T00:00:00Z') + 14 * 86400000).toISOString().slice(0, 10);
  policy.review.scanObservation.bindingSha256 = '0'.repeat(64);
  policy.selectedGraphSha256 = 'a'.repeat(64);
  policy.closureSha256 = 'b'.repeat(64);
  policy.firstPartySourceSha256 = 'c'.repeat(64);
  policy.buildTargetFilesSha256.Dockerfile = 'd'.repeat(64);
  const now = new Date(observedAt + 'T12:00:00Z');
  assert.doesNotThrow(() => validateScanScope(policy, identity, now, undefined, { observationOnly: true }));
  assert.throws(() => validateScanScope(policy, { ...identity, sourceManifestSha256: '0'.repeat(64) }, now, undefined, { observationOnly: true }), /source, targets or closure changed/);
  const unreviewedFinding = structuredClone(policy);
  unreviewedFinding.findings[0].severity = 'LOW';
  assert.throws(() => validateScanScope(unreviewedFinding, identity, now, undefined, { observationOnly: true }), /Invalid or duplicate bounded scan finding/);
  assert.throws(() => validateScanScope(policy, identity, new Date(policy.expiresAt + 'T00:00:00Z'), undefined, { observationOnly: true }), /observation window/);
});

test('release inventory matrix and build-file hashes cover every supported release environment', () => {
  assert.deepEqual(productionTargets.map(t => `${t.goos}/${t.goarch}`), ['linux/amd64', 'linux/arm64', 'darwin/amd64', 'darwin/arm64', 'windows/amd64', 'windows/arm64']);
  for (const target of productionTargets) assert.deepEqual(target.targets, target.goos === 'linux'
    ? ['./cmd/paneld', './cmd/kejilion-agent', './cmd/kejilion-node', './cmd/kpctl', './cmd/kpanel-mcp'] : target.goos === 'windows' ? ['./cmd/kejilion-node', './cmd/kpanel-mcp'] : ['./cmd/kpanel-mcp']);
  const policy = scopePolicy();
  const observationOnly = process.env.KPANEL_SCAN_OBSERVATION_MODE === 'observe';
  const observedSources = firstPartySources(repo).sha256;
  assert.match(observedSources, /^[a-f0-9]{64}$/);
  if (!observationOnly) assert.equal(observedSources, policy.firstPartySourceSha256, 'first-party source observation changed');
  assert.deepEqual(Object.keys(policy.buildTargetFilesSha256), ['Dockerfile', '.github/workflows/release.yml', 'scripts/build-mcp-clients.sh', 'Makefile']);
  for (const [path, expected] of Object.entries(policy.buildTargetFilesSha256)) {
    const actual = createHash('sha256').update(readFileSync(join(repo, path), 'utf8').replaceAll('\r\n', '\n')).digest('hex');
    assert.match(actual, /^[a-f0-9]{64}$/);
    if (!observationOnly) assert.equal(actual, expected, 'build target contract changed: ' + path);
  }
});

test('first-party source observation binds content and rejects generated code and symlink roots', () => {
  const f = fixture();
  try {
    mkdirSync(join(f.root, 'cmd')); mkdirSync(join(f.root, 'internal'));
    writeFileSync(join(f.root, 'cmd/main.go'), 'package main\r\n');
    const observed = firstPartySources(f.root);
    writeFileSync(join(f.root, 'cmd/main.go'), 'package main\n');
    assert.deepEqual(firstPartySources(f.root), observed, 'line endings are normalized');
    writeFileSync(join(f.root, 'cmd/main.go'), 'package changed\n');
    assert.notEqual(firstPartySources(f.root).sha256, observed.sha256);
    for (const name of ['generated.pb.go', 'messages.proto']) {
      writeFileSync(join(f.root, 'internal', name), 'generated');
      assert.throws(() => firstPartySources(f.root), /Generated protobuf/);
      unlinkSync(join(f.root, 'internal', name));
    }
    rmSync(join(f.root, 'cmd'), { recursive: true });
    symlinkSync(join(f.root, 'internal'), join(f.root, 'cmd'), process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => firstPartySources(f.root), /real directory/);
  } finally { f.cleanup(); }
});

function scanReport(inventory, findings = []) {
  return { SchemaVersion: 2, ArtifactType: 'filesystem', ArtifactName: '/inventory', Results: [{ Target: 'go.mod', Class: 'lang-pkgs', Type: 'gomod', Packages: inventory.map(m => ({ Name: m.Path, Version: m.Version })), Vulnerabilities: findings }] };
}

test('scanner inventory requires every resolved module and genuine exit semantics', () => {
  const inventory = [{ Path: 'github.com/anacrolix/torrent', Version: 'v1.61.0' }, { Path: 'example.invalid/dependency', Version: 'v2.0.0' }];
  const verify = (report, exit = 0) => verifyScanReport(report, inventory, exit, 'production', scopePolicy(), inventory, inventory);
  assert.equal(verify(scanReport(inventory)).packageCount, 2);
  for (const change of [r => r.Results[0].Packages.pop(), r => r.Results[0].Packages.push(r.Results[0].Packages[0]), r => { r.Results[0].Packages[0].Version = 'v1.62.0'; }, r => { r.Results[0].Packages[0].Name = 'unknown'; }, r => { r.Results[0].Target = 'other/go.mod'; }, r => { r.Results[0].Error = 'DB unavailable'; }, r => { r.SchemaVersion = 3; }]) {
    const report = scanReport(inventory); change(report); assert.throws(() => verify(report));
  }
  for (const exit of [1, 2, 125, NaN]) assert.throws(() => verify(scanReport(inventory), exit));
  const finding = { VulnerabilityID: 'CVE-2026-12345', PkgName: inventory[0].Path, InstalledVersion: inventory[0].Version, Severity: 'HIGH' };
  assert.throws(() => verify(scanReport(inventory, [finding]), 0), /exit status/);
  assert.throws(() => verify(scanReport(inventory, [finding]), 1), /Production dependency/);
});

test('selected and standalone findings remain visible and cannot allow unknown IDs or production intersections', () => {
  const policy = scopePolicy();
  const entry = policy.findings.find(f => f.scope === 'selected');
  const inventory = [{ Path: entry.module, Version: entry.version }];
  const finding = { VulnerabilityID: entry.id, PkgName: entry.module, InstalledVersion: entry.version, Severity: entry.severity };
  const verify = (report, exit = 1, production = []) => verifyScanReport(report, inventory, exit, 'selected', policy, production, inventory);
  assert.equal(verify(scanReport(inventory, [finding])).findingsRetained[0].id, entry.id);
  assert.equal(verify(scanReport(inventory), 0).findingsRetained.length, 0, 'resolved database findings need not persist forever');
  assert.throws(() => verify(scanReport(inventory, [finding]), 1, inventory), /now in production/);
  assert.throws(() => verify(scanReport(inventory, [{ ...finding, VulnerabilityID: 'CVE-2026-999999' }])), /Unreviewed/);
  assert.throws(() => verify(scanReport(inventory, [finding, finding])), /Duplicate/);
  const old = policy.findings.find(f => f.scope === 'standalone' && f.disposition === 'superseded-by-selected-version');
  const oldInventory = [{ Path: old.module, Version: old.version }];
  const report = scanReport(oldInventory, [{ VulnerabilityID: old.id, PkgName: old.module, InstalledVersion: old.version, Severity: old.severity }]);
  report.Results.push({ Target: 'Dockerfile', Class: 'config', Type: 'dockerfile', Misconfigurations: [] });
  assert.throws(() => verifyScanReport(report, oldInventory, 1, 'standalone', policy, [], oldInventory), /not superseded/);
  assert.equal(verifyScanReport(report, oldInventory, 1, 'standalone', policy, [], [{ Path: old.module, Version: 'v99.0.0' }]).findingsRetained.length, 1);
  const xText = policy.findings.find(f => f.scope === 'standalone' && f.id === 'CVE-2026-56851');
  assert.equal(xText?.module, 'golang.org/x/text');
  assert.equal(xText?.version, 'v0.31.0');
  assert.equal(xText?.disposition, 'superseded-by-selected-version');
  assert.match(xText?.reason ?? '', /below v0\.41\.0; KPanel selected and production inventories use v0\.43\.0/);
  const xTextInventory = [{ Path: xText.module, Version: xText.version }];
  const xTextFinding = { VulnerabilityID: xText.id, PkgName: xText.module, InstalledVersion: xText.version, Severity: xText.severity };
  const xTextReport = scanReport(xTextInventory, [xTextFinding]);
  xTextReport.Results.push({ Target: 'Dockerfile', Class: 'config', Type: 'dockerfile', Misconfigurations: [] });
  assert.equal(verifyScanReport(xTextReport, xTextInventory, 1, 'standalone', policy, [], [{ Path: xText.module, Version: 'v0.43.0' }]).findingsRetained[0].id, xText.id);
  assert.throws(() => verifyScanReport(xTextReport, xTextInventory, 1, 'standalone', policy, [], xTextInventory), /not superseded/);
  const xNet = policy.findings.find(f => f.scope === 'standalone' && f.id === 'CVE-2026-78661');
  assert.equal(xNet?.module, 'golang.org/x/net');
  assert.equal(xNet?.version, 'v0.47.0');
  assert.equal(xNet?.disposition, 'superseded-by-selected-version');
  assert.match(xNet?.reason ?? '', /selected and production inventories use v0\.62\.0/);
  const xNetInventory = [{ Path: xNet.module, Version: xNet.version }];
  const xNetReport = scanReport(xNetInventory, [{ VulnerabilityID: xNet.id, PkgName: xNet.module, InstalledVersion: xNet.version, Severity: xNet.severity }]);
  xNetReport.Results.push({ Target: 'Dockerfile', Class: 'config', Type: 'dockerfile', Misconfigurations: [] });
  assert.equal(verifyScanReport(xNetReport, xNetInventory, 1, 'standalone', policy, [], [{ Path: xNet.module, Version: 'v0.62.0' }]).findingsRetained[0].id, xNet.id);
  assert.throws(() => verifyScanReport(xNetReport, xNetInventory, 1, 'standalone', policy, [], xNetInventory), /not superseded/);
  for (const id of ['CVE-2026-135388', 'CVE-2026-135389', 'CVE-2026-135390', 'CVE-2026-135392']) {
    const pion = policy.findings.find(f => f.id === id);
    const pionInventory = [{ Path: pion.module, Version: pion.version }];
    const pionReport = scanReport(pionInventory, [{ VulnerabilityID: id, PkgName: pion.module, InstalledVersion: pion.version, Severity: pion.severity }]);
    const fixed = [{ Path: pion.module, Version: 'v3.1.14' }];
    assert.throws(() => verifyScanReport(pionReport, pionInventory, 1, 'production', policy, pionInventory, fixed), /Production dependency vulnerabilities block release/);
    const productionReport = scanReport(fixed, [{ VulnerabilityID: id, PkgName: pion.module, InstalledVersion: 'v3.1.14', Severity: pion.severity }]);
    assert.throws(() => verifyScanReport(productionReport, fixed, 1, 'production', policy, fixed, fixed), /Production dependency vulnerabilities block release/);
    pionReport.Results.push({ Target: 'Dockerfile', Class: 'config', Type: 'dockerfile', Misconfigurations: [] });
    assert.equal(verifyScanReport(pionReport, pionInventory, 1, 'standalone', policy, [], fixed).findingsRetained[0].id, id);
    assert.throws(() => verifyScanReport(pionReport, pionInventory, 1, 'standalone', policy, [], [{ Path: pion.module, Version: 'v3.1.13' }]), /reviewed fixed selected version/);
  }
  const selected = [{ Path: old.module, Version: 'v99.0.0' }];
  assert.throws(() => verifyScanReport({ ...report, Results: report.Results.slice(0, 1) }, oldInventory, 1, 'standalone', policy, [], selected), /incomplete/);
  const config = policy.findings.find(f => f.kind === 'misconfiguration');
  const configFinding = { ID: config.id, Severity: config.severity, Status: 'FAIL' };
  report.Results[1].Misconfigurations.push(configFinding);
  assert.equal(verifyScanReport(report, oldInventory, 1, 'standalone', policy, [], selected).findingsRetained.length, 2);
  configFinding.Status = 'PASS';
  assert.throws(() => verifyScanReport(report, oldInventory, 1, 'standalone', policy, [], selected), /configuration finding status/);
});

test('standalone x/net advisories require both audited effective graphs and fail on any production finding', () => {
  const policy = scopePolicy(), module = 'golang.org/x/net';
  const old = [{ Path: module, Version: 'v0.47.0' }], fixed = [{ Path: module, Version: 'v0.64.0' }];
  for (const id of ['CVE-2026-97044', 'CVE-2026-97047']) {
    const entry = policy.findings.find(f => f.id === id);
    assert.equal(entry?.scope, 'standalone');
    assert.equal(entry?.disposition, 'superseded-by-selected-version');
    const report = scanReport(old, [{ VulnerabilityID: id, PkgName: module, InstalledVersion: old[0].Version, Severity: 'HIGH' }]);
    assert.throws(() => verifyScanReport(report, old, 1, 'production', policy, old, fixed), /Production dependency vulnerabilities/);
    assert.throws(() => verifyScanReport(report, old, 1, 'selected', policy, fixed, old), /Unreviewed scanner finding/);
    report.Results.push({ Target: 'Dockerfile', Class: 'config', Type: 'dockerfile', Misconfigurations: [] });
    const check = (production, selected) => verifyScanReport(report, old, 1, 'standalone', policy, production, selected);
    assert.equal(check(fixed, fixed).findingsRetained[0].id, id);
    for (const invalid of [[], old, [{ Path: module, Version: 'v0.63.0' }], [...fixed, ...old]]) {
      assert.throws(() => check(invalid, fixed), /reviewed x\/net version/);
      assert.throws(() => check(fixed, invalid), /reviewed x\/net version|not superseded/);
    }
    for (const patch of [{ module: 'example.net/other' }, { version: 'v0.63.0' }, { severity: 'CRITICAL' },
      { id: 'CVE-2026-999999' }, { disposition: 'not-in-production' }]) {
      const changed = structuredClone(policy);
      Object.assign(changed.findings.find(f => f.id === id), patch);
      assert.throws(() => validateScanScope(changed, scopeIdentity(changed), new Date(policy.observedAt), undefined,
        { observationOnly: true }), /reviewed standalone x\/net/);
    }
  }
});

test('grpc-gateway CVE-2026-37236 stays bounded to non-production graphs and fails on production hits', () => {
  const policy = scopePolicy(), module = 'github.com/grpc-ecosystem/grpc-gateway/v2', version = 'v2.27.3', id = 'CVE-2026-37236';
  const inventory = [{ Path: module, Version: version }];
  const report = scanReport(inventory, [{ VulnerabilityID: id, PkgName: module, InstalledVersion: version, Severity: 'CRITICAL' }]);
  assert.throws(() => verifyScanReport(report, inventory, 1, 'production', policy, inventory, inventory), /Production dependency vulnerabilities/);
  assert.equal(verifyScanReport(report, inventory, 1, 'selected', policy, [], inventory).findingsRetained[0].id, id);
  assert.throws(() => verifyScanReport(report, inventory, 1, 'selected', policy, inventory, inventory), /production/);
  report.Results.push({ Target: 'Dockerfile', Class: 'config', Type: 'dockerfile', Misconfigurations: [] });
  assert.equal(verifyScanReport(report, inventory, 1, 'standalone', policy, [], inventory).findingsRetained[0].id, id);
  assert.throws(() => verifyScanReport(report, inventory, 1, 'standalone', policy, inventory, inventory), /production/);
  for (const scope of ['selected', 'standalone']) {
    const changed = structuredClone(policy);
    changed.findings.find(f => f.scope === scope && f.id === id).disposition = 'superseded-by-selected-version';
    assert.throws(() => validateScanScope(changed, scopeIdentity(changed), new Date(policy.observedAt), undefined,
      { observationOnly: true }), /reviewed grpc-gateway finding/);
  }
});

test('main scan renewal is limited to the reviewed predecessor, policy and tracked inputs', () => {
  const ci = readFileSync(join(repo, '.github/workflows/ci.yml'), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(ci.includes("github.event_name == 'push' && !inputs.candidate && github.ref == 'refs/heads/main' && github.event.before == '5e550d9c2c5c8240d8ec171bf079ed279ac3164d'"));
  assert.ok(ci.includes("github.event_name == 'push' && !inputs.candidate && startsWith(github.ref, 'refs/heads/release/')"));
  assert.equal(ci.match(/KPANEL_SCAN_OBSERVATION_MODE: \$\{\{ steps\.scan_mode\.outputs\.mode \|\| 'strict' \}\}/g)?.length, 2);
  assert.doesNotMatch(ci, /Scan-Scope-Refresh|github\.event\.head_commit\.message/);
  const body = ci.split('      - name: Resolve source scan mode\n')[1].split('\n      - name:')[0].split('        run: |\n')[1];
  const policy = body.match(/policy" == ([a-f0-9]{64})/)[1];
  const inputs = body.match(/inputs" == ([a-f0-9]{64})/)[1];
  const f = fixture();
  try {
    const git = (...args) => execFileSync('git', args, { cwd: f.root });
    git('init', '-q');
    mkdirSync(join(f.root, 'scripts'));
    writeFileSync(join(f.root, 'scripts/torrent-backport-scan-scope.json'), '{}');
    git('add', '.');
    const hash = data => createHash('sha256').update(data).digest('hex');
    const bounded = body.replace(policy, hash('{}')).replace(inputs, hash(git('ls-files', '--stage', '-z')));
    const run = (release, firstMain) => {
      const result = execFileSync(resolveBash(), ['--noprofile', '--norc', '-c', bounded + '\ncat "$GITHUB_OUTPUT"'], {
        cwd: f.root, encoding: 'utf8', timeout: 10_000,
        env: { ...process.env, GITHUB_OUTPUT: 'mode', RELEASE_PUSH: String(release), FIRST_MAIN: String(firstMain) },
      });
      unlinkSync(join(f.root, 'mode'));
      return result.replaceAll('\r\n', '\n').trim();
    };
    assert.equal(run(false, false), 'mode=strict\nfirst_main=false');
    assert.equal(run(true, false), 'mode=observe\nfirst_main=false');
    assert.equal(run(false, true), 'mode=observe\nfirst_main=true');
    writeFileSync(join(f.root, 'scripts/torrent-backport-scan-scope.json'), '[]');
    assert.equal(run(false, true), 'mode=strict\nfirst_main=false');
    writeFileSync(join(f.root, 'scripts/torrent-backport-scan-scope.json'), '{}');
    writeFileSync(join(f.root, 'new-input'), 'different');
    git('add', 'new-input');
    assert.equal(run(false, true), 'mode=strict\nfirst_main=false');
  } finally { f.cleanup(); }
});

test('every published Agent, Node and MCP binary must use the audited Go toolchain', () => {
  const release = readFileSync(join(repo, '.github/workflows/release.yml'), 'utf8').replaceAll('\r\n', '\n');
  const step = release.split('      - name: Build Agent and lightweight node release binaries\n')[1].split('\n      - name:')[0];
  assert.match(step, /GOTOOLCHAIN: go1\.27\.5/);
  assert.ok(step.includes('test "$(go env GOVERSION)" = "$GOTOOLCHAIN"'));
  assert.ok(step.includes('binaries=(release/kejilion-agent-* release/kejilion-node-* release/kpanel-mcp-*)'));
  assert.ok(step.includes('test "${#binaries[@]}" -eq 12'));
  assert.ok(step.includes('for binary in "${binaries[@]}"'));
  assert.ok(step.includes('test "$built" = "$binary: $GOTOOLCHAIN"'));
  assert.ok(step.indexOf('built="$(go version "$binary")"') > step.lastIndexOf('go build -trimpath'));
});

test('scanner-only manifests include all exact modules and reject malformed identities', () => {
  const modules = [{ Path: 'github.com/anacrolix/torrent', Version: 'v1.61.0' }, { Path: 'example.invalid/module/v2', Version: 'v2.0.0' }];
  const text = scannerManifest(modules, 'selected');
  assert.match(text, /github.com\/anacrolix\/torrent v1\.61\.0/);
  assert.match(text, /example\.invalid\/module\/v2 v2\.0\.0/);
  assert.doesNotMatch(text, /replace/);
  for (const bad of [[], [...modules, modules[0]], [{ Path: 'bad\npath', Version: 'v1.0.0' }], [{ Path: 'good/path', Version: 'latest' }]]) assert.throws(() => scannerManifest(bad, 'production'));
});

test('bounded parallel source checks retain every log and ordered terminal result', async () => {
  const f = fixture();
  try {
    const report = await f.run(['web', 'go', 'deploy'].map((id) => lane(id, 'console.log("begin");setTimeout(()=>console.log("end"),350)')));
    assert.equal(report.status, 'passed');
    assert.deepEqual(report.lanes.map((x) => x.id), ['web', 'go', 'deploy']);
    const [web, go, deploy] = report.lanes;
    assert.ok(Date.parse(go.startedAt) < Date.parse(web.finishedAt), 'independent checks must overlap');
    assert.ok(Date.parse(deploy.startedAt) >= Math.min(Date.parse(web.finishedAt), Date.parse(go.finishedAt)), 'third lane must wait for a slot');
    for (const result of report.lanes) assert.match(readFileSync(result.log, 'utf8'), /begin\r?\nend/);
    assert.equal(JSON.parse(readFileSync(join(f.root, 'evidence/result.json'))).status, 'passed');
    await assert.rejects(f.run([lane('web', 'process.exit(0)')]), /EEXIST/);
  } finally { f.cleanup(); }
});

test('failure cancels active work and never starts queued checks', async () => {
  const f = fixture();
  try {
    const report = await f.run([lane('web', 'setTimeout(()=>process.exit(7),150)'), lane('go', 'setTimeout(()=>{},10000)'), lane('deploy', 'console.log("must not run")')]);
    assert.equal(report.status, 'failed');
    assert.equal(report.lanes[0].exitCode, 7);
    assert.equal(report.lanes[1].status, 'cancelled');
    assert.equal(report.lanes[2].status, 'not-run');
    assert.ok(!existsSync(join(f.root, 'evidence/deploy.log')));
  } finally { f.cleanup(); }
});

test('timeout kills the owned descendant process tree', { timeout: 15_000 }, async () => {
  const f = fixture();
  try {
    const heartbeat = join(f.root, 'heartbeat');
    const descendant = 'const fs=require("node:fs");setInterval(()=>fs.appendFileSync(process.argv[1],"x"),30)';
    const report = await f.run([lane('web', 'require("node:child_process").spawn(process.execPath,["-e",' + JSON.stringify(descendant) + ',' + JSON.stringify(heartbeat) + '],{stdio:"inherit"});setInterval(()=>{},1000)')], { timeoutMs: 3_000 });
    assert.equal(report.status, 'failed');
    assert.equal(report.lanes[0].status, 'timeout');
    assert.ok(existsSync(heartbeat), 'descendant must actually run before cancellation');
    await sleep(100);
    const stopped = readFileSync(heartbeat, 'utf8');
    await sleep(150);
    assert.equal(readFileSync(heartbeat, 'utf8'), stopped, 'descendant must stop writing');
  } finally { f.cleanup(); }
});

test('signal cancellation, candidate change, damaged logs and output overflow cannot produce success', async () => {
  for (const mode of ['signal', 'identity', 'evidence', 'output']) {
    const f = fixture();
    try {
      const pending = f.run([lane('web', mode === 'output' ? 'process.stdout.write(Buffer.alloc(33*1024*1024))' : 'setTimeout(()=>{},200)')],
        { verifyIdentity: () => { if (mode === 'evidence') writeFileSync(join(f.root, 'evidence/web.log'), 'corrupted'); return mode !== 'identity'; } });
      if (mode === 'signal') { await sleep(80); process.emit('SIGTERM'); }
      const report = await pending;
      assert.equal(report.status, 'failed', mode);
      assert.equal(JSON.parse(readFileSync(join(f.root, 'evidence/result.json'))).status, 'failed', mode);
    } finally { f.cleanup(); }
  }
});

test('invalid plans and missing executables fail before success', async () => {
  const f = fixture();
  try {
    await assert.rejects(f.run([lane('web', 'process.exit(0)')], { jobs: 3 }), /jobs/);
    await assert.rejects(f.run([lane('web', 'process.exit(0)'), lane('web', 'process.exit(0)')]), /duplicate/);
    const report = await f.run([{ id: 'web', argv: [join(f.root, 'missing-executable')] }]);
    assert.equal(report.status, 'failed');
  } finally { f.cleanup(); }
});

test('fixed lanes preserve source command coverage and stop on an early failed command', () => {
  const f = fixture();
  try {
    mkdirSync(join(f.root, 'web'));
    mkdirSync(join(f.root, 'scripts'));
    cpSync(join(repo, 'scripts/verify-source-lane.sh'), join(f.root, 'scripts/verify-source-lane.sh'));
    writeFileSync(join(f.root, 'scripts/verify-deploy.sh'), 'printf "deploy-check\\n" >>"$CHECK_COMMANDS"\n');
    const envFile = join(f.root, 'env.sh');
    writeFileSync(envFile, 'npm() { printf "npm %s\\n" "$*" >>"$CHECK_COMMANDS"; [ "${FAIL_TYPECHECK:-}" != 1 ] || [ "$*" != "run typecheck" ]; }; go() { printf "go %s\\n" "$*" >>"$CHECK_COMMANDS"; if [[ "${FAIL_TORRENT:-}" == 1 && "$*" == *github.com/anacrolix/torrent* ]]; then return 1; fi; }; export -f npm go\n');
    const log = join(f.root, 'commands');
    const envPath = envFile.replace(/^([A-Za-z]):/, (_, drive) => '/' + drive.toLowerCase()).replaceAll('\\', '/');
    const run = (id, extra = {}) => spawnSync(resolveBash(), ['scripts/verify-source-lane.sh', id], { cwd: f.root, encoding: 'utf8', env: { ...process.env, BASH_ENV: envPath, CHECK_COMMANDS: log, ...extra } });
    for (const id of ['web', 'go', 'deploy']) assert.equal(run(id).status, 0);
    const torrentRegression = 'go test -race github.com/anacrolix/torrent -run ^TestMsgWriter(BroadcastDuringFillWakesWriter|KeepAliveTimerRearmed)$ -count=1 -timeout=1m';
    const bencodeRegression = 'go test -race github.com/anacrolix/torrent/bencode -run ^TestDecodeMaxDepth -count=1 -timeout=1m';
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), ['npm ci', 'npm run typecheck', 'npm test', 'npm run build', 'go test ./...', 'go test -race ./internal/panel ./internal/auth ./internal/dockerx', torrentRegression, bencodeRegression, 'go vet ./...', 'deploy-check']);
    writeFileSync(log, '');
    assert.notEqual(run('web', { FAIL_TYPECHECK: '1' }).status, 0);
    assert.equal(readFileSync(log, 'utf8').trim(), 'npm ci\nnpm run typecheck');
    writeFileSync(log, '');
    assert.notEqual(run('go', { FAIL_TORRENT: '1' }).status, 0);
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), ['go test ./...', 'go test -race ./internal/panel ./internal/auth ./internal/dockerx', torrentRegression]);
    assert.notEqual(run('arbitrary').status, 0);
    const missing = run('preflight');
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /go.mod.*web\/package.json.*web\/package-lock.json/);
    for (const [path, expected] of [['.github/workflows/release.yml', /node scripts\/run-source-checks\.mjs/], ['scripts/verify-change.sh', /node scripts\/run-source-checks\.mjs/]]) assert.match(readFileSync(join(repo, path), 'utf8'), expected);
  } finally { f.cleanup(); }
});

test('the CLI qualifies a real clean Git checkout and records actual identity changes as failure', () => {
  const f = fixture();
  try {
    const checkout = join(f.root, 'checkout');
    mkdirSync(join(checkout, 'web'), { recursive: true }); mkdirSync(join(checkout, 'scripts'));
    cpSync(join(repo, 'scripts/verify-source-lane.sh'), join(checkout, 'scripts/verify-source-lane.sh'));
    writeFileSync(join(checkout, 'scripts/verify-deploy.sh'), 'exit 0\n');
    for (const path of ['go.mod', 'web/package.json', 'web/package-lock.json', 'notes.md']) writeFileSync(join(checkout, path), 'fixture\n');
    const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }).trim();
    git('init', '--initial-branch=main'); git('config', 'user.name', 'KPanel Test'); git('config', 'user.email', 'kpanel@example.invalid'); git('add', '.'); git('commit', '-m', 'test: clean source');
    const candidate = git('rev-parse', 'HEAD');
    mkdirSync(join(checkout, 'release')); writeFileSync(join(checkout, 'release/DRAFT_NOTES.md'), 'generated notes\n');
    const envFile = join(f.root, 'env.sh');
    writeFileSync(envFile, 'npm() { echo "fixture npm $*"; }; go() { echo "fixture go $*"; if [ "${CHANGE_SOURCE:-}" = 1 ] && [ "$*" = "test ./..." ]; then printf changed >notes.md; fi; }; export -f npm go\n');
    const envPath = envFile.replace(/^([A-Za-z]):/, (_, drive) => '/' + drive.toLowerCase()).replaceAll('\\', '/');
    const run = (evidence, extra = {}) => spawnSync(process.execPath, [join(repo, 'scripts/run-source-checks.mjs'), '--repo', checkout, '--evidence-dir', evidence],
      { cwd: checkout, env: { ...process.env, BASH_ENV: envPath, ...extra }, encoding: 'utf8', timeout: 20_000 });
    const evidence = join(f.root, 'cli-pass');
    const passed = run(evidence);
    assert.equal(passed.status, 0, passed.stdout + passed.stderr);
    const receipt = JSON.parse(readFileSync(join(evidence, 'result.json')));
    assert.equal(receipt.candidate, candidate); assert.equal(receipt.identityUnchanged, true);
    assert.equal(run(evidence).status, 1, 'an original receipt cannot be overwritten');
    const failedEvidence = join(f.root, 'cli-changed');
    const changed = run(failedEvidence, { CHANGE_SOURCE: '1' });
    assert.equal(changed.status, 1, changed.stdout + changed.stderr);
    const failed = JSON.parse(readFileSync(join(failedEvidence, 'result.json')));
    assert.equal(failed.status, 'failed'); assert.equal(failed.identityUnchanged, false);
  } finally { f.cleanup(); }
});
