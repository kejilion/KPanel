import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

import {
  auditSkillRevisionCandidate,
  classifyUpdate,
  collectTorBrowser,
  collectGoModules,
  COLLECTORS,
  compareVersions,
  goExecutable,
  githubActionVersionCandidate,
  immutableDigestCandidate,
  isStableVersion,
  latestStableGoVersion,
  maintenanceStatus,
  managedScriptRevisionCandidate,
  npmCandidatesFromOutdated,
  npmInvocation,
  parseConcatenatedJson,
  requestHeaders,
  reviewAssistantCandidate,
  renderMarkdown,
  reportExitCode,
  summarize,
  validatePolicy,
} from '../report-dependency-freshness.mjs';

test('daily source scan can read both trusted observation commits without retaining credentials', () => {
  const workflow = readFileSync('.github/workflows/dependency-freshness.yml', 'utf8');
  const daily = workflow.split(/^  (?=\S)/m).find(job => job.startsWith('security-advisories:'));
  assert.ok(daily);
  const checkouts = daily.split(/^      - /m).filter(step => /^ *uses: actions\/checkout@/m.test(step));
  assert.equal(checkouts.length, 1);
  assert.match(checkouts[0], /^ +fetch-depth: 0\s*$/m);
  assert.match(checkouts[0], /^ +persist-credentials: false\s*$/m);
});

test('blocking module checks finish before network request deadlines start', () => {
  assert.deepEqual(COLLECTORS.slice(0, 2).map(({ id }) => id).sort(), ['go-modules', 'npm-packages']);
});

test('Go freshness includes isolated Tor helper graphs and retains ownership scope', async () => {
  const manifests = ['go.mod', 'go.sum', 'packaging/browser/tor-helpers/conjure/go.mod', 'packaging/browser/tor-helpers/lyrebird/go.mod'];
  const calls = [];
  const policy = { groups: [{ id: 'go-modules', manifests }] };
  const results = await collectGoModules('/project', policy, (cwd, command, args) => {
    calls.push(cwd);
    assert.ok(args.includes('-mod=readonly'));
    return JSON.stringify({ Path: 'golang.org/x/net', Version: 'v0.61.0', Update: { Version: 'v0.62.0' }, Indirect: cwd.includes('conjure') });
  });
  assert.equal(calls.length, 3);
  assert.equal(results.length, 3);
  assert.equal(results[0].component, 'golang.org/x/net');
  assert.equal(results[1].component, 'Tor conjure helper: golang.org/x/net');
  assert.equal(results[1].dependencyScope, 'transitive');
  assert.equal(results[2].dependencyManifest, 'packaging/browser/tor-helpers/lyrebird/go.mod');
});

test('a failed Tor helper graph is reported as a detector failure', async () => {
  const policy = { groups: [{ id: 'go-modules', manifests: ['go.mod', 'packaging/browser/tor-helpers/lyrebird/go.mod'] }] };
  await assert.rejects(collectGoModules('/project', policy, (cwd) => {
    if (cwd.includes('lyrebird')) throw Error('helper module source unavailable');
    return '{}';
  }), /helper module source unavailable/);
});

test('Tor runtime and its base image are both checked against primary sources', async (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'kpanel-tor-detector-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  mkdirSync(join(repo, 'packaging/browser'), { recursive: true });
  const digest = 'sha256:73b999393d07f2bf65a40373778a44dc9a6d54ad7718d29247d8ff9413c4d6a8';
  writeFileSync(join(repo, 'packaging/browser/tor.Dockerfile'), 'FROM ubuntu:24.04@' + digest + ' AS ubuntu-base\r\nLABEL io.kpanel.tor.version="16.0.1"\r\n');
  const same = await collectTorBrowser(repo, async () => ({ version: '16.0.1' }), async (repository, tag) => {
    assert.equal(repository, 'library/ubuntu');
    assert.equal(tag, '24.04');
    return { digest };
  });
  assert.deepEqual(same, []);
  const newer = await collectTorBrowser(repo, async () => ({ version: '16.0.2' }), async () => ({ digest: 'sha256:' + 'a'.repeat(64) }));
  assert.equal(newer.length, 2);
  await assert.rejects(collectTorBrowser(repo, async () => ({ version: '17.0a1' }), async () => ({ digest: 'sha256:' + 'a'.repeat(64) })), /stable/);
  // Registered runtimes must also pass against the actual repository pins.
  const actual = resolve(import.meta.dirname, '../..');
  const policy = JSON.parse(readFileSync(join(actual, 'dependency-policy.json'), 'utf8'));
  for (const group of policy.groups.filter((item) => item.id === 'tor-browser-component')) {
    assert.ok(group.manifests.includes('packaging/browser/tor.Dockerfile'));
    assert.deepEqual(await collectTorBrowser(actual, async () => ({ version: '16.0.1' }), async () => ({ digest })), []);
  }
});

