#!/usr/bin/env node

// Bind scans to the verified upstream torrent module and the production graph.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const MODULE = 'github.com/anacrolix/torrent';
const VERSION = 'v1.61.1-0.20260911233437-76452a2c8a2f';
const MODULE_SUM = 'h1:Qd2S/HI+0pR+EMyPS58AB573G3W92zSngOmH/e0qqP8=';
const SOURCE_MANIFEST_SHA256 = createHash('sha256').update(`${MODULE}@${VERSION} ${MODULE_SUM}`).digest('hex');
const repoRoot = resolve(import.meta.dirname, '..');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const MAIN_MODULE = 'github.com/kejilion/kejilion-panel';
const BUILD_FILES = ['Dockerfile', '.github/workflows/release.yml', 'scripts/build-mcp-clients.sh', 'Makefile'];
const GO_VERSION = 'go1.27.4';
const GOVULN_GO_TOOLCHAIN = 'go1.27.5';
const PION_DTLS_MODULE = 'github.com/pion/dtls/v3';
const PION_DTLS_ADVISORIES = new Map([
  ['CVE-2026-135388', 'CRITICAL'],
  ['CVE-2026-135389', 'CRITICAL'],
  ['CVE-2026-135390', 'HIGH'],
  ['CVE-2026-135392', 'HIGH'],
]);
const PION_DTLS_FIXED_VERSION = 'v3.1.14';
const XNET_MODULE = 'golang.org/x/net';
const XNET_ADVISORIES = new Set(['CVE-2026-97044', 'CVE-2026-97047']);
const XNET_FIXED_VERSION = 'v0.64.0';
const GRPC_GATEWAY_MODULE = 'github.com/grpc-ecosystem/grpc-gateway/v2';
const GRPC_GATEWAY_ADVISORY = 'CVE-2026-37236';
const SOURCE_ROOTS = ['cmd', 'internal'];
const SCAN_WORKFLOW_NAME = 'CI';
const SCAN_WORKFLOW_ID = 321313268;
const SCAN_WORKFLOW_PATH = '.github/workflows/ci.yml';
const TRUSTED_OBSERVATION_WORKFLOW_NAME = 'Trusted source scan';
const TRUSTED_OBSERVATION_WORKFLOW_PATH = '.github/workflows/scan-observation.yml';
const LEGACY_SCAN_RECEIPT = Object.freeze({ workflowRunId: '48223820572', candidateSha: '90213e3a6505846ffae246535930ddef0e73da44' });
const SCAN_JOB_NAME = 'verify';
const SCAN_STEP_NAME = 'Scan source, dependencies, secrets, and configuration';
const TRUSTED_SCAN_JOB_NAME = 'observe';
const TRUSTED_SCAN_STEP_NAME = 'Run trusted source scan';
const SCAN_SUMMARY_MARKER = 'kpanel-scan-observation:v1';
const SCAN_ANNOTATION_PREFIX = 'kpanel-scan-observation-v1:';
const ascii = (a, b) => {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
};
const version = value => String(value ?? '').replace(/^v/, '');
export const productionTargets = Object.freeze(['linux', 'darwin', 'windows'].flatMap(goos =>
  ['amd64', 'arm64'].map(goarch => ({ goos, goarch, targets: goos === 'linux'
    ? ['./cmd/paneld', './cmd/kejilion-agent', './cmd/kejilion-node', './cmd/kpctl', './cmd/kpanel-mcp']
    : goos === 'windows' ? ['./cmd/kejilion-node', './cmd/kpanel-mcp'] : ['./cmd/kpanel-mcp'] }))));

export function productionClosure(packages, target, selected) {
  if (!Array.isArray(packages) || !packages.length) throw new Error('Empty production package closure');
  const graph = new Map(selected.map(m => [m.Path, m]));
  const paths = new Set();
  const modules = new Map();
  const normalized = packages.map(p => {
    if (!p.ImportPath || paths.has(p.ImportPath) || p.Error || (p.DepsErrors && (!Array.isArray(p.DepsErrors) || p.DepsErrors.length)) || p.Incomplete) throw new Error('Invalid production package closure');
    paths.add(p.ImportPath);
    if (p.Standard) return { path: p.ImportPath, module: 'stdlib', version: GO_VERSION };
    if (!Array.isArray(p.GoFiles) || !p.GoFiles.length || p.GoFiles.some(f => typeof f !== 'string' || /[/\\]/.test(f) || /(?:\.pb\.go|\.proto)$/.test(f))) throw new Error('Generated-code observation changed or GoFiles are missing');
    const m = p.Module;
    const expected = graph.get(m?.Path);
    if (!expected || m.Error || Boolean(m.Main) !== Boolean(expected.Main) || (m.Version ?? '') !== (expected.Version ?? '')
        || m.Replace || expected.Replace) throw new Error('Production module is outside the selected graph');
    if (!m.Main) {
      if (!m.Version) throw new Error('Production module is missing its version');
      modules.set(m.Path, { Path: m.Path, Version: m.Version });
    } else if (m.Path !== MAIN_MODULE) throw new Error('Unexpected production main module');
    const item = { path: p.ImportPath, module: m.Path, version: m.Version ?? '' };
    if (m.Main) {
      const moduleDir = m.Dir?.replaceAll('\\', '/').replace(/\/$/, '');
      const dir = p.Dir?.replaceAll('\\', '/');
      if (!moduleDir || !dir?.startsWith(moduleDir + '/')) throw new Error('Main-module source directory is outside the repository');
      const sourceDirectory = dir.slice(moduleDir.length + 1);
      if (!SOURCE_ROOTS.some(root => sourceDirectory === root || sourceDirectory.startsWith(root + '/')) || sourceDirectory.split('/').some(v => v === '..' || v === '.')) throw new Error('Main-module source directory is outside the source hash boundary');
      item.sourceDirectory = sourceDirectory;
      item.goFiles = [...p.GoFiles].sort(ascii);
    }
    return item;
  }).sort((a, b) => ascii(a.path, b.path));
  for (const path of target.targets) {
    if (!packages.some(p => p.ImportPath === MAIN_MODULE + path.slice(1) && p.Name === 'main' && p.Module?.Main)) throw new Error('Missing production entry point');
  }
  return { row: { ...target, packages: normalized }, modules: [...modules.values()].sort((a, b) => ascii(a.Path, b.Path)) };
}

export function firstPartySources(repo) {
  const files = [];
  for (const root of SOURCE_ROOTS) {
    const directory = join(repo, root);
    const stat = lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('First-party source root must be a real directory');
    for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error('First-party source hash boundary contains a symlink');
      if (!entry.isFile() || !/\.(?:go|proto)$/.test(entry.name)) continue;
      if (/(?:\.pb\.go|\.proto)$/.test(entry.name)) throw new Error('Generated protobuf source requires a new vulnerability review');
      const path = join(entry.parentPath, entry.name);
      files.push({ path: relative(repo, path).replaceAll('\\', '/'), sha256: hash(readFileSync(path, 'utf8').replaceAll('\r\n', '\n')) });
    }
  }
  if (!files.length) throw new Error('First-party source inventory is empty');
  files.sort((a, b) => ascii(a.path, b.path));
  return { files, sha256: hash(JSON.stringify(files)) };
}

export function scannerManifest(modules, scope) {
  if (!['selected', 'production'].includes(scope) || !modules.length || new Set(modules.map(m => m.Path)).size !== modules.length
      || modules.some(m => !/^[A-Za-z0-9._~+/-]+$/.test(m.Path) || !/^v[0-9][A-Za-z0-9.+-]*$/.test(m.Version))) throw new Error('Invalid scanner module inventory');
  return `module kpanel.local/diagnostics/${scope}\n\ngo 1.27.4\n\nrequire (\n${modules.map(m => `\t${m.Path} ${m.Version}`).join('\n')}\n)\n`;
}

export function scanScopeInputsSha256(policy, receiptVersion = 2) {
  if (receiptVersion === 1) return hash(JSON.stringify({
    schemaVersion: policy.schemaVersion,
    observedAt: policy.observedAt,
    expiresAt: policy.expiresAt,
    sourceManifestSha256: policy.sourceManifestSha256,
    selectedGraphSha256: policy.selectedGraphSha256,
    buildTargetFilesSha256: policy.buildTargetFilesSha256,
    closureSha256: policy.closureSha256,
    firstPartySourceSha256: policy.firstPartySourceSha256,
    findings: policy.findings,
  }));
  if (receiptVersion !== 2) throw new Error('Unsupported scan scope digest version');
  return hash(JSON.stringify({ schemaVersion: policy.schemaVersion, observedAt: policy.observedAt,
    expiresAt: policy.expiresAt, sourceManifestSha256: policy.sourceManifestSha256, findings: policy.findings }));
}

export function scanObservationReceiptSha256(receipt) {
  const value = {
    workflowRunId: receipt.workflowRunId,
    workflowName: receipt.workflowName,
    status: receipt.status,
    conclusion: receipt.conclusion,
    candidateSha: receipt.candidateSha,
    createdAt: receipt.createdAt,
    job: { name: receipt.job?.name, status: receipt.job?.status, conclusion: receipt.job?.conclusion },
    scanStep: {
      name: receipt.scanStep?.name,
      status: receipt.scanStep?.status,
      conclusion: receipt.scanStep?.conclusion,
      startedAt: receipt.scanStep?.startedAt,
      completedAt: receipt.scanStep?.completedAt,
    },
    scannedScopeSha256: receipt.scannedScopeSha256,
  };
  if ((receipt.receiptVersion ?? 1) === 2) Object.assign(value, {
    receiptVersion: 2,
    sourceWorkflowRunId: receipt.sourceWorkflowRunId,
    controlSha: receipt.controlSha,
    workflowId: receipt.workflowId,
    workflowPath: receipt.workflowPath,
    event: receipt.event,
    runAttempt: receipt.runAttempt,
    jobId: receipt.job?.id,
    jobRunId: receipt.job?.runId,
    jobHeadSha: receipt.job?.headSha,
    checkRunId: receipt.checkRunId,
    workflowFileSha256: receipt.workflowFileSha256,
    scanAnnotationsSha256: receipt.scanAnnotationsSha256,
  });
  else if ((receipt.receiptVersion ?? 1) !== 1) throw new Error('Unsupported scan receipt version');
  return hash(JSON.stringify(value));
}

