# KPanel v1.32.0 发布验收记录

日期：2026-12-23

发布级别：L3

稳定提交 / 标签：`305cff3182cf460e6067b15143bcda0fce5bad18` / `v1.32.0`（annotated tag object `4c66d1486097b23d87e2c5a4b74a35863dba8547`）

上一稳定版本 / 回滚点：`v1.31.2` / `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`；`docker.io/kjlion/kejilion-panel@sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`

`releaseChannel`：`stable`

`releaseTrain`：`1.32.0`

候选分支与发布后处置：远端 `release/v1.32.0-candidate` 由 `stable-completion` 自动归档至 `archive/release/v1.32.0-candidate` 并移除活跃远端分支；前置治理与扫描范围更新分支 `release/v1.32.0-scan-scope-refresh` 在同 SHA 主线 CI 通过后已原子归档至 `archive/release/v1.32.0-scan-scope-refresh`。

- 原分支 / 精确 tip / 处置分类：稳定发布候选 `release/v1.32.0-candidate @ 305cff3182cf460e6067b15143bcda0fce5bad18`；前置治理分支 `release/v1.32.0-scan-scope-refresh @ 7d80b679b86037e41f94910f70d1f1b39ae01a3f`。
- 归档 ref 与 SHA / 远端复核结果：远端 `archive/release/v1.32.0-candidate @ 305cff3182cf460e6067b15143bcda0fce5bad18` 与 `archive/release/v1.32.0-scan-scope-refresh @ 7d80b679b86037e41f94910f70d1f1b39ae01a3f` 均已通过 `git ls-remote origin` 复核，两个活跃远端分支均已移除。
- 本次来源任务分支：承接 `v1.32.0-rc.1` 至 `v1.32.0-rc.6` 预览列车、`fix/desktop-scroll-48`（`5e550d9c`）、`release/v1.32.0-scan-scope-refresh`（`7d80b679`）及稳定版发布收口提交（`ca7313d5`、`209f3283`、`305cff31`），共 117 个提交纳入 `v1.31.2..v1.32.0`。
- 本地分支 / upstream / worktree：本地只读验收及候选工作树暂保留用于证据复核，未以远端归档替代本地核对。
- 未完成归档项 / 责任人 / 下次复核触发条件：本验收文档分支 `docs/release-v1.32.0-acceptance` 在同 SHA 主线 CI 通过后归档，由发布负责人执行收尾。

归档不代表生产上线；产物已发布，生产未部署。

## 发布画像

- 业务域：安全与构建供应链（Go 1.27.5 构建与漏洞基线、x/net / x/crypto / klauspost/compress / Tor 网桥助手、前端构建依赖 Vite / minimatch / semver / parse5）、镜像自更新重试、桌面/侧栏/窄屏/多语言体验修复、Web 首屏与导航及后端热点性能优化。
- 变更面：展示 / 只读 / 客户端构建锁文件 / 镜像更新拉取重试 / 发布与扫描工作流。
- 受影响用户旅程：登录与首屏加载、经典模式与桌面模式切换及最小化窗口恢复（#48）、侧栏版本号展示、设置与更新弹窗（含网络超时重试与可选预览切换）、多语言切换、文件/音乐/进程/Docker/应用任务轮询与 Tor 组件可选修复提示。
- 未变化契约：Panel/Agent Unix Socket 边界、核心 HTTP API、配置/数据格式、端口、Compose 与 `kejilion.sh` 宿主机协议未变。
- 风险等级及理由：L3（正式稳定版本发布、双架构 OCI 镜像推送、GitHub Latest 与 Docker `latest` 通道提升及多维跨前后端改动）。

## 发布范围与未纳入内容

