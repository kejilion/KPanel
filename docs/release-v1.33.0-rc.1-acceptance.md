# KPanel v1.33.0-rc.1 发布验收记录

日期：2026-12-25

发布级别：L3

候选提交 / 标签：`e979e38672dbf3fad0a3019c633cca05e1f2cb00` / `v1.33.0-rc.1`（annotated tag object `10546a79b9275cf9c8dc39568e6009ac915ab389`）

上一稳定版本 / 回滚点：`v1.32.0` / `305cff3182cf460e6067b15143bcda0fce5bad18`；`docker.io/kjlion/kejilion-panel@sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322`

`releaseChannel`：`preview`

`releaseTrain`：`1.33.0`

候选分支与发布后处置：预览版保留唯一候选分支 `release/v1.33.0-candidate`（按 `docs/release-channels.md` 与 `docs/project-management.md` 10.2）。本次公开 Release、远端候选分支、远端 `main` 与 tag peeled commit 均核对为 `e979e38672dbf3fad0a3019c633cca05e1f2cb00`。

- 原分支 / 精确 tip / 处置分类：`release/v1.33.0-candidate @ e979e38672dbf3fad0a3019c633cca05e1f2cb00`，预览候选，按规范保留供 `1.33.0` 序列后续 RC 及正式版使用。
- 归档 ref 与 SHA / 远端复核结果：本次为 RC 预览版，不归档候选分支。已通过 `git ls-remote origin` 复核 `refs/heads/main`、`refs/heads/release/v1.33.0-candidate` 与 `refs/tags/v1.33.0-rc.1^{}` 均为 `e979e38672dbf3fad0a3019c633cca05e1f2cb00`。
- 本次来源任务分支：纳入 4 个已完成本地候选分支——`feature/multi-disk-switcher`（`d626c7ec`，含安全加固补丁 `f61896df` 与空切片修复 `071a95de`）、`feat/desktop-scroll-pin-windows`（`e6abd514`）、`fix/issues-49-50-51-bugfixes`（`ad77affe`）及 `fix/issue-47-gemini-schema`（`cb8458b2` 重放为 `fd9dff07`）；各来源分支本地工作树保持原样、未删除，待作者/协调中心在 `1.33.0` 正式版收口时统一核对所有权并归档。
- 本地分支 / upstream / worktree：候选分支 `release/v1.33.0-candidate` 跟踪 `origin/release/v1.33.0-candidate`，候选工作树 `C:/GitHub/_release-candidates/kpanel-v1330-candidate` 干净并保留；主管理工作树 `C:/GitHub/kejilion-panel` 未触碰其既有未提交 `scene-packs/` 现场；4 个来源工作树保持原样。
- 未完成归档项 / 责任人 / 下次复核触发条件：本验收文档分支 `docs/release-v1.33.0-rc.1-acceptance` 在同 SHA 候选 CI 与主线 CI 通过后原子归档；4 个来源分支与 `release/v1.33.0-candidate` 在 `v1.33.0` 正式版发布收口时由发布负责人复核处置。

归档不代表生产上线；产物已发布，生产未部署。

## 发布画像

- 业务域：NAS/多盘主机磁盘发现与原地切换器、多盘独立告警通知、桌面模式默认滚动空间与固定窗口、系统日志清理维护沙箱（#49）、Agent 共享脚本迁移重试与诊断（#50）、建站失败终端输出透传与内置 `kejilion.sh` 基线升级（#51）、AI 运维 Gemini 工具 schema（#47）。
- 变更面：展示与前端交互、只读采集、宿主机维护与脚本迁移写入、联邦/轻量节点可选多盘遥测与告警状态、内置兜底脚本基线（`Dockerfile`）。
- 受影响用户旅程：NAS 及多盘宿主机管理员在概览/桌面监控/集群切换挂载卷并接收分盘告警；桌面模式用户滚动扩展画布并将窗口固定到桌面；systemd 宿主机执行日志清理、在线升级后共享脚本迁移、建站反代错误排查以及使用 Gemini 模型调用 AI 工具。
- 未变化契约：未改变现有 API 破坏性契约、持久化数据库迁移、端口、Compose 模板与 Agent 鉴权模型；旧版轻量节点与联邦主机未声明 `multi-disk-v1` 能力时继续沿用单盘契约；无需发布新的 `kejilion.sh` 脚本（沿用已公开主线 v4.5.26）。
- 风险等级及理由：L3。涵盖多盘遥测边界、通知告警防风暴配额、宿主机 systemd 维护沙箱与 Agent 脚本迁移及镜像内置脚本基线更新；精确候选 CI、受信源码观察、主线 CI、完整 L3、双架构公开镜像及真实浏览器/隔离容器验收均已通过；不含生产部署或实体 ARM/OpenRC 主机实机验证。