export function scanScopeObservationBindingSha256(policy, identity) {
  const observation = policy.review?.scanObservation;
  if (!observation || !Array.isArray(policy.findings)) return '';
  const boundIdentity = Object.fromEntries(['sourceManifestSha256', 'selectedGraphSha256', 'buildTargetFilesSha256', 'closureSha256', 'firstPartySourceSha256']
    .map(key => [key, identity[key]]));
  const binding = {
    observedAt: policy.observedAt,
    expiresAt: policy.expiresAt,
    scanObservation: {
      observedAt: observation.observedAt,
      expiresAt: observation.expiresAt,
      workflowRunId: observation.workflowRunId,
      ...(observation.receiptVersion === 2 ? { sourceWorkflowRunId: observation.sourceWorkflowRunId } : {}),
      candidateSha: observation.candidateSha,
      receiptSha256: observation.receiptSha256,
    },
    identity: boundIdentity,
    findings: policy.findings,
  };
  return hash(JSON.stringify(binding));
}

function utcDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value ?? '') || !Number.isFinite(Date.parse(value))) return '';
  return new Date(value).toISOString().slice(0, 10);
}

function trustedScanTimeOrderValid(createdAt, startedAt, completedAt, observedAt) {
  const created = Date.parse(createdAt ?? ''), started = Date.parse(startedAt ?? ''), completed = Date.parse(completedAt ?? '');
  return Boolean(utcDate(createdAt) && utcDate(startedAt) && utcDate(completedAt))
    && created <= started && started <= completed && utcDate(completedAt) === observedAt;
}

export function trustedIndependentReview(repo, candidateSha, policy) {
  execFileSync('git', ['merge-base', '--is-ancestor', candidateSha, 'HEAD'], { cwd: repo, stdio: 'ignore' });
  const commits = execFileSync('git', ['rev-list', `${candidateSha}..HEAD`], { cwd: repo, encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
  const expectedBinding = policy.review?.scanObservation?.bindingSha256;
  const expectedEvidence = policy.review?.evidenceSha256;
  for (const commitSha of commits) {
    const candidateAncestor = spawnSync('git', ['merge-base', '--is-ancestor', candidateSha, commitSha], { cwd: repo, stdio: 'ignore' });
    if (candidateAncestor.error) throw candidateAncestor.error;
    if (candidateAncestor.signal || candidateAncestor.status !== 0) continue;
    const message = execFileSync('git', ['show', '-s', '--format=%B', commitSha], { cwd: repo, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
    const trailers = execFileSync('git', ['interpret-trailers', '--parse'], { cwd: repo, encoding: 'utf8', input: message })
      .split(/\r?\n/).filter(Boolean);
    const reviewTrailers = trailers.filter(line => line.startsWith('Independent-Review:'));
    const bindingTrailers = trailers.filter(line => line.startsWith('Scan-Scope-Review-Binding:'));
    if (reviewTrailers.length !== 1 || bindingTrailers.length !== 1) continue;
    const review = reviewTrailers[0].match(/^Independent-Review: reviewer=(claude|codex|gemini|qwen|deepseek|copilot) author=(claude|codex|gemini|qwen|deepseek|copilot) result=PASS(?: fallback=(provider-unavailable|provider-failed))?(?: detail=[^\r\n]+)?$/);
    const binding = bindingTrailers[0].match(/^Scan-Scope-Review-Binding: sha256=([a-f0-9]{64}) evidence=([a-f0-9]{64})$/);
    if (!review || !binding || binding[1] !== expectedBinding || binding[2] !== expectedEvidence) continue;
    if ((review[1] === review[2]) !== Boolean(review[3])) continue;
    const evidencePath = `.governance/review-evidence/${expectedEvidence}.md`;
    let evidence;
    try { evidence = execFileSync('git', ['cat-file', 'blob', `${commitSha}:${evidencePath}`], { cwd: repo, maxBuffer: 4 * 1024 * 1024 }); }
    catch { continue; }
    if (hash(evidence) !== expectedEvidence || !evidence.length) continue;
    return { commitSha, reviewer: review[1], author: review[2], result: 'PASS', fallback: review[3] ?? '', bindingSha256: binding[1], evidenceSha256: binding[2] };
  }
  throw new Error('Scan scope has no independent review commit bound to the exact CI observation');
}

export function assertScanCheckoutClean(repo) {
  const changes = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: repo, encoding: 'utf8' });
  if (changes) throw new Error('Trusted source scan candidate checkout has uncommitted changes');
  for (const file of ['go.mod', 'go.sum']) {
    let committed;
    try { committed = execFileSync('git', ['cat-file', 'blob', 'HEAD:' + file], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch { throw new Error('Trusted source scan candidate commit is missing ' + file); }
    const path = join(repo, file);
    let stat;
    try { stat = lstatSync(path); }
    catch { throw new Error('Trusted source scan candidate checkout is missing ' + file); }
    if (!stat.isFile() || !readFileSync(path).equals(committed)) {
      throw new Error('Trusted source scan candidate checkout does not match committed ' + file);
    }
  }
}

// Match the raw URL rather than accepting URL parser normalization or redirects.
const receiptEndpoint = /^https:\/\/api\.github\.com\/repos\/kejilion\/KPanel\/(?:actions\/(?:runs\/\d{1,20}(?:\/jobs\?per_page=100)?|workflows\?per_page=100)|check-runs\/\d{1,20}(?:\/annotations\?per_page=100&page=(?:[1-9]|1\d|20))?)$/i;

async function githubJson(url, token) {
  if (typeof url !== 'string' || !receiptEndpoint.test(url)) throw new Error('Unexpected GitHub scan evidence endpoint');
  const headers = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'KPanel-scan-observation' };
  if (token) headers.authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(url, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(15_000) });
    if (response.ok) {
      const body = await response.text();
      if (Buffer.byteLength(body) <= 4 * 1024 * 1024) return JSON.parse(body);
    }
  } catch {
    // Neither transport errors nor JSON parse errors may echo headers or response data.
    throw new Error('GitHub scan evidence request or decoding failed');
  }
  throw new Error(`GitHub scan evidence request failed (${response.status})`);
}

export function scanReceiptReader(token, env = process.env) {
  const hostedScan = env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY === 'kejilion/KPanel'
    && ['push', 'workflow_dispatch', 'schedule'].includes(env.GITHUB_EVENT_NAME);
  if (!hostedScan && token === undefined) return githubJson;
  if (!hostedScan || env.GITHUB_REPOSITORY_ID !== '1313704396' || env.RUNNER_ENVIRONMENT !== 'github-hosted'
      || env.GITHUB_SERVER_URL !== 'https://github.com' || env.GITHUB_API_URL !== 'https://api.github.com'
      || typeof token !== 'string' || !/^[A-Za-z0-9._~+\/=-]{1,2048}$/.test(token)) {
    throw new Error('GitHub scan credentials require a canonical hosted source scan and a valid read token');
  }
  return url => githubJson(url, token);
}

function canonicalRepositorySlug(repo, environment) {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: repo, encoding: 'utf8' }).trim();
  const match = /^(?:git@github\.com:|https:\/\/github\.com\/)([^/]+\/[^/]+?)(?:\.git)?$/i.exec(remote);
  const slug = environment.GITHUB_REPOSITORY ?? match?.[1];
  if (!match || match[1].toLowerCase() !== 'kejilion/kpanel' || slug?.toLowerCase() !== 'kejilion/kpanel') {
    throw new Error('Trusted scan receipt requires the canonical GitHub repository');
  }
  return slug;
}

