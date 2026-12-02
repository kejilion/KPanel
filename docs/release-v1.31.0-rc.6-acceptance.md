# KPanel v1.31.0-rc.6 发布验收记录

日期：2026-12-02

发布级别：L3

候选提交 / 标签：`2a3c92ea94ac979d55b54443d1d9427dc4649acf` / `v1.31.0-rc.6`

上一稳定版本 / 回滚点：`v1.30.0` / `docker.io/kjlion/kejilion-panel@sha256:4523345173d5e8eefcf6fccc46ff350c32491a8abf81e7f226bfe0685a8c212e`

releaseChannel：preview

releaseTrain：1.31.0

## 候选分支与发布后处置

- `release/v1.31.0-candidate` 保留在 `2a3c92ea94ac979d55b54443d1d9427dc4649acf`，本地工作树为 `C:/GitHub/_release-candidates/kpanel-v131`。已回读远端候选、主线发布提交和标签所指提交。
- `fix/virtual-machine-install-media` 保留在 `e3059fef2b205cb48cfe52a7792c2b92a409ac6f`。产品文件已纳入候选。本地模拟 API 夹具仍在来源分支，保留任务工作树和原始证据，待所有权释放后再复核归档。
- 其他本地任务分支和历史归档保持原引用。生产部署不适用。

## 发布画像与范围

- 虚拟机从 ISO 安装、启动顺序、已有光驱的 ISO 插拔、VNC 文本剪贴板。调整固件选项、启用剪贴板通道或增加光驱需要关机。剪贴板需要客体运行 SPICE guest agent。
- L3 覆盖虚拟机操作、现有宿主 libvirt 配置写入和控制台界面，并纳入两处 Pion DTLS 安全补丁。没有数据库迁移、端口变动或外部部署目标。
- 候选区间 `3247175acf312a81c11fe8d826372f15780e79a3..2a3c92ea94ac979d55b54443d1d9427dc4649acf`。产品来源 `26269f22479a9fc148260736b5a07316d7ca2b1e`，审查记录 `e3059fef`。发布元数据与业务复核另有提交。

## 安全审查、OCR 与配套脚本

- `internal/contract` 候选盲审记录 H0/M0/L5，其中五项为既有边界。没有已确认新增问题。未执行稳定版前跨包补漏。
- 来源 OCR 两臂记录覆盖 15 个文件，报告有效项 H0/M0/L0。最终净差异移除模拟夹具，版本元数据单独核对。发布接手逐项确认产品文件内容与来源一致。独立提供商 CLI 未登录，采用分离上下文复核。
- `scriptLinkageState=not-required`。内置 `kejilion.sh` 基线为 `1faee13f3faef164efbfa899e244fc19ad58aaff`，SHA-256 `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`。本次没有配套脚本发布或协议迁移。
- 固定 Go 1.27.4 的六目标实际和原始闭包相符。主程序与 Lyrebird 的 Pion DTLS 更新到 `v3.1.13`，随引入的 `transport/v5` 一并校验。供应链观察窗口及 38 项原处置沿用。

## 多维质量结论

| 维度 | 状态 | 证据及边界 |
| --- | --- | --- |
| 业务正确性与双端互通 | 已验证 | 隔离 Debian 13 libvirt/QEMU 验证空盘 ISO 启动、重启保留 ISO、运行和持久态插拔、固件设置回读。Windows 客体安装和原生 ARM 宿主未实测。 |
| 网络入侵与供应链安全 | 已实现未实机验证 | 候选合同包安全复核与 GitHub-hosted 扫描。未进行生产网络验证。 |
| 稳定性、失败恢复与兼容 | 已实现未实机验证 | 隔离环境光驱变更后重新从系统盘启动。未覆盖全部发行版和宿主故障。 |
| 性能与资源预算 | 不适用 | 未新增性能目标，未运行长时压测。 |
| 用户体验与可访问性 | 已实现未实机验证 | 来源模拟浏览器 1280 与 390 宽度通过，移动端记录焦点恢复。原生测试回读剪贴板通道，客体实际文字往返未测。 |
| 数据、配置与迁移 | 已实现未实机验证 | 不涉及数据库迁移，隔离测试验证了重启后的配置持久性。 |

## 自动门禁与公开产物

