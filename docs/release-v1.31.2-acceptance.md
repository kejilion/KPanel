# KPanel v1.31.2 发布验收记录

日期：2026-12-10

发布级别：L3

稳定提交 / 标签：`09f52e466c7e1940464ad8aa0578b7d797f7c2c2` / `v1.31.2`

上一稳定版本 / 回滚点：`v1.31.1` / `92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5`；`docker.io/kjlion/kejilion-panel@sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47`

`releaseChannel`：`stable`

`releaseTrain`：`1.31.2`

候选分支与发布后处置：本地 `release/v1.31.2-candidate` 保留；stable-completion 工作流将远端同名 ref 归档到 `archive/release/v1.31.2-candidate`，SHA 保持一致。

- 原分支 / 精确 tip / 处置分类：本地候选 `release/v1.31.2-candidate @ 09f52e466c7e1940464ad8aa0578b7d797f7c2c2`，稳定发布候选。
- 归档 ref 与 SHA / 远端复核结果：远端 `archive/release/v1.31.2-candidate @ 09f52e466c7e1940464ad8aa0578b7d797f7c2c2`；发布工作流 `stable-completion` 成功执行归档步骤，远端 ref 已核对。未手动删除或改写远端分支。
- 本地分支 / worktree：`C:\GitHub\_release-candidates\kpanel-v1312`，候选分支存在且工作树干净；独立主线副本为 `C:\GitHub\_release-candidates\kpanel-main-v1312-20261210`。
- 原工作树 `C:\GitHub\kejilion-panel` 的 scene-packs 未提交改动未触碰、未纳入。
- #46 修复提交 `74a8d06d8db896f62304fd583708b44901527381` 是稳定提交祖先，Release 正文包含修复说明。GitHub issue #46 当前仍为 open；本次未单独修改 issue 状态。
- 预览 RC3 `v1.31.2-rc.3` 保持不可变；稳定发布完成后保留归档候选 ref 和本地候选 worktree，未执行磁盘清理。

稳定 Release、公开更新信息及公开验收均已完成。生产未部署。

## 发布画像

- 业务域：宿主操作安全诊断、更新恢复稳定性、性能及发布治理。
- 变更面：Agent 在安装、更新或共享主机脚本迁移前检查系统目录权限；阻断时向 Panel 透传具体路径与原因，并在终端和 Docker 操作界面提示处理方式。
- 受影响用户旅程：从 `1.31.1` 更新后，主机目录权限不合规时可定位阻断路径；管理员修正后重启 Agent，再恢复宿主操作。
- 未变化契约：不自动 `chmod` 主机系统目录；不新增数据库迁移、协议变化或配套脚本要求。
- 风险等级及理由：L3。变更涉及宿主写入门禁与 Agent/Panel 错误链路；精确候选 CI、主线 CI、全量 L3、Release 安全门禁及公开稳定版验收均通过。

## 发布范围与未纳入内容

- 用户可见更新：修复 #46；同时包含安全、恢复、生命周期、性能及兼容性改进。稳定 Release 正文有 6 条更新和 3 条升级提示。
- 精确提交范围：`v1.31.1..09f52e466c7e1940464ad8aa0578b7d797f7c2c2`；公开更新信息中的 #46 说明与稳定提交及镜像摘要相符。
- 未纳入：原工作树中的 scene-packs 改动；生产部署；不相关的本地文件与分支。

## 外部审计与修复交付

- 跨提供方审查 / 安全盲审：未运行。用户明确要求不使用其他 AI；未调用其他 AI，也不声称完成跨提供方独立复核。
- `node scripts/security-review-scope.mjs --base v1.31.1`：候选记录 `recorded=21 groups`，未列出 missing 或 stale；稳定 Release 的源码、依赖、密钥与配置扫描，Go 已知漏洞扫描及 provenance 校验均通过。
- #46 修复提交：`74a8d06d8db896f62304fd583708b44901527381`；修复路径在最终稳定提交祖先链内，并由精确 SHA 的候选 CI、主线 CI 和 Release 工作流覆盖。
- 修复交付状态：#46 已进入稳定源码、不可变标签、GitHub Latest、stable OCI 镜像及公开更新信息；issue 状态仍 open。生产未部署。
- OCR 与外部审计：遵照用户禁用其他 AI 的要求未运行额外 AI 审计；没有独立重算发布范围内所有历史 trailer 的去重有效数，未验证数不推断为零。
- `PROJECT_RULES.md` 5.5：1.31.2 是当前版本列车；样本不足三个稳定周期，不据此评价 OCR 工具有效性或退出时机。

