# KPanel v1.31.0 发布验收记录

日期：2026-12-03

发布级别：L3

候选提交 / 标签：`ee954faeef0fdc411e5ce31c7bedb3adb483b6d4` / `v1.31.0`

上一稳定版本 / 回滚点：`v1.30.0` / `docker.io/kjlion/kejilion-panel@sha256:4523345173d5e8eefcf6fccc46ff350c32491a8abf81e7f226bfe0685a8c212e`

releaseChannel：stable

releaseTrain：1.31.0

## 候选分支与发布后处置

- `release/v1.31.0-candidate` 的精确提交 `ee954faeef0fdc411e5ce31c7bedb3adb483b6d4` 已由发布工作流归档到 `archive/release/v1.31.0-candidate`，并回读不可变签注标签所指提交。远端活跃候选引用已按归档流程移除。
- 本地发布工作树 `C:/GitHub/_release-candidates/kpanel-v131` 保留相同提交，跟踪远端归档引用。来源分支和历史工作树保留，后续由各负责人核对其所有权和清理范围。

## 发布画像与范围

- 上一稳定版为 `v1.30.0`，产品范围定于已公开验收的 `v1.31.0-rc.6`（`2a3c92ea`）。最终候选相对主线 `b72ba0cb` 更新了版本号、版本说明和 Go 源码身份，并补录一条仅见于独立上游清单的扫描发现及相应回归用例。[RC6 验收记录](release-v1.31.0-rc.6-acceptance.md)
- 本次稳定列车包含 Docker Compose 与独立容器升级、系统剪贴板和文件冲突处理、多行远程下载、轻节点服务检查下发、虚拟机 ISO 与控制台改进、可选无特权 Tor Browser、音乐体验及安全修复。Docker 生命周期、宿主 libvirt 配置以及文件覆盖和移动需按更新说明操作。
- 稳定候选没有新增产品行为或数据库迁移。已有 Tor 预览安装需在浏览器设置中选择「修复连接」重建旧组件，替换容器会结束共享临时会话。

## 安全审查、依赖与配套脚本

- 从 `v1.30.0` 至稳定候选，27 个敏感包组有审查记录。没有 missing 或 stale 包组，因而无需为缺口补审。历史中有未按当前格式解析的 trailer，覆盖结论依据有效记录。版本元数据由分离的 Codex 会话独立复核，Claude CLI 未登录。
- 正式候选的 Go 包闭包、模块图和构建入口沿用 RC6，版本字面量是唯一的 Go 文件内容差异。三份原始扫描报告重放得到 0 / 10 / 30 项，40 项审查记录的原到期日为 2026-12-06 UTC。Pion DTLS `v3.1.13` 同步用于主程序和 Tor Lyrebird。生产扫描发现仍会阻断发布。[Pion 公告](https://github.com/pion/dtls/security/advisories/GHSA-jm57-r6vj-mwg9)
- `scriptLinkageState=not-required`。内置 `kejilion.sh` 固定修订 `1faee13f3faef164efbfa899e244fc19ad58aaff`，SHA-256 `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。候选沿用同一脚本协议和运行时基线。

## 多维质量结论

| 维度 | 状态 | 证据及边界 |
| --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | 候选及主线 CI、L3、真实隔离 Panel/Agent 与升级旅程。未执行生产主机操作。 |
| 网络入侵与供应链安全 | 已验证 | Go、npm、源码和镜像安全门禁通过，核对冻结来源、19 件公开附件和两架构身份。历史 trailer 格式问题保留记录。 |
| 稳定性、失败恢复与兼容 | 已验证 | 公开镜像的隔离容器重启、运行时和升级路径通过。未执行生产回滚或长期负载。 |
| 性能与资源预算 | 已实现未实机验证 | L3 资源与运行时检查通过。未测低配宿主长期负载。 |
| 用户体验与可访问性 | 已验证 | 公开浏览器升级检查覆盖 320、390、1280 宽度及页面错误。实体手机与完整读屏未实测。 |
| 数据、配置与迁移 | 已验证 | 隔离验收覆盖 Panel/Agent 持久化和重启。未执行生产数据迁移或生产备份恢复。 |

## 自动门禁与公开产物

- GitHub-hosted 候选与主线 CI 在同一 SHA 均通过。[候选 CI](https://github.com/kejilion/KPanel/actions/runs/47031765201) · [主线 CI](https://github.com/kejilion/KPanel/actions/runs/47032752175)
- GitHub-hosted L3、双架构构建、发布说明、源码及镜像扫描、Agent/轻节点产物、公开验收和归档全部通过。[Release 工作流](https://github.com/kejilion/KPanel/actions/runs/47034967767)
- L3 attempt `1`，入口摘要 `8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138`，原始日志摘要 `1d5421d7be06b8f9019caabd9a77d51a27add7c09605da99c5b556fc1fee72d7`。工具为 go version go1.27.4 linux/amd64、Node v26.13.1、Docker 29.4.2。
- GitHub Release 已公开为 Latest。正文校验验证了 8 条更新摘要和 3 条升级注意事项。[v1.31.0 Release](https://github.com/kejilion/KPanel/releases/tag/v1.31.0)
- Docker `1.31.0` 和 `latest` 均为 `sha256:afaa579396e934fd358ed174237a97338cf078be4eb8e87de009caf542f52bfb`。`linux/amd64` 为 `sha256:1998ddc182475c4d81c18bc9728908d7451b44b31c8d57bb736ba1f3d62e4fc0`，`linux/arm64` 为 `sha256:a85844d4307b8eb8471889e3485122cb573820958fccaebf79a6189560ea862c`。`preview` 仍指向 RC6 的 `sha256:c094bae30a0fda322b378e515b20749e0d6fec96bae4c6b8359f070eeb4fc6d4`。
- 19 件附件按发布前清单核对，`SHA256SUMS` 的 15 项校验成功。公开镜像隔离生命周期通过，浏览器升级旅程 35 项通过，覆盖更新信息、镜像摘要、版本和说明。
- RC6 针对相同 Tor 打包源码的重建和无特权桌面启动证据可复用。Windows 客体安装、客体剪贴板实际往返及 Tor 公网连通性未实测。

## 生产与回滚

本次只发布稳定产物，生产未部署。上一稳定版 `v1.30.0` 与不可变镜像保留，可按项目既有备份与应用市场回滚流程使用。旧 `preview` 摘要也已核对。源分支和证据均保留，本次未回收磁盘资源。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-11-14T00:13:35+08:00
- 候选冻结时间：2026-12-03T11:58:17+08:00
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
    "fingerprint": "candidate-ci/security-scan/standalone-observation-drift",
    "position": "before-production-write",
    "count": 1,
    "impact": "首轮稳定候选扫描因上游独立清单新增一条旧版 Pion DTLS 发现而停止。生产依赖扫描为零项。",
    "recoveryEvidence": "失败运行 47027638648 的三份原始报告、独立复核、报告重放和通过的候选 CI 47031765201。",
    "permanentAction": "登记精确的上游清单条目，验证 KPanel 选择固定修复版本，覆盖 ID 替换、选中旧版本和生产发现阻断。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->