test('Tor source is absent before registration and fails closed when registered inputs are missing', async () => {
  const { collectSources, reportExitCode } = await import('../report-dependency-freshness.mjs');
  let calls = 0;
  const fake = [{ id: 'tor-browser-component', collect: () => { calls++; throw Error('must not read or fetch'); } }];
  const absent = await collectSources({}, { groups: [] }, fake);
  assert.deepEqual(absent, []);
  assert.equal(calls, 0);
  assert.equal(summarize({ policyVersion: 'test' }, absent).sourceCount, 0);
  const missing = await collectSources({ repo: '/nonexistent/kpanel-tor-detector' }, { groups: [{ id: 'tor-browser-component' }] }, COLLECTORS.filter((source) => source.id === 'tor-browser-component'));
  assert.equal(missing[0].status, 'error');
  assert.equal(reportExitCode(summarize({ policyVersion: 'test' }, missing)), 2);
});

test('a root-only policy does not attempt helper module graph discovery', async () => {
  const calls = [];
  assert.deepEqual(await collectGoModules('/project', { groups: [{ id: 'go-modules', manifests: ['go.mod', 'go.sum'] }] }, (cwd) => { calls.push(cwd); return '{}'; }), []);
  assert.equal(calls.length, 1);
});

test('stable version filter excludes prereleases and floating labels', () => {
  assert.equal(isStableVersion('v1.2.3'), true);
  assert.equal(isStableVersion('1.2.3-rc.1'), false);
  assert.equal(isStableVersion('latest'), false);
});

test('npm invocation avoids Windows command-shell wrappers and supports overrides', () => {
  assert.deepEqual(npmInvocation('win32', {}, 'C:\\Node\\node.exe'), {
    command: 'C:\\Node\\node.exe',
    prefixArguments: ['C:\\Node\\node_modules\\npm\\bin\\npm-cli.js'],
  });
  assert.deepEqual(npmInvocation('linux', {}, '/usr/bin/node'), { command: 'npm', prefixArguments: [] });
  assert.deepEqual(npmInvocation('win32', { NPM: 'custom-npm' }, 'node'), { command: 'custom-npm', prefixArguments: [] });
  assert.equal(goExecutable({}), 'go');
  assert.equal(goExecutable({ GO: 'custom-go' }), 'custom-go');
});

test('Go release discovery handles official prefixes and selects the newest stable release', () => {
  const latest = latestStableGoVersion([
    { version: 'go1.26.8', stable: true },
    { version: 'go1.28rc1', stable: false },
    { version: 'go1.27.1', stable: true },
    { version: 'go1.99.0', stable: false },
  ]);
  assert.equal(latest, '1.27.1');
  assert.equal(compareVersions('1.26.7', latest), -1);
  assert.equal(compareVersions('1.27.1', latest), 0);
  assert.equal(classifyUpdate('1.26.7', latest, 'toolchain'), 'minor');
  assert.equal(latestStableGoVersion([{ version: 'go1.26.8', stable: true }]), '1.26.8');
  assert.equal(classifyUpdate('1.26.7', '1.26.8', 'toolchain'), 'compatible-patch');
});

test('Go release discovery fails closed instead of reporting no update for invalid metadata', () => {
  for (const releases of [[], [null], [{ version: 'go1.28rc1', stable: true }],
    [{ version: '1.27.1', stable: true }], [{ version: 'go1.27.1' }]]) {
    assert.throws(() => latestStableGoVersion(releases), /no recognizable stable Go release/);
  }
});

