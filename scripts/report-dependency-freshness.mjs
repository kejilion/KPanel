#!/usr/bin/env node

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve, win32 as win32Path } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_POLICY = 'dependency-policy.json';
const REQUIRED_GROUPS = [
  'go-modules',
  'npm-packages',
  'go-toolchain',
  'node-toolchain',
  'docker-base-images',
  'dockerfile-frontend',
  'github-actions',
  'security-tools',
  'managed-kejilion-script',
  'security-audit-skill',
];
const REQUIRED_ADOPTION_CLASSES = [
  'emergency-security',
  'compatible-patch',
  'minor',
  'major-toolchain-base',
];
const ADOPTION_DEADLINE_MAXIMUMS = {
  'emergency-security': [1, 3, 3],
  'compatible-patch': [7, 14, 30],
  minor: [14, 30, 60],
  'major-toolchain-base': [30, 90, 90],
};
const REQUIRED_FRESHNESS_TRIGGERS = [
  'dependency-policy.json',
  'go.mod',
  'go.sum',
  'web/package.json',
  'web/package-lock.json',
  'Dockerfile',
  'Makefile',
  'scripts/report-dependency-freshness.mjs',
  'scripts/security-scan.sh',
  'THIRD_PARTY_NOTICES.md',
  '.codex-workflows/**',
  '.github/workflows/**',
];
const CROSS_REPOSITORY_LINKAGE_STATES = ['not-required', 'coupled', 'script-only'];
const CROSS_REPOSITORY_LINKAGE_EVIDENCE = {
  'not-required': ['candidate-diff-review', 'baseline-script-commit-and-digest', 'compatibility-check'],
  coupled: [
    'paired-change-set-id',
    'script-commit-and-digest',
    'root-cn-sync-check',
    'script-smoke',
    'kpanel-contract-tests',
    'cross-repo-compatibility',
    'paired-rollback',
  ],
  'script-only': ['script-commit-and-digest', 'root-cn-sync-check', 'script-smoke', 'supported-kpanel-compatibility', 'script-rollback'],
};
const CROSS_REPOSITORY_LINKAGE_BLOCKERS = [
  'coupled-without-script-compatible-revision',
  'coupled-without-paired-evidence',
  'not-required-without-baseline-script-proof',
  'script-only-with-kpanel-changes',
  'state-missing-or-contradictory',
];

export function parseArguments(argv) {
  const options = {
    repo: process.cwd(),
    policy: DEFAULT_POLICY,
    format: 'markdown',
    output: null,
    validateOnly: false,
    allowPartial: false,
    includeOptionalAuditTool: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (['--repo', '--policy', '--format', '--output'].includes(argument)) {
      const value = argv[index + 1];
      if (value === undefined) throw new Error('Missing value for ' + argument);
      index += 1;
      if (argument === '--repo') options.repo = value;
      if (argument === '--policy') options.policy = value;
      if (argument === '--format') options.format = value;
      if (argument === '--output') options.output = value;
      continue;
    }
    if (argument === '--validate-only') options.validateOnly = true;
    else if (argument === '--include-optional-audit-tool') options.includeOptionalAuditTool = true;
    else if (argument === '--allow-partial') options.allowPartial = true;
    else if (argument === '--help' || argument === '-h') options.help = true;
    else throw new Error('Unknown argument: ' + argument);
  }
  if (!['markdown', 'json'].includes(options.format)) throw new Error('--format must be markdown or json');
  options.repo = resolve(options.repo);
  options.policy = resolve(options.repo, options.policy);
  if (options.output) options.output = resolve(options.repo, options.output);
  return options;
}

export function normalizeVersion(value) {
  return String(value ?? '').trim().replace(/^v/, '');
}

export function npmInvocation(platform = process.platform, environment = process.env, nodeExecutable = process.execPath) {
  if (environment.NPM) return { command: environment.NPM, prefixArguments: [] };
  if (platform === 'win32') {
    return {
      command: nodeExecutable,
      prefixArguments: [environment.NPM_CLI_JS || win32Path.resolve(win32Path.dirname(nodeExecutable), 'node_modules/npm/bin/npm-cli.js')],
    };
  }
  return { command: 'npm', prefixArguments: [] };
}

export function goExecutable(environment = process.env) {
  return environment.GO || 'go';
}

export function isStableVersion(value) {
  const normalized = normalizeVersion(value);
  return /^\d+\.\d+\.\d+(?:\.\d+)?$/.test(normalized);
}

export function compareVersions(left, right) {
  const a = normalizeVersion(left).split('.').map(Number);
  const b = normalizeVersion(right).split('.').map(Number);
  if (!a.every(Number.isInteger) || !b.every(Number.isInteger)) return null;
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const delta = (a[index] ?? 0) - (b[index] ?? 0);
    if (delta !== 0) return Math.sign(delta);
  }
  return 0;
}

export function classifyUpdate(current, candidate, componentKind = 'package') {
  if (!isStableVersion(candidate)) return 'prerelease';
  const currentParts = normalizeVersion(current).split('.').map(Number);
  const candidateParts = normalizeVersion(candidate).split('.').map(Number);
  if (!currentParts.every(Number.isInteger) || !candidateParts.every(Number.isInteger)) return 'major-toolchain-base';
  if (candidateParts[0] !== currentParts[0]) return 'major-toolchain-base';
  if (candidateParts[1] !== currentParts[1]) return 'minor';
  return 'compatible-patch';
}