- 候选 CI [46844737313](https://github.com/kejilion/KPanel/actions/runs/46844737313)，精确 SHA `2a3c92ea94ac979d55b54443d1d9427dc4649acf`。
- 受信扫描校验器基线为 `3247175a`，通过独立复审、前置候选 CI 和主线 CI。仅将精确的上游 Pion DTLS v3.0.3 发现绑定到 `standalone`，要求 KPanel 实际选中 v3.1.13。三份托管原始报告重放结果为 0 / 10 / 29，生产发现仍会阻断。
- 发布工作流 [46851962192](https://github.com/kejilion/KPanel/actions/runs/46851962192)，attempt `1`。候选 CI、L3、main/tag 提升、主线 CI、Release 与公开浏览器验收均通过。
- L3 回执 GitHub-hosted，工具 go version go1.27.4 linux/amd64、Node v26.13.1、Docker 29.4.2。候选通过。入口 SHA-256 为 `8252bd7faa9da4a455bb83d3c856aa8190adc079a08ca3cb4978532022d74138`，原始日志 SHA-256 为 `c73f31c78f0292bc121a48e8807e145a6d3d116b2aae9ae4992275f517a57081`。
- 本地 Web 共 3799 项用例通过。测试依赖 `glob` 与 `minimatch` 升级后，干净安装和 npm 审计均通过。发布说明通过面板解析器。Windows 的 Linux 路径夹具及本地 BitTorrent 连接关闭夹具在修复前后均有失败证据，Linux BitTorrent 定向测试通过。
- GitHub [Release](https://github.com/kejilion/KPanel/releases/tag/v1.31.0-rc.6) 已公开为 prerelease，镜像摘要与实际正文一致。摘要 6 条，升级注意事项 3 条。
- Docker `1.31.0-rc.6` 和 `preview` 指向 `sha256:c094bae30a0fda322b378e515b20749e0d6fec96bae4c6b8359f070eeb4fc6d4`。`linux/amd64` 为 `sha256:7875aa04e4be77dbde1e900fdde34782503d97df9c5565724d7c8a7329e788ad`，`linux/arm64` 为 `sha256:201bc3a003c3d064c0d4f681b09b37b5a02f680ffb2f45dca35b89f84bbc099a`。公开镜像生命周期通过。附件 19 件全部核对，`SHA256SUMS` 15 项通过。
- GitHub Latest 仍为 `v1.30.0`，Docker `latest` 仍为 `sha256:4523345173d5e8eefcf6fccc46ff350c32491a8abf81e7f226bfe0685a8c212e`。
- 自更新真实浏览器 通过 31 项，验证正式与预览来源、加入预览、升级弹窗的实际说明与摘要、320/390/1280 宽度及零页面错误。
- Tor 实际构建 通过。隔离镜像 ID `sha256:30716debc2fc834a4727f54ce063bd13ccf2c6f8928bcc07917659953c956b03`。核验了 Tor 原始签名包、两份固定上游源码、Lyrebird 二进制的 Pion DTLS v3.1.13、两个助手的 govulncheck，以及 UID/GID 65532、有效能力为零的桌面启动。 已安装 Tor 的用户需显式选择「修复连接」重建镜像。离线测试仅验证 rootless 桌面启动，未验证 Tor 网络连接。

## 生产与回滚

生产部署不适用，未连接 `prod-108` 或其他生产主机。预览回滚保留上一版 `v1.31.0-rc.5` 及不可变镜像 `sha256:ffb57b615fec667f101e0af5aa77c08a4b6f99995f3a7e78c2b8af2ff870cbeb`。退出预览计划不会自动降级。安装或回滚应按应用市场流程保留数据备份并核对镜像摘要。

## 交付节奏数据

<!-- kpanel-release-metrics:start -->
- 首个纳入提交时间：2026-12-02T14:46:50+08:00
- 候选冻结时间：2026-12-02T16:48:11+08:00
- 生产完成时间：不适用
- 提交到生产用时：不适用
- 是否回滚、紧急热修复或重复发布：否
- 若发生失败，发现时间、恢复时间和逃逸门禁：不适用
<!-- kpanel-release-metrics:end -->

<!-- kpanel-release-process-metrics:start -->
- 已记录发布流程异常或无效证据拦截次数：6
- 其中生产写操作开始后异常次数：0
<!-- kpanel-release-process-metrics:end -->

### 流程异常明细

<!-- kpanel-release-process-incidents:start -->
[
  {
    "fingerprint": "preflight/task-preflight/future-file-required",
    "position": "before-production-write",
    "count": 1,
    "impact": "候选新增文件尚未进入源树时，发布就绪检查要求该文件并停止。",
    "recoveryEvidence": "ready.json 和 ready-corrected.json 保留前后结果。",
    "permanentAction": "任务契约的前置输入改为基线已有的 actions.go，并按最终候选验证新增文件。",
    "historicalReleases": []
  },
  {
    "fingerprint": "candidate-ci/business-context-freshness/stale-business-baseline",
    "position": "before-production-write",
    "count": 1,
    "impact": "候选 CI 在自上次复核满 50 个提交时停止。",
    "recoveryEvidence": "失败 46831055641，业务复核补齐后候选 CI 通过。",
    "permanentAction": "在当前业务记录补入 RC3–RC6 复核与证据边界，基线更新到已验收 RC5。",
    "historicalReleases": []
  },
  {
    "fingerprint": "candidate-ci/security-scan/standalone-observation-drift",
    "position": "before-production-write",
    "count": 1,
    "impact": "生产与选定模块扫描通过后，独立上游模块观察新增一项旧 Pion 发现，门禁停止。",
    "recoveryEvidence": "失败 46839267980 的 0 / 10 / 29 原件与候选 CI 46844737313。",
    "permanentAction": "受信提交 3247175a 绑定精确上游发现及已选修复版，补回归并保持生产发现阻断。",
    "historicalReleases": []
  },
  {
    "fingerprint": "tor-build/docker-build/runner-proxy-absent",
    "position": "before-production-write",
    "count": 2,
    "impact": "隔离 Tor 构建器两次无法获取签名软件包或固定上游源码。",
    "recoveryEvidence": "pion-tor-canonical.log、pion-tor-canonical-host-network.log 与最终构建回执。",
    "permanentAction": "本地候选环境的构建按名称继承代理变量。生产构建配方、签名与包摘要规则照常验证。",
    "historicalReleases": []
  },
  {
    "fingerprint": "tor-smoke/container-runtime/control-network-absent",
    "position": "before-production-write",
    "count": 1,
    "impact": "本地无网络夹具无法提供托管控制网的地址。",
    "recoveryEvidence": "pion-tor-runtime-retry.log 记录同一镜像在内部网络中启动。",
    "permanentAction": "候选运行验收创建独立内部网络与托管别名，保留隔离和零能力配置。",
    "historicalReleases": []
  }
]
<!-- kpanel-release-process-incidents:end -->

## 遗留验证范围

真实 Windows 客体安装、真实客体剪贴板往返、原生 ARM 宿主，以及生产环境均未验证。发布候选工作树和来源工作树保留，未执行磁盘回收。
