# KPanel v1.32.0-rc.1 发布验收记录

日期：2026-12-13

发布级别：L3

候选提交 / 标签：`b95672e4b3e0ed49cd8fbc2a350694da258c704c` / `v1.32.0-rc.1`

上一稳定版本 / 回滚点：`v1.31.2` / `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`；`docker.io/kjlion/kejilion-panel@sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`

`releaseChannel`：`preview`

`releaseTrain`：`1.32.0`

候选分支与发布后处置：预览版保留唯一候选 `release/v1.32.0-candidate`。本次公开 Release、候选分支、远端 `main` 和远端候选 ref 均核对为 `b95672e4b3e0ed49cd8fbc2a350694da258c704c`；tag 不可变地指向相同提交。

- 原分支 / 精确 tip / 处置分类：`release/v1.32.0-candidate @ b95672e4b3e0ed49cd8fbc2a350694da258c704c`，预览候选，按 `docs/release-channels.md` 保留。
- 归档 ref 与 SHA / 远端复核结果：本次为 RC，不归档候选。远端候选 ref、远端 `main`、tag peeled commit 均为 `b95672e4b3e0ed49cd8fbc2a350694da258c704c`；GitHub Release run `49088350295` 原子提升并成功。
- 本次来源任务分支：`fix/pull-retry @ d675ac30c29cc835e3a666ed8561cefa319eb79d` 已纳入候选；独立 worktree `kpanel-pull-retry/kejilion-panel-codex-pull-retry` 干净并保留，尚未归档。分支处于独立 worktree，所有权释放未确认；发布维护者在下一次候选盘点或收到所有权释放后复核。
- 本地分支 / upstream / worktree：候选分支跟踪 `origin/release/v1.32.0-candidate`，候选 worktree `kpanel-v1320-candidate/KPanel` 干净；来源分支 upstream 未设置并保留。`fix/issue-46-shared-script-preflight` 在独立 issue46 worktree 保持原样，未纳入本次更新。
- 未完成归档项 / 责任人 / 下次复核触发条件：`fix/pull-retry` 来源分支归档待确认所有权；发布维护者在作者释放所有权或下一轮版本候选盘点时复核。预览候选在稳定版 `1.32.0` 成功发布前不归档。

产物已发布，生产未部署。

## 发布画像

- 业务域：KPanel 容器镜像更新可靠性及依赖安全。
- 变更面：更新流程网络错误恢复；安全依赖及构建工具链升级。未新增宿主机操作权限。
- 受影响用户旅程：管理员手动确认更新后，镜像拉取遇到可识别的网络超时、TLS 握手超时或连接重置时，更新器按 5 秒、15 秒退避并最多尝试 3 次。
- 未变化契约：不改变更新事务、镜像摘要校验、服务切换、失败回滚、API、配置、持久数据和端口；无数据库迁移；不要求更新 `kejilion.sh` 或应用市场。
- 风险等级及理由：L3。涉及宿主更新流程和安全依赖；精确候选 CI、L3、主线 CI、发布扫描、多架构公开镜像及真实浏览器/隔离容器验收均通过。没有生产 soak 或实体 ARM 主机验证。

## 发布范围与未纳入内容

- 用户可见更新：Docker 镜像拉取的短暂网络错误重试；Go 工具链、`golang.org/x/net` 及其配套模块、Zstandard 解码器依赖安全升级。
- 精确提交清单（`v1.31.2..b95672e4b3e0ed49cd8fbc2a350694da258c704c`）：`d675ac30`、`27f59fc`、`d3e8ad7`、`97bd138`、`aafc797`、`51fc185`、`80f149d`、`9ac598d`、`e537a87`、`881444a`、`3b92a88`、`022cf119`、`668b64d`、`b95672e`。主要内容为网络拉取重试、安全依赖升级、Go 漏洞扫描工具链同步、可信来源扫描和预览发布门禁。
- 明确未纳入：生产部署；原主工作区已有的 scene-pack 未提交改动；与本次无关的分支和工作树。
- Issue #46：其修复提交 `74a8d06d8db896f62304fd583708b44901527381` 已包含在上一稳定版 `v1.31.2`，不属于本次新增修复；本次没有修改该 issue 状态或其独立 worktree。

