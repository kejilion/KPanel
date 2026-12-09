# KPanel v1.31.2-rc.1 发布验收记录

日期：2026-12-09

发布级别：L3

候选提交 / 标签：f8639c6c8312cfa4bd4cbbda13fa408125dca0ec / v1.31.2-rc.1

上一稳定版本 / 回滚点：v1.31.1 / 92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5；docker.io/kjlion/kejilion-panel@sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47

releaseChannel：preview

releaseTrain：1.31.2

候选分支与发布后处置：release/v1.31.2-candidate / RC1 期间保留

- 原分支 / 精确 tip / 处置分类：release/v1.31.2-candidate @ f8639c6c8312cfa4bd4cbbda13fa408125dca0ec；预览版序列候选，按 project-management.md 10.2 保留。
- 归档 ref 与 SHA / 远端复核结果：预览候选不归档；本地已归档 release/scan-annotation-limit-20261209 和 integrate/v1312-release-automation-main，均指向 archive/<原分支名> @ 8d87983a2199310b4be537d94e352ae43808f4da。远端 refs/heads/release/scan-annotation-limit-20261209 仍存在且精确指向 8d87983a2199310b4be537d94e352ae43808f4da；没有删除或改写远端引用。
- 本次来源任务分支：release/scan-annotation-limit-20261209 @ 8d87983a，已包含在 RC1 的祖先链；本地归档证据为 archive/release/scan-annotation-limit-20261209。集成工作分支 integrate/v1312-release-automation-main 与来源分支同 SHA，已保存在 archive/integrate/v1312-release-automation-main。
- 本地分支/upstream/worktree：release/v1.31.2-candidate 在 C:\GitHub\_release-candidates\kpanel-v1312，干净且 upstream 为 origin/release/v1.31.2-candidate。已核实来源与集成工作树干净后回收其目录；对应精确提交仍由本地 archive refs 和远端来源分支保留。主工作区 C:\GitHub\kejilion-panel 的 scene-packs/catalog.json 与 scene-packs/abyssal-garden、atlantis、blackhole 未触碰。
- 未完成归档项 / 责任人 / 下次复核触发条件：远端 release/scan-annotation-limit-20261209 尚未归档。原因是删除远端引用需要单独明确授权；责任人：KPanel 发布负责人；触发条件：稳定版 v1.31.2 发布收尾或取得该精确分支远端归档授权。RC1 分支继续保留。

归档不代表生产上线。本次产物已发布，生产未部署。

## 发布画像

- 业务域：安全加固、生命周期稳定性、性能优化、可信扫描与发布治理。
- 变更面：后端安全边界、传输/恢复/关闭流程、数据库与热路径优化、发布与扫描治理；前端 package manifest 仅同步预览版本号。
- 受影响用户旅程：下载并核验预览版、选择 preview 更新通道、执行升级与重启后确认 Panel / Agent 配置状态。
- 未变化契约：本次未变更应用市场默认入口、端口、Compose 部署契约或 Agent 权限；未发布 kejilion.sh 配套版本。API / 数据兼容矩阵未对所有外部集成逐项实测。
- 风险等级及理由：L3。改动涉及安全边界、发布治理与可恢复升级；通过精确候选 CI、L3、主线 CI、真实浏览器和隔离容器验收后以 prerelease 形式发布。

## 发布范围与未纳入内容