test('GitHub token is never sent to non-GitHub upstreams', () => {
  const environment = { GITHUB_TOKEN: 'secret' };
  assert.equal(requestHeaders('https://api.github.com/repos/actions/checkout', environment).Authorization, 'Bearer secret');
  assert.equal(requestHeaders('https://hub.docker.com/v2/repositories/library/node', environment).Authorization, undefined);
  assert.equal(requestHeaders('https://nodejs.org/dist/index.json', environment).Authorization, undefined);
});

test('version comparison and classification separate patch, minor, and major/toolchain changes', () => {
  assert.equal(compareVersions('1.2.3', '1.2.4'), -1);
  assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(classifyUpdate('1.2.3', '1.2.4'), 'compatible-patch');
  assert.equal(classifyUpdate('1.2.3', '1.3.0'), 'minor');
  assert.equal(classifyUpdate('1.2.3', '2.0.0'), 'major-toolchain-base');
  assert.equal(classifyUpdate('1.2.3', '1.2.4', 'toolchain'), 'compatible-patch');
});

test('npm candidates separate actionable direct updates from transitive ownership signals', () => {
  const candidates = npmCandidatesFromOutdated({
    direct: { current: '1.0.0', wanted: '1.0.1', latest: '2.0.0' },
    transitive: { current: '3.0.0', wanted: '3.0.1', latest: '4.0.0' },
  }, new Set(['direct']));
  assert.deepEqual(candidates.map((item) => [item.component, item.candidate, item.dependencyScope, item.adoptionLane]), [
    ['direct', '1.0.1', 'direct', 'declared-range'],
    ['direct', '2.0.0', 'direct', 'outside-declared-range'],
    ['transitive', '3.0.1', 'transitive', 'parent-compatible-range'],
    ['transitive', '4.0.0', 'transitive', 'outside-parent-range'],
  ]);
});

test('npm candidates use the root dependent instead of promoting peer records to direct actions', () => {
  const candidates = npmCandidatesFromOutdated({
    typescript: [
      { current: '5.9.3', wanted: '7.0.2', latest: '7.0.2', dependent: 'vue-tsc' },
      { current: '5.9.3', wanted: '5.9.3', latest: '7.0.2', dependent: 'web' },
    ],
  }, new Set(['typescript']), 'web');
  assert.deepEqual(candidates.map((item) => [item.dependencyScope, item.adoptionLane, item.candidate]), [
    ['transitive', 'parent-compatible-range', '7.0.2'],
    ['direct', 'outside-declared-range', '7.0.2'],
  ]);
});

test('immutable digest drift is visible even when the image tag is unchanged', () => {
  assert.equal(immutableDigestCandidate('image', 'sha256:' + 'a'.repeat(64), 'sha256:' + 'a'.repeat(64), 'registry'), null);
  const drift = immutableDigestCandidate('image', 'sha256:' + 'a'.repeat(64), 'sha256:' + 'b'.repeat(64), 'registry');
  assert.equal(drift.updateClass, 'major-toolchain-base');
  assert.match(drift.current, /^sha256:a/);
  assert.match(drift.candidate, /^sha256:b/);
});

test('GitHub action upgrades report the candidate tag SHA instead of the current pin', () => {
  const update = githubActionVersionCandidate(
    'actions/checkout',
    { version: 'v6.0.2', sha: 'a'.repeat(40) },
    'v7.0.1',
    'b'.repeat(40),
  );
  assert.equal(update.pinnedSha, 'b'.repeat(40));
});

test('managed script revisions ignore unrelated repository commits but expose content drift', () => {
  assert.equal(managedScriptRevisionCandidate('a'.repeat(40), 'b'.repeat(40), 'same', 'same'), null);
  const update = managedScriptRevisionCandidate('a'.repeat(40), 'b'.repeat(40), 'before', 'after');
  assert.equal(update.component, 'managed kejilion.sh');
  assert.notEqual(update.currentSha256, update.candidateSha256);
  assert.match(update.source, /managed file content/);
});

