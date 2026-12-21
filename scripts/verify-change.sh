#!/usr/bin/env bash
set -euo pipefail

set +ax
unset scan_token governance_ci_token
if [[ "${KPANEL_L3_RECEIPT_PIPE:-}" == 1 ]]; then
  [[ "${GITHUB_ACTIONS:-}" == true && "${VERIFY_LEVEL:-}" == release ]]
  IFS= read -r scan_token
  unset KPANEL_L3_RECEIPT_PIPE
fi
governance_ci_token="${GOVERNANCE_CI_TOKEN:-${GITHUB_TOKEN:-}}"
unset GOVERNANCE_CI_TOKEN GITHUB_TOKEN

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

requested_level="${VERIFY_LEVEL:-auto}"
base_ref="${VERIFY_BASE_REF:-${1:-}}"
forced_verification=false

if [[ "${CI:-}" != "true" ]]; then
  collaboration_args=(--repo "$repo_root" --role auto)
  if [[ -n "$base_ref" ]]; then
    collaboration_args+=(--base-ref "$base_ref")
  fi
  node scripts/check-collaboration-state.mjs "${collaboration_args[@]}"
fi

case "$requested_level" in
  2|l2|3|l3|release)
    forced_verification=true
    ;;
esac

if [[ -n "$base_ref" ]] && git cat-file -e "${base_ref}^{commit}" 2>/dev/null; then
  mapfile -t changed_files < <(
    {
      git diff --name-only --diff-filter=ACMRTD "$base_ref" --
      git ls-files --others --exclude-standard
    } | sed '/^$/d' | sort -u
  )
elif [[ "${CI:-}" == "true" ]] && git rev-parse --verify HEAD^ >/dev/null 2>&1; then
  mapfile -t changed_files < <(
    git diff --name-only --diff-filter=ACMRTD HEAD^ HEAD -- |
      sed '/^$/d' | sort -u
  )
elif git rev-parse --verify HEAD >/dev/null 2>&1; then
  mapfile -t changed_files < <(
    {
      git diff --name-only --diff-filter=ACMRTD HEAD --
      git ls-files --others --exclude-standard
    } | sed '/^$/d' | sort -u
  )
else
  mapfile -t changed_files < <(
    {
      git ls-files
      git ls-files --others --exclude-standard
    } | sed '/^$/d' | sort -u
  )
fi

git diff --check
git diff --cached --check
if [[ -n "$base_ref" ]] && git cat-file -e "${base_ref}^{commit}" 2>/dev/null; then
  git diff --check "$base_ref" --
fi
ECOSYSTEM_POLICY_BASE_REF="$base_ref" bash scripts/check-ecosystem-policy.sh
bash scripts/check-version-consistency.sh
bash scripts/check-managed-script-contract.sh
node scripts/check-business-context-freshness.mjs

acceptance_files=()
for path in "${changed_files[@]}"; do
  case "$path" in
    docs/release-v*-acceptance.md)
      if [[ ! -f "$path" ]]; then
        echo "Release acceptance records are immutable; deletion detected: $path" >&2
        exit 1
      fi
      acceptance_files+=("$path")
      ;;
  esac