## 外部审计与修复交付

- 安全盲审：未调用其他 AI，按用户指示未运行跨提供方审查或 OCR；不声称完成外部独立审计。
- `node scripts/security-review-scope.mjs --base v1.31.2`：`security_review=not-applicable groups=0`。
- 已确认安全问题：`GO-2026-7051` 随 `golang.org/x/net v0.64.0` 及 Go 1.27.5 工具链更新处理；CVE-2026-116591 随 `github.com/klauspost/compress v1.20.2` 修复。提交 `97bd138`、`80f149d` 及其后候选提交通过 Go 漏洞扫描和发布门禁。主线预检 run `49083825436` 曾由 Go 漏洞门禁拦截可达漏洞；修复及工具链同步后，精确候选 CI 和最终主线 CI 通过。该产品安全发现按产品缺陷处理，不计入发布流程异常数。
- 可信来源扫描：run `49087965213` 成功，绑定候选 CI run `49087287989` 与候选 SHA `b95672e4b3e0ed49cd8fbc2a350694da258c704c`；production 组件 114 项、0 findings；selected 474 项中 11 项、standalone 147 项中 32 项为已复核并保留的观察项，三类 inventory 均完整，扫描器结果由仓库策略判定。
- 修复交付状态：上述依赖修复进入候选源码、RC tag、GitHub prerelease 与 `preview` OCI digest；生产未部署。
- OCR 观察区间及候选计数：本次未运行 OCR；有效、skipped、unreported 和 constrained-only 均未统计。稳定周期不足三个，不评价 OCR 工具有效性或退出时机。

## 跨仓库联动判定