## 发布范围与未纳入内容

- 用户可见更新：
  - 新增 NAS 与 Windows 多磁盘自动发现、原地磁盘切换器与悬浮容量汇总，以及按挂载磁盘独立告警与恢复通知。
  - 桌面模式新增默认底部滚动预留空间与「固定到桌面」多窗口固定能力及偏好持久化。
  - 安全加固多磁盘遥测验证、告警频率与槽位配额、文案净化、轻量节点 HTTP 413 降级重试及集群网络文件系统过滤。
  - 修复 #49（日志清理 `ProtectHome=read-only` 与 `LoadState=loaded` 对账）、#50（共享脚本迁移退避重试与 `exit 77` 路径诊断）、#51（建站终端错误透传与内置 `kejilion.sh` 升级至 v4.5.26）与 #47（Gemini 工具 `parametersJsonSchema`）。
- 精确提交清单（`v1.32.0..v1.33.0-rc.1`，不含 `b5033b4c` 为 14 个提交）：`51a8c9fc`、`26cadaa6`、`d626c7ec`、`e6abd514`、`04cec424`、`c2882e06`、`b80ab16f`、`ad77affe`、`28cf560e`、`fd9dff07`（cherry-pick 自 `cb8458b2`）、`f61896df`、`52da522b`、`071a95de`、`e979e386`。
- 明确未纳入：生产部署；主管理工作区未提交的 `scene-packs/` 改动；其他未完成或历史搁置分支；V2 `e2e_http` 外层能力头移入 Noise 加密帧（既有协议设计，留待独立协议迭代）。

## 外部审计与修复交付

- 安全盲审补漏（独立研究子智能体对抗式审查）：基线 `v1.32.0`（`b5033b4c`）；已审 `feature/multi-disk-switcher` 全部 14 个敏感包组及 `internal/systeminfo`、前端 `diskVolumes.ts`；其余 3 个包组（`cmd/kejilion-agent`、`internal/ai`、`internal/store`）由来源分支各自记录审查。本次新发现 `H1/M3/L4`，已确认 `H1/M3/L4`，已在候选提交 `f61896df` 修复 `H1/M2/L4`（含全部 1 项高危、2 项中危、4 项低危），延后 `M1`（M3：V2 `e2e_http` 外层 `X-KPanel-Response-Capabilities` 头为 `ssh-login-v1`/`service-checks-v1` 共用的既有线协议边界，不影响 V1 HTTPS 与轻量节点 HMAC，不适合在预览合流中做破坏性帧改造）。
- `node scripts/security-review-scope.mjs --base b5033b4c` 输出：`security_review=recorded groups=17`（17/17 全部 `recorded`，0 `missing`，0 `stale`）。
- finding fingerprint / 修复 commit / 独立复核与回归证据：
  - `multi-disk/alert-storm-and-quota`（H1）、`multi-disk/json-size-and-413-retry`（M1）、`multi-disk/mountpoint-and-message-injection`（M2）、`multi-disk/unsupported-light-host-disks`（L1）、`multi-disk/clustered-fs-statfs`（L2）、`multi-disk/orphan-legacy-disk-state-and-related-id`（L3）、`multi-disk/collector-and-frontend-sanitization`（L4）均在 `f61896df` 修复，空切片兼容问题经 CI `51792722501` 拦截后在 `071a95de` 修复；已在本地 Go/Web 定向测试及云端 CI `51793686784`、`51795921590` 与完整 L3 `51798676074` 验证通过。