## 跨仓库联动判定

- `scriptLinkageState`：`not-required`（无需发布脚本）。
- KPanel 实际内置脚本基线 commit / SHA-256：`1faee13f3faef164efbfa899e244fc19ad58aaff` / `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。
- 脚本候选 commit / SHA-256：不适用。
- 状态判定依据：未修改独立发布脚本；镜像标签仍绑定该脚本身份，应用生命周期和运行镜像契约门禁通过。
- 本版发布决定：脚本不在范围。

## 多维质量结论

| 维度 | 状态 | 证据 | 未验证风险或不适用依据 |
| --- | --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | #46 修复进入稳定提交；Release 正文、公开稳定更新接口、真实隔离 Panel/Agent 流程均指向 `1.31.2` 和同一 OCI digest。 | 未在 Orange Pi / Armbian 实体主机复现原权限布局。 |
| 网络入侵与供应链安全 | 已验证 | Release 源码、依赖、密钥/配置扫描，Go 漏洞扫描、L3 和修改组件 provenance 校验通过。 | 未运行跨提供方审计；用户要求不调用其他 AI。 |
| 稳定性与恢复 | 已验证 | 全量 L3、生命周期验证、Panel/Agent 初始与重启隔离旅程通过。 | 没有生产长期 soak；真实宿主 systemd 行为未在实体主机验证。 |
| 用户体验与可访问性 | 已验证 | 公开浏览器稳定旅程 47 项、稳定升级旅程 35 项，均 `passed`、`errors=0`；资产网络变化失败数为 0。 | 未单独留存完整缩放与读屏矩阵。 |
| 数据、配置与迁移 | 已验证 | 隔离 Panel/Agent 初始及重启状态恢复通过；无新增 schema migration。 | Docker inventory 与 CA trust 使用测试 fixture；未在生产主机迁移。 |

## 自动门禁

- 精确候选 CI：run `48544672606`，head `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`；Linux verify 与 Windows node jobs 均 success。
- 主线 CI：run `48546869953`，head `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`；verify 与 Windows node jobs 均 success；远端 `main` 已核对为该 SHA。
- 完整 L3：Release run `48550114558`，精确 candidate 匹配；receipt 状态 passed，入口 SHA-256 `8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138`；Runner `ubuntu26 / 20261129.15.1`，Go `1.27.4`、Node `26.13.1`、Docker `29.4.2`。
- 稳定 Release：run `48550114558` 的 release job success；源码检查、Go 漏洞扫描、Node 依赖审计、配置/密钥扫描、应用生命周期、原生镜像契约、多架构镜像构建、修改组件 provenance、资产冻结和稳定通道提升均通过。
- 公开验收：同一 run 的 `public-acceptance / verify` success；稳定 Release 完成后 `stable-completion` success。
- 依赖新鲜度：稳定 tag run `48550114256` 的 report job success；security-advisories job 按工作流条件 skipped。
- 候选期依赖新鲜度 run `48541079278` 曾因 `tor-browser-component` 数据源超时而失败；具体记录见下方流程异常明细，没有把失败报告当作“无更新”。
- 发布说明门禁：目标版本 `1.31.2`；正文 6 条摘要、3 条升级提示，公开接口返回稳定版本及正确镜像 digest。
- 安全扫描、镜像契约、SBOM / provenance：Release job 全部通过；公开验收验证稳定多架构 OCI identity 与附件集合。

## 依赖与技术栈变化

- 本次未纳入新的产品依赖升级；稳定 tag 的依赖新鲜度 report 成功。候选期一次上游数据源超时按流程异常保留。
- 新采用的依赖、工具链、基础镜像、Action、扫描器或受管脚本：无产品依赖变更；Release 使用仓库固定工具链。
- 暂缓或拒绝的候选：未引入依赖例外。
- 回滚目标：稳定版本 `v1.31.1` 及其不可变 OCI digest `sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47`。

## 隔离真机与浏览器验收

- 主机 / 发行版 / 架构 / 运行时：GitHub-hosted Linux Runner 与固定隔离容器；没有使用实体 ARM 主机。
- 环境策略与用途：仓库 Release 工作流的 GitHub-hosted 隔离容器验收；没有连接生产主机。
- 精确候选和公开镜像：commit `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`，OCI index `sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`。
- 工作流与证据：run `48550114558`，artifact `public-48550114558-1`；公开稳定浏览器 47 checks、稳定升级浏览器 35 checks、Panel/Agent 初始旅程 48 checks、重启旅程 26 checks，均 `passed`、`errors=0`。
- 公开更新接口：返回 `channel=stable`、`version=1.31.2`、上述 digest、Release URL；`cached=false`、`stale=false`。
- 测试范围边界：容器报告 `mocked=false`，但 Docker inventory 和 CA trust 使用 test fixture；终端证据来自隔离 bash runner，没有宿主文件系统、Docker 或 systemd socket。它不证明混合版本节点兼容或真实宿主 systemd 行为。
- 测试窗口：一次完整公开验收；没有长期 soak。未在 Orange Pi / Armbian 原权限布局进行实体复现。
- 宿主写入与故障恢复：仅隔离容器执行应用边界、证书故障、重启和配置恢复；没有在生产宿主修改权限或执行 systemd 操作。

## 发布产物与公开仓库复核

- GitHub Release：[`v1.31.2`](https://github.com/kejilion/KPanel/releases/tag/v1.31.2)，`draft=false`、`prerelease=false`，`published_at=2026-12-10T13:31:06Z`；GitHub Latest 指向 `v1.31.2`。
- stable OCI index：`docker.io/kjlion/kejilion-panel@sha256:9c22fd9bcafd800872e678b667f6ac80f4863b1ae78f5d2c519192cc52d592d9`；公开稳定更新接口返回同一 digest。
- 多架构公开身份与版本附件复核：Release 工作流和公开验收均通过。
- Release 附件：19 项；公开 `SHA256SUMS` 含 15 项校验。`SHA256SUMS` 文件 SHA-256：`d34ea105fe2b7ffae0b4e85f2794474c44f65088e06483e515f9b606cbd491b9`，与冻结资产清单相同。
- `KPANEL_MODIFIED_COMPONENTS.json` SHA-256：`0aab3062ed05c02bfbacb3e4261b65ce1e417b45c5bac0a22ba9cc2c19c2f823`；修改组件 provenance 验证与上传成功。
- 镜像内置脚本 revision / SHA-256：`1faee13f3faef164efbfa899e244fc19ad58aaff` / `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。
- `kejilion/apps` / `kejilion.sh` 契约：应用市场未改动；`scriptLinkageState=not-required`，运行镜像契约门禁通过。