- `scriptLinkageState`：`not-required`（无需发布脚本）。
- 变更集编号：不适用。
- KPanel 实际内置脚本基线 commit / SHA-256：`1faee13f3faef164efbfa899e244fc19ad58aaff` / `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。
- 脚本候选 commit / SHA-256：不适用。
- 判定依据：没有修改独立脚本仓库；发布镜像标签保留既有内置脚本 revision 和摘要，应用生命周期契约验证通过。
- 本版发布决定：脚本不在范围。
- 阻断或移除的依赖范围：不适用。

## 多维质量结论

| 维度 | 状态 | 证据 | 未验证风险或不适用依据 |
| --- | --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | 最终候选 CI、L3 和公开 Release 验收通过；公开接口与弹窗返回同版本、digest、非空摘要和升级提示。 | 未连接生产 Agent 或验证真实混合版本节点。 |
| 网络入侵与供应链安全 | 已验证 | 候选及 Release 的 Go 漏洞、Node 依赖、源码/依赖/密钥/配置扫描和修改组件 provenance 门禁通过；生产 inventory 0 findings。 | 未执行跨提供方审计；selected / standalone 清单含策略审阅后保留的观察项。 |
| 稳定性、失败恢复与兼容 | 已验证 | 隔离容器初始和重启报告通过；拉取失败继续使用既有失败恢复路径；不重试认证、完整性和服务切换错误。 | 无生产长期 soak；没有在实体宿主机测试 Docker/systemd 故障恢复。 |
| 性能与资源预算 | 已实现未实机验证 | 仅识别的网络错误最多额外等待 20 秒；正常成功路径不增加退避。 | 未进行专门性能基准或低配 ARM 实机测量。 |
| 用户体验与可访问性 | 已验证 | 公开浏览器 45 checks、预览升级浏览器 31 checks 均通过、`errors=0`；升级对话框覆盖 1280、390、320 视口，无横向溢出。 | 本次未单独生成 100%/125%/200% 缩放、读屏和全部语言矩阵。 |
| 数据、配置与迁移 | 已验证 | 初始 48 checks、重启 26 checks 通过，配置和持久状态恢复；无数据库迁移。 | Docker inventory 与 CA trust 使用 test fixture；没有生产数据迁移。 |

## 自动门禁

- 定向测试及结果：候选 CI、可信来源扫描、发布 L3 和公开验收均通过；完整门禁清单见 Release run `49088350295`。
- `make verify-release` 环境和结果：在 GitHub-hosted `ubuntu26` Release L3 入口通过；本机未另行启动该命令。
- L3 外层入口：run [`49088350295`](https://github.com/kejilion/KPanel/actions/runs/49088350295)，候选 SHA 精确匹配；receipt `status=passed`，入口 SHA-256 `8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138`；Runner `ubuntu26 / 20261129.15.1`，Go `1.27.4`、Node `26.13.1`、Docker `29.4.2`。`l3-49088350295-1` 保留完整 L3 证据；发布快照 SHA-256 `4b3a45c5c4a80c387485e0a03cf31db12498cacc206920b3936d6b0936284392`。
- 候选 CI：push run [`49087287989`](https://github.com/kejilion/KPanel/actions/runs/49087287989)，精确 head `b95672e4b3e0ed49cd8fbc2a350694da258c704c`；Linux verify 与 Windows node 均 success。
- 主线 CI：Release run `49088350295` 的 `main-ci / verify`、`main-ci / windows-node` 均 success；远端 `main` 核实为候选 SHA。
- Release workflow：run [`49088350295`](https://github.com/kejilion/KPanel/actions/runs/49088350295)，整体 success；promotion、主线验证、release build、预览镜像推送、provenance、公开资产及浏览器/隔离容器验收均成功。
- 发布说明门禁：目标版本 `1.32.0-rc.1`；最终 Release 正文 3 条摘要、3 条升级提示。正文与资产冻结 SHA-256 分别为 `b52baabc0b78f892cc5c4717d16824885a4c2b5499baed3a365bf22c9134c417` 和 `2223e0d2a5124eafd810c570f7996e7eb693352a3d69e995f156be41972eece4`。
- 安全扫描、镜像契约、SBOM / provenance：候选和 Release 扫描通过；原生镜像运行契约、multi-arch OCI identity 与修改组件 provenance 验证成功。

## 依赖与技术栈变化

- `make dependency-report`：本机未额外生成；未把未运行的本地报表描述为通过。
- 最近每日安全通告审计、EOL 复核：未单独验证。本次候选/Release Go 可达漏洞扫描、Node 依赖审计和源码/依赖/密钥/配置扫描均通过。
- 本版升级：Go `1.27.5`；`golang.org/x/net v0.64.0`；按模块要求同步 `x/crypto v0.60.0`、`x/sys v0.50.0`、`x/term v0.48.0`、`x/text v0.44.0`、`x/sync v0.25.0`；`github.com/klauspost/compress v1.20.2`。CI Go 可达漏洞扫描也固定到 Go `1.27.5`。
- 暂缓或拒绝候选、负责人、复核日期和退出条件：没有新增依赖例外；未额外建立依赖候选清单。
- 兼容与回滚：不改变数据格式、更新事务和回滚流程；上一稳定版 `v1.31.2` 及其 OCI digest 为明确回退点。

## 隔离真机与浏览器验收

- 主机 / 发行版 / 架构 / 运行时：GitHub-hosted Linux Runner `ubuntu26`；L3 工具 Go `1.27.4`、Node `26.13.1`、Docker `29.4.2`。最终镜像包含 `linux/amd64` 与 `linux/arm64`，未使用实体 ARM 主机。
- 环境策略与用途：仓库 Release 工作流内浏览器及隔离容器验收；未访问生产 SSH 设备。
- 精确公开候选：commit `b95672e4b3e0ed49cd8fbc2a350694da258c704c`，OCI index `sha256:1d5af03dabfc341fcfd83039fc0b310465f0e7ebec1c29163aff690704f0823b`。
- 后台作业 / 证据：Release run `49088350295` 的 `publish / public-acceptance / verify` success；artifact `public-49088350295-1`。已发布浏览器 45 checks、预览升级浏览器 31 checks、初始容器 48 checks、重启容器 26 checks，全部 `passed`、`errors=0`、资源请求失败数为 0。
- 更新旅程：公开预览信息返回 `1.32.0-rc.1`、目标 digest 和 Release URL；默认稳定且自动安装关闭；拒绝加入预览不改变稳定通道；加入预览不启用或请求安装；显式检查后弹窗绑定精确版本；退出预览不产生降级候选；无 systemd dispatch 的隔离环境失败关闭并清理队列。
- 视口：升级弹窗在 1280、390、320 宽度通过且无横向溢出；失败态与通道切换均覆盖。浏览器报告 `mocked=false`，但 Docker inventory 和 CA trust 使用 test fixture；结论不外推为真实宿主 systemd 或所有系统组合均通过。
- 未执行场景：实体 ARM/Armbian、生产主机、长期 soak、真实宿主 Docker/systemd 运维。

## 发布产物与公开仓库复核

- GitHub Release：[`v1.32.0-rc.1`](https://github.com/kejilion/KPanel/releases/tag/v1.32.0-rc.1)，`draft=false`、`prerelease=true`，发布时间 `2026-12-13T09:38:42Z`。GitHub Latest 仍为稳定版 `v1.31.2`。
- 预览 OCI index：`docker.io/kjlion/kejilion-panel@sha256:1d5af03dabfc341fcfd83039fc0b310465f0e7ebec1c29163aff690704f0823b`。
- `linux/amd64` manifest：`sha256:632a6c8d55138d7c6538627395aa759ec6de7b23dba805d1c33bc91202f6630d`；`linux/arm64` manifest：`sha256:6c90d3d7e607e5e98678878daa6d6683f7122e7cc63d4aff31f53793d949a833`。
- 稳定通道复核：发布前快照及公开验收均为 tag `v1.31.2`、digest `sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`；预览发布未提升 `latest`。GitHub Release 列表仍标记 `v1.31.2` 为 Latest。
- Release 附件 19 项；`SHA256SUMS` 包含 15 项。`SHA256SUMS` 资产 SHA-256 为 `4db31c47fb303ffa805654d172bfa6f8b81c6a59571cc399e3b77384bed125d4`；`KPANEL_MODIFIED_COMPONENTS.json` SHA-256 为 `ab371985e2fafcc5253f5acc232d28542bb96ec694fa17c74c7ae45259019c27`。公开资产、摘要和 provenance 核对成功。
- 镜像内置脚本 revision / SHA-256：`1faee13f3faef164efbfa899e244fc19ad58aaff` / `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。
- 公开镜像 `image_e2e=pass`：已发布浏览器及隔离容器均使用固定 OCI digest，验收通过。
- `kejilion/apps` / `kejilion.sh`：应用市场和外部脚本未改动；应用生命周期与运行镜像契约门禁通过。