test('audit skill revisions remain optional with no product audit or adoption deadline', () => {
  const pinned = 'a'.repeat(40);
  assert.equal(auditSkillRevisionCandidate('cloudflare/security-audit-skill', pinned, pinned, 'main'), null);
  const update = auditSkillRevisionCandidate('cloudflare/security-audit-skill', pinned, 'b'.repeat(40), 'main');
  assert.equal(update.componentKind, 'audit-skill-revision');
  assert.equal(update.verificationFloor, 'pinned-tool-compatibility-check');
  assert.equal(update.candidateCommit, 'b'.repeat(40));
  assert.equal(update.current, 'a'.repeat(12));
  assert.throws(() => auditSkillRevisionCandidate('skill', pinned, 'not-a-sha', 'main'), /not a commit SHA/);
  const report = summarize({ policyVersion: 'test' }, [{ id: 'security-audit-skill', status: 'ok', candidates: [update], error: null }], new Date('2026-09-18T00:00:00Z'));
  assert.equal(report.actionableCandidateCount, 0);
  assert.equal(report.transitiveSignalCount, 0);
  assert.equal(report.optionalToolCandidates[0].lifecycle, null);
  assert.equal(report.optionalToolCandidates[0].minimumVerification, 'pinned-tool-compatibility-check');
});

test('policy validation requires github-commits components to pin a full commit SHA', () => {
  const cases = [
    ['short sha', (component) => { component.pinnedCommit = 'c1c8a8c'; }, /pinnedCommit must be a 40-hex/],
    ['uppercase sha', (component) => { component.pinnedCommit = component.pinnedCommit.toUpperCase(); }, /pinnedCommit must be a 40-hex/],
    ['branch name', (component) => { component.pinnedCommit = 'main'; }, /pinnedCommit must be a 40-hex/],
    ['missing sha', (component) => { delete component.pinnedCommit; }, /pinnedCommit must be a 40-hex/],
    ['bad repository', (component) => { component.repository = 'security-audit-skill'; }, /repository must be owner\/name/],
  ];
  for (const [name, mutate, expected] of cases) {
    const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
    mutate(policy.groups.find((group) => group.id === 'security-audit-skill').components['cloudflare/security-audit-skill']);
    assert.ok(validatePolicy(policy, process.cwd()).some((failure) => expected.test(failure)), name);
  }
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  policy.groups = policy.groups.filter((group) => group.id !== 'security-audit-skill');
  assert.ok(validatePolicy(policy, process.cwd()).includes('missing required dependency group: security-audit-skill'));
});

test('concatenated Go JSON parser keeps nested values and escaped braces intact', () => {
  const values = parseConcatenatedJson('{"Path":"a","Update":{"Version":"v1.2.3"}}\n{"Path":"b","Note":"}"}');
  assert.equal(values.length, 2);
  assert.equal(values[0].Update.Version, 'v1.2.3');
  assert.equal(values[1].Note, '}');
});

test('policy validation requires complete coverage and prohibits automatic main changes', () => {
  const policy = {
    schemaVersion: 1,
    requiredGroups: [],
    groups: [],
    exceptionRequiredFields: ['reason', 'owner', 'reviewDate', 'exitCondition', 'rollbackPoint'],
    exceptions: [],
    automationBoundary: { automaticMainCommit: true, automaticRelease: false, automaticProductionDeployment: false },
  };
  const failures = validatePolicy(policy, process.cwd());
  assert.ok(failures.some((failure) => failure.includes('go-modules')));
  assert.ok(failures.some((failure) => failure.includes('automatic main')));
});

test('policy validation keeps automation, cadence, and workflow triggers enforceable', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  assert.deepEqual(validatePolicy(policy, process.cwd()), []);
  policy.automationBoundary.automaticSecurityAdvisoryCheck = false;
  policy.cadence.eolReviewMaximumDays = 93;
  const failures = validatePolicy(policy, process.cwd());
  assert.ok(failures.some((failure) => failure.includes('security advisory')));
  assert.ok(failures.some((failure) => failure.includes('governed maximum') && failure.includes('eolReviewMaximumDays')));
});