- 用户可见更新：包含 MCP/AI 文件边界、SSRF/OAuth/输入检查加固，HTTP 传输时限、恢复预检与生命周期关闭稳定性改进，以及锁竞争、重复 I/O、SQLite 写放大和热点分配优化；另含可信扫描证据及注解长度治理。发布正文含安全、修复、性能和兼容说明。
- 精确提交清单：v1.31.1..v1.31.2-rc.1 共 30 个提交，精确范围见 [GitHub compare](https://github.com/kejilion/KPanel/compare/v1.31.1...v1.31.2-rc.1)；首个纳入提交 66fda070d4032d19c77a18ebe669fa911df54400，最终候选 f8639c6c8312cfa4bd4cbbda13fa408125dca0ec。
- 明确未纳入的分支、文件或后续事项：生产部署、GitHub Latest、Docker latest、应用市场默认更新入口均未改变；scene-packs 本地未提交内容未纳入；远端治理来源分支归档待授权。

## 外部审计与修复交付

安全盲审按 PROJECT_RULES.md 5.4 记录。盲审未执行不等于安全通过。

- 安全盲审补漏（quality-audit review 档）：本次收尾未运行，状态 not-run；未提供“无发现”结论。后续稳定版准入时重审未覆盖范围并复核现有证据。
- node scripts/security-review-scope.mjs --base v1.31.1 输出：recorded=20 groups；missing=0、stale=0（本候选范围记录完整不等同于盲审完成）。可信扫描来源 run 48280063604，源 CI run 48278856469。
- finding fingerprint / 修复 commit / 独立复核与回归证据：安全扫描注解限长修复 8d87983a；同提供方 Codex L2 证据记录于 .governance/review-evidence/7717d515cbaf0cc3baf03993536212867f7c4896659313dafb4637cccdb4df16.md 和 .governance/review-evidence/11dcd6bcdaa86aa1d236a44e6e39259f1c6072d2ec6abb79d1a49b1a4ca3a10d.md。用户明确要求不使用其他 AI，因此本轮未做跨提供方复核，也未调用外部 AI；这不替代仓库默认的不同提供方复核要求。
- 修复交付状态：扫描注解限长修复源码位于 RC1，精确 tag 与公开 Release 均绑定 f8639c6c；公开产物验收成功。生产部署不适用，未执行。
- OCR 观察区间 / 适用候选计数及口径 / 有效、skipped、unreported 数 / 经抽查成立的 constrained-only：观察 66fda07..f8639c6 历史中有 14 条 OCR trailer 记录；其中 9 条 unreported、0 条显式 skipped。有效且互不重叠的候选数未统计；其余记录存在复用/重叠范围，不合并为有效次数。最终注解修复记录 10d9029 的范围 f341668..6ca1199 覆盖 1/1 文件、free-form=0、H0/M0/L0、constrained-only=0。数值不跨重叠记录相加。
- 按 PROJECT_RULES.md 5.5：这是 v1.31.2 首个 RC 周期，样本不足三个稳定周期，不据此宣称 OCR 有效或应退出。
- 候选分支原始 tip、归档位置和远端核验见本记录开头；RC1 候选按 release-channels.md 保留。

## 跨仓库联动判定

- scriptLinkageState：not-required（无需发布脚本，不适用）。
- 变更集编号：不适用。
- KPanel 实际内置脚本基线 commit / SHA-256：镜像标签记录的脚本 revision 1faee13f3faef164efbfa899e244fc19ad58aaff；SHA-256 5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23。
- 脚本候选 commit / SHA-256：不适用。
- 状态判定依据与兼容性证据：发布镜像标签与契约校验确认脚本联动不需要发布；kejilion/apps 未改变。
- 本版发布决定：脚本不在范围。
- 阻断或移除的依赖范围：不适用。

## 多维质量结论

| 维度 | 状态 | 证据 | 未验证风险或不适用依据 |
| --- | --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | 隔离 Panel/Agent 初始验收 48 项、重启后验收 26 项，均 0 errors。 | 未覆盖所有外部安装形态与第三方集成。 |
| 网络入侵与供应链安全 | 已验证 | 候选与主线 CI、可信扫描 receipt、L3 通过；20 个安全审查组有范围记录。 | 独立盲审 not-run；扫描结果不能证明无逻辑漏洞。 |
| 稳定性、失败恢复与兼容 | 已验证 | L3 web/go/deploy 三 lane 退出码均为 0；隔离容器重启验收通过。 | 未做生产流量 soak；生产未部署。 |
| 性能与资源预算 | 已实现未实机验证 | 本版包含锁竞争、重复 I/O、SQLite 写放大和热点分配优化；L3 通过。 | 未取得生产规模的负载/资源基线与 soak 报告。 |
| 用户体验与可访问性 | 已实现未实机验证 | 公开浏览器检查 45 项、预览升级浏览器检查 31 项，均 0 errors、0 asset failures。 | 全量键盘、缩放、语言和辅助技术矩阵未记录。 |
| 数据、配置与迁移 | 已验证 | 隔离环境重启后 TLS、设置、命令历史与桌面状态恢复；错误证书按 fail-closed 处理。 | 未在生产数据上执行迁移，亦未连接生产环境。 |

## 自动门禁

- 定向测试及结果：由精确候选 CI、L3 与公开验收 workflow 执行，均通过；L3 三条 lane 退出码均为 0。
- make verify-release 环境和结果：Release L3 使用 GitHub-hosted ubuntu26 runner；镜像版本 20261129.15.1，Go 1.27.4、Node v26.13.1、Docker 29.4.2。L3 job 148269776268 / runner 1000005716 通过；入口 SHA-256 8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138；源码树身份 cbff2a6e232c79fab55b5363a5b123ed28fc9e1a，identityUnchanged=true。证据位于本机 C:\GitHub\_release-evidence\kpanel-v1312-rc1-20261209\l3。
- L3 运行：完整 Publish preview run 48294332581；候选 SHA f8639c6c8312cfa4bd4cbbda13fa408125dca0ec。初始精确候选 CI run 48291834211 成功；来源候选 CI run 48277030015 成功；主线 CI run 48276379144 attempt 2 成功。
- Release workflow：[run 48294332581](https://github.com/kejilion/KPanel/actions/runs/48294332581)，success；公开验收 job 148300587655 成功，报告 mocked=false。公开浏览器验收和隔离容器报告：Panel/Agent 48 项、重启 26 项、普通浏览器 45 项、预览升级浏览器 31 项，全部 errors=0、asset failures=0。
- 发布说明门禁：最终版本 v1.31.2-rc.1；发布摘要 5 条，升级提示 2 条；正文包含安全、修复、性能、兼容和预览风险说明。
- 安全扫描、镜像契约、SBOM/provenance：20 组可信扫描范围记录；发布身份绑定附件清单和正文摘要；公开镜像双架构契约及 SBOM/provenance 检查通过。Release 共 19 个附件，SHA256SUMS 校验项 15 个。

## 依赖与技术栈变化

- make dependency-report 生成时间及检测源完整性：最近可用依赖新鲜度 run 48217764755 的 report job 成功（2026-12-09 03:02:13Z）；对应提交 d98de5f62dd7f4ebd0a4f979ae46cd783434da29，早于最终候选。安全通告 job skipped；该记录不能作为最终候选的完整安全通告审计。
- 最近每日安全通告审计、EOL 复核状态及证据：未验证；无可引用的当日完整审计产物。
- 直接/基座行动项、传递依赖归属信号及首次完整检测后的启动/决策/处置期限：未记录完整证据；稳定版前复核。
- 本版采用的依赖、工具链、基础镜像、Action、扫描器或受管脚本候选：未采用依赖或工具链升级；Go/npm 第三方依赖图未变更。web/package.json 与 web/package-lock.json 只同步包版本号到 1.31.2-rc.1；workflow 治理文件有变更。
- 版本/锁文件/Action SHA/镜像 digest/脚本提交与摘要：发布镜像摘要见“发布产物”章节；本版无依赖升级候选。
- 暂缓或拒绝候选、证据、负责人、复核日期和退出条件：每日通告与 EOL 复核列为稳定版前待办；责任人为发布负责人，触发条件为 v1.31.2 stable 准入。
- 升级后的兼容、安全、构建、性能资源和回滚结论：不适用（没有依赖升级）；预览镜像保留可回滚到 v1.31.1 的 tag 和摘要。

## 隔离真机与浏览器验收

- 主机/发行版/架构/运行时版本：GitHub-hosted ubuntu26；L3 使用 Go 1.27.4、Node v26.13.1、Docker 29.4.2。双架构发布产物为 linux/amd64 与 linux/arm64。
- 环境策略 ID 与允许用途：GitHub-hosted Release L3 与公开产物验收；未使用生产主机。
- 使用的精确候选或公开产物：v1.31.2-rc.1，commit f8639c6c8312cfa4bd4cbbda13fa408125dca0ec，镜像 index digest sha256:c1a458adbd90cb8df844dc9473bd35c6d1c7008cadd30bfe1798ffae435af217。
- 后台作业 ID、终态、退出码、超时、证据目录、命令规格路径及 SHA-256：L3 job 148269776268 success；公开验收 job 148300587655 success；L3 artifact 16280028263；公开验收 artifact 16283333372。L3 入口 SHA-256 8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138；本机证据目录 C:\GitHub\_release-evidence\kpanel-v1312-rc1-20261209。
- 测试窗口/循环数及风险依据（无 soak 时写不适用依据）：单次 workflow 验收；没有长时间 soak，preview 与容器生命周期验收不替代生产负载。
- 受影响用户旅程、视口、100%/125%/200% 缩放、最小计算字号、主题、键盘/焦点、语言和失败态：浏览器检查 45 项、预览升级检查 31 项；报告均 0 errors。完整视口/缩放/键盘/语言矩阵未记录，留作稳定版前风险核验。
- 宿主机写入、失败注入、重启恢复和回滚结果：只在隔离容器运行；TLS/证书 fail-closed、重启后配置恢复验收通过。未对生产主机执行写入或 systemd 操作。
- 未执行场景及原因：生产部署与生产数据迁移未执行；本版为预览发布且未授权生产写入。

## 发布产物与公开仓库复核

- 公开 Release 正文、面板发布信息接口与更新弹窗：GitHub Release、公开镜像和更新元数据版本/digest 一致；release notes 有 5 条更新和 2 条升级提示。浏览器验收 45/31 项全部无错误；记录未独立列出每种面板 UI 视口截图。
- GitHub Release 的 draft / prerelease / Latest 状态：draft=false，prerelease=true；GitHub Latest 保持 v1.31.1。
- Docker 版本与通道 OCI index：v1.31.2-rc.1 / preview 均为 sha256:c1a458adbd90cb8df844dc9473bd35c6d1c7008cadd30bfe1798ffae435af217；Docker latest 保持 v1.31.1，sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47。
- linux/amd64、linux/arm64 digest：amd64 sha256:4c8aed548eb3aa3eae5a19ba6bce22797c8f17c70d108d044b5463bf9a54efff；arm64 sha256:340f5b663ed363edd1410565bde9f2752fd6bc59d3790e0d9b2cdadda31ac9cf。
- 附件及 SHA256SUMS：19 个 Release 附件；15 个校验项。SHA256SUMS 附件 digest sha256:79e7441f7ec4345fa9cf07b4e6a4d1967cdde0a050416a243f6c8596d0460d34；KPANEL_MODIFIED_COMPONENTS.json digest sha256:635d78f813315e7e66ca1b3c9baef34ad8dcc006b817bfda12950dce6b28aa4b。
- 公开镜像 image_e2e=pass：已验证，公开验收 job 148300587655 成功。
- kejilion/apps / kejilion.sh 契约结论：应用市场未更新，scriptLinkageState=not-required；已发布镜像记录的内置脚本 revision/SHA 见跨仓库联动章节。

## 自更新通道验收

- 稳定来源只选择正式 GitHub Latest，预览来源只选择规范稳定版或 RC，并校验唯一官方镜像 digest：已验证；preview 对应本版公开 index digest，stable/latest 仍指向 v1.31.1。
- 加入预览只切换来源并立即检查，没有自动安装：公开预览升级浏览器检查 31 项通过；无自动安装写入生产主机。
- 自动安装开关与一次性立即安装相互独立：隔离预览流程验收通过；未对生产服务触发安装。
- 旧状态默认迁移到 stable，重启后通道选择保持：隔离容器初始与重启验收通过；浏览器与容器结果见 run 48294332581。
- 退出预览且稳定版较低时没有产生降级候选：预览通道检查通过；Release 说明提示退出预览不会自动降级。
- systemd 后台执行、更新前备份、失败恢复和失败版本隔离：在隔离容器与浏览器场景按发布验收通过；未在生产 systemd 执行。
- OpenRC 与轻量 Node 的当前边界已按 docs/release-channels.md 明确呈现：发布说明保留平台边界；未对所有真实发行版组合实机覆盖。

## 生产部署安全核对

- 生产目标和部署授权范围：不适用（preview，未授权生产部署）。
- 验证/灰度环境：仅 GitHub-hosted 隔离验收；未连接 prod-108。
- 正式部署环境：不适用（preview 禁止生产部署）。
- prod-108：确认本次未连接、未备份、未部署、未升级、未核对。
- 部署前版本、健康、备份位置及摘要：不适用，未执行生产操作。
- 部署命令/入口：不适用。
- 部署后版本、Panel/Agent 状态、重启、日志、数据完整性和公网入口：不适用；没有生产变更。
- 生产已执行写操作：否。
- 仅在隔离真机执行、未在生产执行的场景：浏览器验收、公开镜像 E2E、Panel/Agent 容器启动、证书错误处理、重启恢复与配置持久性。

## 回滚

- 源码/tag：v1.31.1，commit 92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5。
- 镜像 digest：docker.io/kjlion/kejilion-panel@sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47。
- 数据/配置备份：本次无生产备份，也没有生产数据写入；用户安装环境应按常规升级备份。
- 回滚步骤和回滚后复核：从 preview 切回 stable 并按 v1.31.1 digest 手动恢复；核对版本、Panel/Agent 健康及配置。退出 preview 不会自动降级。
- 回滚后生产实际版本与健康状态：不适用，未部署。
- GitHub Latest、Docker latest 与标准更新入口实际指向：均保持稳定 v1.31.1；Docker latest digest 为 sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47；标准更新入口未切换至 preview。
- 公共默认更新通道决策：不适用（预览版不改变公共默认更新通道）。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-05T02:00:12+08:00
- 候选冻结时间：2026-12-09T19:28:32+08:00
- 生产完成时间：不适用
- 提交到生产用时：不适用
- 是否回滚、紧急热修复或重复发布：否
- 若发生失败，发现时间、恢复时间和逃逸门禁：不适用
<!-- kpanel-release-metrics:end -->

<!-- kpanel-release-process-metrics:start -->
- 已记录发布流程异常或无效证据拦截次数：3
- 其中生产写操作开始后异常次数：0
<!-- kpanel-release-process-metrics:end -->

### 流程异常明细

<!-- kpanel-release-process-incidents:start -->
[
  {
    "fingerprint": "main-ci/eligible-branch-gate/prerequisite-order",
    "position": "before-production-write",
    "count": 1,
    "impact": "主线 CI 首次 attempt 被仓库门禁拦截，要求同 SHA release 分支 CI 先成功；没有影响公开产物、稳定通道或生产。",
    "recoveryEvidence": "release 分支 CI run 48277030015 成功后，main CI run 48276379144 attempt 2 对同一 SHA 成功；完整 Publish preview run 48294332581 成功。",
    "permanentAction": "后续按候选 CI、主线 CI、Release 的顺序执行，并在触发主线 CI 前核对同 SHA 候选通过记录；责任人为 KPanel 发布负责人，下次 RC 发布前复核。",
    "historicalReleases": []
  },
  {
    "fingerprint": "candidate-ci/change-aware-verification/stale-business-context",
    "position": "before-production-write",
    "count": 1,
    "impact": "验收记录专用候选 CI run 48311507039 在 change-aware verification 阶段被业务上下文新鲜度门禁拦截；Windows 检查通过，已公开 Release 与生产未受影响。",
    "recoveryEvidence": "失败日志报告 commits=50>=50；canonical review 在 commit 5fa147963b2305e77d0a794797f365f460cec29a 刷新，随后 freshness checker 通过，baseline=f8639c6、commits=2、releases=0；产品 Release run 48294332581 保持 success。",
    "permanentAction": "每次推送治理/验收候选前运行 node scripts/check-business-context-freshness.mjs；达到阈值时先刷新 canonical review 再推送。责任人为 KPanel 发布负责人，下次 RC 候选推送前复核。",
    "historicalReleases": []
  },
  {
    "fingerprint": "candidate-ci/release-acceptance-coverage/preview-filename",
    "position": "before-production-write",
    "count": 1,
    "impact": "候选 CI run 48313287873 的验收覆盖门禁把 RC 记录的稳定版文件名当作未发布 stable tag；本次产品 tag/Release、stable/latest 与生产未改变。",
    "recoveryEvidence": "run 48313287873 明确报告 v1.31.2 acceptance path 指向未发布稳定 tag；将记录改用 docs/release-v1.31.2-rc.1-acceptance.md 后，直接验收校验与 stable-tag coverage 检查通过。",
    "permanentAction": "预览记录文件名必须包含精确 -rc.N- 后缀，release-vX.Y.Z-acceptance.md 仅用于已发布 stable tag；推送前运行 acceptance validator 与 coverage gate。责任人为 KPanel 发布负责人，下次 RC 记录提交前复核。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->

## 遗留风险与后续准入

- 本地资源回收（按 docs/project-management.md 13.1）：已回收两个干净的任务 worktree，精确提交 8d87983a 保存在两个本地 archive refs；没有清理发布证据目录，净释放字节未测量。
- 未验证风险：独立安全盲审/跨提供方 L2 复核未执行（遵从用户“不使用其他 AI”的明确要求）；每日安全通告及 EOL 状态未验证；生产规模性能与全量可访问性矩阵未验证；远端治理分支仍待归档授权。
- 已实现待实机准入：预览更新与生命周期改动已在 GitHub-hosted 隔离容器验收；未在生产环境或所有服务管理器组合实机验证。
- 不阻断本版的理由：本版作为预览 prerelease 发布；候选 CI、L3、主线 CI、Release 与公开验收均通过，默认 stable/latest 未改变，生产未部署。
- 后续应进入的自动门禁或专项工作流：稳定版准入前运行安全盲审 review 档并审查仍缺失范围；补齐每日通告/EOL 记录和性能/可访问性证据；取得授权后归档远端 release/scan-annotation-limit-20261209。