done
if [[ ${#acceptance_files[@]} -gt 0 ]]; then
  acceptance_args=()
  for path in "${acceptance_files[@]}"; do
    acceptance_args+=(--validate-acceptance "$path")
  done
  node scripts/report-release-metrics.mjs "${acceptance_args[@]}"
fi

# The check above is forward-only: it fires when a record is touched. The reverse direction catches
# a published tag whose record was never written at all, which is how v0.100.0 reached production
# without one.
node scripts/check-release-acceptance-coverage.mjs

needs_governance=false
for path in "${changed_files[@]}"; do
  case "$path" in
    PROJECT_RULES.md|AGENTS.md|CLAUDE.md|Makefile|dependency-policy.json|environment-policy.json|\
    .codex-workflows/*|docs/project-management.md|docs/multi-agent-collaboration.md|\
    docs/development-quality-standard.md|docs/release-channels.md|docs/release-acceptance-template.md|\
    docs/quality-improvement-proposal-template.md|docs/product-quality-review-*.md|\
    scripts/check-governance-consistency.mjs|scripts/check-governance-candidate-ci.mjs|scripts/check-environment-policy.mjs|\
    scripts/check-collaboration-state.mjs|scripts/archive-release-candidate.mjs|scripts/tests/archive-release-candidate.test.mjs|\
    scripts/check-release-acceptance-coverage.mjs|\
    scripts/run-repo-bash.mjs|\
    scripts/run-source-checks.mjs|scripts/verify-source-lane.sh|scripts/task-preflight.mjs|\
    scripts/torrent-backport-baseline.mjs|scripts/security-scan.sh|scripts/tests/security-scan-proxy.test.mjs|\
    scripts/tests/source-checks.test.mjs|scripts/tests/task-preflight.test.mjs|\
    scripts/run-release-gate.sh|scripts/run-release-l3.mjs|scripts/run-release-l3-remote.sh|\
    scripts/run-production-evidence.mjs|scripts/run-production-evidence-remote.sh|\
    scripts/background-browser-test.mjs|scripts/local-feature-preview.mjs|scripts/mock-app-market-api.mjs|\
    scripts/report-release-metrics.mjs|scripts/check-business-context-freshness.mjs|\
    scripts/report-dependency-freshness.mjs|scripts/verify-governance.sh|scripts/verify-change.sh|\
    scripts/tests/check-environment-policy.test.mjs|scripts/tests/governance-candidate-ci.test.mjs|scripts/tests/background-browser-test.test.mjs|\
    scripts/tests/collaboration-state.test.mjs|\
    scripts/tests/run-repo-bash.test.mjs|\
    packaging/tests/release-browser/public-browser-complete.cjs|scripts/tests/public-browser-diagnostics.test.mjs|\
    scripts/tests/release-gate-runner.test.mjs|scripts/tests/release-l3-orchestrator.test.mjs|\
    scripts/tests/production-evidence-orchestrator.test.mjs|\
    scripts/tests/local-feature-preview.test.mjs|\
    scripts/tests/verify-change-forced-level.test.mjs|scripts/tests/business-context-freshness.test.mjs|\
    scripts/tests/report-release-metrics.test.mjs|scripts/tests/report-dependency-freshness.test.mjs|\
    scripts/tests/release-acceptance-coverage.test.mjs|\
    .opencodereview/*|scripts/ocr-delegate.mjs|scripts/tests/ocr-delegate.test.mjs|\
    scripts/security-audit-baseline.mjs|scripts/tests/security-audit-baseline.test.mjs|\
    scripts/report-governance-health.mjs|scripts/tests/report-governance-health.test.mjs|docs/quality-improvement-*.md|\
    .github/workflows/*.yml|.github/workflows/*.yaml)
      needs_governance=true
      ;;
  esac
done

if [[ "$needs_governance" == true && "${CI:-}" == "true" && "${GITHUB_REF_NAME:-}" == "main" ]]; then
  GITHUB_TOKEN="$governance_ci_token" node scripts/check-governance-candidate-ci.mjs
  governance_ci_token=""
fi

if [[ "$needs_governance" == true || "$requested_level" == "3" || "$requested_level" == "l3" || "$requested_level" == "release" ]]; then
  bash scripts/verify-governance.sh
else
  node scripts/check-governance-consistency.mjs
fi

if [[ ${#changed_files[@]} -eq 0 && "$forced_verification" == false ]]; then
  echo "No changes require verification."
  exit 0
fi

printf 'Changed files (%d):\n' "${#changed_files[@]}"
printf '  %s\n' "${changed_files[@]}"

docs_only=true
needs_web=false
needs_go=false
needs_full_go=false
needs_deploy=false
needs_image=false
needs_shell_syntax=false
go_domains=()

for path in "${changed_files[@]}"; do
  case "$path" in
    *.md|docs/*|LICENSE|dependency-policy.json|environment-policy.json|.codex-workflows/*|.github/ISSUE_TEMPLATE/*)
      ;;
    scene-packs/*)
      # Desktop 3D scene packs are sandboxed content; they get their own checks below.
      docs_only=false
      ;;
    web/*)
      docs_only=false
      needs_web=true
      ;;
    internal/dockerx/*)
      docs_only=false
      needs_go=true
      go_domains+=("dockerx")
      ;;
    internal/sites/*)
      docs_only=false
      needs_go=true
      go_domains+=("sites")
      ;;
    internal/appmarket/*)
      docs_only=false
      needs_go=true
      go_domains+=("appmarket")
      ;;
    internal/systemmanage/*)
      docs_only=false
      needs_go=true
      go_domains+=("systemmanage")
      ;;
    internal/agent/*|internal/panel/*|internal/contract/*|cmd/*|go.mod|go.sum|third_party/torrent/*)
      docs_only=false
      needs_go=true
      needs_full_go=true
      ;;
    *.go)
      docs_only=false
      needs_go=true
      ;;
    Dockerfile|docker-compose*.yml|deploy/*|VERSION)
      docs_only=false
      needs_deploy=true
      needs_shell_syntax=true
      if [[ "$path" == Dockerfile || "$path" == docker-compose*.yml || "$path" == VERSION ]]; then
        needs_image=true
      fi
      ;;
    .github/workflows/*)
      docs_only=false
      ;;
    *.sh|Makefile|scripts/*|packaging/tests/release-browser/public-browser-complete.cjs)
      docs_only=false
      needs_shell_syntax=true
      ;;
    *)
      docs_only=false
      needs_go=true
      needs_web=true
      needs_deploy=true
      ;;
  esac
done

# A changed pack is rebuilt to prove its dist/ is the build of its reviewed src/; toolchain
# changes rebuild every pack. Manifests, limits and the catalog are always checked for all packs.
needs_scene_packs=false
scene_packs_all=false
scene_pack_ids=()
for path in "${changed_files[@]}"; do
  case "$path" in
    scene-packs/*/*)
      needs_scene_packs=true
      scene_pack_id="${path#scene-packs/}"
      scene_pack_ids+=("${scene_pack_id%%/*}")
      ;;
    scene-packs/*|scripts/check-scene-packs.mjs|scripts/tests/check-scene-packs.test.mjs|web/scripts/build-scene-packs.mjs)
      needs_scene_packs=true
      scene_packs_all=true
      ;;
  esac
done

if [[ ${#go_domains[@]} -gt 0 ]]; then
  mapfile -t go_domains < <(printf '%s\n' "${go_domains[@]}" | sort -u)
  if [[ ${#go_domains[@]} -gt 1 ]]; then
    needs_full_go=true
  fi
fi

if [[ "$requested_level" == "0" || "$requested_level" == "l0" || \
  ( "$docs_only" == true && "$forced_verification" == false ) ]]; then
  echo "L0 verification completed."
  exit 0
fi

install_web_dependencies() {
  if [[ "${CI:-}" == "true" || ! -d web/node_modules ]]; then
    (cd web && npm ci)
  fi
}

verify_web() {
  install_web_dependencies
  (
    cd web
    npm run typecheck
    npm test
    npm run build
  )
}

verify_scene_packs() {
  install_web_dependencies
  node scripts/check-scene-packs.mjs
  node --test scripts/tests/check-scene-packs.test.mjs
  if [[ "$scene_packs_all" == true ]]; then
    (cd web && npm run scene-packs:check)
  else
    mapfile -t scene_pack_ids < <(printf '%s\n' "${scene_pack_ids[@]}" | sort -u)
    (cd web && npm run scene-packs:check -- "${scene_pack_ids[@]}")
  fi
}

verify_targeted_go() {
  local -a packages=()
  local path directory
  for path in "${changed_files[@]}"; do
    [[ "$path" == *.go ]] || continue
    directory="${path%/*}"
    [[ "$directory" == "$path" ]] && directory="."
    packages+=("./$directory")
  done
  if [[ ${#packages[@]} -eq 0 ]]; then
    packages=("./...")
  else
    mapfile -t packages < <(printf '%s\n' "${packages[@]}" | sort -u)
  fi
  go test "${packages[@]}"
  go vet "${packages[@]}"
}

verify_deploy() {
  if command -v bash >/dev/null 2>&1; then
    while IFS= read -r script; do
      bash -n "$script"
    done < <(git ls-files '*.sh')
  fi
  bash scripts/verify-deploy.sh
}

if [[ "$requested_level" == "3" || "$requested_level" == "l3" || "$requested_level" == "release" ]]; then
  needs_go=true
  needs_full_go=true
  needs_web=true
  needs_deploy=true
  needs_image=true
  needs_linux_build=true
  needs_scene_packs=true
  scene_packs_all=true
elif [[ "$requested_level" == "2" || "$requested_level" == "l2" ]]; then
  needs_go=true
  needs_full_go=true
  needs_web=true
  needs_deploy=true
  needs_linux_build=true
  needs_scene_packs=true
  scene_packs_all=true
else
  needs_linux_build=false
fi

required_commands=()
[[ "$needs_go" == true ]] && required_commands+=(go)
[[ "$needs_web" == true || "$needs_scene_packs" == true ]] && required_commands+=(npm)
[[ "$needs_linux_build" == true ]] && required_commands+=(make)
if [[ "$requested_level" == "3" || "$requested_level" == "l3" || "$requested_level" == "release" ]]; then
  required_commands+=(go gofmt npm make docker)
fi

go_format_files=()
if [[ "$needs_go" == true ]]; then
  if [[ "$needs_full_go" == true || "$forced_verification" == true ]]; then
    # Preserve authenticated upstream bytes; check only its two backported files.
    mapfile -t go_format_files < <(git ls-files '*.go' ':!:third_party/torrent/**')
    for path in third_party/torrent/peer-conn-msg-writer{,_test}.go; do
      [[ ! -f "$path" ]] || go_format_files+=("$path")
    done
  else
    for path in "${changed_files[@]}"; do
      [[ "$path" == *.go && -f "$path" ]] && go_format_files+=("$path")
    done
  fi
  [[ ${#go_format_files[@]} -gt 0 ]] && required_commands+=(gofmt)
fi

if [[ ${#required_commands[@]} -gt 0 ]]; then
  mapfile -t required_commands < <(printf '%s\n' "${required_commands[@]}" | sort -u)
fi
missing_commands=()
for command_name in "${required_commands[@]}"; do
  command -v "$command_name" >/dev/null 2>&1 || missing_commands+=("$command_name")
done
if [[ ${#missing_commands[@]} -gt 0 ]]; then
  echo "verification_preflight=fail platform=$(uname -s) level=$requested_level missing=$(IFS=,; echo "${missing_commands[*]}")" >&2
  echo "Install the missing tools or run the unchanged candidate through the repository Linux runner; no partial result is accepted." >&2
  exit 1
fi
echo "verification_preflight=pass platform=$(uname -s) level=$requested_level tools=$(IFS=,; echo "${required_commands[*]:-none}")"

build_verification_image() {
  local -a proxy_options=()
  if [[ -z "${HTTPS_PROXY:-}" && -n "${https_proxy:-}" ]]; then
    export HTTPS_PROXY=$https_proxy
  fi
  if [[ -n "${HTTPS_PROXY:-}" ]]; then
    # The proxy value is supplied as a BuildKit secret and never enters image
    # history. Host networking keeps WSL loopback proxy endpoints reachable.
    proxy_options+=(--network host --secret id=https_proxy,env=HTTPS_PROXY)
  fi
  docker build "${proxy_options[@]}" --build-arg "VERSION=$(tr -d '\r\n' < VERSION)" -t kejilion-panel:verify .
}

if [[ ${#go_format_files[@]} -gt 0 ]]; then
  mapfile -t unformatted_go_files < <(gofmt -l "${go_format_files[@]}")
  if [[ ${#unformatted_go_files[@]} -gt 0 ]]; then
    echo "Go formatting check failed:" >&2
    printf '  %s\n' "${unformatted_go_files[@]}" >&2
    exit 1
  fi
fi

if [[ "$requested_level" == "3" || "$requested_level" == "l3" || "$requested_level" == "release" ]]; then
  node scripts/run-source-checks.mjs
  verify_scene_packs
  make security-audit
  KPANEL_SCAN_READ_TOKEN="${scan_token:-}" bash scripts/security-scan.sh source
  unset scan_token
  make build-linux-binaries
  build_verification_image
  bash scripts/check-managed-script-contract.sh kejilion-panel:verify
  bash scripts/security-scan.sh image kejilion-panel:verify
  echo "L3 release verification completed."
  exit 0
fi

if [[ "$needs_shell_syntax" == true ]]; then
  while IFS= read -r script; do
    bash -n "$script"
  done < <(git ls-files '*.sh')
fi

if [[ "$needs_go" == true ]]; then
  if [[ "$needs_full_go" == true ]]; then
    go test ./...
    go vet ./...
  else
    verify_targeted_go
  fi
  bash scripts/verify-source-lane.sh torrent
fi

if [[ "$needs_web" == true ]]; then
  verify_web
fi

if [[ "$needs_scene_packs" == true ]]; then
  verify_scene_packs
fi

if [[ "$needs_deploy" == true ]]; then
  verify_deploy
fi

if [[ "$needs_linux_build" == true ]]; then
  make build-linux-binaries
fi

if [[ "$needs_image" == true ]] && command -v docker >/dev/null 2>&1; then
  build_verification_image
fi

echo "Change-aware verification completed."