## 自更新通道验收

- 稳定来源继续使用正式 GitHub Latest；预览来源识别正式稳定版与规范 RC，并按精确 OCI digest 安装。
- 加入预览只切换来源并检查候选，不自动安装；自动安装开关保持关闭，立即安装仍要求单独确认。
- 默认稳定状态、预览检查、切换回 stable、退出预览不降级均由已发布浏览器和隔离容器旅程验证。
- 更新拉取重试只匹配网络超时、TLS 握手超时及连接重置；退避为 5 秒、15 秒，最多拉取 3 次；认证、摘要/镜像完整性校验和服务切换错误不重试。仍失败时进入既有失败恢复流程。
- OpenRC 与轻量 Node 运行边界仍按 `docs/release-channels.md`；本次未覆盖所有实体发行版组合。

## 生产部署安全核对

- 生产目标和部署授权范围：不适用；本次授权为预览发布，不包含生产部署。
- 验证/灰度环境与正式部署环境：仅 GitHub-hosted 隔离验收；未连接 `arena-154` 或任何生产主机。
- `prod-108`：本次未连接、未备份、未部署、未升级、未核对。
- 部署前后健康、备份及公网入口：不适用，生产未部署。
- 生产已执行写操作：否。
- 隔离验收的写入、故障和重启均限于发布工作流的容器环境。

## 回滚

- 源码/tag：上一稳定 `v1.31.2` / `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`。
- 镜像 digest：`docker.io/kjlion/kejilion-panel@sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`。
- 数据/配置备份：没有生产写入，不适用。
- 回滚步骤：部署方按既有备份流程固定上一稳定 digest，检查 Panel / Agent 健康；退出预览不自动降级。
- 回滚后生产版本与健康：不适用，生产未部署。
- GitHub Latest、Docker `latest` 与默认更新入口：GitHub Latest 保持 `v1.31.2`；预览使用独立 `preview` digest；本次未提升 Docker `latest`。
- 公共默认更新通道决策：保留上一稳定版本为默认；预览为 opt-in，不影响 stable 默认来源。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-13T11:00:14+08:00
- 候选冻结时间：2026-12-13T16:40:35+08:00
- 生产完成时间：不适用
- 提交到生产用时：不适用
- 是否回滚、紧急热修复或重复发布：否
- 若发生失败，发现时间、恢复时间和逃逸门禁：不适用
<!-- kpanel-release-metrics:end -->