## 自更新通道验收

- 默认稳定来源为 GitHub Latest；公开接口现在报告 stable `1.31.2` 和正确 digest。
- 公开稳定页面与隔离稳定升级流程均通过；仅检查或切换来源不会自动开始安装，安装仍需用户确认。
- 旧状态默认 stable、重启后的通道与配置恢复检查通过。
- 缓存与过期信息检查为 `cached=false`、`stale=false`。
- OpenRC 与轻量 Node 边界按 `docs/release-channels.md` 验证；未对所有实体发行版组合实测。

## 生产部署安全核对

- 生产部署：未执行；本次授权范围为发布稳定版，不包含产品主机部署。
- 生产目标、部署环境、部署前后健康状态与数据备份：不适用，未连接或操作生产主机。
- 生产写操作：否。
- 隔离验收中的写入、TLS 故障、重启及恢复场景均限于 GitHub-hosted 容器。

## 回滚

- 源码与 tag：`v1.31.1` / `92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5`。
- OCI digest：`docker.io/kjlion/kejilion-panel@sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47`。
- 生产数据 / 配置备份：未执行生产写入，不适用。
- 回滚方法：部署方按既有备份流程选择精确 `v1.31.1` digest，核对 Panel / Agent 健康；退出预览不会自动降级。
- 本次生产实际版本和健康状态：不适用，未部署。
- 公共默认版本：当前 GitHub Latest 与 stable 更新接口已切换到 `v1.31.2`；没有执行生产部署。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-05T02:00:12+08:00
- 候选冻结时间：2026-12-10T20:19:56+08:00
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
    "fingerprint": "dependency-freshness/candidates/tor-source-timeout",
    "position": "before-production-write",
    "count": 1,
    "impact": "候选分支触发的依赖新鲜度报告因 tor-browser-component 数据源超时失败；该数据缺口没有被解释为无更新，稳定 tag 的后续 report 成功。",
    "recoveryEvidence": "run 48541079278 的 Detect stable dependency candidates 记录 The operation was aborted due to timeout；稳定 tag run 48550114256 的 report job 为 success，首次失败日志保留。",
    "permanentAction": "后续候选若依赖数据源超时，保留失败报告并重跑受影响来源；全部必需来源成功前不把候选列表为空解释为无更新。",
    "historicalReleases": []
  },
  {
    "fingerprint": "local-promotion/fetch/ssh-config-missing",
    "position": "before-production-write",
    "count": 1,
    "impact": "隔离主线副本首次 fetch 因未继承仓库本地 SSH command 配置而失败；完成有效远端读取前没有执行远端写入。",
    "recoveryEvidence": "在隔离副本本地配置中复用候选仓库已有的 SSH command 后 fetch 成功；主线从远端基线 fast-forward 到 09f52e466c7e1940464ad8aa0578b7d797f7c2c2，推送使用显式 main 到 main refspec，远端 SHA 已核对。",
    "permanentAction": "后续建立隔离 promotion clone 时，先检查远端读取身份与仓库本地 SSH 配置是否可用；只在隔离副本本地补齐配置，不打印或复制私钥。",
    "historicalReleases": []
  },
  {
    "fingerprint": "stable-tag/create/tagger-identity-missing",
    "position": "before-production-write",
    "count": 1,
    "impact": "隔离主线副本首次创建 annotated tag 因本地 tagger identity 缺失而失败；失败尝试没有创建远端 tag 或触发外部发布。",
    "recoveryEvidence": "在隔离副本配置已有仓库作者身份后重建 tag；远端 `v1.31.2` tag object 为 `18e84386256eac24d2a2082da23a4e19f8db2780`，peeled commit 精确为 `09f52e466c7e1940464ad8aa0578b7d797f7c2c2`。",
    "permanentAction": "下一次 annotated tag 创建前执行 tagger identity 预检并确认 peeled commit；预检只读本地 Git 身份，不触碰远端。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->

已对比最近五份稳定验收记录 `v1.31.1`、`v1.31.0`、`v1.30.0`、`v1.29.0`、`v1.28.0`；本次三个流程异常指纹都没有精确重复。预览 RC3 的 Agent 502 已在 RC3 验收记录中单独保留，不在稳定发布指标中重复计数。

## 遗留风险与后续准入

- 未验证风险：未在 Orange Pi / Armbian 原权限布局做实体复现；未执行跨提供方安全审计；没有生产长期 soak；Docker inventory 与 CA trust 使用 test fixture。
- 不阻断本版的理由：#46 修复包含在稳定 tag 精确祖先链，候选 CI、主线 CI、L3、稳定 Release 与公开验收全部通过；生产未部署。
- 本地资源回收：未执行；保留本地候选 worktree、验收原件和成功证据，后续按 `docs/project-management.md` 13.1 复核。
- 后续准入：如需补充生产主机验证或关闭 #46 issue，应在对应授权范围内另行执行；当前不改变已发布 tag 与镜像。