export function validatePolicy(policy, repo) {
  const failures = [];
  const actionPins = new Map();
  if (policy.schemaVersion !== 1) failures.push('schemaVersion must be 1');
  const ids = new Set((policy.groups ?? []).map((group) => group.id));
  for (const id of REQUIRED_GROUPS) {
    if (!ids.has(id)) failures.push('missing required dependency group: ' + id);
  }
  for (const id of policy.requiredGroups ?? []) {
    if (!ids.has(id)) failures.push('requiredGroups references unknown group: ' + id);
  }
  for (const group of policy.groups ?? []) {
    if (!group.id || !group.detector || !Array.isArray(group.manifests) || group.manifests.length === 0) {
      failures.push('dependency group is incomplete: ' + (group.id ?? '<unknown>'));
      continue;
    }
    for (const manifest of group.manifests) {
      if (!existsSync(resolve(repo, manifest))) failures.push(group.id + ' manifest is missing: ' + manifest);
    }
    if (!COLLECTORS.some((source) => source.groups.includes(group.id))) {
      failures.push(group.id + ' declares detector ' + group.detector + ' but no collector implements it');
    }
  }
  for (const group of (policy.groups ?? []).filter((item) => item.detector === 'github-commits')) {
    const components = Object.entries(group.components ?? {});
    if (components.length === 0) failures.push(group.id + ' must declare at least one pinned component');
    for (const [name, component] of components) {
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(component.repository ?? ''))) {
        failures.push(group.id + ' component repository must be owner/name: ' + name);
      }
      if (!/^[0-9a-f]{40}$/.test(String(component.pinnedCommit ?? ''))) {
        failures.push(group.id + ' component pinnedCommit must be a 40-hex commit SHA: ' + name);
      }
    }
  }
  const goToolchain = policy.groups?.find((group) => group.id === 'go-toolchain');
  if (!goToolchain?.manifests?.includes('.codex-workflows')) {
    failures.push('go-toolchain must cover .codex-workflows');
  }
  const goVersion = readFileSync(resolve(repo, 'go.mod'), 'utf8').match(/^go\s+(\d+\.\d+\.\d+)$/m)?.[1];
  if (!goVersion) {
    failures.push('go.mod must declare a three-part Go toolchain version');
  } else {
    const workflowDirectory = resolve(repo, '.codex-workflows');
    for (const filename of readdirSync(workflowDirectory).filter((name) => name.endsWith('.workflow.yaml'))) {
      const text = readFileSync(resolve(workflowDirectory, filename), 'utf8');
      for (const match of text.matchAll(/golang:(\d+\.\d+\.\d+)-(?:alpine|bookworm)(?:@(sha256:[0-9a-f]{64}))?/g)) {
        if (match[1] !== goVersion) {
          failures.push('.codex-workflows/' + filename + ': Go image must match go.mod ' + goVersion);
        }
        if (!match[2]) {
          failures.push('.codex-workflows/' + filename + ': Go image must use an immutable digest');
        }
      }
    }
  }
  const automation = policy.automationBoundary ?? {};
  if (automation.automaticDetection !== true || automation.automaticReport !== true || automation.automaticSecurityAdvisoryCheck !== true) {
    failures.push('automation boundary must require detection, reporting, and security advisory checks');
  }
  if (automation.automaticMainCommit !== false || automation.automaticRelease !== false || automation.automaticProductionDeployment !== false) {
    failures.push('automation boundary must prohibit automatic main, release, and production changes');
  }
  const requiredExceptionFields = new Set(policy.exceptionRequiredFields ?? []);
  for (const field of ['reason', 'owner', 'reviewDate', 'exitCondition', 'rollbackPoint']) {
    if (!requiredExceptionFields.has(field)) failures.push('exception policy is missing field: ' + field);
  }
  if (!Array.isArray(policy.exceptions)) failures.push('exceptions must be an array');
  for (const [index, exception] of (policy.exceptions ?? []).entries()) {
    for (const field of requiredExceptionFields) {
      if (exception[field] === undefined || exception[field] === null || exception[field] === '') {
        failures.push('exception ' + index + ' is missing field: ' + field);
      }
    }
    if (exception.reviewDate && Number.isNaN(new Date(exception.reviewDate).getTime())) {
      failures.push('exception ' + index + ' reviewDate is invalid');
    }
  }
  const cadence = policy.cadence ?? {};
  const cadenceLimits = {
    scheduledDetectionMaximumDays: 7,
    securityAdvisoryMaximumHours: 24,
    exceptionReviewMaximumDays: 31,
    eolReviewMaximumDays: 92,
  };
  for (const [field, maximum] of Object.entries(cadenceLimits)) {
    if (!Number.isInteger(cadence[field]) || cadence[field] <= 0) failures.push('cadence field must be a positive integer: ' + field);
    else if (cadence[field] > maximum) failures.push('cadence field exceeds the governed maximum: ' + field);
  }
  for (const field of ['scheduledDetectionCron', 'securityAdvisoryCron']) {
    if (!String(cadence[field] ?? '').trim()) failures.push('cadence field is missing: ' + field);
  }
  for (const exception of policy.exceptions ?? []) {
    const status = maintenanceStatus(policy).exceptions.find((item) =>
      item.component === exception.component && item.currentVersion === exception.currentVersion)?.status;
    // Offline validation checks record structure (quality standard 4.7.3).
    // Due records remain visible and fail the online report's exit status.
    if (status === 'review-window-exceeds-policy') failures.push('dependency exception review is not active: ' + exception.component + ' (' + status + ')');
  }
  const reviewState = policy.reviewState ?? {};
  if (Number.isNaN(new Date(reviewState.lastEolReview).getTime())) failures.push('reviewState.lastEolReview is invalid');
  if (!reviewState.eolReviewEvidence || !existsSync(resolve(repo, reviewState.eolReviewEvidence))) {
    failures.push('reviewState.eolReviewEvidence must reference an existing file');
  }
  const qualification = policy.detectorQualification ?? {};
  if (qualification.candidateLevel !== 'version-channel-stable' || !Array.isArray(qualification.adoptionEvidenceStillRequired) || qualification.adoptionEvidenceStillRequired.length === 0) {
    failures.push('detector qualification must distinguish discovery from adoption evidence');
  }
  const lifecycle = policy.adoptionLifecycle ?? {};
  if (!Array.isArray(lifecycle.actionableScopes) || !['direct', 'foundation'].every((scope) => lifecycle.actionableScopes.includes(scope))) {
    failures.push('adoption lifecycle must make direct and foundation candidates actionable');
  }
  if (lifecycle.transitiveOwnership !== 'owning-direct-dependency-or-reachable-security-path') {
    failures.push('adoption lifecycle must assign transitive candidates to a direct dependency or reachable security path');
  }
  if (lifecycle.deferralRequiresException !== true || !String(lifecycle.resolutionDefinition ?? '').includes('time-bounded exception')) {
    failures.push('adoption lifecycle must require a time-bounded exception for deferral');
  }
  for (const name of REQUIRED_ADOPTION_CLASSES) {
    const rule = lifecycle.classes?.[name];
    if (!rule) {
      failures.push('adoption lifecycle class is missing: ' + name);
      continue;
    }
    const fields = ['evaluationStartMaximumDays', 'decisionMaximumDays', 'resolutionMaximumDays'];
    const values = fields.map((field) => rule[field]);
    for (const [index, value] of values.entries()) {
      if (!Number.isInteger(value) || value <= 0) failures.push('adoption lifecycle field must be a positive integer: ' + name + '.' + fields[index]);
    }
    if (values.every((value) => Number.isInteger(value) && value > 0)) {
      if (values[0] > values[1] || values[1] > values[2]) failures.push('adoption lifecycle deadlines must be monotonic: ' + name);
      const maximums = ADOPTION_DEADLINE_MAXIMUMS[name];
      for (const [index, value] of values.entries()) {
        if (value > maximums[index]) failures.push('adoption lifecycle deadline exceeds governed maximum: ' + name + '.' + fields[index]);
      }
    }
    if (!String(rule.minimumVerification ?? '').trim()) failures.push('adoption lifecycle verification is missing: ' + name);
  }
  const linkage = policy.crossRepositoryReleaseLinkage ?? {};
  if (linkage.schemaVersion !== 1) failures.push('cross-repository linkage schemaVersion must be 1');
  if (!Array.isArray(linkage.states) || linkage.states.length !== CROSS_REPOSITORY_LINKAGE_STATES.length ||
      new Set(linkage.states).size !== CROSS_REPOSITORY_LINKAGE_STATES.length ||
      !CROSS_REPOSITORY_LINKAGE_STATES.every((state) => linkage.states.includes(state))) {
    failures.push('cross-repository linkage must expose not-required, coupled, and script-only states');
  }
  if (linkage.requiresExplicitDecision !== true || Object.hasOwn(linkage, 'defaultState')) {
    failures.push('cross-repository linkage requires an explicit decision and must not define defaultState');
  }
  const kpanelRepository = linkage.repositories?.kpanel ?? {};
  const scriptRepository = linkage.repositories?.script ?? {};
  if (kpanelRepository.name !== 'kejilion/KPanel' || kpanelRepository.versionSource !== 'VERSION') {
    failures.push('cross-repository linkage must identify KPanel VERSION as its version source');
  }
  if (scriptRepository.name !== 'kejilion/sh' || scriptRepository.branch !== 'main' || scriptRepository.revisionSource !== 'commit-and-content-digest') {
    failures.push('cross-repository linkage must identify kejilion/sh main commit and content digest');
  }
  for (const state of CROSS_REPOSITORY_LINKAGE_STATES) {
    const rule = linkage.decisionRules?.[state];
    if (!rule) {
      failures.push('cross-repository linkage decision rule is missing: ' + state);
      continue;
    }
    if (!String(rule.when ?? '').trim()) failures.push('cross-repository linkage decision rule is missing when: ' + state);
    if (!Array.isArray(rule.requiredEvidence) || !CROSS_REPOSITORY_LINKAGE_EVIDENCE[state].every((item) => rule.requiredEvidence.includes(item))) {
      failures.push('cross-repository linkage evidence is incomplete: ' + state);
    }
  }
  const notRequiredRule = linkage.decisionRules?.['not-required'] ?? {};
  if (notRequiredRule.scriptRelease !== 'not-in-scope' || notRequiredRule.kpanelReleaseAllowed !== true) {
    failures.push('not-required linkage must mean script release is not in scope and KPanel release remains allowed');
  }
  const coupledRule = linkage.decisionRules?.coupled ?? {};
  if (coupledRule.scriptRelease !== 'required' || coupledRule.kpanelReleaseAllowed !== 'only-after-script-compatible-release' || coupledRule.ifScriptNotReady !== 'block-kpanel-candidate-or-remove-dependent-scope') {
    failures.push('coupled linkage must require a compatible script release before KPanel release');
  }
  const scriptOnlyRule = linkage.decisionRules?.['script-only'] ?? {};
  if (scriptOnlyRule.scriptRelease !== 'required' || scriptOnlyRule.kpanelReleaseAllowed !== false || scriptOnlyRule.kpanelVersionChange !== false) {
    failures.push('script-only linkage must prohibit KPanel version, tag, release, and image changes');
  }
  const deliveryFields = new Set(linkage.requiredDeliveryFields ?? []);
  for (const field of ['scriptLinkageState', 'changeSetId', 'baselineScriptRevision', 'baselineScriptSha256', 'candidateScriptRevision', 'candidateScriptSha256', 'compatibilityEvidence', 'releaseDecision']) {
    if (!deliveryFields.has(field)) failures.push('cross-repository linkage delivery field is missing: ' + field);
  }
  const blockers = new Set(linkage.releaseBlockers ?? []);
  for (const blocker of CROSS_REPOSITORY_LINKAGE_BLOCKERS) {
    if (!blockers.has(blocker)) failures.push('cross-repository linkage release blocker is missing: ' + blocker);
  }
  const freshnessWorkflow = readFileSync(resolve(repo, '.github/workflows/dependency-freshness.yml'), 'utf8');
  for (const trigger of REQUIRED_FRESHNESS_TRIGGERS) {
    if (!freshnessWorkflow.includes('- ' + trigger)) failures.push('dependency freshness push trigger is missing: ' + trigger);
  }
  for (const cron of [cadence.scheduledDetectionCron, cadence.securityAdvisoryCron].filter(Boolean)) {
    if (!freshnessWorkflow.includes('cron: "' + cron + '"')) failures.push('dependency freshness schedule is missing: ' + cron);
  }
  if (!freshnessWorkflow.includes('group: dependency-freshness-${{ github.ref }}')) {
    failures.push('dependency freshness concurrency must be isolated by ref');
  }
  for (const token of ['security-advisories:', 'make security-audit', 'bash scripts/security-scan.sh source', 'contents: read']) {
    if (!freshnessWorkflow.includes(token)) failures.push('dependency freshness security monitor is missing: ' + token);
  }
  if (/^\s+[A-Za-z0-9_-]+:\s*write\s*$/m.test(freshnessWorkflow)) {
    failures.push('dependency freshness workflow must not request write permissions');
  }
  const reviewGroup = policy.groups?.find((group) => group.id === 'code-review-assistant');
  const reviewAssistant = reviewGroup?.components?.['@alibaba-group/open-code-review'];
  if (reviewGroup && (!/^\d+\.\d+\.\d+$/.test(reviewAssistant?.pinnedVersion ?? '')
    || !/^[0-9a-f]{40}$/.test(reviewAssistant?.pinnedCommit ?? ''))) {
    failures.push('code-review-assistant must pin open-code-review to X.Y.Z and its full release commit');
  }
  const trivy = policy.groups?.find((group) => group.id === 'security-tools')?.components?.trivy;
  if (trivy) {
    const scanner = readFileSync(resolve(repo, 'scripts/security-scan.sh'), 'utf8');
    if (!scanner.includes(trivy.pinnedDigest)) failures.push('Trivy policy digest does not match scripts/security-scan.sh');
  }
  for (const filename of readdirSync(resolve(repo, '.github/workflows')).filter((name) => /\.ya?ml$/i.test(name))) {
    const lines = readFileSync(resolve(repo, '.github/workflows', filename), 'utf8').split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (!/uses:\s*[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@/.test(line)) continue;
      if (!/uses:\s*[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40}\s*#\s*v?\d+\.\d+\.\d+\s*$/.test(line)) {
        failures.push('.github/workflows/' + filename + ':' + (index + 1) + ': external action must use a full SHA and stable version comment');
        continue;
      }
      const match = line.match(/uses:\s*([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40})\s*#\s*(v?\d+\.\d+\.\d+)/);
      if (!actionPins.has(match[1])) actionPins.set(match[1], new Set());
      actionPins.get(match[1]).add(match[2] + '@' + normalizeVersion(match[3]));
    }
  }
  for (const [repository, pins] of actionPins) {
    if (pins.size > 1) failures.push(repository + ' uses inconsistent SHA/version pins across workflows');
  }
  const govulnPins = new Set(
    ['Makefile', '.github/workflows/ci.yml', '.github/workflows/release.yml']
      .flatMap((file) => [...readFileSync(resolve(repo, file), 'utf8').matchAll(/govulncheck@(v?\d+\.\d+\.\d+)/g)].map((match) => normalizeVersion(match[1]))),
  );
  if (govulnPins.size !== 1) failures.push('govulncheck must use one stable version across Makefile and CI/Release workflows');
  return failures;
}

