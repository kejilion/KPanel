import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const dockerfile = readFileSync(resolve(import.meta.dirname, '..', '..', 'packaging', 'release-runner', 'Dockerfile'), 'utf8');

test('release runner pins bases and direct packages and keeps npm executable', () => {
  assert.match(dockerfile, /^FROM node:26\.13\.1-alpine@sha256:[0-9a-f]{64} AS node-runtime$/m);
  assert.match(dockerfile, /^FROM golang:1\.27\.4-alpine@sha256:[0-9a-f]{64}$/m);
  assert.match(dockerfile, /docker-cli=29\.9\.3-r1/);
  assert.match(dockerfile, /ca-certificates=20261020-r0/);
  assert.match(dockerfile, /git=2\.54\.1-r0/);
  for (const component of ['bash', 'build-base', 'ca-certificates', 'coreutils', 'docker-cli', 'docker-cli-buildx', 'git', 'make']) {
    assert.match(dockerfile, new RegExp(`\\s${component.replaceAll('-', '\\-')}=[^\\s\\\\]+`));
  }
  assert.match(dockerfile, /ln -s \.\.\/lib\/node_modules\/npm\/bin\/npm-cli\.js \/usr\/local\/bin\/npm/);
  assert.match(dockerfile, /npm --version/);
  assert.match(dockerfile, /npx --version/);
});

test('runner defaults to unprivileged fixtures separate from Agent secrets and the signing key', () => {
  assert.deepEqual(dockerfile.match(/^USER\s+.*$/gim), ['USER 65532:65532']);
  const source = readFileSync(resolve(import.meta.dirname, '../../packaging/tests/release-browser/real-feature-public.sh'), 'utf8');
  const run = name => source.split('\n').find(line => line.startsWith('docker run -d --name "$' + name + '"'));
  const engine = run('engine'), proxy = run('proxy'), agent = run('agent');
  for (const fixture of [engine, proxy]) {
    assert.match(fixture, /--read-only --cap-drop ALL/);
    assert.match(fixture, /--security-opt no-new-privileges/);
    assert.doesNotMatch(fixture, /--user\b|--privileged|--cap-add|docker\.sock|\$data\/ipc|\$fixture:/);
  }
  assert.match(engine, /--network none .*"\$data\/engine:\/ipc"/);
  assert.match(agent, /"\$data\/engine:\/engine:ro".*--docker-socket \/engine\/docker-fixture\.sock /);
  assert.match(proxy, /"\$fixture\/domain:\/fixture:ro"/);
  assert.match(source, /install -m 0640 -g 65532 "\$fixture"\/\{server,untrusted\}\.\{crt,key\} "\$fixture\/domain\/"/);
});

test('release runner never imports mutable host binaries or floating base tags', () => {
  assert.doesNotMatch(dockerfile, /^FROM\s+[^\n@]+$/m);
  assert.doesNotMatch(dockerfile, /^COPY\s+(?!--from=node-runtime)/m);
  assert.doesNotMatch(dockerfile, /curl|wget|latest/);
});

test('product builders pin one reviewed Go image while source inventory and release controls stay pinned', () => {
  const root = resolve(import.meta.dirname, '..', '..');
  const read = path => readFileSync(resolve(root, path), 'utf8');
  const goVersion = read('go.mod').match(/^go (\d+\.\d+\.\d+)$/m)?.[1];
  assert.equal(goVersion, '1.27.4');
  const goBase = dockerfile.match(/^FROM (golang:[^\s]+)$/m)?.[1];
  assert.ok(goBase?.startsWith(`golang:${goVersion}-alpine@sha256:`));
  const reviewedProductGoBases = new Map([
    ['1.27.4', 'golang:1.27.4-alpine@sha256:0a5f7fe796599ff487605987432e7619ae45beeb2fba4c2ce0b907879932aebf'],
    ['1.27.5', 'golang:1.27.5-alpine@sha256:116c17d8c68fa18fe4d06e6701246279c4640780f2b45d91282fa33b3bc8e3b1'],
  ]);
  const productGoBase = read('Dockerfile').match(/^FROM --platform=\$BUILDPLATFORM (golang:[^\s]+) AS go-build$/m)?.[1];
  const productGoVersion = productGoBase?.match(/^golang:(\d+\.\d+\.\d+)-alpine@sha256:/)?.[1];
  assert.equal(reviewedProductGoBases.get(productGoVersion), productGoBase);
  assert.ok(read('packaging/browser/Dockerfile').includes(`FROM --platform=$BUILDPLATFORM ${productGoBase} AS build`));
  assert.ok(read('internal/browsercomponent/assets/tor.Dockerfile').includes(`FROM ${productGoBase} AS helper-toolchain`));
  assert.ok(read('packaging/browser/tor.Dockerfile').includes(`FROM ${productGoBase} AS helper-toolchain`));
  const torManifest = JSON.parse(read('packaging/browser/tor-helpers/manifest.json'));
  assert.equal(torManifest.goVersion, productGoVersion);
  assert.equal(torManifest.goImage, productGoBase);
  assert.match(read('Makefile'), /GOTOOLCHAIN=go1\.27\.5 \$\(GO\) run golang\.org\/x\/vuln\/cmd\/govulncheck/);
  assert.match(read('scripts/torrent-backport-baseline.mjs'), /GOVULN_GO_TOOLCHAIN = 'go1\.27\.5'/);
  assert.ok(dockerfile.includes(`org.opencontainers.image.base.golang="${goBase}"`));
  assert.ok(dockerfile.includes(`go version | grep -F 'go${goVersion}'`));
  assert.ok(read('scripts/run-release-gate.sh').includes(`grep -F 'go${goVersion} '`));
  assert.ok(read('packaging/tests/virtualmachine/native-host.sh').includes(`= go${goVersion}`));
  for (const workflow of ['ci.yml', 'release.yml', 'dependency-freshness.yml', 'release-l3.yml', 'release-stable-recovery.yml', 'virtual-machine-native-verify.yml']) {
    const versions = [...read(`.github/workflows/${workflow}`).matchAll(/go-version: "([^"]+)"/g)];
    assert.ok(versions.length > 0, `${workflow} must pin Go`);
    assert.ok(versions.every(([, version]) => version === goVersion), workflow);
  }
  assert.ok(read('.codex-workflows/kpanel-real-machine-app-lifecycle.workflow.yaml').includes(goBase));
  const siteWorkflow = read('.codex-workflows/kpanel-site-icon-cache-validation.workflow.yaml');
  const sitePins = [...siteWorkflow.matchAll(/golang:([^\s]+)/g)];
  assert.equal(sitePins.length, 3);
  assert.ok(sitePins.every(([, pin]) => pin === `${goVersion}-bookworm@sha256:4fa7c968ba93f1635670522dbb01a2c78150443e1385746924566079f36570ea`));
});

test('release runner accepts the optional build proxy only as a BuildKit secret', () => {
  assert.match(dockerfile, /^# syntax=docker\/dockerfile:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/m);
  assert.match(dockerfile, /--mount=type=secret,id=https_proxy,required=false/);
  assert.match(dockerfile, /cat \/run\/secrets\/https_proxy/);
  assert.doesNotMatch(dockerfile, /^(?:ARG|ENV)\s+.*(?:https?_proxy|HTTPS?_PROXY)/m);
});