- 修复交付状态：源码已修复（`f61896df`、`071a95de`）；RC 预览版已发布（`v1.33.0-rc.1` / `e979e386`）；稳定版与生产部署均不适用（待 `v1.33.0` 正式版评估）。
- OCR 观察区间 / 适用候选计数及口径：本机未安装 OCR CLI，`feat/desktop-scroll-pin-windows` 记录子智能体逐行审查（17/17 文件，发现并修复 H4/M8/L4），其余提交与发布收口按 `OCR-Review: skipped` 记录；`collaboration-state` 报告 `ocr_line_review=recorded code_paths=67 code_lines=6374`；不足三个稳定周期不宣称工具结论。
- 受信源码扫描：`Trusted source scan` [run 51795575101](https://github.com/kejilion/KPanel/actions/runs/51795575101)（attempt 1，check `160126696163`）在主线 `b5033b4c` 控制面下扫描 `071a95de`（源 CI `51793686784`），production 114 模块 0 发现（exit 0），selected 474 模块 12 保留（exit 1），standalone 147 模块 34 保留（exit 1），三份签名注解已绑定于 `e979e386` 与证据文件 `.governance/review-evidence/bdd62c68271cf6d192ed22c570e552cb5e6387d6743ed34aee31778c2b6d1953.md`。

## 跨仓库联动判定

- `scriptLinkageState`：`not-required`（无需发布脚本（不适用）——镜像内置兜底脚本升级至**已公开**的 `kejilion/sh` 主线历史提交 v4.5.26，未新增或修改跨仓库协议，也不触发本轮 `kejilion/sh` 新发布）。
- 变更集编号：不适用。
- KPanel 实际内置脚本基线 commit / SHA-256：`87fc5f149fd784c42e92d4f5980b48df500d5111` / `557d2531445aec0147d146d823bf8984f74c9609b3ce152dd70d1164f622f414`（CN 副本 SHA-256 `2108554ae8376b9f6708a151608372896187b81b4b16587d02060990c826c9a7`）。
- 脚本候选 commit / SHA-256：不适用。
- 状态判定依据与兼容性证据：通过本地 `kejilion/sh` Git blob 与 GitHub API 元数据核对 `87fc5f14` 大小（1,303,796 字节）与 SHA-256 一致；`scripts/check-managed-script-contract.sh` 在源码、L3 与 Release 镜像契约均报告 `managed_script_contract=pass`；CI 与 L3 中 OpenRC 与传统迁移脚本测试全部通过。
- 本版发布决定：脚本不在范围（直接引用已公开主线 `87fc5f14`）。
- 阻断或移除的依赖范围：不适用。

## 多维质量结论

| 维度 | 状态 | 证据 | 未验证风险或不适用依据 |
| --- | --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | CI `51795921590`（Linux `verify` + `windows-node`）、L3 `51798676074` 与隔离容器/浏览器 E2E 全部通过；多盘、桌面固定窗口、#47/#49/#50/#51 单测全绿 | 未在实体多盘 NAS、实体 ARM64 或实体 Windows 宿主机做现场部署验证 |
| 网络入侵与供应链安全 | 已验证 | 17/17 敏感包组安全审查记录完成（H1/M1/M2/L1-L4 已修复）；`govulncheck`、`npm audit`（0 漏洞）、Trivy 源码与镜像扫描、受信源码扫描 `51795575101`（production 0 findings）及 SBOM/provenance 全通 | M3（V2 `e2e_http` 外层能力头）延后至独立协议演进；发布收口复核为单提供商降级 |
| 稳定性、失败恢复与兼容 | 已验证 | `internal/panel`、`internal/auth`、`internal/dockerx` `-race` 检测通过；隔离容器重启恢复、HTTPS 证书故障恢复、PTY 续接与关闭及 1.32.0-rc.6 → 1.33.0-rc.1 预览更新检查全通 | 无长时间生产 soak 验证 |
| 性能与资源预算 | 已验证 | 多盘告警槽位与滚动频率上限、24 KiB JSON 体积预算、轻量节点 HTTP 413 降级及桌面虚拟画布布局回归通过 | 未在 256 MiB / 1 CPU 低配实机重跑专项压测 |
| 用户体验与可访问性 | 已验证 | Web `i18n:check`（4,212 条页面短语、1,477 条核心三语文案）、`typecheck`、全量 Vitest、真实 Chromium 公开与升级弹窗测试全通 | 未覆盖真实手机终端与 Firefox 实体设备手测 |
| 数据、配置与迁移 | 已验证 | 桌面固定窗口偏好校验与持久化测试、多盘告警历史回滚校验（`validateHistory`）及 `v1.32.0` 配置无迁移升级契约通过 | 生产数据冷备份/升级不适用（预览版不部署生产） |

## 自动门禁

- 定向测试及结果：本地 Go 1.27.4 受影响包定向测试、Web `npm ci` + `i18n:check` + `typecheck` + 全量 Vitest + `vite build` 及 `scripts/verify-governance.sh`（433/433）全部通过。首轮观察候选 `52da522b` 在 CI `51792722501` 中被 `TestReadDisksReturnsStableEmptyCollection` 正常拦截（产品空切片回归，非流程异常），提交 `071a95de` 修复后全绿通过。
- `make verify-release` 环境和结果：在 GitHub-hosted `ubuntu26`（`20261214.36.1`，Go `1.27.4 linux/amd64`，Node `v26.13.1`，Docker `29.4.2`）通过。
- L3 外层入口 run ID、计划/脚本/bundle SHA-256、不可变 Runner ID、终态与证据目录：`run 51798676074`（attempt 1，job `160136643259`），`entrySha256=113c56c96d52998a4050372952e76dda8563cd3e4ce7be4e5e702b949090de6a`，源码三分组 `web`（268.6s）/ `go`（823.6s）/ `deploy`（8.4s）全通，终态 `passed`；证据归档于 artifact `l3-51798676074-1` 与本地 `C:/GitHub/_release-evidence/kpanel-v1330-rc1-20261225`。
- 候选 CI：观察候选 `071a95de` [run 51793686784](https://github.com/kejilion/KPanel/actions/runs/51793686784)（attempt 1）成功；冻结绑定候选 `e979e386` push CI [run 51795921590](https://github.com/kejilion/KPanel/actions/runs/51795921590)（attempt 1）与 `Publish preview` 严格 `candidate-ci`（jobs `160136643312`、`160136643256`）均成功。
- 主线 CI：`Publish preview` 内原子快进 `main` 后的 `main-ci`（jobs `160145316640`、`160145316626`）成功。
- Release workflow：`Publish preview` [run 51798676074](https://github.com/kejilion/KPanel/actions/runs/51798676074)（attempt 1）全链路成功（`inputs`、`candidate-ci`、`l3`、`promote`、`main-ci`、`publish / windows-node`、`publish / source-scan`、`publish / release`、`publish / public-acceptance / verify`、`publish / preview-completion` 全绿）。
- 发布说明门禁：草稿与最终正文均通过 `scripts/check-release-notes.sh` 与面板实际解析器 `TestRenderedReleaseNotesForPublication`；目标版本 `1.33.0-rc.1`，最终正文 SHA-256 `1e46e700918082f72f4111bc5aa3fddac814fb066ff0bcc2e8086ae759f308cf`，更新摘要 8 条、升级注意事项 2 条。
- 安全扫描、镜像契约、SBOM/provenance：`govulncheck`、Trivy 源码与原生镜像扫描、`managed_script_contract=pass`、`scene-packs: 6 pack(s) reproduce from source`、`KPANEL_MODIFIED_COMPONENTS.json`（SHA-256 `7a16acaae1a48b70ae6e1b40fde515e661f9b077e0149ed44dcea3f6172d4bbf`）及双架构 BuildKit SBOM/SLSA provenance 均验证通过。

## 依赖与技术栈变化

- `make dependency-report` 生成时间及检测源完整性：最近每日定时检查 `Dependency freshness` run `51763053420`（2026-12-25T09:28:29Z）成功；本地 `scripts/report-dependency-freshness.mjs --validate-only` 通过（12 组策略有效）。
- 最近每日安全通告审计、EOL 复核状态及证据：EOL 复核见 `docs/dependency-lifecycle-review-2026-10-29.md`；本次 Go 与 npm 锁文件未增删任何第三方依赖，仅更新根包版本号至 `1.33.0-rc.1`。
- 直接/基座行动项、传递依赖归属信号及首次完整检测后的启动/决策/处置期限：无新增直接/传递依赖升级；继续跟踪非生产 `github.com/grpc-ecosystem/grpc-gateway/v2@v2.27.3`（`CVE-2026-37236`）观察窗口（`2026-12-25..2027-01-08` UTC）。
- 本版采用的依赖、工具链、基础镜像、Action、扫描器或受管脚本候选：仅更新 `Dockerfile` 内置受管脚本 `kejilion.sh` 兜底基线至已公开主线 `v4.5.26`（`87fc5f14`）。
- 版本/锁文件/Action SHA/镜像 digest/脚本提交与摘要：`go.mod`/`go.sum`、`web/package-lock.json` 依赖集合与 `v1.32.0` 一致；内置 `kejilion.sh` 固定为 `87fc5f149fd784c42e92d4f5980b48df500d5111`（SHA-256 `557d2531445aec0147d146d823bf8984f74c9609b3ce152dd70d1164f622f414`）。
- 暂缓或拒绝候选、证据、负责人、复核日期和退出条件：沿用既有 47 项非生产/已被 selected 覆盖的 Trivy 观察项，负责人 `KPanel release maintainers`，到期 `2027-01-08` UTC。
- 升级后的兼容、安全、构建、性能资源和回滚结论：无新依赖引入，构建与安全门禁全绿，可随时回滚至 `v1.32.0`。

## 隔离真机与浏览器验收

- 主机/发行版/架构/运行时版本：GitHub-hosted `ubuntu26`（`20261214.36.1`，linux/amd64），Docker `29.4.2`，固定测试 Runner `kpanel-release-test:51798676074-1`（`sha256:ff77aa14a5b480e07fa2d04852050d256796128cbdb1228846d3d4d27f1568f2`）。
- 环境策略 ID 与允许用途：GitHub-hosted 隔离容器验收环境（按 `release-kpanel.workflow.yaml`，无宿主机 Docker/systemd socket 挂载，不用于生产）。
- 使用的精确候选或公开产物：公开镜像 `docker.io/kjlion/kejilion-panel@sha256:6573fa0f5529111d519731b3ba04cc11ee5851258c2c19807ab2d500b069fd15`（`v1.33.0-rc.1` / `e979e386`），对照基线 `v1.32.0-rc.6`（`sha256:6ca01c939cb9b5d18e623c6b158546f9821f75fe9ea976e3ffcf02529aabe4cc`）。
- 后台作业 ID、终态、退出码、超时、证据目录、命令规格路径及 SHA-256：job `160161730047`（`publish / public-acceptance / verify`），终态 `success`（exit 0）；证据保存在 artifact `public-51798676074-1` 及本地 `C:/GitHub/_release-evidence/kpanel-v1330-rc1-20261225/public-51798676074-1`。
- 测试窗口/循环数及风险依据：单轮完整容器+浏览器回归（不适用长期 soak，属可选预览版隔离验收）。
- 受影响用户旅程、视口、100%/125%/200% 缩放、最小计算字号、主题、键盘/焦点、语言和失败态：`kpanel-browser-published`、`kpanel-browser-upgrade` 与 `kpanel-real`（`initial` 与 `restart`）全部 `passed`，覆盖本地应用、偏好与桌面恢复、HTTPS/证书故障恢复、域名边界、PTY 续接/关闭、预览计划切换与真实更新弹窗渲染。
- 宿主机写入、失败注入、重启恢复和回滚结果：隔离容器内证书故障回退、离线恢复与重启恢复均 `passed`；更新立即安装在无 systemd 隔离容器中按预期返回 `503 self_update_start_failed`（`systemd is not running`）。
- 未执行场景及原因：实体宿主机 systemd 更新执行、实体 OpenRC 宿主机、实体 ARM64 主机与实体多盘 NAS 现场安装未执行（本次仅发布可选预览版，不涉及生产或自有实机部署）。

## 发布产物与公开仓库复核

- 公开 Release 正文、面板发布信息接口与更新弹窗：已验证。公开 Release 正文（ID `497447983`，发布时间 `2026-12-25T15:23:30Z`）与隔离升级浏览器验收 `kpanel-browser-upgrade` 读取的面板发布信息接口和更新弹窗完全匹配：目标版本 `1.33.0-rc.1`、镜像摘要 `sha256:6573fa0f5529111d519731b3ba04cc11ee5851258c2c19807ab2d500b069fd15`、8 条非空更新摘要与 2 条升级注意事项均准确解析并展示。
- GitHub Release 的 draft / prerelease / Latest 状态：`KPanel 1.33.0-rc.1` 为 `draft=false`、`prerelease=true`；GitHub Latest 保持 `KPanel 1.32.0`（ID `494105746`，`prerelease=false`）未变。
- Docker 版本与通道 OCI index：版本标签 `1.33.0-rc.1` 与预览通道标签 `preview` 均指向 `sha256:6573fa0f5529111d519731b3ba04cc11ee5851258c2c19807ab2d500b069fd15`；稳定通道 `latest` 保持 `v1.32.0` 的 `sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322` 未变。
- `linux/amd64`、`linux/arm64` digest：
  - `linux/amd64`：`sha256:e8efa300d858accab383f383350d3e8bea87a99e30ace4e366f32ddd2ebf58c4`（config `sha256:3d4876a552af6d31017e9346516ad685c169728cb761bce0e962d0184127d502`）
  - `linux/arm64`：`sha256:ca7a61e704d15753229e02ad9d3ddcdc86e7ca786819158104cf74654370a914`（config `sha256:c112dc5419856ad382e487ac528fa01b3597aaafa3865fc246821158af6f6d9e`）
  - 两架构镜像标签均核对 `org.opencontainers.image.version=1.33.0-rc.1`、`org.opencontainers.image.revision=e979e38672dbf3fad0a3019c633cca05e1f2cb00`、`io.kejilion.script.revision=87fc5f149fd784c42e92d4f5980b48df500d5111`、`io.kejilion.script.sha256=557d2531445aec0147d146d823bf8984f74c9609b3ce152dd70d1164f622f414`。
- 附件及 `SHA256SUMS`：共 19 项附件，全部下载/API 摘要/磁盘回读一致，清单摘要 `badf9aa3a7a0424e72aba539160e5be1205ad957effd21e3f1da0e14c0f068b7`，`SHA256SUMS` 覆盖 15 项校验条目（SHA-256 `758da49e6322295fb7c7f900ebb5850020c774849ae8e0ee8c2d0feeb59fa251`）。
- 公开镜像 `image_e2e=pass`：已验证（L3 `l3-51798676074-1/l3.log` 输出 `image_e2e=pass`，公开多架构与容器 E2E 在 `public-51798676074-1` 全部通过）。
- `kejilion/apps` / `kejilion.sh` 契约结论：应用市场默认入口仍跟踪 `latest`（`v1.32.0`），不随预览版改变；内置兜底 `kejilion.sh` 为已公开主线 `87fc5f14`。

## 自更新通道验收

- 稳定来源只选择正式 GitHub Latest，预览来源只选择规范稳定版或 RC，并校验唯一官方镜像 digest：已验证（`kpanel-browser-upgrade` 升级前 `v1.32.0-rc.6` 切入 `preview` 后准确发现 `1.33.0-rc.1` 及官方 digest `sha256:6573fa0f...`）。
- 加入预览只切换来源并立即检查，没有自动安装：已验证（`enabled=false`、`installRequested=false`、`state=waiting`）。
- 自动安装开关与一次性立即安装相互独立：已验证（单测与 `kpanel-browser-upgrade` 通过）。
- 旧状态默认迁移到 `stable`，重启后通道选择保持：已验证（单元与容器重启验收通过）。
- 退出预览且稳定版较低时没有产生降级候选：已验证（`kpanel-browser-upgrade` 切回 `stable` 后 `channel=stable`、`canInstall=false`、`state=disabled`，不降级）。
- systemd 后台执行、更新前备份、失败恢复和失败版本隔离：单元与隔离故障回归已验证（无 systemd 容器显式返回 `503 self_update_start_failed`）；实体 systemd 主机未执行实机升级。
- OpenRC 与轻量 Node 的当前边界已按 `docs/release-channels.md` 明确呈现：已验证。

## 生产部署安全核对

- 生产目标和部署授权范围：不适用（预览版禁止生产部署）。
- 验证/灰度环境：不适用（预览版禁止生产部署；本次仅在 GitHub-hosted 隔离容器执行公开验收）。
- 正式部署环境：不适用（预览版禁止生产部署）。
- `prod-108`：禁用全部 KPanel 操作；确认本次未连接、未备份、未部署、未升级、未核对。
- 部署前版本、健康、备份位置及摘要：不适用（预览版禁止生产部署）。
- 部署命令/入口：不适用（预览版禁止生产部署）。
- 部署后版本、Panel/Agent 状态、重启、日志、数据完整性和公网入口：不适用（预览版禁止生产部署）。
- 生产已执行写操作：无（不适用，预览版禁止生产部署）。
- 仅在隔离真机执行、未在生产执行的场景：全部公开镜像、浏览器与更新弹窗验收均在 GitHub-hosted 隔离容器执行，未执行任何生产部署。

## 回滚

- 源码/tag：保留上一稳定标签 `v1.32.0`（`305cff3182cf460e6067b15143bcda0fce5bad18`）与上一预览标签 `v1.32.0-rc.6`（`efe4c21412f70814cfebfe0695df517d73755462`）；不删除历史标签或覆盖不可变镜像。
- 镜像 digest：稳定版 `docker.io/kjlion/kejilion-panel@sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322`；上一预览版 `docker.io/kjlion/kejilion-panel@sha256:6ca01c939cb9b5d18e623c6b158546f9821f75fe9ea976e3ffcf02529aabe4cc`。
- 数据/配置备份：不适用（未部署生产；已加入预览版的用户升级前应保留面板/Agent 冷备份）。
- 回滚步骤和回滚后复核：退出预览版计划不会自动降级；如隔离测试环境需回退，须人工按应用市场回滚流程指定上一版本固定 digest 并恢复备份。
- 回滚后生产实际版本与健康状态：不适用（未部署生产）。
- GitHub Latest、Docker `latest` 与标准更新入口实际指向：均维持 `v1.32.0`（`sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322`）；`preview` 指向 `v1.33.0-rc.1`（`sha256:6573fa0f5529111d519731b3ba04cc11ee5851258c2c19807ab2d500b069fd15`）。
- 公共默认更新通道决策：不适用（本版为预览版，未变更默认稳定通道）。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-15T21:18:20+08:00
- 候选冻结时间：2026-12-25T21:56:57+08:00
- 生产完成时间：不适用
- 提交到生产用时：不适用
- 是否回滚、紧急热修复或重复发布：否
- 若发生失败，发现时间、恢复时间和逃逸门禁：不适用
<!-- kpanel-release-metrics:end -->

<!-- kpanel-release-process-metrics:start -->
- 已记录发布流程异常或无效证据拦截次数：0
- 其中生产写操作开始后异常次数：0
<!-- kpanel-release-process-metrics:end -->

### 流程异常明细

<!-- kpanel-release-process-incidents:start -->
[]
<!-- kpanel-release-process-incidents:end -->

## 遗留风险与后续准入

- 本地资源回收（按 `docs/project-management.md` 13.1）：未执行自动删除；候选工作树 `C:/GitHub/_release-candidates/kpanel-v1330-candidate`、验收证据 `C:/GitHub/_release-evidence/kpanel-v1330-rc1-20261225` 与 4 个来源工作树均保持原样，待 `v1.33.0` 正式版收口时统一盘点回收。
- 未验证风险：未在实体多盘 NAS、实体 ARM64/OpenRC/systemd 宿主机及 256 MiB 低配环境执行实机验证；M3（V2 `e2e_http` 外层能力头）延后至独立协议演进；发布收口复核为单提供商同会话降级。
- 已实现待实机准入：预览版用户反馈通过后，再在 `release/v1.33.0-candidate` 上评估是否推进至 `v1.33.0` 正式版并按需关闭 #47、#49、#50、#51。
- 不阻断本版的理由：`v1.33.0-rc.1`（`e979e386`）已通过 17 组安全审查（含高危 H1 与 M1/M2/L1-L4 加固）、受信源码扫描、同 SHA 严格候选 CI、完整 L3、主线 CI、双架构公开镜像、19 项附件校验及真实浏览器/隔离容器验收，且稳定默认通道未受影响、未部署生产。
- 后续应进入的自动门禁或专项工作流：跟踪 `2027-01-08` UTC 扫描观察窗口到期及 `CVE-2026-37236` 上游状态，并在独立迭代评估 V2 `e2e_http` 加密能力协商。