function endOfUtcDate(value) {
  const text = String(value ?? '');
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? text + 'T23:59:59.999Z' : text);
}

export function maintenanceStatus(policy, now = new Date()) {
  const exceptions = (policy.exceptions ?? []).map((exception) => {
    const reviewAt = endOfUtcDate(exception.reviewDate);
    const maximumReviewAt = now.getTime() + (policy.cadence?.exceptionReviewMaximumDays ?? 0) * 86_400_000;
    const status = reviewAt.getTime() < now.getTime()
      ? 'due'
      : reviewAt.getTime() > maximumReviewAt
        ? 'review-window-exceeds-policy'
        : 'active';
    return { ...exception, status };
  });
  const lastEolReview = endOfUtcDate(policy.reviewState?.lastEolReview);
  const maximumDays = policy.cadence?.eolReviewMaximumDays;
  const hasEolReview = !Number.isNaN(lastEolReview.getTime()) && Number.isInteger(maximumDays) && maximumDays > 0;
  const nextEolReview = hasEolReview ? new Date(lastEolReview.getTime() + maximumDays * 86_400_000) : null;
  return {
    exceptions,
    exceptionActionRequiredCount: exceptions.filter((exception) => exception.status !== 'active').length,
    lastEolReview: policy.reviewState?.lastEolReview,
    nextEolReview: nextEolReview?.toISOString() ?? 'unreported',
    eolReviewEvidence: policy.reviewState?.eolReviewEvidence,
    eolReviewStatus: !nextEolReview ? 'unreported' : nextEolReview.getTime() < now.getTime() ? 'due' : 'current',
  };
}