- 用户可见更新：
  - 安全：产品镜像与 12 个发布二进制构建工具链升级至 Go 1.27.5；升级 `golang.org/x/net`（v0.64.0）、`x/crypto`（v0.60.0）、`klauspost/compress`（v1.20.2，CVE-2026-116591）与可选 Tor 网桥助手（CVE-2026-97044、CVE-2026-97047）；修补前端构建与开发依赖 Vite（8.3.7）、minimatch（11.0.10）、semver（7.8.6）及 parse5（8.1.1，GHSA-wp8c-jm64-5g84）。
  - 变更：镜像更新遇到网络超时、TLS 握手超时或连接重置时按 5 秒、15 秒间隔重试（最多 3 次）；统一编辑器与终端分屏菜单键盘操作；优化多语言共享词典与配置原子写入。
  - 性能：按需加载桌面样式、图库、系统工具、交互终端与两步验证二维码，并行加载登录偏好与页面资源，空闲预载常用页面；降低进程排序、桌面网格查找、文件与音乐列表遍历、Docker 校验编译及重连存储扫描开销。
  - 修复：修复 #48 恢复最小化桌面窗口时滚动壁纸与任务栏的问题；修复经典模式侧栏版本号截断、切回侧栏滚动位置、窄屏更新弹窗/通知遮挡、离开页面任务轮询、语言回退、英文 DNS 控制台名称与多语言提示。
- 精确提交清单：`v1.31.2..v1.32.0` 共 117 个提交，关键检查点包括 `d675ac30`（拉取重试）、`b95672e4`（rc.1）、`9237c789`（rc.2）、`fde2c081`（rc.3）、`a477ccda`（rc.4）、`f4d03e20`（rc.5）、`efe4c214`（rc.6）、`5e550d9c`（#48 桌面滚动修复）、`7d80b679`（`parse5@8.1.1` 与非生产 `CVE-2026-37236` 扫描范围更新）、`ca7313d5` / `209f3283`（1.32.0 稳定观察候选）与 `305cff31`（受信扫描绑定）。
- 明确未纳入的分支、文件或后续事项：未纳入任何 `prod-108` 或其他生产主机部署操作；主工作树历史未提交场景包草稿未纳入本发布；历史本地预览验收分支未并入产品标签；仍阻断 Vue 类型检查的 TypeScript 7 暂未采用。

## 外部审计与修复交付

- 安全盲审补漏（`quality-audit` review 档）：本周期以 `v1.31.2` 为基线未新增触发 `securityReview.paths` 的未覆盖安全敏感包组，未额外启动补漏单元；已审包组 0、未审余下包组 0、H/M/L 0。
- `node scripts/security-review-scope.mjs --base v1.31.2` 输出：`security_review=not-applicable groups=0`。
- finding fingerprint / 修复 commit / 独立复核与回归证据：
  - `GHSA-wp8c-jm64-5g84`（`parse5@8.0.1` -> `8.1.1`，开发依赖）：修复提交 `7d80b679`，`npm audit --prefix web --audit-level=high` 0 漏洞，前端 376 个测试文件 3,878 项测试与 6 个场景包复现均通过。
  - `CVE-2026-37236`（`GHSA-6gx8-r37x-4vw8`，`github.com/grpc-ecosystem/grpc-gateway/v2@v2.27.3`）：经 `go mod why` 与 CI `158264258876` / `51250921543` 核实不在 6 平台生产闭包内（生产扫描 114 包 0 命中），由 `7d80b679` 纳入 `selected`/`standalone` 有界策略并补充生产命中阻断单测（`scripts/tests/source-checks.test.mjs`）。
  - 其余安全修复（Go 1.27.5、x/net v0.64.0、x/crypto v0.60.0、klauspost/compress v1.20.2、Tor 助手、Vite/minimatch/semver）已在 `v1.32.0-rc.1`..`rc.2` 合入并通过 `v1.32.0` 完整 L3 与 `govulncheck` / Trivy 复验。
- 修复交付状态：源码、RC、稳定版标签 `v1.32.0` 与公开 Release 均已包含并通过验收；生产部署未执行（不在本次授权范围）。
- OCR 观察区间：`v1.31.2..v1.32.0`；共 49 个携带 `OCR-Review:` trailer 的提交（有效评审 36、skipped 13；有效评审中 `constrained-only=0` 16 个、`constrained-only=unreported` 19 个、`constrained-only=1` 1 个于 `83aa6d5a` 对应 `valid=H0/M1/L0`）。当前仍处于试行观察期，不做工具去留定论。

## 跨仓库联动判定