test('offline validation accepts due records while online reports keep their failure signal', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  for (const exception of policy.exceptions) exception.reviewDate = '2000-01-01';
  assert.deepEqual(validatePolicy(policy, process.cwd()), []);
  const maintenance = maintenanceStatus(policy);
  assert.equal(maintenance.exceptionActionRequiredCount, policy.exceptions.length);
  assert.ok(maintenance.exceptions.every((exception) => exception.status === 'due'));
  assert.equal(reportExitCode({ failedSources: 0, maintenance }), 3);
  assert.equal(reportExitCode({ failedSources: 1, maintenance }), 2);
  assert.equal(reportExitCode({ failedSources: 1, maintenance }, true), 3);
  policy.exceptions[0].reviewDate = new Date(Date.now() + 32 * 86_400_000).toISOString().slice(0, 10);
  assert.ok(validatePolicy(policy, process.cwd()).some((failure) => failure.includes('review-window-exceeds-policy')));
});

test('policy validation fixes the cross-repository linkage vocabulary and release boundaries', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  policy.crossRepositoryReleaseLinkage.states = ['not-required', 'coupled'];
  policy.crossRepositoryReleaseLinkage.decisionRules['not-required'].scriptRelease = 'deferred';
  policy.crossRepositoryReleaseLinkage.decisionRules.coupled.ifScriptNotReady = 'continue';
  policy.crossRepositoryReleaseLinkage.decisionRules['script-only'].kpanelVersionChange = true;
  const failures = validatePolicy(policy, process.cwd());
  assert.ok(failures.some((failure) => failure.includes('not-required, coupled, and script-only')));
  assert.ok(failures.some((failure) => failure.includes('script release is not in scope')));
  assert.ok(failures.some((failure) => failure.includes('compatible script release')));
  assert.ok(failures.some((failure) => failure.includes('script-only linkage')));
});

test('policy validation requires bounded adoption decisions without forcing unsafe adoption', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  policy.adoptionLifecycle.classes['major-toolchain-base'].decisionMaximumDays = 91;
  policy.adoptionLifecycle.deferralRequiresException = false;
  const failures = validatePolicy(policy, process.cwd());
  assert.ok(failures.some((failure) => failure.includes('time-bounded exception')));
  assert.ok(failures.some((failure) => failure.includes('governed maximum') && failure.includes('major-toolchain-base.decisionMaximumDays')));
});

test('cross-repository linkage cannot silently default or extend its states', () => {
  const cases = [
    ['missing linkage', (policy) => { delete policy.crossRepositoryReleaseLinkage; }, /schemaVersion/],
    ['missing decision', (policy) => { delete policy.crossRepositoryReleaseLinkage.requiresExplicitDecision; }, /explicit decision/],
    ['false decision', (policy) => { policy.crossRepositoryReleaseLinkage.requiresExplicitDecision = false; }, /explicit decision/],
    ['default not-required', (policy) => { policy.crossRepositoryReleaseLinkage.defaultState = 'not-required'; }, /must not define defaultState/],
    ['null default', (policy) => { policy.crossRepositoryReleaseLinkage.defaultState = null; }, /must not define defaultState/],
    ['extra state', (policy) => { policy.crossRepositoryReleaseLinkage.states.push('deferred'); }, /must expose not-required/],
    ['duplicate state', (policy) => { policy.crossRepositoryReleaseLinkage.states.push('coupled'); }, /must expose not-required/],
  ];
  for (const [name, mutate, expected] of cases) {
    const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
    mutate(policy);
    assert.ok(validatePolicy(policy, process.cwd()).some((failure) => expected.test(failure)), name);
  }
});