function run(repo, command, arguments_, acceptedStatuses = [0]) {
  const result = spawnSync(command, arguments_, {
    cwd: repo,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error) throw result.error;
  if (!acceptedStatuses.includes(result.status)) {
    throw new Error(command + ' exited ' + result.status + ': ' + String(result.stderr ?? '').trim());
  }
  return String(result.stdout ?? '').trim();
}

export function parseConcatenatedJson(input) {
  const values = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '{') {
      if (depth === 0) start = index;
      depth += 1;
    } else if (character === '}') {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        values.push(JSON.parse(input.slice(start, index + 1)));
        start = -1;
      }
    }
  }
  if (depth !== 0 || inString) throw new Error('incomplete concatenated JSON');
  return values;
}

export function requestHeaders(url, environment = process.env) {
  const host = new URL(url).hostname.toLowerCase();
  const result = { Accept: 'application/json', 'User-Agent': 'KPanel-Dependency-Freshness' };
  if (host === 'api.github.com') {
    result.Accept = 'application/vnd.github+json';
    if (environment.GITHUB_TOKEN) result.Authorization = 'Bearer ' + environment.GITHUB_TOKEN;
  }
  return result;
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: requestHeaders(url), signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status);
  return response.json();
}

async function fetchText(url) {
  const response = await fetch(url, { headers: requestHeaders(url), signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status);
  return response.text();
}

async function dockerHubTag(repository, tag) {
  return fetchJson('https://hub.docker.com/v2/repositories/' + repository + '/tags/' + encodeURIComponent(tag));
}

export function immutableDigestCandidate(component, currentDigest, upstreamDigest, source) {
  if (!upstreamDigest || currentDigest === upstreamDigest) return null;
  return {
    component,
    current: currentDigest.slice(0, 19),
    candidate: upstreamDigest.slice(0, 19),
    updateClass: 'major-toolchain-base',
    componentKind: 'immutable-digest',
    verificationFloor: 'L2-or-L3',
    source,
  };
}

function candidate(component, current, latest, kind, source, extra = {}) {
  if (!latest || compareVersions(current, latest) >= 0) return null;
  return {
    component,
    current: normalizeVersion(current),
    candidate: normalizeVersion(latest),
    updateClass: classifyUpdate(current, latest, kind),
    componentKind: kind,
    verificationFloor: kind === 'package' ? null : 'L2-or-L3',
    source,
    ...extra,
  };
}

export function npmCandidatesFromOutdated(outdated, directNames = new Set(), rootDependents = []) {
  const direct = directNames instanceof Set ? directNames : new Set(directNames);
  const roots = rootDependents instanceof Set
    ? rootDependents
    : new Set(Array.isArray(rootDependents) ? rootDependents : [rootDependents].filter(Boolean));
  const candidates = [];
  for (const [name, value] of Object.entries(outdated ?? {})) {
    const entries = Array.isArray(value) ? value : [value];
    for (const entry of entries.filter((item) => item?.current)) {
      const belongsToRoot = roots.size === 0 || !entry.dependent || roots.has(entry.dependent);
      const dependencyScope = direct.has(name) && belongsToRoot ? 'direct' : 'transitive';
      const actionability = dependencyScope === 'direct' ? 'direct-action' : 'owned-by-direct-dependency';
      const wanted = normalizeVersion(entry.wanted);
      const latest = normalizeVersion(entry.latest);
      const wantedCandidate = candidate(name, entry.current, wanted, 'package', 'npm outdated wanted', {
        dependencyScope,
        actionability,
        adoptionLane: dependencyScope === 'direct' ? 'declared-range' : 'parent-compatible-range',
      });
      if (wantedCandidate) candidates.push(wantedCandidate);
      if (latest && compareVersions(wanted || entry.current, latest) < 0) {
        const latestCandidate = candidate(name, entry.current, latest, 'package', 'npm outdated latest', {
          dependencyScope,
          actionability,
          adoptionLane: dependencyScope === 'direct' ? 'outside-declared-range' : 'outside-parent-range',
        });
        if (latestCandidate) candidates.push(latestCandidate);
      }
    }
  }
  return [...new Map(candidates.map((item) => [
    item.component + '\0' + item.current + '\0' + item.candidate + '\0' + item.adoptionLane,
    item,
  ])).values()];
}

export async function collectGoModules(repo, policy, execute = run) {
  const manifests = policy.groups.find((group) => group.id === 'go-modules').manifests.filter((path) => basename(path) === 'go.mod');
  return manifests.flatMap((manifest) => {
    const context = manifest === 'go.mod' ? '' : 'Tor ' + basename(dirname(manifest)) + ' helper: ';
    const values = parseConcatenatedJson(execute(resolve(repo, dirname(manifest)), goExecutable(), ['list', '-mod=readonly', '-m', '-u', '-json', 'all']));
    return values.filter((module) => module.Update?.Version && isStableVersion(module.Update.Version))
    .map((module) => candidate(context + module.Path, module.Version, module.Update.Version, 'package', 'go list -m -u', {
      dependencyManifest: manifest,
      dependencyScope: module.Indirect ? 'transitive' : 'direct',
      actionability: module.Indirect ? 'owned-by-direct-dependency' : 'direct-action',
      adoptionLane: module.Indirect ? 'owning-module' : 'direct-module',
    }))
    .filter(Boolean);
  });
}

async function collectNpm(repo) {
  const invocation = npmInvocation();
  return ['web', 'packaging/release-browser'].flatMap(prefix => {
    const raw = run(repo, invocation.command, [...invocation.prefixArguments, 'outdated', '--all', '--json', '--prefix', prefix], [0, 1]);
    if (!raw) return [];
    const packageJson = JSON.parse(readFileSync(resolve(repo, prefix, 'package.json'), 'utf8'));
    const direct = new Set([...Object.keys(packageJson.dependencies ?? {}), ...Object.keys(packageJson.devDependencies ?? {})]);
    return npmCandidatesFromOutdated(JSON.parse(raw), direct, [packageJson.name, basename(resolve(repo, prefix))]);
  });
}

function currentToolchains(repo) {
  const dockerfile = readFileSync(resolve(repo, 'Dockerfile'), 'utf8');
  const goVersion = dockerfile.match(/golang:(\d+\.\d+\.\d+)-alpine/)?.[1];
  const nodeVersion = dockerfile.match(/node:(\d+\.\d+\.\d+)-alpine/)?.[1];
  if (!goVersion || !nodeVersion) throw new Error('Dockerfile toolchain versions could not be parsed');
  return { goVersion, nodeVersion, dockerfile };
}

export function latestStableGoVersion(releases) {
  const versions = releases
    .filter((release) => release?.stable === true && /^go\d+\.\d+\.\d+$/.test(release.version))
    .map((release) => release.version.slice(2))
    .sort((left, right) => compareVersions(right, left));
  if (versions.length === 0) throw new Error('go.dev returned no recognizable stable Go release');
  return versions[0];
}

async function collectToolchains(repo) {
  const current = currentToolchains(repo);
  const [goReleases, nodeReleases] = await Promise.all([
    fetchJson('https://go.dev/dl/?mode=json'),
    fetchJson('https://nodejs.org/dist/index.json'),
  ]);
  const latestGo = latestStableGoVersion(goReleases);
  const latestNode = nodeReleases.find((release) => release.lts && isStableVersion(release.version))?.version;
  return [
    candidate('Go toolchain', current.goVersion, latestGo, 'toolchain', 'go.dev stable releases'),
    candidate('Node.js LTS', current.nodeVersion, latestNode, 'toolchain', 'nodejs.org LTS releases'),
  ].filter(Boolean);
}

async function collectBaseImages(repo) {
  const dockerfile = readFileSync(resolve(repo, 'Dockerfile'), 'utf8');
  const matches = [...dockerfile.matchAll(/^FROM[^\n]*\s(node|golang):(\d+\.\d+\.\d+-alpine)@((?:sha256:)[0-9a-f]{64})/gm)];
  if (matches.length !== 2) throw new Error('expected pinned node and golang base images in Dockerfile');
  const results = await Promise.all(matches.map(async (match) => {
    const repository = 'library/' + match[1];
    const metadata = await dockerHubTag(repository, match[2]);
    return immutableDigestCandidate(match[1] + ':' + match[2] + ' index digest', match[3], metadata.digest, 'Docker Hub tag metadata');
  }));
  return results.filter(Boolean);
}

export async function collectTorBrowser(repo, fetchRelease = fetchJson, fetchImage = dockerHubTag) {
  const dockerfile = readFileSync(resolve(repo, 'packaging/browser/tor.Dockerfile'), 'utf8');
  const version = dockerfile.match(/io\.kpanel\.tor\.version="([0-9.]+)"/)?.[1];
  const base = dockerfile.match(/^FROM ubuntu:([^@\s]+)@(sha256:[0-9a-f]{64}) AS ubuntu-base\r?$/m);
  if (!version || !base) throw new Error('Tor component pins are missing');
  const [release, image] = await Promise.all([
    fetchRelease('https://aus1.torproject.org/torbrowser/update_3/release/downloads.json'),
    fetchImage('library/ubuntu', base[1]),
  ]);
  if (!isStableVersion(release.version)) throw new Error('Tor release index did not return a stable version');
  return [
    candidate('Tor Browser', version, release.version, 'runtime', 'Tor official stable release index'),
    immutableDigestCandidate('Tor browser base image', base[2], image.digest, 'Docker Hub tag metadata'),
  ].filter(Boolean);
}

function workflowActionPins(repo) {
  const directory = resolve(repo, '.github/workflows');
  const pins = new Map();
  for (const filename of readdirSync(directory).filter((name) => /\.ya?ml$/i.test(name))) {
    const text = readFileSync(resolve(directory, filename), 'utf8');
    const pattern = /uses:\s*([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40})\s*#\s*(v?\d+\.\d+\.\d+)/g;
    for (const match of text.matchAll(pattern)) pins.set(match[1], { sha: match[2], version: match[3] });
  }
  return pins;
}

async function latestGitHubRelease(repository) {
  const release = await fetchJson('https://api.github.com/repos/' + repository + '/releases/latest');
  if (release.draft || release.prerelease || !isStableVersion(release.tag_name)) {
    throw new Error(repository + ' latest release is not a stable release');
  }
  return release.tag_name;
}

async function resolveGitHubTag(repository, tag) {
  let object = (await fetchJson('https://api.github.com/repos/' + repository + '/git/ref/tags/' + encodeURIComponent(tag))).object;
  for (let depth = 0; depth < 3 && object.type === 'tag'; depth += 1) {
    object = (await fetchJson('https://api.github.com/repos/' + repository + '/git/tags/' + object.sha)).object;
  }
  if (object.type !== 'commit') throw new Error(repository + ' tag ' + tag + ' does not resolve to a commit');
  return object.sha;
}

async function collectActions(repo) {
  const pins = workflowActionPins(repo);
  const results = await Promise.all([...pins].map(async ([repository, pin]) => {
    const latest = await latestGitHubRelease(repository);
    const [expectedSha, candidateSha] = await Promise.all([
      resolveGitHubTag(repository, pin.version),
      resolveGitHubTag(repository, latest),
    ]);
    const updates = [];
    if (pin.sha !== expectedSha) {
      updates.push({
        component: repository + ' pinned SHA integrity',
        current: pin.sha.slice(0, 12),
        candidate: expectedSha.slice(0, 12),
        updateClass: 'major-toolchain-base',
        componentKind: 'immutable-action-pin',
        verificationFloor: 'L2-or-L3',
        source: 'GitHub tag object',
      });
    }
    const versionUpdate = githubActionVersionCandidate(repository, pin, latest, candidateSha);
    if (versionUpdate) updates.push(versionUpdate);
    return updates;
  }));
  return results.flat();
}

export function githubActionVersionCandidate(repository, pin, latest, candidateSha) {
  return candidate(repository, pin.version, latest, 'action', 'GitHub releases/latest', { pinnedSha: candidateSha });
}

async function collectSecurityTools(repo, policy) {
  const makefile = readFileSync(resolve(repo, 'Makefile'), 'utf8');
  const govulnVersion = makefile.match(/govulncheck@(v?\d+\.\d+\.\d+)/)?.[1];
  if (!govulnVersion) throw new Error('govulncheck version could not be parsed');
  const tools = policy.groups.find((group) => group.id === 'security-tools').components;
  const [latestGovuln, latestTrivy, trivyTag] = await Promise.all([
    latestGitHubRelease(tools.govulncheck.repository),
    latestGitHubRelease(tools.trivy.repository),
    dockerHubTag('aquasec/trivy', tools.trivy.currentVersion),
  ]);
  const trivyDigests = new Set([trivyTag.digest, ...(trivyTag.images ?? []).map((image) => image.digest)]);
  if (!trivyDigests.has(tools.trivy.pinnedDigest)) {
    throw new Error('Trivy ' + tools.trivy.currentVersion + ' does not contain the pinned digest from dependency-policy.json');
  }
  return [
    candidate('govulncheck', govulnVersion, latestGovuln, 'scanner', 'GitHub releases/latest'),
    candidate('Trivy', tools.trivy.currentVersion, latestTrivy, 'scanner', 'GitHub releases/latest', { pinnedDigest: tools.trivy.pinnedDigest }),
  ].filter(Boolean);
}

// A newer OCR release is only a candidate signal; adoption needs the canary replay (PROJECT_RULES.md 5.5).
export function reviewAssistantCandidate(pinnedVersion, latest) {
  return candidate('open-code-review', pinnedVersion, latest, 'review-assistant', 'GitHub releases/latest',
    { verificationFloor: 'canary-replay' });
}

async function collectCodeReviewAssistant(policy) {
  const tool = policy.groups.find((group) => group.id === 'code-review-assistant')
    .components['@alibaba-group/open-code-review'];
  const update = reviewAssistantCandidate(tool.pinnedVersion, await latestGitHubRelease(tool.repository));
  return update ? [update] : [];
}

async function collectDockerfileFrontend(repo) {
  const dockerfile = readFileSync(resolve(repo, 'Dockerfile'), 'utf8');
  const current = dockerfile.match(/^# syntax=docker\/dockerfile:(\d+\.\d+\.\d+)@sha256:/m)?.[1];
  if (!current) throw new Error('Dockerfile frontend version could not be parsed');
  const pinnedDigest = dockerfile.match(/^# syntax=docker\/dockerfile:\d+\.\d+\.\d+@(sha256:[0-9a-f]{64})/m)?.[1];
  const [response, currentTag] = await Promise.all([
    fetchJson('https://hub.docker.com/v2/repositories/docker/dockerfile/tags?page_size=100&ordering=last_updated'),
    dockerHubTag('docker/dockerfile', current),
  ]);
  const stable = response.results.map((tag) => tag.name).filter(isStableVersion)
    .sort((left, right) => compareVersions(right, left))[0];
  return [
    candidate('docker/dockerfile frontend', current, stable, 'frontend', 'Docker Hub stable tags'),
    immutableDigestCandidate('docker/dockerfile:' + current + ' digest', pinnedDigest, currentTag.digest, 'Docker Hub tag metadata'),
  ].filter(Boolean);
}

async function collectManagedScript(repo, policy) {
  const group = policy.groups.find((item) => item.id === 'managed-kejilion-script');
  const dockerfile = readFileSync(resolve(repo, 'Dockerfile'), 'utf8');
  const current = dockerfile.match(/raw\.githubusercontent\.com\/kejilion\/sh\/([0-9a-f]{40})\/kejilion\.sh/)?.[1];
  if (!current) throw new Error('managed kejilion.sh revision could not be parsed');
  const commit = await fetchJson('https://api.github.com/repos/' + group.repository + '/commits/' + group.branch);
  if (commit.sha === current) return [];
  const [currentContent, candidateContent] = await Promise.all([
    fetchText('https://raw.githubusercontent.com/' + group.repository + '/' + current + '/kejilion.sh'),
    fetchText('https://raw.githubusercontent.com/' + group.repository + '/' + commit.sha + '/kejilion.sh'),
  ]);
  const update = managedScriptRevisionCandidate(current, commit.sha, currentContent, candidateContent);
  return update ? [update] : [];
}

export function managedScriptRevisionCandidate(current, latest, currentContent, candidateContent) {
  const currentSha256 = createHash('sha256').update(currentContent).digest('hex');
  const candidateSha256 = createHash('sha256').update(candidateContent).digest('hex');
  if (current === latest || currentSha256 === candidateSha256) return null;
  return {
    component: 'managed kejilion.sh',
    current: current.slice(0, 12),
    candidate: latest.slice(0, 12),
    updateClass: 'major-toolchain-base',
    componentKind: 'managed-script-revision',
    verificationFloor: 'L2-or-L3',
    currentSha256,
    candidateSha256,
    source: 'GitHub branch head and managed file content',
  };
}

async function collectGitHubCommitPins(policy, groupId) {
  const group = policy.groups.find((item) => item.id === groupId);
  const results = await Promise.all(Object.entries(group.components).map(async ([name, component]) => {
    const repository = await fetchJson('https://api.github.com/repos/' + component.repository);
    if (!repository.default_branch) throw new Error(component.repository + ' default branch could not be resolved');
    const head = await fetchJson('https://api.github.com/repos/' + component.repository + '/commits/' + encodeURIComponent(repository.default_branch));
    return auditSkillRevisionCandidate(name, component.pinnedCommit, head.sha, repository.default_branch);
  }));
  return results.filter(Boolean);
}

export function auditSkillRevisionCandidate(component, pinnedCommit, headCommit, branch) {
  if (!/^[0-9a-f]{40}$/.test(String(headCommit ?? ''))) throw new Error(component + ' default-branch head is not a commit SHA');
  if (pinnedCommit === headCommit) return null;
  return {
    component,
    current: pinnedCommit.slice(0, 12),
    candidate: headCommit.slice(0, 12),
    updateClass: 'major-toolchain-base',
    componentKind: 'audit-skill-revision',
    verificationFloor: 'pinned-tool-compatibility-check',
    dependencyScope: 'optional-tool',
    actionability: 'optional-candidate-signal',
    pinnedCommit,
    candidateCommit: headCommit,
    branch,
    source: 'GitHub default-branch head',
  };
}

// Single table for what runs and what validatePolicy reconciles: a policy group without a collector here
// is a declared-but-unimplemented detector and fails validation.
export const COLLECTORS = [
  // Run synchronous Go and npm probes before starting any network request deadlines.
  { id: 'go-modules', groups: ['go-modules'], collect: (repo, policy) => collectGoModules(repo, policy) },
  { id: 'npm-packages', groups: ['npm-packages'], collect: (repo) => collectNpm(repo) },
  { id: 'tor-browser-component', groups: ['tor-browser-component'], collect: (repo) => collectTorBrowser(repo) },
  { id: 'toolchains-and-base-images', groups: ['go-toolchain', 'node-toolchain'], collect: (repo) => collectToolchains(repo) },
  { id: 'docker-base-images', groups: ['docker-base-images'], collect: (repo) => collectBaseImages(repo) },
  { id: 'github-actions', groups: ['github-actions'], collect: (repo) => collectActions(repo) },
  { id: 'security-tools', groups: ['security-tools'], collect: (repo, policy) => collectSecurityTools(repo, policy) },
  { id: 'dockerfile-frontend', groups: ['dockerfile-frontend'], collect: (repo) => collectDockerfileFrontend(repo) },
  { id: 'managed-kejilion-script', groups: ['managed-kejilion-script'], collect: (repo, policy) => collectManagedScript(repo, policy) },
  { id: 'code-review-assistant', groups: ['code-review-assistant'], collect: (repo, policy) => collectCodeReviewAssistant(policy) },
  { id: 'security-audit-skill', groups: ['security-audit-skill'], collect: (repo, policy) => collectGitHubCommitPins(policy, 'security-audit-skill') },
];

async function collectSource(id, collector) {
  try {
    return { id, status: 'ok', candidates: await collector(), error: null };
  } catch (error) {
    return { id, status: 'error', candidates: [], error: error.message };
  }
}

export function summarize(policy, sources, now = new Date()) {
  const candidates = sources.flatMap((source) => source.candidates.map((item) => {
    const dependencyScope = item.dependencyScope ?? 'foundation';
    const actionability = item.actionability ?? (dependencyScope === 'transitive' ? 'owned-by-direct-dependency' : dependencyScope + '-action');
    return {
      ...item,
      group: source.id,
      dependencyScope,
      actionability,
      lifecycle: dependencyScope === 'optional-tool' ? null : policy.adoptionLifecycle?.classes?.[item.updateClass] ?? null,
      minimumVerification: item.verificationFloor ?? policy.adoptionLifecycle?.classes?.[item.updateClass]?.minimumVerification ?? 'unreported',
    };
  }));
  const actionableScopes = new Set(policy.adoptionLifecycle?.actionableScopes ?? ['direct', 'foundation']);
  const actionableCandidates = candidates.filter((item) => item.dependencyScope !== 'optional-tool' && actionableScopes.has(item.dependencyScope));
  const transitiveSignals = candidates.filter((item) => item.dependencyScope !== 'optional-tool' && !actionableScopes.has(item.dependencyScope));
  const optionalToolCandidates = candidates.filter((item) => item.dependencyScope === 'optional-tool');
  const classCounts = Object.fromEntries(
    ['emergency-security', 'compatible-patch', 'minor', 'major-toolchain-base', 'prerelease']
      .map((name) => [name, candidates.filter((item) => item.updateClass === name).length]),
  );
  const actionableClassCounts = Object.fromEntries(
    Object.keys(classCounts).map((name) => [name, actionableCandidates.filter((item) => item.updateClass === name).length]),
  );
  return {
    generatedAt: now.toISOString(),
    policyVersion: policy.policyVersion,
    sourceCount: sources.length,
    requiredSourceCount: sources.filter((source) => source.id !== 'security-audit-skill').length,
    successfulRequiredSources: sources.filter((source) => source.id !== 'security-audit-skill' && source.status === 'ok').length,
    successfulSources: sources.filter((source) => source.status === 'ok').length,
    failedSources: sources.filter((source) => source.status === 'error').length,
    blockingFailedSources: sources.filter((source) => source.status === 'error' && source.id !== 'security-audit-skill').length,
    candidateCount: candidates.length,
    actionableCandidateCount: actionableCandidates.length,
    transitiveSignalCount: transitiveSignals.length,
    classCounts,
    actionableClassCounts,
    candidates,
    actionableCandidates,
    transitiveSignals,
    optionalToolCandidates,
    sources,
    maintenance: maintenanceStatus(policy, now),
    detectorQualification: policy.detectorQualification,
    adoptionLifecycle: policy.adoptionLifecycle,
    decision: 'report-only; every adoption requires risk classification, evidence, and the existing integration authorization',
  };
}

export function renderMarkdown(report) {
  const lines = [
    '# KPanel 依赖新鲜度报告',
    '',
    '- 生成时间：' + report.generatedAt,
    '- 策略版本：' + report.policyVersion,
    '- 必需检测源完整性：' + report.successfulRequiredSources + '/' + report.requiredSourceCount,
    '- 版本通道稳定信号：' + report.candidateCount + '（直接/基座行动项 ' + report.actionableCandidateCount + '，传递依赖归属信号 ' + report.transitiveSignalCount + '）',
    '- 候选资格：仅表示版本通道稳定；EOL、许可证、架构、行为、资源与回滚仍须采用决策证据。',
    '- 需处理依赖例外：' + report.maintenance.exceptionActionRequiredCount,
    '- EOL 复核：' + report.maintenance.eolReviewStatus + '（下次截止 ' + report.maintenance.nextEolReview + '）',
    '- CF 工具：默认不查询上游；显式 --include-optional-audit-tool 才查询，失败和版本信号不阻断，不设采用期限。',
    '- 决策边界：本报告只发现候选，不代表应升级，也不授权提交、合入、发布或部署。',
    '',
    '## 采用时限',
    '',
    '| 分类 | 启动评估 | 形成决策 | 完成处置 | 最低验收 |',
    '| --- | ---: | ---: | ---: | --- |',
  ];
  for (const name of REQUIRED_ADOPTION_CLASSES) {
    const rule = report.adoptionLifecycle?.classes?.[name];
    if (!rule) continue;
    lines.push('| ' + name + ' | ' + rule.evaluationStartMaximumDays + ' 天 | ' + rule.decisionMaximumDays + ' 天 | ' + rule.resolutionMaximumDays + ' 天 | ' + markdownCell(rule.minimumVerification) + ' |');
  }
  lines.push(
    '',
    '> “完成处置”是采用、以证据拒绝，或建立有负责人和复核日期的有期限例外；不是强制采用不兼容新版。安全漏洞服从第 11 节更严格时限。',
    '',
    '## 直接依赖与基座行动项',
    '',
    '| 分类 | 数量 |',
    '| --- | ---: |',
    ...Object.entries(report.actionableClassCounts).map(([name, count]) => '| ' + name + ' | ' + count + ' |'),
    '',
    '| 分组 | 范围 | 组件 | 当前 | 候选 | 通道 | 分类 | 验收下限 | 来源 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  if (report.actionableCandidates.length === 0) lines.push('| - | - | 未发现直接依赖或基座行动项 | - | - | - | - | - | - |');
  for (const item of report.actionableCandidates) {
    lines.push('| ' + markdownCell(item.group) + ' | ' + markdownCell(item.dependencyScope) + ' | ' + markdownCell(item.component) + ' | ' + markdownCell(item.current) + ' | ' + markdownCell(item.candidate) + ' | ' + markdownCell(item.adoptionLane ?? 'stable-source') + ' | ' + markdownCell(item.updateClass) + ' | ' + markdownCell(item.minimumVerification) + ' | ' + markdownCell(item.source) + ' |');
  }
  lines.push('', '## 传递依赖归属信号', '', '> 这些信号不得被逐项机械升级；应通过拥有它的直接依赖、锁文件刷新或可达安全修复处置。', '', '| 分组 | 组件 | 当前 | 上游信号 | 通道 | 分类 |', '| --- | --- | --- | --- | --- | --- |');
  if (report.transitiveSignals.length === 0) lines.push('| - | 未发现传递依赖信号 | - | - | - | - |');
  for (const item of report.transitiveSignals) {
    lines.push('| ' + markdownCell(item.group) + ' | ' + markdownCell(item.component) + ' | ' + markdownCell(item.current) + ' | ' + markdownCell(item.candidate) + ' | ' + markdownCell(item.adoptionLane ?? 'owning-direct-dependency') + ' | ' + markdownCell(item.updateClass) + ' |');
  }
  lines.push('', '## 可选审计工具信号', '', ...(report.optionalToolCandidates ?? []).map((item) =>
    '- ' + markdownCell(item.component) + ': ' + markdownCell(item.current) + ' → ' + markdownCell(item.candidate)
      + '；采用时做固定版本兼容检查，不要求产品 scoped/full。'));
  lines.push('', '## 例外与 EOL 复核', '', '| 组件 | 当前 | 候选 | 负责人 | 复核日期 | 状态 | 退出条件 |', '| --- | --- | --- | --- | --- | --- | --- |');
  if (report.maintenance.exceptions.length === 0) lines.push('| - | - | - | - | - | 无例外 | - |');
  for (const exception of report.maintenance.exceptions) {
    lines.push('| ' + markdownCell(exception.component) + ' | ' + markdownCell(exception.currentVersion) + ' | ' + markdownCell(exception.candidateVersion) + ' | ' + markdownCell(exception.owner) + ' | ' + markdownCell(exception.reviewDate) + ' | ' + markdownCell(exception.status) + ' | ' + markdownCell(exception.exitCondition) + ' |');
  }
  lines.push('', '- 最近 EOL 复核：' + report.maintenance.lastEolReview, '- 证据：`' + report.maintenance.eolReviewEvidence + '`');
  lines.push('', '## 检测源状态', '', '| 检测源 | 状态 | 错误 |', '| --- | --- | --- |');
  for (const source of report.sources) lines.push('| ' + markdownCell(source.id) + ' | ' + markdownCell(source.status) + ' | ' + markdownCell(source.error ?? '-') + ' |');
  lines.push('', '> 产品“未发现候选”仅在必需检测源全部成功时有效；CF 未请求不计缺失，可选源失败仍如实报告为数据缺口。');
  return lines.join('\n');
}

function markdownCell(value) {
  const normalized = String(value ?? '-').replace(/\s+/g, ' ').replaceAll('|', '\\|').trim();
  return normalized.length > 320 ? normalized.slice(0, 317) + '...' : normalized;
}

function help() {
  return [
    'Usage: node scripts/report-dependency-freshness.mjs [options]',
    '  --repo <path>       Repository root (default: current directory)',
    '  --policy <path>     Policy path relative to repository (default: dependency-policy.json)',
    '  --format <type>     markdown or json (default: markdown)',
    '  --output <path>     Also write the rendered report to this path',
    '  --validate-only     Validate inventory and automation boundaries without network access',
    '  --allow-partial     Return success when an online source is unavailable',
    '  --include-optional-audit-tool  Opt in to CF tool update discovery (never a release gate)',
  ].join('\n');
}

export function reportExitCode(report, allowPartial = false) {
  if ((report.blockingFailedSources ?? report.failedSources) > 0 && !allowPartial) return 2;
  if (report.maintenance.exceptionActionRequiredCount > 0 || report.maintenance.eolReviewStatus === 'due') return 3;
  return 0;
}

// CF tool maintenance must not schedule network work or adoption deadlines in ordinary product checks.
export async function collectSources(options, policy, collectors = COLLECTORS) {
  // The collector can be trusted on main before the optional runtime is introduced.
  // An undeclared component is absent, not a successful/current dependency source.
  const declared = collectors.filter((source) => source.id !== 'tor-browser-component'
    || policy.groups?.some((group) => group.id === 'tor-browser-component'));
  return Promise.all(declared.map((source) => source.id === 'security-audit-skill' && !options.includeOptionalAuditTool
    ? { id: source.id, status: 'not-requested', candidates: [], error: null }
    : collectSource(source.id, () => source.collect(options.repo, policy))));
}

export async function main(argv) {
  const options = parseArguments(argv);
  if (options.help) {
    process.stdout.write(help() + '\n');
    return 0;
  }
  execFileSync('git', ['-C', options.repo, 'rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' });
  const policy = JSON.parse(readFileSync(options.policy, 'utf8'));
  const failures = validatePolicy(policy, options.repo);
  if (failures.length > 0) throw new Error('dependency policy invalid:\n- ' + failures.join('\n- '));
  if (options.validateOnly) {
    process.stdout.write('Dependency policy validation passed (' + policy.groups.length + ' groups).\n');
    return 0;
  }
  const sources = await collectSources(options, policy);
  const report = summarize(policy, sources);
  const rendered = options.format === 'json' ? JSON.stringify(report, null, 2) : renderMarkdown(report);
  process.stdout.write(rendered + '\n');
  if (options.output) writeFileSync(options.output, rendered + '\n', 'utf8');
  return reportExitCode(report, options.allowPartial);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((status) => {
    process.exitCode = status;
  }).catch((error) => {
    process.stderr.write('dependency freshness report failed: ' + error.message + '\n');
    process.exitCode = 1;
  });
}