<!-- kpanel-release-process-metrics:start -->
- 已记录发布流程异常或无效证据拦截次数：3
- 其中生产写操作开始后异常次数：0
<!-- kpanel-release-process-metrics:end -->

<!-- kpanel-release-process-incidents:start -->
[
  {
    "fingerprint": "preview-dispatch/inputs/release-automation-not-on-main",
    "position": "before-production-write",
    "count": 1,
    "impact": "首次预览 dispatch 的 inputs job 检出可信发布自动化尚未集成到 main；候选 CI、L3、提升、tag、Release 和镜像写入均未启动。",
    "recoveryEvidence": "失败 run 49082382186；可信发布工具随后进入 main，最终 run 49088350295 的 inputs 检查通过，候选 CI 和公开验收完成。",
    "permanentAction": "保留 scripts/github-preview-release.mjs check 作为 dispatch 前自动化身份与 main 集成预检；后续仅在该检查通过后发起发布。",
    "historicalReleases": []
  },
  {
    "fingerprint": "main-ci/governance/exact-candidate-evidence-missing",
    "position": "before-production-write",
    "count": 1,
    "impact": "发布自动化集成提交的 main CI 因缺少同 SHA 专用候选分支 CI 证据而失败，阻止该 SHA 通过主线门禁。",
    "recoveryEvidence": "失败 run 49083435755；最终候选 SHA `b95672e4b3e0ed49cd8fbc2a350694da258c704c` 的 candidate CI run 49087287989、Release run 49088350295 内 main CI 和公开验收均成功。",
    "permanentAction": "沿用 PROJECT_RULES.md 与 check-governance-candidate-ci 门禁；治理/验收提交先在专用候选分支取得同 SHA Linux CI，再快进 main 并验证 main CI。发布维护者在下一治理变更前核对该顺序。",
    "historicalReleases": []
  },
  {
    "fingerprint": "candidate-ci/docs-acceptance/machine-specific-path",
    "position": "before-production-write",
    "count": 1,
    "impact": "验收记录候选 CI 的 change-aware verification 因文档含机器专属 Windows worktree 路径失败关闭；同次 Windows node 检查通过，未更新 main。",
    "recoveryEvidence": "候选 CI run 49095791502 保留失败日志，明确指出机器专属路径；文档改为稳定 worktree 名称后，将由新精确 SHA 的候选 CI 复验。",
    "permanentAction": "验收记录只写稳定 worktree 标签，不写本机绝对路径；新候选 SHA 的完整 CI 成功作为关闭条件。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->

已比对最近五份稳定验收记录 `v1.31.2`、`v1.31.1`、`v1.31.0`、`v1.30.0`、`v1.29.0` 的发布流程异常指纹；上述三项均无精确重复。run `49083825436` 是 Go 可达漏洞扫描发现产品安全问题，已按安全修复处理，不计作流程异常。

## 遗留风险与后续准入

- 未验证风险：未运行跨提供方审计或 OCR；未在实体 ARM/Armbian 和生产主机验证；没有长期 soak；Docker inventory 与 CA trust 使用 test fixture；依赖每日通告和 EOL 清单未单独复核。
- 不阻断本版的理由：用户选择发布 opt-in 预览版；精确候选 CI、L3、安全扫描、主线 CI、公开资产 identity、真实浏览器和隔离容器验收均通过。生产仍使用上一稳定版本。
- 本地资源回收：未执行；保留候选 worktree、来源任务 worktree 和发布证据，未清理用户数据或其他任务资源。
- 已实现待实机准入：主机级 Docker/systemd 更新恢复、实体 ARM 性能与长时稳定性；按后续环境策略登记后再验证。
- 后续门禁：稳定发布前重新冻结候选并重跑全套 L3、主线 CI、公开资产验收；不以本次 RC 验收替代稳定版验收。