test('each linkage state requires its own evidence and complete handoff fields', () => {
  const baseline = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  for (const [state, rule] of Object.entries(baseline.crossRepositoryReleaseLinkage.decisionRules)) {
    for (const evidence of rule.requiredEvidence) {
      const policy = structuredClone(baseline);
      policy.crossRepositoryReleaseLinkage.decisionRules[state].requiredEvidence = rule.requiredEvidence.filter((item) => item !== evidence);
      assert.ok(validatePolicy(policy, process.cwd()).includes('cross-repository linkage evidence is incomplete: ' + state), state + ': ' + evidence);
    }
  }
  for (const [field, prefix] of [
    ['requiredDeliveryFields', 'cross-repository linkage delivery field is missing: '],
    ['releaseBlockers', 'cross-repository linkage release blocker is missing: '],
  ]) {
    for (const item of baseline.crossRepositoryReleaseLinkage[field]) {
      const policy = structuredClone(baseline);
      policy.crossRepositoryReleaseLinkage[field] = policy.crossRepositoryReleaseLinkage[field].filter((value) => value !== item);
      assert.ok(validatePolicy(policy, process.cwd()).includes(prefix + item), field + ': ' + item);
    }
  }
});

test('Go toolchain policy covers immutable Codex workflow images', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  const goToolchain = policy.groups.find((group) => group.id === 'go-toolchain');
  goToolchain.manifests = goToolchain.manifests.filter((manifest) => manifest !== '.codex-workflows');
  const failures = validatePolicy(policy, process.cwd());
  assert.ok(failures.some((failure) => failure.includes('go-toolchain must cover .codex-workflows')));
});

test('maintenance status exposes due exceptions and EOL review deadlines', () => {
  const policy = {
    cadence: { eolReviewMaximumDays: 92, exceptionReviewMaximumDays: 31 },
    reviewState: { lastEolReview: '2026-01-01', eolReviewEvidence: 'evidence.md' },
    exceptions: [
      { component: 'due', reviewDate: '2026-04-01' },
      { component: 'active', reviewDate: '2026-05-01' },
      { component: 'overlong', reviewDate: '2026-07-01' },
    ],
  };
  const status = maintenanceStatus(policy, new Date('2026-04-15T00:00:00Z'));
  assert.equal(status.exceptionActionRequiredCount, 2);
  assert.equal(status.exceptions[0].status, 'due');
  assert.equal(status.exceptions[1].status, 'active');
  assert.equal(status.exceptions[2].status, 'review-window-exceeds-policy');
  assert.equal(status.eolReviewStatus, 'due');
});

test('summary does not turn missing sources into an all-current conclusion', () => {
  const report = summarize({ policyVersion: 'test' }, [
    { id: 'go-modules', status: 'ok', candidates: [{ component: 'example', current: '1.0.0', candidate: '1.0.1', updateClass: 'compatible-patch', source: 'test' }], error: null },
    { id: 'npm-packages', status: 'error', candidates: [], error: 'offline' },
  ], new Date('2026-08-12T00:00:00Z'));
  assert.equal(report.failedSources, 1);
  assert.equal(report.candidateCount, 1);
  assert.equal(report.classCounts['compatible-patch'], 1);
  assert.equal(report.actionableCandidateCount, 1);
  assert.equal(report.transitiveSignalCount, 0);
  const markdown = renderMarkdown(report);
  assert.match(markdown, /只发现候选/);
  assert.match(markdown, /数据缺口/);
});

test('summary renders lifecycle deadlines and keeps transitive latest signals visible but non-actionable', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  const report = summarize(policy, [{
    id: 'npm-packages',
    status: 'ok',
    candidates: [
      { component: 'vue', current: '3.5.40', candidate: '3.5.41', updateClass: 'compatible-patch', dependencyScope: 'direct', source: 'test' },
      { component: 'nested', current: '1.0.0', candidate: '2.0.0', updateClass: 'major-toolchain-base', dependencyScope: 'transitive', source: 'test' },
      { component: 'Node.js LTS', current: '24.18.0', candidate: '24.19.0', updateClass: 'minor', dependencyScope: 'foundation', verificationFloor: 'L2-or-L3', source: 'test' },
    ],
    error: null,
  }], new Date('2026-08-24T00:00:00Z'));
  assert.equal(report.actionableCandidateCount, 2);
  assert.equal(report.transitiveSignalCount, 1);
  assert.equal(report.actionableCandidates.find((item) => item.component === 'Node.js LTS').minimumVerification, 'L2-or-L3');
  const markdown = renderMarkdown(report);
  assert.match(markdown, /直接依赖与基座行动项/);
  assert.match(markdown, /传递依赖归属信号/);
  assert.match(markdown, /compatible-patch \| 7 天 \| 14 天 \| 30 天/);
});