- `scriptLinkageState`：`not-required`（无需发布脚本（不适用））。
- 变更集编号：不适用。
- KPanel 实际内置脚本基线 commit / SHA-256：`1faee13f3faef164efbfa899e244fc19ad58aaff` / `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。
- 脚本候选 commit / SHA-256：不适用。
- 状态判定依据与兼容性证据：`v1.31.2..v1.32.0` 未修改 `kejilion.sh` 协议、宿主机产物布局、外联配置或镜像内置脚本；运行镜像契约与 `app-conf` 生命周期测试在 L3 及 Release 流水线全部通过。
- 本版发布决定：脚本不在范围。
- 阻断或移除的依赖范围：不适用。

## 多维质量结论

| 维度 | 状态 | 证据 | 未验证风险或不适用依据 |
| --- | --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | L3 `51257114458`、`app-conf` 生命周期及公开浏览器/真实容器验收（47+35+48+26 checks 全过） | 隔离容器使用夹具 Docker 库存与测试 CA，未覆盖实体多发行版宿主机 systemd |
| 网络入侵与供应链安全 | 已验证 | `govulncheck` 0 漏洞、`npm audit` 0 漏洞、Trivy 源码/镜像扫描、受信观察 `51250921543`（生产 114 包 0 命中）、12 二进制均为 `go1.27.5`、SBOM 与修改组件 provenance 通过 | 发布收口提交未调用外部第二家 AI 提供商，已按规范记录同提供商回退 |
| 稳定性、失败恢复与兼容 | 已验证 | 核心包 `-race`、重启旅程 26 checks、TLS 证书故障回退与离线恢复、镜像拉取超时重试单测及稳定升级 E2E 35 checks 通过 | 无长期生产 soak；未在实体 ARM/OpenRC 主机实测 |
| 性能与资源预算 | 已实现未实机验证 | 源码构建与前端分包/预载回归测试、Web/Go 全量测试通过 | 未在登记隔离实机执行 256 MiB / 1 CPU 性能压测基准 |
| 用户体验与可访问性 | 已验证 | 前端 376 文件 3,878 项测试（含 `#48` 与侧栏/窄屏/多语言契约）、公开稳定浏览器 47 checks 与升级浏览器 35 checks 均为 0 error | 未额外执行人工多缩放全页走查 |
| 数据、配置与迁移 | 已验证 | 无新增数据迁移；真实容器初始与重启配置/偏好持久化验证通过 | 生产宿主数据升级未执行（本次不含生产部署） |

## 自动门禁

