# KPanel v1.31.1 发布验收记录

日期：2026-12-05

发布级别：L3

候选提交 / 标签：`92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5` / `v1.31.1`

上一稳定版本 / 回滚点：`v1.31.0` / `docker.io/kjlion/kejilion-panel@sha256:afaa579396e934fd358ed174237a97338cf078be4eb8e87de009caf542f52bfb`

releaseChannel：stable

releaseTrain：1.31.1

## 发布画像与范围

- 主线批准基线为 `082d01b8722347bad0ca810fc24b2e04958be52b`。本版将 AI Markdown 使用的 DOMPurify 固定至 `3.5.1`，并将主程序、Tor Lyrebird 中的 Pion DTLS 固定至 `v3.1.14`。[DOMPurify 高危公告](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j) · [DOMPurify 补充公告](https://github.com/advisories/GHSA-qm7q-q8h9-jg8q) · [Pion 严重公告](https://github.com/advisories/GHSA-hhpj-h56m-9f2p) · [Pion 高危公告](https://github.com/advisories/GHSA-cqhp-ggp7-58qj)
- 两项依赖修复分别为 `9315a9ac` 和 `9f1062e4`，版本准备为 `1b21c4b6`，扫描身份及边界资格复核为 `380ac91f`。发布还继承主线已集成的三个可下载 3D 场景 `1f89c18a`、场景测试修正 `082d01b8` 和上版验收记录 `e71e5cbb`。
- 受影响旅程为 AI Markdown 正常渲染及清洗、Tor 组件重建和稳定通道升级。Tor 组件修订升至 `kpanel.4`，已有安装可通过「修复连接」应用更新，容器替换结束共享临时会话。应用数据、API 和 Agent 协议沿用原有契约，无额外迁移。

## 安全审查、依赖与配套脚本

- 首轮候选 `1b21c4b635ea47d4f2a768aedb9f8f08191667c8` 的 npm 审计及 Go 并发检查通过。源码扫描随后发现主程序和 Lyrebird 的 `v3.1.13` 存在 CVE-2026-135389 与 CVE-2026-135390，发布在候选阶段被拦截。扩围经授权后修复，两套 Go 依赖图仅变更 Pion DTLS，生产范围检出漏洞仍会阻断发布。扫描器单列上游 torrent 独立清单的两个旧版本发现，要求实际选择精确的修复版本。原观察期限仍至 2026-12-06 00:00 UTC。[首轮候选 CI](https://github.com/kejilion/KPanel/actions/runs/47370999851) · [修复后候选 CI](https://github.com/kejilion/KPanel/actions/runs/47376905180)
- Claude CLI 未登录。分离的实现和发布任务对两个修复分别完成独立复核，最终提交记录同提供商回退原因。上一稳定标签至正式候选的安全盲审路径检查没有缺口，未执行额外盲审。Pion 修复的 OCR 双臂覆盖 8 个文件、16 个处置项，新增中高危发现为 0。
- 扩围候选的前端复测中，AiMarkdown 现有 5 项测试通过，类型检查和生产构建通过，`npm audit --audit-level=high` 报告 0 个漏洞。Go 扫描资格的 21 项测试通过，六个目标的实际与原始 Go 依赖闭包一致。固定源码重建的 Linux/amd64 Lyrebird ELF 经实际模块信息确认使用 `v3.1.14`，`govulncheck@v1.6.0 -mode=binary` 报告 0 个漏洞。
- 精确候选重生成依赖新鲜度报告时 Tor 检测源出现上游请求超时或连接失败，候选、主线和标签报告均保留 9/10 的原始结果。用仓库原有单源采集器另行核对 Tor Browser 及 Ubuntu 标签。其他检测出的常规候选留待技术栈维护，本次仅采用上述安全更新。候选与主线 CI 的安全门禁及正式 L3 均通过。[候选依赖报告](https://github.com/kejilion/KPanel/actions/runs/47376905182) · [主线依赖报告](https://github.com/kejilion/KPanel/actions/runs/47381212690) · [标签依赖报告](https://github.com/kejilion/KPanel/actions/runs/47385163319)
- `scriptLinkageState=not-required`。无需发布脚本（不适用）。公开双架构 OCI 配置保留 `kejilion.sh` 修订 `1faee13f3faef164efbfa899e244fc19ad58aaff` 和 SHA-256 `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。候选、主线与发布作业的应用生命周期和镜像契约验证通过。

## 自动门禁与公开验收

- GitHub-hosted 候选和主线 CI 的 attempt 1 均在正式 SHA 通过。L3 在发布 run 的 attempt 1 通过，环境为 `ubuntu26 20261129.15.1`、Go `1.27.4`、Node `26.13.1`、Docker `29.4.2`。L3 入口 SHA-256 为 `8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138`，原始日志 SHA-256 为 `a9f5f5f64a0192f59c094fbdff86329d7eca5f054c1729d14d5508f597239a11`，Web、Go 和部署分组日志摘要均回读吻合。[候选 CI](https://github.com/kejilion/KPanel/actions/runs/47376905180) · [主线 CI](https://github.com/kejilion/KPanel/actions/runs/47381212707) · [L3 与 Release](https://github.com/kejilion/KPanel/actions/runs/47385163610)
- 正式发布步骤在同一标签的 attempt 2 成功，完成双架构构建、原生镜像安全扫描、SBOM/provenance、发布说明和正式通道提升。原公开验收读取 GitHub API 时收到 HTTP 403，后续稳定候选自动归档因此跳过。只读恢复使用原发布 attempt 2 的冻结快照，公开镜像与附件均由恢复流程核对，未重新推送镜像或重发 Release。[原发布运行](https://github.com/kejilion/KPanel/actions/runs/47385163610/attempts/2) · [只读公开验收](https://github.com/kejilion/KPanel/actions/runs/47392160382) · [验收证据](https://github.com/kejilion/KPanel/actions/runs/47392160382/artifacts/15870639437)
- GitHub Release 于 2026-12-05 01:52:45（UTC+08:00）公开为 Latest。19 件附件经过下载和 SHA-256 核对，`SHA256SUMS` 的 15 项匹配。公开正文与冻结摘要一致，面板更新弹窗验收覆盖目标版本、镜像和 3 条更新摘要、2 条升级提示。[正式 Release](https://github.com/kejilion/KPanel/releases/tag/v1.31.1)
- Docker `1.31.1` 与 `latest` 的 OCI index 均为 `sha256:a960d9e4cec704ce14d22d184056a52fdc2ec3c420a07e0399562b441f0a3a47`。`linux/amd64` 为 `sha256:e7279857a5662903e149e242eeb89422c41144e89d898b684e0b06860ea50862`，`linux/arm64` 为 `sha256:4d69af9cb973c14640e782c49b31c2cba6a57441bf84371bda6ddf2ccc65cc07`。`preview` 仍指向 `v1.31.0-rc.6` 的 `sha256:c094bae30a0fda322b378e515b20749e0d6fec96bae4c6b8359f070eeb4fc6d4`。[Docker Hub 镜像](https://hub.docker.com/r/kjlion/kejilion-panel/tags)
- GitHub-hosted 隔离验收覆盖公开浏览器 47 项、稳定通道升级 35 项、真实 Panel/Agent 初始旅程 48 项及重启旅程 26 项。更新使用公开 Release，视口包括 320、390 和 1280 像素。隔离结束只清理本轮拥有的容器和网络，被测 Panel/Agent 未挂载宿主 Docker socket。[隔离验收](https://github.com/kejilion/KPanel/actions/runs/47392160382)

## 多维质量结论

| 维度 | 状态 | 证据及边界 |
| --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | 同 SHA 的完整门禁、真实 Panel/Agent 隔离与标准更新旅程通过。 |
| 网络入侵与供应链安全 | 已验证 | 依赖与镜像扫描、两份锁图、发布附件与 OCI 摘要通过。 |
| 稳定性、失败恢复与兼容 | 已验证 | 真实隔离重启和升级测试通过。已独立重建 Lyrebird，未运行完整 Tor 桌面与公网连接旅程。 |
| 性能与资源预算 | 已实现未实机验证 | L3 运行时资源契约通过，未执行低配宿主长期负载。 |
| 用户体验与可访问性 | 已验证 | AiMarkdown 测试和隔离浏览器更新流程通过。未实测实体移动设备或完整读屏流程。 |
| 数据、配置与迁移 | 已验证 | 隔离持久化与重启通过，升级无额外迁移。 |

## 候选归档、生产与回滚

- 只读验收成功后，通过批准的归档入口将精确候选保存至 `archive/release/v1.31.1-candidate`，原活跃远端引用已移除。归档 tip 和签注标签均指向 `92c0aa2ff2bc65d215a14a5b63f37fa1933aa3c5`。本地专用工作树和可复核证据保留。
- 本次授权止于稳定版公开产物和公开验收，生产未部署。回滚源为 `v1.31.0`。回滚镜像为 `docker.io/kjlion/kejilion-panel@sha256:afaa579396e934fd358ed174237a97338cf078be4eb8e87de009caf542f52bfb`，可按既有备份及应用市场回滚流程选择精确版本。实际公开默认更新指向 `v1.31.1`，本次未执行生产回滚。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-04T23:12:16+08:00
- 候选冻结时间：2026-12-05T00:31:28+08:00
- 生产完成时间：不适用
- 提交到生产用时：不适用
- 是否回滚、紧急热修复或重复发布：否
- 若发生失败，发现时间、恢复时间和逃逸门禁：不适用
<!-- kpanel-release-metrics:end -->

<!-- kpanel-release-process-metrics:start -->
- 已记录发布流程异常或无效证据拦截次数：2
- 其中生产写操作开始后异常次数：0
<!-- kpanel-release-process-metrics:end -->

<!-- kpanel-release-process-incidents:start -->
[
  {
    "fingerprint": "release-snapshot/github-latest-api/upstream-http-403",
    "position": "before-production-write",
    "count": 1,
    "impact": "首次正式发布在读取 GitHub Latest 快照时收到 HTTP 403，草稿和版本镜像均未创建。",
    "recoveryEvidence": "原运行 47385163610 attempt 1 日志。回读 GitHub 和 Docker Hub 后只重试失败的发布作业，attempt 2 冻结快照并成功公开。",
    "permanentAction": "发布维护者保留原日志。2026-12-12 复核外部 GitHub API 拒绝情况，读取成功并复核冻结状态后才允许有界重试。",
    "historicalReleases": []
  },
  {
    "fingerprint": "public-acceptance/github-latest-api/upstream-http-403",
    "position": "before-production-write",
    "count": 1,
    "impact": "公开后原验收在读取 GitHub Latest 时收到 HTTP 403，自动归档未执行。",
    "recoveryEvidence": "原运行 47385163610 attempt 2 和只读验证 47392160382。恢复使用原快照，产物核验、真实浏览器与隔离验收成功后归档。",
    "permanentAction": "发布维护者沿用冻结快照的只读验收入口。2026-12-12 复核，完整公开验收和精确归档成功为本次处置退出条件。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->