test('markdown report keeps multiline and pipe errors inside one bounded table cell', () => {
  const markdown = renderMarkdown(summarize({ policyVersion: 'test' }, [
    { id: 'source', status: 'error', candidates: [], error: 'line one\nline | two ' + 'x'.repeat(400) },
  ], new Date('2026-08-12T00:00:00Z')));
  assert.doesNotMatch(markdown, /line one\nline/);
  assert.match(markdown, /line \\| two/);
  assert.ok(markdown.split('\n').find((line) => line.includes('line one')).length < 400);
});

test('open-code-review pin is validated and newer releases stay candidate signals', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  const tool = policy.groups.find((group) => group.id === 'code-review-assistant').components['@alibaba-group/open-code-review'];
  tool.pinnedVersion = 'latest';
  assert.ok(validatePolicy(policy, process.cwd()).some((failure) => failure.includes('code-review-assistant')));
  policy.groups.find((group) => group.id === 'code-review-assistant').components = {};
  assert.ok(validatePolicy(policy, process.cwd()).some((failure) => failure.includes('code-review-assistant')));
  assert.equal(reviewAssistantCandidate('1.12.5', 'v1.12.5'), null);
  const update = reviewAssistantCandidate('1.12.5', 'v1.13.0');
  assert.equal(update.updateClass, 'minor');
  assert.equal(update.verificationFloor, 'canary-replay');
});

test('every declared dependency group has an implemented collector', () => {
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  assert.deepEqual(validatePolicy(policy, process.cwd()), []);
  policy.groups.push({ id: 'declared-only', detector: 'github-commits', manifests: ['dependency-policy.json'] });
  assert.ok(validatePolicy(policy, process.cwd()).some((failure) => failure.includes('declared-only declares detector')));
  const covered = new Set(COLLECTORS.flatMap((source) => source.groups));
  assert.equal(new Set(COLLECTORS.map((source) => source.id)).size, COLLECTORS.length);
  for (const group of JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8')).groups) {
    assert.ok(covered.has(group.id), group.id);
  }
});

test('CF upstream discovery is opt-in and its failure cannot gate product maintenance', async () => {
  const { collectSources, parseArguments, reportExitCode } = await import('../report-dependency-freshness.mjs');
  let calls = 0;
  const collectors = [{ id: 'security-audit-skill', collect() { calls++; throw new Error('offline'); } }];
  const ordinary = await collectSources({}, {}, collectors);
  assert.equal(calls, 0);
  assert.equal(ordinary[0].status, 'not-requested');
  const ordinaryReport = summarize({ policyVersion: 'test' }, [{ id: 'go-modules', status: 'ok', candidates: [], error: null }, ...ordinary]);
  assert.equal(ordinaryReport.requiredSourceCount, 1);
  assert.equal(ordinaryReport.successfulRequiredSources, 1);
  assert.match(renderMarkdown(ordinaryReport), /必需检测源完整性：1\/1/);
  const optional = await collectSources({ includeOptionalAuditTool: true }, {}, collectors);
  assert.equal(calls, 1);
  assert.equal(optional[0].status, 'error');
  const policy = JSON.parse(readFileSync(resolve(process.cwd(), 'dependency-policy.json'), 'utf8'));
  const report = summarize(policy, optional);
  assert.equal(report.failedSources, 1);
  assert.equal(report.blockingFailedSources, 0);
  // Isolate source failure from unrelated real-world EOL/maintenance deadlines.
  report.maintenance = { exceptionActionRequiredCount: 0, eolReviewStatus: 'current' };
  assert.equal(reportExitCode(report), 0);
  assert.equal(reportExitCode({ ...report, blockingFailedSources: 1 }), 2);
  assert.equal(parseArguments(['--include-optional-audit-tool']).includeOptionalAuditTool, true);
});