function trustedScanWorkflowSha256(repo, candidateSha, receiptVersion, controlSha) {
  const workflowRef = receiptVersion === 2 ? controlSha : candidateSha;
  const workflowPath = receiptVersion === 2 ? TRUSTED_OBSERVATION_WORKFLOW_PATH : SCAN_WORKFLOW_PATH;
  if (!/^[a-f0-9]{40}$/.test(workflowRef ?? '')) throw new Error('Trusted scan workflow commit identity is invalid');
  const source = execFileSync('git', ['show', `${workflowRef}:${workflowPath}`], { cwd: repo, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }).replaceAll('\r\n', '\n');
  if (receiptVersion === 2) {
    const candidateCheckout = source.slice(source.indexOf('      - name: Check out candidate\n'), source.indexOf('\n      - ', source.indexOf('      - name: Check out candidate\n') + 1));
    const controlCheckout = source.slice(source.indexOf('      - name: Check out trusted control\n'), source.indexOf('\n      - ', source.indexOf('      - name: Check out trusted control\n') + 1));
    const graphStart = source.indexOf('      - name: Fetch the candidate Go module graph\n');
    const graphEnd = source.indexOf('\n      - ', graphStart + 1);
    const graphStep = graphStart < 0 ? '' : source.slice(graphStart, graphEnd < 0 ? undefined : graphEnd);
    const graphStopCommands = graphStep.indexOf('          printf \'::stop-commands::%s\\n\' "$stop_token"');
    const graphDownload = graphStep.indexOf('          go mod download >"$download_log" 2>&1');
    const graphReplay = graphStep.indexOf('          cat "$download_log"');
    const graphRestoreCommands = graphStep.indexOf('          printf \'::%s::\\n\' "$stop_token"');
    const graphDownloadFailure = graphStep.indexOf('          if [[ "$download_status" -ne 0 ]]; then');
    const graphDownloadExit = graphStep.indexOf('            exit "$download_status"');
    const graphHeadCheck = graphStep.indexOf('          test "$(git rev-parse --verify HEAD)" = "$KPANEL_SCAN_CANDIDATE_SHA"');
    const graphManifestLoop = graphStep.indexOf('          for file in go.mod go.sum; do');
    const graphManifestTracked = graphStep.indexOf('            git cat-file -e "HEAD:$file"');
    const graphManifestCompare = graphStep.indexOf('            git show "HEAD:$file" | cmp - "$file"');
    const graphCleanCheck = graphStep.indexOf('          test -z "$(git status --porcelain --untracked-files=all)"');
    const scanStart = source.indexOf(`      - name: ${TRUSTED_SCAN_STEP_NAME}\n`);
    const scanEnd = source.indexOf('\n      - ', scanStart + 1);
    const scanStep = scanStart < 0 ? '' : source.slice(scanStart, scanEnd < 0 ? undefined : scanEnd);
    const stopCommands = scanStep.indexOf('          printf \'::stop-commands::%s\\n\' "$stop_token"');
    const scanCommand = scanStep.indexOf('          bash scripts/security-scan.sh source >"$scan_log" 2>&1');
    const restoreCommands = scanStep.indexOf('          printf \'::%s::\\n\' "$stop_token"');
    const emitAnnotations = scanStep.indexOf('          cat "$annotation_output"');
    if (!/^name: Trusted source scan$/m.test(source)
        || !/workflow_run:[\s\S]*?workflows:\s*\[\s*["']CI["']\s*\]/.test(source)
        || !/types:\s*\[\s*completed\s*\]/.test(source)
        || !/branches:\s*\[\s*["']release\/\*\*["']\s*\]/.test(source)
        || !candidateCheckout.includes('ref: ${{ github.event.workflow_run.head_sha }}')
        || !candidateCheckout.includes('path: candidate')
        || !controlCheckout.includes('ref: ${{ github.sha }}')
        || !controlCheckout.includes('path: control')
        || !graphStep.includes('working-directory: candidate')
        || !graphStep.includes('KPANEL_SCAN_CANDIDATE_SHA: ${{ github.event.workflow_run.head_sha }}')
        || !/^        run: \|$/m.test(graphStep)
        || graphStep.indexOf('go mod download') < 0
        || graphStep.indexOf('git rev-parse --verify HEAD') < graphStep.indexOf('go mod download')
        || graphStep.indexOf('git status --porcelain --untracked-files=all') < graphStep.indexOf('git rev-parse --verify HEAD')
        || !graphStep.includes('          set -euo pipefail')
        || !graphStep.includes('          stop_token="$(uuidgen)"')
        || !graphStep.includes('          trap \'printf "::%s::\\n" "$stop_token"\' EXIT')
        || graphStopCommands < 0 || graphDownload < graphStopCommands
        || graphReplay < graphDownload || graphRestoreCommands < graphReplay
        || graphStep.indexOf('          trap - EXIT') < graphRestoreCommands
        || graphDownloadFailure < graphRestoreCommands || graphDownloadExit < graphDownloadFailure
        || graphHeadCheck < graphDownloadExit
        || graphManifestLoop < graphHeadCheck || graphManifestTracked < graphManifestLoop
        || !graphStep.includes('            test -f "$file"')
        || !graphStep.includes('            test ! -L "$file"')
        || graphManifestCompare < graphManifestTracked || graphCleanCheck < graphManifestCompare
        || !scanStep.includes('working-directory: control')
        || !scanStep.includes('KPANEL_SCAN_TARGET_ROOT: ${{ github.workspace }}/candidate')
        || !scanStep.includes('KPANEL_SCAN_CANDIDATE_SHA: ${{ github.event.workflow_run.head_sha }}')
        || !scanStep.includes('KPANEL_SCAN_SOURCE_RUN_ID: ${{ github.event.workflow_run.id }}')
        || !scanStep.includes('KPANEL_SCAN_TRUSTED_CONTROL_SHA: ${{ github.sha }}')
        || !scanStep.includes('KPANEL_SCAN_OBSERVATION_MODE: observe')
        || !scanStep.includes('KPANEL_SCAN_ANNOTATION_OUTPUT: ${{ runner.temp }}/source-scan-annotations.txt')
        || !/^        run: \|$/m.test(scanStep)
        || !scanStep.includes('stop_token="$(uuidgen)"')
        || stopCommands < 0 || scanCommand < stopCommands
        || !scanStep.includes('          cat "$scan_log"')
        || restoreCommands < scanCommand || emitAnnotations < restoreCommands
        || /\n        if:/.test(scanStep)) throw new Error('Trusted source observation workflow does not scan the exact candidate with main-controlled code');
    return hash(source);
  }
  const checkoutStart = source.indexOf('      - name: Check out\n');
  const checkoutEnd = source.indexOf('\n      - ', checkoutStart + 1);
  const checkout = checkoutStart < 0 ? '' : source.slice(checkoutStart, checkoutEnd < 0 ? undefined : checkoutEnd);
  const matchingSteps = [...source.matchAll(new RegExp(`^      - name: ${SCAN_STEP_NAME.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'gm'))];
  const index = source.indexOf(`      - name: ${SCAN_STEP_NAME}\n`);
  const next = source.indexOf('\n      - ', index + 1);
  const step = index < 0 ? '' : source.slice(index, next < 0 ? undefined : next);
  if (!/^name: CI$/m.test(source) || !checkout.includes('uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1')
      || !/ref: \$\{\{ inputs\.candidate \|\| github\.sha \}\}/.test(checkout)
      || !/fetch-depth: 0/.test(checkout) || matchingSteps.length !== 1
      || !/^        run: bash scripts\/security-scan\.sh source$/m.test(step)
      || (receiptVersion === 2 && !step.includes("KPANEL_SCAN_OBSERVATION_MODE: ${{ steps.scan_mode.outputs.mode || 'strict' }}"))
      || /\n        if:/.test(step)) throw new Error('Trusted CI workflow does not check out the exact candidate and run the unconditioned source scan');
  return hash(source.replaceAll('\r\n', '\n'));
}

export function normalizeScanAnnotations(annotations, policy, identity, expectedObservation = {}) {
  if (!Array.isArray(annotations)) throw new Error('Trusted CI check-run has no scan annotations');
  const selected = annotations.filter(item => typeof item?.title === 'string' && item.title.startsWith(SCAN_ANNOTATION_PREFIX));
  if (selected.length !== 3) throw new Error('Trusted CI check-run does not contain exactly three source scan annotations');
  const records = selected.map(annotation => {
    if (annotation.annotation_level !== 'notice' || annotation.path !== 'scripts/torrent-backport-baseline.mjs'
        || annotation.start_line !== 1 || annotation.end_line !== 1
        || !['production', 'selected', 'standalone'].some(scope => annotation.title === SCAN_ANNOTATION_PREFIX + scope)
        || typeof annotation.message !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(annotation.message)) {
      throw new Error('Invalid source scan annotation metadata');
    }
    const value = annotation.message;
    const bytes = Buffer.from(value, 'base64');
    if (bytes.toString('base64') !== value) throw new Error('Invalid source scan annotation encoding');
    let decoded = bytes;
    if (bytes[0] === 0) {
      try { decoded = inflateRawSync(bytes.subarray(1), { maxOutputLength: 60 * 1024 }); }
      catch { throw new Error('Invalid compressed source scan annotation encoding'); }
    }
    if (decoded.length > 60 * 1024) throw new Error('Source scan annotation payload exceeds the safe size limit');
    const record = JSON.parse(decoded.toString('utf8'));
    if (annotation.title !== SCAN_ANNOTATION_PREFIX + record.scope) throw new Error('Source scan annotation title does not match its scope');
    if (record.schemaVersion !== 1 || record.scanScopeInputsSha256 !== scanScopeInputsSha256(policy)
        || JSON.stringify(record.identity) !== JSON.stringify(identity)) throw new Error('Source scan summary is bound to a different policy or identity');
    if ((record.candidateSha !== undefined && !/^[a-f0-9]{40}$/.test(record.candidateSha))
        || (record.sourceWorkflowRunId !== undefined && record.sourceWorkflowRunId !== '' && !/^\d{1,20}$/.test(record.sourceWorkflowRunId))
        || (record.controlSha !== undefined && record.controlSha !== '' && !/^[a-f0-9]{40}$/.test(record.controlSha))
        || (expectedObservation.candidateSha && record.candidateSha !== expectedObservation.candidateSha)
        || (expectedObservation.sourceWorkflowRunId && record.sourceWorkflowRunId !== expectedObservation.sourceWorkflowRunId)
        || (expectedObservation.controlSha && record.controlSha !== expectedObservation.controlSha)) {
      throw new Error('Source scan summary is not bound to the trusted workflow candidate and source run');
    }
    const scope = record.scope;
    const result = record.torrentScan;
    if (!['production', 'selected', 'standalone'].includes(scope) || result?.scope !== scope
        || !Number.isInteger(result.packageCount) || result.packageCount < 1
        || !Array.isArray(result.findingsRetained)) throw new Error('Invalid source scan summary result');
    const expected = new Set(policy.findings.filter(item => item.scope === scope)
      .map(({ kind, id, module, version, severity }) => JSON.stringify({ kind, id, module, version, severity })));
    const actual = result.findingsRetained.map(({ kind, id, module, version, severity }) => ({ kind, id, module, version, severity }))
      .sort((a, b) => ascii(JSON.stringify(a), JSON.stringify(b)));
    const actualKeys = actual.map(item => JSON.stringify(item));
    if (new Set(actualKeys).size !== actualKeys.length || actualKeys.some(key => !expected.has(key))
        || result.actualScannerExitCode !== (actual.length ? 1 : 0)
        || result.disposition !== (scope === 'production' ? 'production-scan-passed' : 'complete-inventory-with-reviewed-findings-retained')) {
      throw new Error('Source scan summary contains a duplicate or unreviewed finding, or mismatches the scanner exit status');
    }
    return record;
  }).sort((a, b) => ascii(a.scope, b.scope));
  if (new Set(records.map(record => record.scope)).size !== 3) throw new Error('Source scan summary has duplicate scopes');
  return { records, sha256: hash(JSON.stringify(records)) };
}

export function appendScanSummary(record) {
  if (process.env.GITHUB_ACTIONS !== 'true') return;
  if (!process.env.GITHUB_STEP_SUMMARY || !process.env.RUNNER_TEMP) throw new Error('GitHub Actions did not provide its protected step summary path');
  const path = resolve(process.env.GITHUB_STEP_SUMMARY);
  const runnerTemp = resolve(process.env.RUNNER_TEMP);
  const relativePath = relative(runnerTemp, path);
  if (!relativePath || relativePath.startsWith('..')) throw new Error('Refusing an unsafe GitHub step summary path');
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Refusing an unsafe GitHub step summary path');
  const summary = Buffer.from(JSON.stringify(record), 'utf8');
  const encoded = summary.toString('base64');
  if (Buffer.byteLength(encoded) > 60 * 1024) throw new Error('Source scan annotation exceeds the safe GitHub message size');
  appendFileSync(path, `<!-- ${SCAN_SUMMARY_MARKER} ${encoded} -->\n`, 'utf8');
  if (process.env.KPANEL_SCAN_TRUSTED_CONTROL_SHA !== record.controlSha) return;
  if (!['production', 'selected', 'standalone'].includes(record.scope)) throw new Error('Invalid trusted source scan annotation scope');
  const title = SCAN_ANNOTATION_PREFIX + record.scope;
  const outputPath = resolve(process.env.KPANEL_SCAN_ANNOTATION_OUTPUT ?? '');
  const outputRelativePath = relative(runnerTemp, outputPath);
  if (!outputRelativePath || outputRelativePath.startsWith('..')) throw new Error('Refusing an unsafe trusted scan annotation output path');
  let outputStat;
  try { outputStat = lstatSync(outputPath); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    appendFileSync(outputPath, '', { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    outputStat = lstatSync(outputPath);
  }
  if (outputStat.isSymbolicLink() || !outputStat.isFile()) throw new Error('Refusing an unsafe trusted scan annotation output file');
  const annotationBytes = Buffer.concat([Buffer.from([0]), deflateRawSync(summary)]);
  if (!inflateRawSync(annotationBytes.subarray(1), { maxOutputLength: 60 * 1024 }).equals(summary)) throw new Error('Source scan annotation compression did not round-trip');
  // shortcut: GitHub truncates check-run messages at 4096 bytes; move larger summaries to a workflow artifact.
  const annotation = annotationBytes.toString('base64');
  if (Buffer.byteLength(annotation) > 4096) throw new Error('Compressed source scan annotation exceeds GitHub\'s 4096-byte message limit');
  appendFileSync(outputPath, `::notice file=scripts/torrent-backport-baseline.mjs,line=1,title=${title}::${annotation}\n`, 'utf8');
}

async function githubCheckRunAnnotations(api, checkRunId, fetchJson) {
  const annotations = [];
  for (let page = 1; page <= 20; page++) {
    const result = await fetchJson(`${api}/check-runs/${checkRunId}/annotations?per_page=100&page=${page}`);
    if (!Array.isArray(result) || result.length > 100) throw new Error('Trusted CI check-run annotations response is invalid');
    annotations.push(...result);
    if (result.length < 100) return annotations;
  }
  throw new Error('Trusted CI check-run annotations exceed the bounded page limit');
}

function assertReviewedXNet(production, selected) {
  for (const modules of [production, selected]) {
    const entries = modules.filter(m => m.Path === XNET_MODULE);
    if (entries.length !== 1 || entries[0].Version !== XNET_FIXED_VERSION) {
      throw new Error('Both production and selected inventories must use the reviewed x/net version');
    }
  }
}

function validateBoundedFindings(policy) {
  const hasReviewedThriftAmplification = Array.isArray(policy.findings) && policy.findings.some(f => f.scope === 'selected'
    && f.kind === 'vulnerability' && f.id === 'CVE-2026-48586' && f.module === 'github.com/apache/thrift'
    && f.version === 'v0.12.0' && f.severity === 'HIGH' && f.disposition === 'not-in-production');
  if (!hasReviewedThriftAmplification || policy.findings.length !== 47) {
    throw new Error('Unexpected bounded scan scope');
  }
  const keys = new Set();
  for (const f of policy.findings) {
    const key = [f.scope, f.kind, f.id, f.module, f.version].join('|');
    if (!['selected', 'standalone'].includes(f.scope) || !['vulnerability', 'misconfiguration'].includes(f.kind)
        || !/^(?:CVE-\d{4}-\d+|GHSA-[a-z0-9-]+|DS-\d{4})$/.test(f.id ?? '')
        || !f.module || !/^v\d/.test(f.version ?? '') || !['HIGH', 'CRITICAL'].includes(f.severity)
        || !f.reason || !['not-in-production', 'superseded-by-selected-version', 'unused-upstream-development-recipe'].includes(f.disposition)
        || keys.has(key)) throw new Error('Invalid or duplicate bounded scan finding');
    keys.add(key);
  }
  for (const [id, severity] of PION_DTLS_ADVISORIES) {
    if (!policy.findings.some(f => f.scope === 'standalone' && f.kind === 'vulnerability'
        && f.id === id && f.module === PION_DTLS_MODULE && f.version === 'v3.0.3'
        && f.severity === severity && f.disposition === 'superseded-by-selected-version')) {
      throw new Error('The reviewed standalone Pion DTLS finding is missing: ' + id);
    }
  }
  for (const id of XNET_ADVISORIES) {
    if (!policy.findings.some(f => f.scope === 'standalone' && f.kind === 'vulnerability'
        && f.id === id && f.module === XNET_MODULE && f.version === 'v0.47.0'
        && f.severity === 'HIGH' && f.disposition === 'superseded-by-selected-version')) {
      throw new Error('The reviewed standalone x/net finding is missing: ' + id);
    }
  }
  for (const scope of ['selected', 'standalone']) {
    if (!policy.findings.some(f => f.scope === scope && f.kind === 'vulnerability'
        && f.id === GRPC_GATEWAY_ADVISORY && f.module === GRPC_GATEWAY_MODULE && f.version === 'v2.27.3'
        && f.severity === 'CRITICAL' && f.disposition === 'not-in-production')) {
      throw new Error('The reviewed grpc-gateway finding is missing: ' + scope);
    }
  }
  if (policy.findings.filter(f => f.scope === 'selected' && f.kind === 'vulnerability').length !== 12
      || policy.findings.filter(f => f.scope === 'standalone' && f.kind === 'vulnerability').length !== 33
      || policy.findings.filter(f => f.scope === 'standalone' && f.kind === 'misconfiguration').length !== 2) throw new Error('Unexpected bounded scan finding kinds');
}

export async function loadTrustedScanObservationReceipt(repo, policy, { fetchJson = githubJson, environment = process.env } = {}) {
  const observation = policy.review?.scanObservation;
  if (!/^\d{1,20}$/.test(observation?.workflowRunId ?? '') || !/^[a-f0-9]{40}$/.test(observation?.candidateSha ?? '')) {
    throw new Error('Scan observation identity is invalid');
  }
  const receiptVersion = observation.receiptVersion ?? 1;
  if (receiptVersion === 1 && (observation.workflowRunId !== LEGACY_SCAN_RECEIPT.workflowRunId || observation.candidateSha !== LEGACY_SCAN_RECEIPT.candidateSha)) {
    throw new Error('Legacy scan receipt is restricted to the single reviewed bootstrap observation');
  }
  if (receiptVersion === 2 && (!/^\d{1,20}$/.test(observation.sourceWorkflowRunId ?? '')
      || !/^\d{1,20}$/.test(observation.checkRunId ?? ''))) throw new Error('Trusted source observation run identity is invalid');
  if (receiptVersion !== 1 && receiptVersion !== 2) throw new Error('Unsupported scan observation receipt version');
  const slug = canonicalRepositorySlug(repo, environment);
  const api = `https://api.github.com/repos/${slug}`;
  const [run, jobsPayload] = await Promise.all([
    fetchJson(`${api}/actions/runs/${observation.workflowRunId}`),
    fetchJson(`${api}/actions/runs/${observation.workflowRunId}/jobs?per_page=100`),
  ]);
  const workflowPath = receiptVersion === 2 ? TRUSTED_OBSERVATION_WORKFLOW_PATH : SCAN_WORKFLOW_PATH;
  const workflowName = receiptVersion === 2 ? TRUSTED_OBSERVATION_WORKFLOW_NAME : SCAN_WORKFLOW_NAME;
  const jobName = receiptVersion === 2 ? TRUSTED_SCAN_JOB_NAME : SCAN_JOB_NAME;
  const scanStepName = receiptVersion === 2 ? TRUSTED_SCAN_STEP_NAME : SCAN_STEP_NAME;
  const jobs = Array.isArray(jobsPayload.jobs) ? jobsPayload.jobs.filter(job => job.name === jobName) : [];
  const job = jobs.length === 1 ? jobs[0] : undefined;
  const steps = Array.isArray(job?.steps) ? job.steps.filter(step => step.name === scanStepName) : [];
  const step = steps.length === 1 ? steps[0] : undefined;
  const candidatePolicy = JSON.parse(execFileSync('git', ['show', `${observation.candidateSha}:scripts/torrent-backport-scan-scope.json`], { cwd: repo, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
  const scannedScopeSha256 = scanScopeInputsSha256(candidatePolicy, receiptVersion);
  if (scanScopeInputsSha256(policy, receiptVersion) !== scannedScopeSha256) throw new Error('Trusted CI run scanned a different scan scope');
  const controlSha = receiptVersion === 2 ? run.head_sha : '';
  const workflowFileSha256 = trustedScanWorkflowSha256(repo, observation.candidateSha, receiptVersion, controlSha);
  let sourceRun, workflowMetadata;
  if (receiptVersion === 2) {
    [sourceRun, workflowMetadata] = await Promise.all([
      fetchJson(`${api}/actions/runs/${observation.sourceWorkflowRunId}`),
      fetchJson(`${api}/actions/workflows?per_page=100`),
    ]);
  }
  const receipt = {
    receiptVersion,
    workflowRunId: observation.workflowRunId,
    sourceWorkflowRunId: receiptVersion === 2 ? observation.sourceWorkflowRunId : undefined,
    controlSha: receiptVersion === 2 ? controlSha : undefined,
    workflowName: run.name,
    workflowId: run.workflow_id,
    workflowPath: run.path,
    event: run.event,
    runAttempt: run.run_attempt,
    status: run.status,
    conclusion: run.conclusion,
    candidateSha: receiptVersion === 2 ? observation.candidateSha : run.head_sha,
    createdAt: run.created_at,
    job: job && { id: String(job.id), runId: String(job.run_id), headSha: job.head_sha, name: job.name, status: job.status, conclusion: job.conclusion },
    scanStep: step && { name: step.name, status: step.status, conclusion: step.conclusion, startedAt: step.started_at, completedAt: step.completed_at },
    scannedScopeSha256,
    workflowFileSha256,
  };
  const invalidCommonRun = run.id !== Number(observation.workflowRunId)
      || !Number.isInteger(run.run_attempt) || run.run_attempt < 1
      || run.status !== 'completed' || run.conclusion !== 'success'
      || jobsPayload.total_count !== jobsPayload.jobs?.length
      || job?.run_id !== run.id || job?.status !== 'completed' || job?.conclusion !== 'success'
      || step?.status !== 'completed' || step?.conclusion !== 'success'
      || !trustedScanTimeOrderValid(run.created_at, step?.started_at, step?.completed_at, policy.observedAt);
  if (invalidCommonRun) {
    throw new Error('Trusted GitHub scan receipt does not prove a successful exact-scope scan on the reviewed completion UTC date with valid chronology');
  }
  if (receiptVersion === 1 && (run.workflow_id !== SCAN_WORKFLOW_ID || String(run.path).split('@')[0] !== workflowPath
      || run.name !== workflowName || run.event !== 'push' || !/^release\//.test(run.head_branch ?? '')
      || run.head_sha !== observation.candidateSha || job?.head_sha !== observation.candidateSha)) {
    throw new Error('Trusted GitHub CI receipt is not bound to the reviewed legacy candidate');
  }
  if (receiptVersion === 2) {
    const workflowMatches = workflowMetadata.total_count === workflowMetadata.workflows?.length && Array.isArray(workflowMetadata.workflows)
      ? workflowMetadata.workflows.filter(item => String(item.path).split('@')[0] === workflowPath) : [];
    const trustedWorkflow = workflowMatches.length === 1 ? workflowMatches[0] : undefined;
    if (!trustedWorkflow || trustedWorkflow.id !== run.workflow_id || trustedWorkflow.name !== workflowName || trustedWorkflow.state !== 'active'
        || String(run.path).split('@')[0] !== workflowPath || run.name !== workflowName || run.event !== 'workflow_run'
        || run.head_branch !== 'main' || !/^[a-f0-9]{40}$/.test(controlSha ?? '') || job?.head_sha !== controlSha) {
      throw new Error('Trusted source observation did not run from the active default-branch workflow');
    }
    if (sourceRun?.id !== Number(observation.sourceWorkflowRunId) || sourceRun.workflow_id !== SCAN_WORKFLOW_ID
        || String(sourceRun.path).split('@')[0] !== SCAN_WORKFLOW_PATH || sourceRun.name !== SCAN_WORKFLOW_NAME
        || sourceRun.event !== 'push' || !/^release\//.test(sourceRun.head_branch ?? '')
        || sourceRun.status !== 'completed' || sourceRun.conclusion !== 'success' || sourceRun.head_sha !== observation.candidateSha) {
      throw new Error('Trusted source observation does not reference a successful release-branch CI run for the candidate');
    }
  }
  if (receiptVersion === 2) {
    const check = await fetchJson(`${api}/check-runs/${job.id}`);
    if (String(check.id) !== String(job.id) || check.name !== jobName || check.head_sha !== controlSha
        || check.status !== 'completed' || check.conclusion !== 'success') throw new Error('Trusted source scan check-run identity is invalid');
    const annotations = await githubCheckRunAnnotations(api, check.id, fetchJson);
    const normalized = normalizeScanAnnotations(annotations, policy, {
      sourceManifestSha256: policy.sourceManifestSha256, selectedGraphSha256: policy.selectedGraphSha256,
      buildTargetFilesSha256: policy.buildTargetFilesSha256, closureSha256: policy.closureSha256,
      firstPartySourceSha256: policy.firstPartySourceSha256,
    }, { candidateSha: observation.candidateSha, sourceWorkflowRunId: observation.sourceWorkflowRunId, controlSha });
    Object.assign(receipt, { checkRunId: String(check.id), scanAnnotationsSha256: normalized.sha256, scanAnnotations: normalized.records });
    if (observation.checkRunId !== receipt.checkRunId || observation.workflowFileSha256 !== workflowFileSha256
        || observation.scanAnnotationsSha256 !== receipt.scanAnnotationsSha256) throw new Error('Trusted check-run annotations do not match the bound observation');
  } else if (receiptVersion !== 1) throw new Error('Unsupported scan observation receipt version');
  const receiptSha256 = scanObservationReceiptSha256(receipt);
  if (receiptSha256 !== observation.receiptSha256) throw new Error('Trusted GitHub scan receipt does not match its reviewed digest');
  const independentReview = trustedIndependentReview(repo, observation.candidateSha, policy);
  return { ...receipt, receiptSha256, independentReview };
}

export function validateScanScope(policy, identity, now = new Date(), receipt, { observationOnly = false } = {}) {
  const date = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return NaN;
    const parsed = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value ? parsed : NaN;
  };
  const observed = date(policy.observedAt), expires = date(policy.expiresAt);
  const nowMs = now.getTime();
  if (policy.schemaVersion !== 1 || !Number.isFinite(observed) || !Number.isFinite(expires)
      || expires <= observed || !Number.isFinite(nowMs) || nowMs < observed || nowMs >= expires
      || expires - observed > 14 * 86400000) throw new Error('Scan scope is not within its reviewed observation window');
  if (policy.sourceManifestSha256 !== SOURCE_MANIFEST_SHA256 || policy.sourceManifestSha256 !== identity.sourceManifestSha256
      || (!observationOnly && (policy.closureSha256 !== identity.closureSha256 || !/^[a-f0-9]{64}$/.test(policy.closureSha256 ?? '')
        || policy.selectedGraphSha256 !== identity.selectedGraphSha256
        || policy.firstPartySourceSha256 !== identity.firstPartySourceSha256 || !/^[a-f0-9]{64}$/.test(policy.firstPartySourceSha256 ?? '')
        || JSON.stringify(policy.buildTargetFilesSha256) !== JSON.stringify(identity.buildTargetFilesSha256)))) throw new Error('Scan scope source, targets or closure changed');
  validateBoundedFindings(policy);
  if (observationOnly) return { observationOnly: true };
  const observation = policy.review?.scanObservation;
  if (policy.review?.state !== 'reviewed' || !policy.owner || !policy.review.reviewerRole
      || !/^[a-f0-9]{64}$/.test(policy.review.evidenceSha256 ?? '')
      || observation?.observedAt !== policy.observedAt || observation?.expiresAt !== policy.expiresAt
      || !/^\d{1,20}$/.test(observation?.workflowRunId ?? '')
      || !/^[a-f0-9]{40}$/.test(observation?.candidateSha ?? '')
      || ((observation?.receiptVersion ?? 1) === 2 && !/^\d{1,20}$/.test(observation?.sourceWorkflowRunId ?? ''))
      || !/^[a-f0-9]{64}$/.test(observation?.receiptSha256 ?? '')
      || observation.bindingSha256 !== scanScopeObservationBindingSha256(policy, identity)) {
    throw new Error('Scan scope requires independent review bound to its exact observation window and scan');
  }
  const independentReview = receipt?.independentReview;
  const receiptVersion = observation?.receiptVersion ?? 1;
  const expectedWorkflowName = receiptVersion === 2 ? TRUSTED_OBSERVATION_WORKFLOW_NAME : SCAN_WORKFLOW_NAME;
  const expectedWorkflowPath = receiptVersion === 2 ? TRUSTED_OBSERVATION_WORKFLOW_PATH : SCAN_WORKFLOW_PATH;
  const expectedJobName = receiptVersion === 2 ? TRUSTED_SCAN_JOB_NAME : SCAN_JOB_NAME;
  const expectedStepName = receiptVersion === 2 ? TRUSTED_SCAN_STEP_NAME : SCAN_STEP_NAME;
  const expectedEvent = receiptVersion === 2 ? 'workflow_run' : 'push';
  if (!receipt || receipt.workflowRunId !== observation.workflowRunId || receipt.workflowName !== expectedWorkflowName
      || receipt.status !== 'completed' || receipt.conclusion !== 'success' || receipt.candidateSha !== observation.candidateSha
      || receipt.job?.name !== expectedJobName || receipt.job.status !== 'completed' || receipt.job.conclusion !== 'success'
      || receipt.scanStep?.name !== expectedStepName || receipt.scanStep.status !== 'completed' || receipt.scanStep.conclusion !== 'success'
      || !trustedScanTimeOrderValid(receipt.createdAt, receipt.scanStep.startedAt, receipt.scanStep.completedAt, policy.observedAt)
      || receipt.scannedScopeSha256 !== scanScopeInputsSha256(policy, receiptVersion)
      || receipt.receiptVersion !== receiptVersion || receipt.workflowPath !== expectedWorkflowPath
      || (receiptVersion === 1 && (receipt.workflowId !== SCAN_WORKFLOW_ID || receipt.event !== 'push'))
      || (receiptVersion === 2 && (!Number.isInteger(receipt.workflowId) || receipt.event !== expectedEvent
        || receipt.sourceWorkflowRunId !== observation.sourceWorkflowRunId || !/^[a-f0-9]{40}$/.test(receipt.controlSha ?? '')
        || receipt.job?.headSha !== receipt.controlSha || receipt.job?.runId !== observation.workflowRunId))
      || !/^[a-f0-9]{64}$/.test(receipt.workflowFileSha256 ?? '')
      || (receiptVersion === 2 && (receipt.checkRunId !== observation.checkRunId || receipt.scanAnnotationsSha256 !== observation.scanAnnotationsSha256
        || receipt.workflowFileSha256 !== observation.workflowFileSha256 || String(receipt.job?.id) !== observation.checkRunId
        || !Array.isArray(receipt.scanAnnotations) || receipt.scanAnnotations.length !== 3
        || hash(JSON.stringify(receipt.scanAnnotations)) !== receipt.scanAnnotationsSha256))
      || receipt.receiptSha256 !== scanObservationReceiptSha256(receipt) || receipt.receiptSha256 !== observation.receiptSha256
      || independentReview?.result !== 'PASS' || independentReview.bindingSha256 !== observation.bindingSha256
      || independentReview.evidenceSha256 !== policy.review.evidenceSha256
      || !['claude', 'codex', 'gemini', 'qwen', 'deepseek', 'copilot'].includes(independentReview.reviewer)
      || !['claude', 'codex', 'gemini', 'qwen', 'deepseek', 'copilot'].includes(independentReview.author)
      || ((independentReview.reviewer === independentReview.author) !== Boolean(independentReview.fallback))) {
    throw new Error('Scan scope requires the trusted successful CI receipt and a review commit bound to that receipt');
  }
}

export function verifyScanReport(report, inventory, exitCode, scope, policy, production, selected) {
  if (!['production', 'selected', 'standalone'].includes(scope) || ![0, 1].includes(exitCode)
      || report.SchemaVersion !== 2 || report.ArtifactType !== 'filesystem' || report.ArtifactName !== '/inventory'
      || !Array.isArray(report.Results) || !report.Results.length || report.Error || report.Errors) throw new Error('Invalid scanner report or exit status');
  const expected = new Map(inventory.map(m => [m.Path, version(m.Version)]));
  if (!expected.size || expected.size !== inventory.length) throw new Error('Invalid expected scanner inventory');
  const found = new Map();
  const findings = [];
  let manifests = 0, configurations = 0;
  const rootName = scope === 'standalone' ? MODULE : `kpanel.local/diagnostics/${scope}`;
  for (const result of report.Results) {
    if (result.Error || result.Errors || result.Secrets?.length || result.SuppressedFindings?.length) throw new Error('Unexpected scanner result');
    if (result.Type === 'gomod') {
      if (++manifests !== 1 || result.Class !== 'lang-pkgs' || result.Target !== 'go.mod' || !Array.isArray(result.Packages) || result.Misconfigurations?.length) throw new Error('Invalid Go inventory target');
      let roots = 0;
      for (const p of result.Packages) {
        if (p.Name === rootName && !p.Version && p.Relationship === 'root') { if (++roots > 1) throw new Error('Duplicate inventory root'); continue; }
        if (!expected.has(p.Name) || expected.get(p.Name) !== version(p.Version) || found.has(p.Name)) throw new Error('Scanner package inventory differs from the resolved modules');
        found.set(p.Name, version(p.Version));
      }
      for (const f of result.Vulnerabilities ?? []) {
        if (!expected.has(f.PkgName) || expected.get(f.PkgName) !== version(f.InstalledVersion)) throw new Error('Finding is outside scanner inventory');
        findings.push({ kind: 'vulnerability', id: f.VulnerabilityID, module: f.PkgName, version: 'v' + version(f.InstalledVersion), severity: f.Severity });
      }
    } else if (scope === 'standalone' && result.Type === 'dockerfile' && result.Target === 'Dockerfile') {
      if (++configurations !== 1 || result.Class !== 'config' || result.Vulnerabilities?.length || result.Packages?.length) throw new Error('Invalid standalone configuration result');
      for (const f of result.Misconfigurations ?? []) {
        if (f.Status !== 'FAIL') throw new Error('Unexpected configuration finding status');
        findings.push({ kind: 'misconfiguration', id: f.ID, module: MODULE, version: VERSION, severity: f.Severity });
      }
    } else throw new Error('Unexpected scanner target');
  }
  if (manifests !== 1 || found.size !== expected.size || configurations !== (scope === 'standalone' ? 1 : 0)) throw new Error('Scanner inventory is incomplete');
  if (findings.some(f => !['HIGH', 'CRITICAL'].includes(f.severity)) || exitCode !== (findings.length ? 1 : 0)) throw new Error('Scanner findings and actual exit status disagree');
  if (scope === 'production' && findings.length) throw new Error('Production dependency vulnerabilities block release');
  const productionNames = new Set(production.map(m => m.Path));
  const selectedVersions = new Map(selected.map(m => [m.Path, m.Version]));
  const keys = new Set();
  for (const f of findings) {
    const key = [f.kind, f.id, f.module, f.version].join('|');
    if (keys.has(key)) throw new Error('Duplicate scanner finding');
    keys.add(key);
    const allowed = policy.findings.find(a => a.scope === scope && a.kind === f.kind && a.id === f.id && a.module === f.module && a.version === f.version && a.severity === f.severity);
    if (!allowed) throw new Error('Unreviewed scanner finding: ' + key);
    if (f.kind === 'misconfiguration') {
      if (allowed.disposition !== 'unused-upstream-development-recipe') throw new Error('Invalid development recipe disposition');
    } else if (allowed.disposition === 'not-in-production') {
      if (productionNames.has(f.module)) throw new Error('Previously nonproduction module is now in production');
    } else if (allowed.disposition === 'superseded-by-selected-version') {
      const selectedVersion = selectedVersions.get(f.module);
      if (scope !== 'standalone' || !selectedVersion || selectedVersion === f.version) throw new Error('Standalone finding is not superseded by the selected version');
      if (XNET_ADVISORIES.has(f.id) && f.module === XNET_MODULE) assertReviewedXNet(production, selected);
      if (PION_DTLS_ADVISORIES.has(f.id) && f.module === PION_DTLS_MODULE && selectedVersion !== PION_DTLS_FIXED_VERSION) {
        throw new Error('The standalone Pion DTLS finding requires the reviewed fixed selected version');
      }
    } else throw new Error('Invalid vulnerability disposition');
  }
  return { scope, actualScannerExitCode: exitCode, packageCount: found.size, findingsRetained: findings,
    disposition: scope === 'production' ? 'production-scan-passed' : 'complete-inventory-with-reviewed-findings-retained' };
}

export function baselineMod(source) {
  if (!new RegExp('^[ \\t]*(?:require[ \\t]+)?github\\.com/anacrolix/torrent[ \\t]+' + VERSION.replaceAll('.', '\\.') + '[ \\t]*\\r?$', 'm').test(source)
      || /^replace\s+github\.com\/anacrolix\/torrent\b/m.test(source)) throw new Error('Expected the exact unmodified upstream torrent version');
  return source;
}

export function parseModuleJSON(text) {
  const values = [];
  let depth = 0, start = -1, quoted = false, escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === '{') { if (depth++ === 0) start = i; }
    else if (c === '}') {
      if (--depth < 0) throw new Error('Malformed module graph');
      if (depth === 0) values.push(JSON.parse(text.slice(start, i + 1)));
    } else if (depth === 0 && !/\s/.test(c)) throw new Error('Malformed module graph');
  }
  if (depth || quoted || !values.length) throw new Error('Incomplete module graph');
  return values;
}

export function verifyModuleDeclarations(actual, baseline) {
  if ((actual.Replace ?? []).length || actual.Require?.filter(r => r.Path === MODULE && r.Version === VERSION).length !== 1) throw new Error('Unexpected torrent module declaration');
  const normalizeEmptyReplace = declaration => {
    const normalized = { ...declaration };
    const absent = normalized.Replace === undefined || normalized.Replace === null;
    if (!absent && !Array.isArray(normalized.Replace)) throw new Error('Invalid replacement declarations');
    // Go 1.27.4 omits an empty Replace field; null and [] are equivalent here.
    // No other field is normalized: every remaining declaration must match exactly.
    if (absent || normalized.Replace.length === 0) delete normalized.Replace;
    return normalized;
  };
  if (JSON.stringify(normalizeEmptyReplace(actual)) !== JSON.stringify(normalizeEmptyReplace(baseline))) throw new Error('Baseline changed other module declarations');
}

export function verifyModuleGraphs(actual, baseline) {
  for (const graph of [actual, baseline]) {
    if (graph.some(m => !m.Path || m.Error || m.Replace) || new Set(graph.map(m => m.Path)).size !== graph.length) throw new Error('Invalid module graph');
  }
  const current = actual.find(m => m.Path === MODULE);
  const original = baseline.find(m => m.Path === MODULE);
  if (current?.Version !== VERSION || current.Replace
      || original?.Version !== VERSION || original.Replace) throw new Error('Torrent baseline identity mismatch');
  const normalized = graph => graph.map(m => ({ Path: m.Path, Version: m.Version ?? '',
    ...(m.Path !== MODULE && m.Replace ? { Replace: { Path: m.Replace.Path, Version: m.Replace.Version ?? '' } } : {}) }))
    .sort((a, b) => a.Path.localeCompare(b.Path));
  if (JSON.stringify(normalized(actual)) !== JSON.stringify(normalized(baseline))) throw new Error('Baseline changed the dependency graph');
  return hash(JSON.stringify(normalized(baseline)));
}

function validateUpstreamDeclarations(repo, environment) {
  baselineMod(readFileSync(join(repo, 'go.mod'), 'utf8'));
  const declarations = JSON.parse(go(['mod', 'edit', '-json'], repo, moduleEnvironment(undefined, environment)));
  verifyModuleDeclarations(declarations, declarations);
  const sumLine = `${MODULE} ${VERSION} ${MODULE_SUM}`;
  if (readFileSync(join(repo, 'go.sum'), 'utf8').split(/\r?\n/).filter(line => line === sumLine).length !== 1) throw new Error('Upstream torrent checksum declaration mismatch');
  return { module: MODULE, version: VERSION, source: 'unmodified-upstream', moduleSum: MODULE_SUM,
    sourceManifestSha256: SOURCE_MANIFEST_SHA256 };
}

function upstreamDownload(repo, env) {
  const item = JSON.parse(go(['mod', 'download', '-json', MODULE + '@' + VERSION], repo, env));
  if (item.Path !== MODULE || item.Version !== VERSION || item.Sum !== MODULE_SUM || !item.Dir || !item.Zip) throw new Error('Upstream torrent archive identity mismatch');
  return item;
}

export function verifyUpstream(repo, { offline = false, environment = process.env } = {}) {
  const provenance = validateUpstreamDeclarations(repo, environment);
  const env = moduleEnvironment(undefined, offline ? { ...environment, GOPROXY: 'off', GOSUMDB: 'off' } : environment);
  const download = upstreamDownload(repo, env);
  go(['mod', 'verify'], repo, env);
  return { provenance: { ...provenance, archiveSha256: hash(readFileSync(download.Zip)) }, directory: download.Dir };
}

// Governance preflight is offline and fails if the pinned archive has not yet
// been fetched or the local extracted module has been modified.
export function validateBackport(repo, environment = process.env) {
  return verifyUpstream(repo, { offline: true, environment }).provenance;
}

export function moduleEnvironment(modfile, environment = process.env) {
  if (/(?:^|\s)["']?-mod(?:file)?(?:=|\s|$)/.test(environment.GOFLAGS ?? '')) throw new Error('Conflicting GOFLAGS module override');
  if (modfile && /["\r\n]/.test(modfile)) throw new Error('Unsupported module-file path');
  // Go's quoted.Split only recognizes a quote at the start of the entire argument.
  return { ...environment, GOWORK: 'off', GOFLAGS: [environment.GOFLAGS ?? '', '-mod=readonly',
    ...(modfile ? [`"-modfile=${modfile.replaceAll('\\', '/')}"`] : [])].join(' ').trim() };
}

function go(args, cwd, env) {
  return execFileSync('go', args, { cwd, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
}

function prepare(repo, directory, basename) {
  if (!lstatSync(directory).isDirectory() || lstatSync(directory).isSymbolicLink() || readdirSync(directory).length) throw new Error('Baseline directory must be empty and private');
  const { provenance } = verifyUpstream(repo);
  const sourceMod = readFileSync(join(repo, 'go.mod'), 'utf8');
  const sourceSum = readFileSync(join(repo, 'go.sum'));
  const modfile = join(directory, basename + '.mod');
  const sumfile = join(directory, basename + '.sum');
  writeFileSync(modfile, baselineMod(sourceMod), { flag: 'wx', mode: 0o600 });
  writeFileSync(sumfile, sourceSum, { flag: 'wx', mode: 0o600 });
  const initial = { sourceMod: hash(sourceMod), sourceSum: hash(sourceSum), baselineMod: hash(readFileSync(modfile)), baselineSum: hash(readFileSync(sumfile)) };
  const actualEnvironment = moduleEnvironment();
  const baselineEnvironment = moduleEnvironment(modfile);
  const actualMod = JSON.parse(go(['mod', 'edit', '-json'], repo, actualEnvironment));
  const originalMod = JSON.parse(go(['mod', 'edit', '-json', '-modfile=' + modfile], repo, actualEnvironment));
  verifyModuleDeclarations(actualMod, originalMod);
  const actualGraph = go(['list', '-m', '-json', 'all'], repo, actualEnvironment);
  const originalGraph = go(['list', '-m', '-json', 'all'], repo, baselineEnvironment);
  const graphSha256 = verifyModuleGraphs(parseModuleJSON(actualGraph), parseModuleJSON(originalGraph));
  const unchanged = () => {
    const current = { sourceMod: hash(readFileSync(join(repo, 'go.mod'))), sourceSum: hash(readFileSync(join(repo, 'go.sum'))), baselineMod: hash(readFileSync(modfile)), baselineSum: hash(readFileSync(sumfile)) };
    if (JSON.stringify(initial) !== JSON.stringify(current)) throw new Error('Scanner changed the module manifests');
  };
  unchanged();
  console.log(JSON.stringify({ torrentBaseline: 'qualified-upstream-version-coverage', module: MODULE, version: VERSION,
    graphSha256, sourceManifestSha256: provenance.sourceManifestSha256, ...initial }));
  return { environment: baselineEnvironment, unchanged, actualGraph, originalGraph, graphSha256, initial, modfile };
}

function buildTargetHashes(repo) {
  // Git checkouts on Windows may use CRLF; bind the exact UTF-8 source with LF line endings.
  return Object.fromEntries(BUILD_FILES.map(file => [file, hash(readFileSync(join(repo, file), 'utf8').replaceAll('\r\n', '\n'))]));
}

function evidence(label, raw, exitCode = 0) {
  console.log(JSON.stringify({ rawEvidence: label, sha256: hash(raw), bytes: Buffer.byteLength(raw), exitCode, raw }));
}

function assertTrustedScanCheckout(candidateRepo) {
  const controlSha = process.env.KPANEL_SCAN_TRUSTED_CONTROL_SHA;
  if (!controlSha) return;
  const candidateSha = process.env.KPANEL_SCAN_CANDIDATE_SHA;
  const sourceRunId = process.env.KPANEL_SCAN_SOURCE_RUN_ID;
  if (!/^[a-f0-9]{40}$/.test(controlSha) || !/^[a-f0-9]{40}$/.test(candidateSha ?? '')
      || !/^\d{1,20}$/.test(sourceRunId ?? '')) throw new Error('Trusted scan workflow identity inputs are invalid');
  const checkedOutControl = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  const checkedOutCandidate = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: candidateRepo, encoding: 'utf8' }).trim();
  if (checkedOutControl !== controlSha || checkedOutCandidate !== candidateSha) {
    throw new Error('Trusted source scan checkouts do not match the main control and exact candidate SHAs');
  }
  assertScanCheckoutClean(candidateRepo);
}

function packageOutput(repo, args, env, label) {
  const result = spawnSync('go', args, { cwd: repo, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  evidence(label + '.stdout', result.stdout ?? '', result.status);
  evidence(label + '.stderr', result.stderr ?? '', result.status);
  if (result.error || result.signal || result.status !== 0) throw new Error('Production dependency inspection failed: ' + label);
  return result.stdout;
}

async function scanInventories(repo, directory, scanMode = 'strict', token) {
  if (!['strict', 'observe'].includes(scanMode)) throw new Error('Invalid source scan validation mode');
  assertTrustedScanCheckout(repo);
  const observationOnly = scanMode === 'observe';
  const policy = JSON.parse(readFileSync(join(repo, 'scripts/torrent-backport-scan-scope.json'), 'utf8'));
  const trustedReceipt = observationOnly ? null : await loadTrustedScanObservationReceipt(repo, policy, { fetchJson: scanReceiptReader(token) });
  const baseline = prepare(repo, directory, 'baseline');
  evidence('selected.actual', baseline.actualGraph);
  evidence('selected.original', baseline.originalGraph);
  const actual = parseModuleJSON(baseline.actualGraph), original = parseModuleJSON(baseline.originalGraph);
  if (actual.filter(m => m.Main && m.Path === MAIN_MODULE).length !== 1 || actual.some(m => m.Replace)) throw new Error('Unexpected scanner graph replacement or main module');
  const selected = original.filter(m => !m.Main).map(({ Path, Version }) => ({ Path, Version })).sort((a, b) => ascii(a.Path, b.Path));
  const scanEnvironment = { ...process.env };
  delete scanEnvironment.GOVERNANCE_CI_TOKEN;
  delete scanEnvironment.GH_TOKEN;
  delete scanEnvironment.GITHUB_TOKEN;
  const environment = { ...scanEnvironment, GOFLAGS: '', GOWORK: 'off', GOTOOLCHAIN: 'local', CGO_ENABLED: '0', GOAMD64: 'v1', GOARM64: 'v8.0', GOEXPERIMENT: '' };
  if (go(['env', 'GOVERSION'], repo, environment).trim() !== GO_VERSION) throw new Error('Production inventory requires the fixed Go toolchain');
  const rows = [], union = new Map();
  for (const target of productionTargets) {
    const env = { ...environment, GOOS: target.goos, GOARCH: target.goarch };
    const args = ['list', '-deps', '-json=ImportPath,Name,Standard,Module,Dir,GoFiles,Error,DepsErrors,Incomplete', ...target.targets];
    const current = productionClosure(parseModuleJSON(packageOutput(repo, args, moduleEnvironment(undefined, env), `${target.goos}-${target.goarch}.actual`)), target, actual);
    const conservative = productionClosure(parseModuleJSON(packageOutput(repo, args, moduleEnvironment(baseline.modfile, env), `${target.goos}-${target.goarch}.original`)), target, original);
    if (JSON.stringify(current) !== JSON.stringify(conservative)) throw new Error('Original-version production closure differs from actual source');
    rows.push(current.row);
    for (const m of current.modules) union.set(m.Path, m);
  }
  const production = [...union.values()].sort((a, b) => ascii(a.Path, b.Path));
  assertReviewedXNet(production, selected);
  if (!production.some(m => m.Path === MODULE && m.Version === VERSION)) throw new Error('Production inventory lost the torrent identity');
  const standaloneDir = verifyUpstream(repo).directory;
  const standaloneMod = JSON.parse(go(['mod', 'edit', '-json', '-modfile=' + join(standaloneDir, 'go.mod')], repo, moduleEnvironment()));
  if (standaloneMod.Module?.Path !== MODULE || standaloneMod.Replace?.length) throw new Error('Unexpected standalone module declarations');
  const standalone = standaloneMod.Require.map(({ Path, Version }) => ({ Path, Version })).sort((a, b) => ascii(a.Path, b.Path));
  const sources = firstPartySources(repo);
  const sourceFiles = new Set(sources.files.map(f => f.path));
  for (const p of rows.flatMap(r => r.packages).filter(p => p.module === MAIN_MODULE)) {
    if (p.goFiles.some(file => !sourceFiles.has(p.sourceDirectory + '/' + file))) throw new Error('Production GoFiles are missing from the first-party source inventory');
  }
  const identity = { sourceManifestSha256: SOURCE_MANIFEST_SHA256, selectedGraphSha256: baseline.graphSha256,
    buildTargetFilesSha256: buildTargetHashes(repo), closureSha256: hash(JSON.stringify(rows)), firstPartySourceSha256: sources.sha256 };
  validateScanScope(policy, identity, new Date(), trustedReceipt, { observationOnly });
  const inventories = { selected, production, standalone };
  for (const scope of ['selected', 'production', 'standalone']) {
    const destination = join(directory, scope); mkdirSync(destination, { mode: 0o700 });
    if (scope === 'standalone') {
      for (const file of ['go.mod', 'go.sum', 'Dockerfile']) writeFileSync(join(destination, file), readFileSync(join(standaloneDir, file)), { flag: 'wx', mode: 0o600 });
    } else writeFileSync(join(destination, 'go.mod'), scannerManifest(inventories[scope], scope), { flag: 'wx', mode: 0o600 });
  }
  baseline.unchanged();
  const record = { schemaVersion: 3, scanMode, identity, inventories, rows, firstPartySources: sources.files, sourceManifests: { mod: baseline.initial.sourceMod, sum: baseline.initial.sourceSum },
    policySha256: hash(readFileSync(join(repo, 'scripts/torrent-backport-scan-scope.json'))),
    scanObservationReceiptSha256: trustedReceipt?.receiptSha256 ?? '',
    trustedReceiptFingerprint: trustedReceipt ? hash(JSON.stringify(trustedReceipt)) : '', trustedReceipt,
    manifests: Object.fromEntries(Object.keys(inventories).map(scope => [scope, hash(readFileSync(join(directory, scope, 'go.mod')))])) };
  const raw = JSON.stringify(record);
  writeFileSync(join(directory, 'inventory.json'), raw, { flag: 'wx', mode: 0o600 });
  evidence('qualified-scan-inventory', raw);
}

function checkReport(repo, directory, scope, reportPath, exitCode, stderrPath, scanMode = 'strict') {
  if (!['strict', 'observe'].includes(scanMode)) throw new Error('Invalid source scan validation mode');
  assertTrustedScanCheckout(repo);
  const observationOnly = scanMode === 'observe';
  const record = JSON.parse(readFileSync(join(directory, 'inventory.json'), 'utf8'));
  const policyRaw = readFileSync(join(repo, 'scripts/torrent-backport-scan-scope.json'));
  const policy = JSON.parse(policyRaw);
  const trustedReceipt = record.trustedReceipt;
  verifyUpstream(repo);
  if (record.schemaVersion !== 3 || record.scanMode !== scanMode
      || (observationOnly ? (trustedReceipt !== null || record.trustedReceiptFingerprint !== '' || record.scanObservationReceiptSha256 !== '')
        : (!trustedReceipt || hash(JSON.stringify(trustedReceipt)) !== record.trustedReceiptFingerprint
          || record.scanObservationReceiptSha256 !== trustedReceipt.receiptSha256))
      || hash(policyRaw) !== record.policySha256
      || hash(readFileSync(join(repo, 'go.mod'), 'utf8')) !== record.sourceManifests.mod
      || hash(readFileSync(join(repo, 'go.sum'))) !== record.sourceManifests.sum
      || !record.inventories[scope] || hash(readFileSync(join(directory, scope, 'go.mod'))) !== record.manifests[scope]) throw new Error('Scan inputs changed');
  validateScanScope(policy, { ...record.identity, buildTargetFilesSha256: buildTargetHashes(repo), firstPartySourceSha256: firstPartySources(repo).sha256 }, new Date(), trustedReceipt, { observationOnly });
  const stderr = readFileSync(stderrPath, 'utf8');
  if (/(?:^|\s)(?:FATAL|ERROR)(?:\s|$)|"level"\s*:\s*"(?:fatal|error)"/im.test(stderr)) throw new Error('Scanner reported an operational error');
  const result = verifyScanReport(JSON.parse(readFileSync(reportPath, 'utf8')), record.inventories[scope], Number(exitCode), scope, policy, record.inventories.production, record.inventories.selected);
  const candidateSha = process.env.KPANEL_SCAN_CANDIDATE_SHA
    ?? execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  const summaryRecord = { schemaVersion: 1, scope, candidateSha,
    sourceWorkflowRunId: process.env.KPANEL_SCAN_SOURCE_RUN_ID ?? '',
    controlSha: process.env.KPANEL_SCAN_TRUSTED_CONTROL_SHA ?? '',
    scanScopeInputsSha256: scanScopeInputsSha256(policy), identity: record.identity,
    torrentScan: { ...result, findingsRetained: [...result.findingsRetained].sort((a, b) => ascii(JSON.stringify(a), JSON.stringify(b))) } };
  appendScanSummary(summaryRecord);
  console.log(JSON.stringify({ torrentScan: result, policySha256: record.policySha256, identity: record.identity }));
}

function run(command, args, cwd, env) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit', timeout: 15 * 60 * 1000, windowsHide: true });
  if (result.error || result.signal || result.status !== 0) throw new Error('Baseline command failed: ' + command + ' exit=' + result.status + ' ' + (result.error?.message ?? result.signal ?? ''));
}

export async function main(argv) {
  if (argv[0] === 'scan-inventories' && argv.length >= 2 && argv.length <= 5) {
    const repo = resolve(argv[3] ?? repoRoot);
    if (argv.length === 5 && (argv[4] !== '--github-read-stdin' || argv[2] !== 'strict' || repo !== repoRoot)) {
      throw new Error('Invalid credentialed source scan target or mode');
    }
    await scanInventories(repo, resolve(argv[1]), argv[2] ?? 'strict', argv.length === 5 ? readFileSync(0, 'utf8') : undefined);
    return;
  }
  if (argv[0] === 'check-report' && (argv.length === 6 || argv.length === 7 || argv.length === 8)) {
    checkReport(resolve(argv[7] ?? repoRoot), resolve(argv[1]), argv[2], resolve(argv[3]), argv[4], resolve(argv[5]), argv[6] ?? 'strict');
    return;
  }
  if (argv[0] === 'manifest' && argv.length === 2) {
    const directory = resolve(argv[1]);
    // Go expects go.mod/go.sum; the helper's alternate basename is used for govulncheck.
    prepare(repoRoot, directory, 'go');
    return;
  }
  if (argv[0] !== 'govuln' || argv.length !== 1) throw new Error('usage: torrent-backport-baseline.mjs govuln|manifest DIRECTORY|scan-inventories DIRECTORY [strict|observe] [REPOSITORY]|check-report DIRECTORY SCOPE REPORT EXIT STDERR [strict|observe] [REPOSITORY]');
  const directory = mkdtempSync(join(tmpdir(), 'kpanel-torrent-baseline-'));
  try {
    const baseline = prepare(repoRoot, directory, 'baseline');
    const makefile = readFileSync(join(repoRoot, 'Makefile'), 'utf8');
    const pins = [...new Set([...makefile.matchAll(/govulncheck@(v\d+\.\d+\.\d+)/g)].map(m => m[1]))];
    if (pins.length !== 1) throw new Error('Expected one fixed govulncheck version in Makefile');
    const bin = join(directory, 'bin');
    mkdirSync(bin, { mode: 0o700 });
    run('go', ['install', 'golang.org/x/vuln/cmd/govulncheck@' + pins[0]], repoRoot,
      { ...process.env, GOWORK: 'off', GOFLAGS: '', GOTOOLCHAIN: GOVULN_GO_TOOLCHAIN, GOBIN: bin });
    const scanner = join(bin, 'govulncheck' + (process.platform === 'win32' ? '.exe' : ''));
    console.log('torrent_baseline_govuln=start tool=' + pins[0] + ' tool_sha256=' + hash(readFileSync(scanner)));
    run(scanner, ['./...'], repoRoot, { ...baseline.environment, GOTOOLCHAIN: GOVULN_GO_TOOLCHAIN });
    baseline.unchanged();
    console.log('torrent_baseline_govuln=pass coverage=verified-upstream-version');
  } finally {
    // The path is created in this invocation, outside the checkout; never accept a caller path here.
    if (resolve(directory).startsWith(resolve(tmpdir()) + (process.platform === 'win32' ? '\\' : '/'))) rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { process.stderr.write('torrent_baseline=fail ' + error.message + '\n'); process.exitCode = 1; });
}
