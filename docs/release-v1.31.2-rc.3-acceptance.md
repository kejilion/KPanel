# KPanel v1.31.2-rc.3 发布验收记录

日期：2026-12-10

发布级别：L3

候选提交 / 标签：`2217ed74dc7a7d3c43d196d057f2397608185f8f` / `v1.31.2-rc.3`

上一稳定版本 / 回滚点：`v1.31.1` / `92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5`；`docker.io/kjlion/kejilion-panel@sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47`

`releaseChannel`：`preview`

`releaseTrain`：`1.31.2`

候选分支与发布后处置：`release/v1.31.2-candidate` / 预览候选保留，稳定版发布后再按仓库归档流程处置

- 原分支 / 精确 tip / 处置分类：公开 RC3 时 `release/v1.31.2-candidate @ 2217ed74dc7a7d3c43d196d057f2397608185f8f`，预览发布候选。
- 归档 ref 与 SHA（或历史 tag/bundle 恢复证据）/ 远端复核结果：预览期间不归档；公开时远端候选与 `main` 均精确指向 `2217ed74dc7a7d3c43d196d057f2397608185f8f`。RC3 的不可变 tag 对象为 `3b531e5037225c70a3a4b868094fe1b7c4f364ea`。
- 本次来源任务分支：#46 修复提交 `74a8d06d8db896f62304fd583708b44901527381` 已包含在候选祖先链，另含发布 API 校验认证修复 `1d8110bd44d756177b715e398d0a6aba51b7b5e8`；均无待纳入的同一修复提交。
- 本地分支/upstream/worktree：候选分支在 `C:\GitHub\_release-candidates\kpanel-v1312`，公开时工作树干净，upstream 与远端候选 tip 一致。原工作树 `C:\GitHub\kejilion-panel` 的 scene-packs 未提交改动未触碰、未纳入。
- 未完成归档项 / 责任人 / 下次复核触发条件：候选作为同一 1.31.2 发布列车保留；稳定版公开验收成功后复核归档。远端候选删除仍按单独授权要求处理。

预览产物已发布，生产未部署。

## 发布画像

- 业务域：宿主操作安全诊断、更新恢复稳定性、性能及发布治理。
- 变更面：Agent 主机脚本安装/更新/迁移前的系统目录权限检查，错误向 Panel 透传及终端/Docker 界面提示；发布 API 校验认证修复和既有兼容性改进。
- 受影响用户旅程：从 `1.31.1` 更新后，主机系统目录权限不合规时能定位阻断路径与原因；管理员修正后重启 Agent，再恢复终端和宿主操作。
- 未变化契约：不自动 `chmod` 宿主系统目录；无新增数据库迁移、协议变化或配套脚本要求；应用市场默认入口仍为稳定通道。
- 风险等级及理由：L3。该修复影响宿主机写入门禁和 Agent/Panel 错误链路，完成精确候选 CI、全量 L3、公开产物及真实隔离容器验收后发布为 prerelease。

## 发布范围与未纳入内容