- 定向测试及结果：本地执行 `scripts/check-release-notes.sh`（`TestRenderedReleaseNotesForPublication` 通过）、`npm audit --prefix web --audit-level=high`（0 漏洞）、Web `i18n:check` / `vue-tsc` / `vite build` / 376 文件 3,878 项单测 / 6 场景包复现、`scripts/tests/source-checks.test.mjs`（37/37）、`scripts/check-governance-consistency.mjs`、`scripts/report-governance-health.mjs --strict --since=v1.31.2`（`pending=0 overdue=0 unclassified=0 invalid=0`）。
- `make verify-release` 环境和结果：GitHub-hosted `ubuntu26`（`20261214.36.1`），Go `1.27.4`、Node `v26.13.1`、Docker `29.4.2`；Web（286.8s）、Go（799.8s）、Deploy（6.9s）三分组全绿，外层终态 `passed`。
- L3 外层入口 run ID、计划/脚本/bundle SHA-256、不可变 Runner ID、终态与证据目录：Release run `51257114458` attempt `1`（job `158330118858`），`scripts/run-release-l3.mjs --github-hosted` 经 `scripts/run-release-gate.sh`（`entrySha256=113c56c96d52998a4050372952e76dda8563cd3e4ce7be4e5e702b949090de6a`），2026-12-23T05:32:57.212Z 至 2026-12-23T05:53:44.587Z，终态 `passed`，artifact `l3-51257114458-1`；旧自建 Runner ID / bundle 方案已退役不适用。
- 候选 CI：治理刷新 `7d80b679` 候选 CI `51241730644`（success）及主线 CI `51244689258`（success）；1.32.0 观察候选 `209f3283` 候选 CI `51247881500`（success）与 `Trusted source scan` `51250921543`（check `158309848824`，success）；最终绑定候选 `305cff31` 候选 CI `51251571603`（`verify` `158311990163` + `windows-node` `158311989683`，success）。
- 主线 CI：`305cff31` 主线严格模式 CI `51254163577`（`verify` `158320445865` + `windows-node` `158320446445`，success）；依赖新鲜度 `51254163617`（success）。
- Release workflow：稳定标签 `v1.32.0` 触发 run [`51257114458`](https://github.com/kejilion/KPanel/actions/runs/51257114458) attempt `1` 全绿（`source-scan` `158330118358`、`windows-node` `158330118769`、`l3` `158330118858`、`release` `158341027737`、`public-acceptance / verify` `158354444194`、`stable-completion` `158355638737` 均首轮 success，`preview-completion` 按条件 skipped）。
- 发布说明门禁：草稿与最终正文门禁均通过，目标版本 `1.32.0`，8 条用户更新摘要与 3 条升级注意事项，最终正文 SHA-256 `86509c7656c04de0b17ab7d3d3b456b19ecac1c72a5171582b728257440b7d16`。
- 安全扫描、镜像契约、SBOM / provenance：strict `source-scan`、`govulncheck`、`npm audit`、原生镜像 Trivy 扫描、运行契约、12 项 Go 1.27.5 附件编译器核对、双架构 SBOM/provenance 及修改组件 provenance（`KPANEL_MODIFIED_COMPONENTS.json`）全部通过。

## 依赖与技术栈变化

- `make dependency-report` 生成时间及检测源完整性：稳定标签 `v1.32.0` 的 `Dependency freshness` run [`51257114499`](https://github.com/kejilion/KPanel/actions/runs/51257114499)（2026-12-23T05:32:19Z，report job `158330118138`）为 `success`；主线 `51254163617` 同步 `success`。
- 最近每日安全通告审计、EOL 复核状态及证据：2026-12-22 每日安全通告 `51022821577` 曾因 `parse5` 高危通告（`GHSA-wp8c-jm64-5g84`）失败；`7d80b679` 修补 `parse5` 至 `8.1.1` 后，候选、主线、L3 与 Release 的 `npm audit` 与 `govulncheck` 均通过，策略与 EOL 校验 `report-dependency-freshness.mjs --validate-only` 通过。
- 直接/基座行动项、传递依赖归属信号及期限：沿用 `dependency-policy.json#adoptionLifecycle`（安全 1/3/3 天、补丁 7/14/30 天、次版本 14/30/60 天、主版本/基座 30/90/90 天）。
- 本版采用的依赖、工具链、基础镜像、Action、扫描器或受管脚本候选：Go 构建与 `govulncheck` 基线 1.27.5、`golang.org/x/net` v0.64.0、`x/crypto` v0.60.0、`x/sys` v0.50.0、`x/term` v0.48.0、`x/text` v0.44.0、`x/sync` v0.25.0、`github.com/klauspost/compress` v1.20.2、Tor 助手同源修补、前端构建/开发依赖 Vite 8.3.7 / minimatch 11.0.10 / semver 7.8.6 / parse5 8.1.1（及 `parse5` 嵌套 `entities` 9.0.0）。
- 版本/锁文件/Action SHA/镜像 digest/脚本提交与摘要：`go.mod` / `go.sum`、`web/package-lock.json`、Tor 助手归档固定在 `305cff31`；受管 `kejilion.sh` 维持 `1faee13f3faef164efbfa899e244fc19ad58aaff`（`5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`）。
- 暂缓或拒绝候选：TypeScript 7 继续暂缓（阻断 Vue 类型检查），无新增永久例外；`CVE-2026-37236`（`grpc-gateway/v2@v2.27.3`）仅存在于非生产依赖图，窗口至 `2027-01-06` UTC 复核。
- 升级后的兼容、安全、构建、性能资源和回滚结论：全量测试、场景包复现与双架构构建通过；回滚目标为 `v1.31.2`（`sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`）。

## 隔离真机与浏览器验收

- 主机 / 发行版 / 架构 / 运行时版本：GitHub-hosted Linux amd64（`ubuntu26 / 20261214.36.1`、Docker `29.4.2`）与一次性测试容器 `kpanel-release-test:51257114458-1`（镜像 ID `sha256:842fba28a8451eb4a9b976dd234a4eca578694bc4c11f2454e72f331fcaf32f2`，固定 Dockerfile 摘要 `ff584db988262626ecea39b6728e0e0c0bf0d7739a359d42dc277be04a83c60c`）。
- 环境策略 ID 与允许用途：`github-hosted`（公开产物与隔离容器浏览器验收，不连接 `prod-108` 或生产主机）。
- 使用的精确候选或公开产物：提交 `305cff3182cf460e6067b15143bcda0fce5bad18`、公开镜像 `docker.io/kjlion/kejilion-panel@sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322`。
- 后台作业 ID、终态、退出码、超时、证据目录、命令规格路径及 SHA-256：采用 GitHub Actions 发布链路例外，run `51257114458` attempt `1` job `158354444194` 终态 `success`（退出码 0），artifact `public-51257114458-1`，入口脚本 `packaging/tests/release-browser/run.sh`（SHA-256 `2f3e261daf4c4eeac5971bc63125dab83b60c9e232322ebc07a9b86d115d454a`）、`real-feature-public.sh`（`ff9296f463f168050ae8d1b7b64141989198d7bb8fb2801189f0f27823c66c06`）与 `real-feature-browser-public.cjs`（`1563801f15ad65fb88911f0963db38b64ebf52ec86efbccca1b2e3c2c13bf39b`）。
- 测试窗口 / 循环数及风险依据：单次完整确定性公开浏览器、稳定升级与真实容器重启回归；本版未改变长驻流式协议，不适用长期 soak。
- 受影响用户旅程、视口、缩放、字号、主题、键盘/焦点、语言和失败态：公开稳定浏览器 `47` checks（`errors=0`，`mocked=false`）、稳定升级浏览器 `35` checks（`errors=0`，`mocked=false`）、真实 Panel/Agent 初始旅程 `48` checks（`errors=0`）与重启旅程 `26` checks（`errors=0`）全部通过；其余手动多倍缩放抽检未单独执行。
- 宿主机写入、失败注入、重启恢复和回滚结果：隔离容器完成应用配置、自签 HTTPS 证书故障回退、明文拒绝、显式离线恢复、真实 PTY 及容器重启恢复，未挂载宿主 Docker/systemd socket。
- 未执行场景及原因：实体 ARM / OpenRC 宿主机 systemd 与真实生产数据升级未执行（超出 GitHub-hosted 隔离验收范围）。

## 发布产物与公开仓库复核

- 公开 Release 正文、面板发布信息接口与更新弹窗：面板实时公开更新接口返回 `channel=stable`、`version=1.32.0`、`digest=sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322`、8 条非空摘要、3 条升级注意事项，`cached=false`、`stale=false`，并在公开与升级浏览器弹窗中实测通过。
- GitHub Release 的 draft / prerelease / Latest 状态：[`v1.32.0`](https://github.com/kejilion/KPanel/releases/tag/v1.32.0)（Release ID `494105746`），`draft=false`、`prerelease=false`、`published_at=2026-12-23T06:18:50Z`，GitHub Latest 已指向 `v1.32.0`；`v1.32.0-rc.6` 维持 `Pre-release`。
- Docker 版本与通道 OCI index：
  - `docker.io/kjlion/kejilion-panel:1.32.0` 与 `:latest`：`sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322`
  - `docker.io/kjlion/kejilion-panel:preview`：保持原 `v1.32.0-rc.6` 摘要 `sha256:6ca01c939cb9b5d18e623c6b158546f9821f75fe9ea976e3ffcf02529aabe4cc` 未被改写。
- `linux/amd64`、`linux/arm64` digest：
  - `linux/amd64`：`sha256:2efa0469b6ae9a89e12ceb41a6d5767d6346d9a4b770f4896b3352c422ef0ed1`（config `sha256:c4e631ec1262cf0e56b18f6927f7fb3c21595202a02d32b4825f81ea1031e3aa`）
  - `linux/arm64`：`sha256:dc6314caf86efb4f43cce56a1330b46ccc24977439daf2700a5f7dd8073a1131`（config `sha256:86163a35b85e7c479c601b217174a2159a1db97abd5406a81406c8efda43ffdd`）
- 附件及 `SHA256SUMS`：共 19 项附件全部回读校验一致（`assetManifestSha256=3edd37ed401709692b30536e2047fbcfc28badb89c95485eb99d6d6778a20c4b`）；`SHA256SUMS` SHA-256 `bf15afb1b66c247f70a7c40c6543e6139c194a882bec5a2a091e3cc63cbcbb6d`；`KPANEL_MODIFIED_COMPONENTS.json` SHA-256 `e489532f405147bcb5d154505fe2ce988f7a978a68cd693758d65aad75714fab`。
- 公开镜像 `image_e2e=pass`：公开验收 `public-release.json` 及浏览器/真实容器验收均 `status=passed`。
- `kejilion/apps` / `kejilion.sh` 契约结论：`scriptLinkageState=not-required`，运行镜像内置脚本摘要与标签一致，契约门禁通过。

## 自更新通道验收

- 稳定来源只选择正式 GitHub Latest，预览来源只选择规范稳定版或 RC，并校验唯一官方镜像 digest：已在公开更新接口与浏览器验收中实测通过（稳定版 `1.32.0` 与 `sha256:e92705d5...` 精确匹配）。
- 加入预览只切换来源并立即检查，没有自动安装：公开浏览器验收通过，开关默认 `enabled=false`、`installRequested=false`。
- 自动安装开关与一次性立即安装相互独立：验收通过。
- 旧状态默认迁移到 `stable`，重启后通道选择保持：重启旅程 26 checks 通过。
- 退出预览且稳定版较低时没有产生降级候选：本版同序列稳定版 `1.32.0` 高于 `1.32.0-rc.6`，向前升级路径已验证；低版本不降级逻辑由单测与通道契约测试覆盖。
- systemd 后台执行、更新前备份、失败恢复和失败版本隔离：由 Go 单元与更新事务测试覆盖；真实宿主机 systemd 未在本轮实机执行。
- OpenRC 与轻量 Node 的当前边界已按 `docs/release-channels.md` 明确呈现：通过。

## 生产部署安全核对

- 生产目标和部署授权范围：本次仅授权预览版发布稳定版，不包含任何生产主机部署。
- 验证/灰度环境：仅使用 GitHub-hosted 隔离容器，未连接任何自有主机或 `prod-108`。
- 正式部署环境：不适用（未授权、未执行生产部署）。
- `prod-108`：禁用全部 KPanel 操作；确认本次未连接、未备份、未部署、未升级、未核对。
- 部署前版本、健康、备份位置及摘要：不适用。
- 部署命令/入口：不适用。
- 部署后版本、Panel/Agent 状态、重启、日志、数据完整性和公网入口：不适用。
- 生产已执行写操作：否。
- 仅在隔离真机执行、未在生产执行的场景：真实 Panel/Agent 启停、证书故障恢复、PTY 与稳定升级弹窗均仅在 GitHub-hosted 隔离容器执行。

## 回滚

- 源码 / tag：`v1.31.2` / `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`。
- 镜像 digest：`docker.io/kjlion/kejilion-panel@sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`。
- 数据 / 配置备份：未执行生产写操作，不适用。
- 回滚步骤和回滚后复核：已部署实例回滚时按既有冷备份流程切回 `v1.31.2` 精确 digest 并核对 Panel/Agent 健康；不删除 `v1.32.0` 标签或不可变版本镜像。
- 回滚后生产实际版本与健康状态：不适用（未部署生产）。
- GitHub Latest、Docker `latest` 与标准更新入口实际指向：当前已切换至 `v1.32.0`（`sha256:e92705d5c148f3cda52bcce4670821a1671d6799490d462e497aaeb93bf0e322`），`preview` 保持 `v1.32.0-rc.6`。
- 公共默认更新通道决策：不适用（本版发布与公开验收均首轮通过，未发生生产回滚）。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-13T11:00:14+08:00
- 候选冻结时间：2026-12-23T12:56:51+08:00
- 生产完成时间：不适用
- 提交到生产用时：不适用
- 是否回滚、紧急热修复或重复发布：否
- 若发生失败，发现时间、恢复时间和逃逸门禁：不适用
<!-- kpanel-release-metrics:end -->

<!-- kpanel-release-process-metrics:start -->
- 已记录发布流程异常或无效证据拦截次数：2
- 其中生产写操作开始后异常次数：0
<!-- kpanel-release-process-metrics:end -->

### 流程异常明细

<!-- kpanel-release-process-incidents:start -->
[
  {
    "fingerprint": "candidate-ci/security-scan/unreviewed-upstream-cve",
    "position": "before-production-write",
    "count": 1,
    "impact": "首次稳定观察候选 ca7313d5 的候选 CI（run 51237096171，job 158264258876）在源码扫描阶段因 Trivy 数据库新增非生产间接依赖 github.com/grpc-ecosystem/grpc-gateway/v2@v2.27.3 的 CVE-2026-37236 而中断，未进入主线推进或公开发布。",
    "recoveryEvidence": "核实生产闭包 114 包 0 命中且 go mod why 确认主模块不依赖该模块后，经独立分支 release/v1.32.0-scan-scope-refresh（7d80b679）纳入 selected/standalone 有界策略与单元测试，并同步修补开发依赖 parse5@8.1.1；候选 CI 51241730644 与主线 CI 51244689258 均通过，后续 1.32.0 候选 209f3283 与 305cff31 全链路通过。",
    "permanentAction": "7d80b679 在 scripts/torrent-backport-baseline.mjs、scripts/tests/source-checks.test.mjs 与 .github/workflows/ci.yml 中补齐 CVE-2026-37236 生产命中阻断测试，并修复 FIRST_MAIN 单次过渡时保留 GOVERNANCE_CI_TOKEN 候选 CI 门禁校验的闭环。",
    "historicalReleases": []
  },
  {
    "fingerprint": "trusted-source-scan/scan-observation/pre-main-policy-lag",
    "position": "before-production-write",
    "count": 1,
    "impact": "前置扫描策略更新分支 release/v1.32.0-scan-scope-refresh 候选 CI（51241730644）通过后，自动触发的 Trusted source scan（51244600443）仍在旧主线 5e550d9c 上运行，旧校验器拒绝新 47 项策略并失败；未影响主线准入或公开发布。",
    "recoveryEvidence": "7d80b679 通过主线 CI 51244689258 成为受信控制面后，基于新主线触发的 Trusted source scan 51250921543（check 158309848824）对 209f3283 首轮通过并成功签发三份扫描注解。",
    "permanentAction": "保持 fail-closed 策略不变；后续涉及有界扫描范围扩展时，先完成治理分支候选 CI 与 FIRST_MAIN 主线落地，再在更新后的主线控制面下触发并绑定产品候选的 Trusted source scan。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->

已核对最近五份稳定验收记录（`v1.31.2`、`v1.31.1`、`v1.31.0`、`v1.30.0`、`v1.29.0`），本次两项流程异常指纹均未在滚动 5 个正式版本内重复。

## 遗留风险与后续准入

- 本地资源回收（按 `docs/project-management.md` 13.1）：未执行自动删除；本轮创建的临时治理工作树、候选工作树与本地验收证据保留，待后续按 13.1 统一盘点回收。
- 未验证风险：未在实体 ARM / OpenRC / systemd 主机执行实机部署与长期 soak；未在登记隔离实机重跑 256 MiB / 1 CPU 性能压测；发布收口复核为单提供商同会话（未调用第二家 AI 提供商）。
- 已实现待实机准入：如后续需要授权生产升级或关闭 #48 issue，在对应授权下独立执行。
- 不阻断本版的理由：`v1.32.0` 精确提交 `305cff31` 已通过候选 CI、受信源码观察、主线严格 CI、完整 L3、双架构镜像发布、GitHub Latest 公开验收与真实容器/浏览器 E2E，且本次不含生产部署。
- 后续应进入的自动门禁或专项工作流：下一版本周期内持续跟踪 `CVE-2026-37236` 窗口（`2027-01-06` UTC）与 `dependency-policy.json` 行动项期限。