- 用户可见更新：修复 #46 对宿主系统目录权限的诊断与面板提示；包含安全边界、更新恢复、生命周期及性能改进。Release 正文有 6 条更新和 3 条升级提示。
- 精确提交清单：`v1.31.1..2217ed74dc7a7d3c43d196d057f2397608185f8f`；完整差异见 [GitHub compare](https://github.com/kejilion/KPanel/compare/v1.31.1...v1.31.2-rc.3)。首个纳入提交为 `66fda070d4032d19c77a18ebe669fa911df54400`。
- 明确未纳入的分支、文件或后续事项：生产部署、GitHub Latest、Docker `latest` 和公共默认更新通道均未改变；原工作树中的 scene-packs 改动未纳入。

## 外部审计与修复交付

- 安全盲审补漏（quality-audit review 档）：本次未运行，状态 not-run；不据此宣称没有安全发现。用户明确要求不使用其他 AI。
- `node scripts/security-review-scope.mjs --base v1.31.1`：`recorded=21 groups`，未列出 missing 或 stale 包组。全量候选 CI、可信源码扫描和 L3 安全/供应链门禁通过。
- finding fingerprint / 修复 commit / 独立复核与回归证据：#46 修复为 `74a8d06d8db896f62304fd583708b44901527381`，包含 Agent 问题码透传、Panel 映射、终端/Docker 提示及对应回归测试。用户禁止其他 AI；候选记录未声称跨提供方复核，现有 review evidence 明确记录同提供方回退。
- 修复交付状态：#46 已进入 RC3 源码、不可变 tag、GitHub prerelease、双架构 OCI 镜像及真实公开更新信息验收；稳定版将从该已验收候选范围准备。生产未部署。
- OCR 观察区间 / 适用候选计数及口径 / 有效、skipped、unreported 数 / constrained-only：修复提交记录 OCR skipped，原因是用户禁止额外 AI；本次未独立重算发布范围内所有历史 trailer 的去重有效数，未验证数不推断为零。
- PROJECT_RULES.md 5.5：1.31.2 是当前版本列车；样本不足三个稳定周期，不据此评价 OCR 工具有效性或退出时机。
- 候选分支和提交处置见本记录开头；稳定版完成并公开验收后再按 `docs/release-channels.md` 与 `docs/project-management.md` 10.2 收尾。

## 跨仓库联动判定

- `scriptLinkageState`：`not-required`（无需发布脚本）。
- 变更集编号：不适用。
- KPanel 实际内置脚本基线 commit / SHA-256：`1faee13f3faef164efbfa899e244fc19ad58aaff` / `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。
- 脚本候选 commit / SHA-256：不适用。
- 状态判定依据与兼容性证据：本版没有更改独立发布脚本；公开 OCI 配置仍绑定上述脚本身份，应用生命周期和镜像契约门禁通过。
- 本版发布决定：脚本不在范围。
- 阻断或移除的依赖范围：不适用。

## 多维质量结论

| 维度 | 状态 | 证据 | 未验证风险或不适用依据 |
| --- | --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | Go Agent/Panel 测试、Web 全量测试及公开浏览器更新流程通过；#46 错误码与操作指引可到达界面。 | 未在 Orange Pi/Armbian 实体宿主复现原权限布局。 |
| 网络入侵与供应链安全 | 已验证 | 候选 CI 源码/依赖/密钥配置扫描、可信源码门禁及 L3 镜像、SBOM/provenance 门禁通过。 | 未运行独立 quality-audit 盲审；用户禁止使用其他 AI。 |
| 稳定性、失败恢复与兼容 | 已验证 | 真实 Panel/Agent 初始与重启验收通过；预览退出不触发自动降级；无数据迁移。 | 未进行长时间生产 soak。 |
| 性能与资源预算 | 已实现未实机验证 | L3 资源预算门禁通过；Release notes 描述锁、I/O、SQLite 写放大优化。 | 未在低配实体 ARM 主机做持续负载对比。 |
| 用户体验与可访问性 | 已验证 | 公开浏览器 45 项、预览升级 31 项，均 passed、errors=0。 | 两份浏览器报告各记录 1 条非阻断 assetFailures；完整缩放/读屏矩阵未单独留证。 |
| 数据、配置与迁移 | 已验证 | 真实容器重启后桌面、偏好、历史及本地应用状态检查通过；不新增 schema migration。 | 未在生产主机执行迁移。 |

## 自动门禁

- 定向测试及结果：候选 CI 在精确 SHA `2217ed74dc7a7d3c43d196d057f2397608185f8f` 通过；L3 Go 全量测试通过，含 `internal/agent`、`internal/panel`；Web `367` 个测试文件通过，`3795` passed、`6` skipped。与 #46 对应的 Agent/Panel/UI 回归测试在该精确源代码的全量门禁中执行。
- `make verify-release` 环境和结果：由 GitHub-hosted L3 外层入口执行，状态 passed；无本机 Go 工具链，未在本地重复跑同一命令。
- L3 外层入口 run ID、计划/脚本/bundle SHA-256、Runner ID、终态与证据：run `48525959902` attempt `1`，candidate 精确匹配；入口 SHA-256 `8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138`；Runner `ubuntu26 / 20261129.15.1`，Go `1.27.4`、Node `26.13.1`、Docker `29.4.2`；receipt 状态 passed，L3 artifact `l3-48525959902-1`。
- 候选 CI：run `48523932194`，Windows 与 Linux verify 均 success，head SHA 与候选一致。
- 主线 CI：预览发布 run `48525959902` 的 candidate-ci、main-ci Windows/Linux jobs 均 success，promotion 后 `main` 指向候选 SHA。
- Release workflow：run `48525959902` 的 `publish/release` success；预览 GitHub Release 和 preview OCI channel 已发布。第一次公开验收在 `restart` 阶段失败，后由原 snapshot 只读恢复 run `48537241339` 完成全部验收。
- 发布说明门禁：目标版本 `1.31.2-rc.3`；正文 6 条摘要、3 条升级提示，公开更新接口与候选 digest 相符。
- 安全扫描、镜像契约、SBOM/provenance：候选 CI、L3 与 Release job 全部通过；amd64/arm64 镜像身份和公开附件回读匹配。

## 依赖与技术栈变化

- `make dependency-report` 检测源、每日安全通告及 EOL 复核：候选依赖图无新增变更；dependency freshness run `48519739530` success。未在本地重跑完整报告。
- 本版新采用的依赖、工具链、基础镜像、Action、扫描器或受管脚本候选：无产品依赖变更；发布工具链按仓库固定版本运行。
- 暂缓或拒绝候选：本次没有依赖升级提案；未引入新的例外。
- 回滚结论：稳定回滚目标保持 `v1.31.1` 及其不可变 digest；RC3 为独立不可变版本镜像。

## 隔离真机与浏览器验收

- 主机/发行版/架构/运行时版本：GitHub-hosted Linux Runner 和固定测试容器；Panel/Agent 实际容器旅程通过。未使用登记的实体 ARM 主机。
- 环境策略 ID 与允许用途：仓库发布工作流定义的 GitHub-hosted 隔离容器验收；不连接生产主机。
- 使用的精确候选或公开产物：commit `2217ed74dc7a7d3c43d196d057f2397608185f8f`，公开镜像 digest `sha256:a626f05137b609c3a6b61c5cb2a6622428141fc2a5071c024e6c48e3919768fc`。
- 后台作业 ID、终态、退出码与证据：发布 run `48525959902` 保留首次失败；只读恢复 run `48537241339` success，public artifact `public-48537241339-1`。真实 Panel/Agent 初始旅程 48 checks、重启旅程 26 checks，均 passed、errors=0；公开浏览器 45 checks、预览升级 31 checks，均 passed。
- 测试窗口/循环数及风险依据：单次完整发布验收；无长时间 soak，真实隔离流程不等同于生产长期负载。
- 受影响旅程、语言和失败态：验证 release notes、升级通道、桌面与配置恢复、应用边界、TLS/证书故障与恢复；公开 API 返回 RC3、正确 digest、6 条说明和 3 条升级提示。未记录完整 100%/125%/200% 缩放与读屏矩阵。
- 宿主机写入、失败注入、重启恢复和回滚：仅隔离容器执行，Agent/Panel 重启和配置恢复通过；没有对生产宿主机改权限或执行 systemd 操作。
- 未执行场景及原因：原始 Armbian/Orange Pi 权限布局未实机复现；没有实体机授权，也不影响此次公开预览验收结论。

## 发布产物与公开仓库复核

- 公开 Release 正文、面板发布信息接口与更新弹窗：RC3、digest、更新摘要及升级提示一致；只读恢复检查接口返回 `cached=false`、`stale=false`。
- GitHub Release 状态：`draft=false`、`prerelease=true`；GitHub Latest 保持 `v1.31.1`。
- Docker 版本与通道 OCI index：`1.31.2-rc.3` / `preview` 均为 `sha256:a626f05137b609c3a6b61c5cb2a6622428141fc2a5071c024e6c48e3919768fc`；Docker `latest` 保持 `v1.31.1`。
- `linux/amd64` digest：`sha256:be97b41988fcfd172d087ee8a73fe9e89604f3da35c91d228a0f9d01599522d1`；`linux/arm64` digest：`sha256:ee1335a29a21c506355966c66e56fc5b786748583413883b8e6dc67780f7ab86`。
- 附件及 `SHA256SUMS`：19 个 Release 附件、15 个校验项；`SHA256SUMS` digest `sha256:098c1e779b4b7321dbf963c3cb283452b030d5908cd837a715b49cab8200ab9c`；`KPANEL_MODIFIED_COMPONENTS.json` digest `sha256:b4a1f10bbc19ab2b05115fddd71b61e5dd018a5d81fc48394f1f2d65f242b9c3`。
- 公开镜像 `image_e2e=pass`：L3 与公开产物验收均通过。
- `kejilion/apps` / `kejilion.sh` 契约：应用市场未改动；`scriptLinkageState=not-required`，镜像内置脚本 revision/SHA 与跨仓库联动章节一致。

## 自更新通道验收

- 稳定来源仅选择 GitHub Latest，预览来源选择已发布稳定版或规范 RC，并校验官方镜像 digest：公开接口验证 RC3 正确；stable 仍为 `v1.31.1`。
- 加入预览仅切换来源并立即检查，不自动安装：公开升级浏览器 31 项通过；安装动作仍需用户确认。
- 自动安装开关与一次性立即安装相互独立：隔离流程门禁通过；未触发生产安装。
- 旧状态默认 stable、重启后通道选择保持：真实隔离 Panel/Agent 初始与重启流程通过。
- 退出预览且稳定版较低时没有产生降级候选：预览通道检查通过；未改变公共默认通道。
- systemd 后台执行、更新前备份、失败恢复和失败版本隔离：按隔离发布流程通过；没有在生产主机执行。
- OpenRC 与轻量 Node 边界：依照 `docs/release-channels.md`；未对所有实体发行版组合实测。

## 生产部署安全核对

- 生产目标和部署授权范围：不适用；preview 禁止生产部署。
- 验证/灰度环境：仅 GitHub-hosted 隔离验收；未连接 `prod-108`。
- 正式部署环境：不适用。
- `prod-108`：本次未连接、未备份、未部署、未升级、未核对。
- 部署前版本、健康、备份位置及摘要：不适用，未执行生产操作。
- 部署命令/入口：不适用。
- 部署后版本、Panel/Agent 状态、重启、日志、数据完整性和公网入口：不适用，未执行生产操作。
- 生产已执行写操作：否。
- 仅在隔离环境执行的场景：真实 Panel/Agent、浏览器、应用写入边界、TLS/证书故障、重启和持久化验证。

## 回滚

- 源码/tag：`v1.31.1` / `92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5`。
- 镜像 digest：`docker.io/kjlion/kejilion-panel@sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47`。
- 数据/配置备份：本次没有生产数据写入，未执行生产备份。
- 回滚步骤和回滚后复核：由用户环境按既有备份/回滚流程选择精确 `v1.31.1` digest，核对版本与 Panel/Agent 健康；退出 preview 不会自动降级。
- 回滚后生产实际版本与健康状态：不适用，未部署。
- GitHub Latest、Docker `latest` 与标准更新入口：继续指向 `v1.31.1`；本次未改变公共默认更新通道。
- 公共默认更新通道决策：不适用（预览版不改变公共默认更新通道）。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-05T02:00:12+08:00
- 候选冻结时间：2026-12-10T18:19:24+08:00
- 生产完成时间：不适用
- 提交到生产用时：不适用
- 是否回滚、紧急热修复或重复发布：否
- 若发生失败，发现时间、恢复时间和逃逸门禁：不适用
<!-- kpanel-release-metrics:end -->

<!-- kpanel-release-process-metrics:start -->
- 已记录发布流程异常或无效证据拦截次数：1
- 其中生产写操作开始后异常次数：0
<!-- kpanel-release-process-metrics:end -->

<!-- kpanel-release-process-incidents:start -->
[
  {
    "fingerprint": "public-acceptance/release-info/agent-502",
    "position": "before-production-write",
    "count": 1,
    "impact": "原始 RC3 公开验收在重启旅程最后的版本说明请求收到 Agent 502，验收作业失败；已公开 Release 和不可变镜像未重建或覆盖。",
    "recoveryEvidence": "原始 run 48525959902 attempt 1 与 artifact public-48525959902-1 保留失败报告；只读恢复 run 48537241339 使用原 snapshot，附件、公开浏览器、预览升级及真实容器验收均通过。",
    "permanentAction": "发布负责人保留首轮失败原件，并在后续发布检查同一 release-info 路径；若再次出现，将在发布前补充上游响应状态与 request ID 证据并修复后再发布。当前单次恢复通过，退出条件为下一次公开验收不复现该 502。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->

## 遗留风险与后续准入

- 本地资源回收：未执行；保留当前候选工作树、失败原件及成功验收工件，待稳定版收尾后按 `docs/project-management.md` 13.1 复核。
- 未验证风险：未在原始 Orange Pi/Armbian 宿主权限布局上做实体机复现；OCR 有效候选数未独立重算；未执行独立 quality-audit 盲审。
- 不阻断本版的理由：#46 路径与回归用例已包含在精确候选，全量 L3 及公开浏览器/容器旅程通过；RC3 仅作为预览发布，不执行生产部署。
- 后续准入：准备 `1.31.2` 稳定候选时重新执行精确候选 CI、主线 CI、完整 L3 和公开稳定版验收。
