# KPanel 外联配置来源登记

本文件是 [`PROJECT_RULES.md`](../PROJECT_RULES.md)“外联配置直接复用硬规则”的强制登记表。
“目录相同”“脚本可发现”或“配置语义相似”不等于合规。状态只能使用：

- **已合规**：直接调用脚本入口、消费脚本同一权威模板，或双方调用同一共享生成器，并有双端证据；
- **不合规/冻结**：KPanel 仍维护自编模板或独立流程，禁止继续扩展，必须先迁移；
- **待审计**：尚未完成脚本来源与实际写入链路核对，不得据此宣称完全对齐。

## 当前登记

| ID | 业务与 KPanel 入口 | `kejilion.sh` 权威来源 | 当前方式 | 状态与发布要求 |
| --- | --- | --- | --- | --- |
| `bundled-managed-script` | 镜像内置受管 `kejilion.sh` 兜底基线（含 Nginx/WAF 模板下载与建站反代） | 已公开单文件脚本 `kejilion/sh@87fc5f149fd784c42e92d4f5980b48df500d5111`（v4.5.26，包含 `282013e` 的显式 `User-Agent: kejilion-sh/nginx-config` / `kejilion-sh/waf-package` 与失败反代中断修复），根脚本 SHA-256 `557d2531445aec0147d146d823bf8984f74c9609b3ce152dd70d1164f622f414`，CN 脚本 SHA-256 `2108554ae8376b9f6708a151608372896187b81b4b16587d02060990c826c9a7` | `Dockerfile` 以 `--checksum` 固定校验并写入 `/release/kejilion.sh`；`kpanel.conf` 在线安装/更新时继续尝试刷新最新主线脚本，离线或刷新失败时回退该自包含基线 | **已合规（公开主线提交与摘要已核对）**：修复 Issue #51 中镜像旧基线（v4.5.17）通过 Python `urllib` 默认 UA 请求 `gh.kejilion.pro` 触发 Cloudflare 403 (1010) 的问题；不新增脚本外联协议。 |
| `native-tor-browser-component` | 浏览器设置中选装完整 Tor Browser | `kejilion.sh` 无此浏览器组件契约，使用原生 Agent 固定动作；Tor 官方 16.0.1 安装包及签名、Ubuntu 24.04 固定摘要及签名软件源的桌面组件；两个助手按该版本上游源码提交及安全依赖锁由 KPanel 重建，来源/许可见 `packaging/browser/tor-helpers/manifest.json` | 固定 URL、256 MiB 流式上限、SHA-256 + 主密钥指纹限定的 gpgv；固定配方在本机构建，非 root 只读容器、无宿主端口或数据挂载 | **本地候选，非发布验收**：配方和资源上限见 `packaging/browser/README.md`；Tor/基座新鲜度由 `tor-browser-component` 检测。`scriptLinkageState=not-required`，无需发布脚本（不适用）；历史基线 `kejilion/sh@1faee13f3faef164efbfa899e244fc19ad58aaff`（SHA-256 `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`）已由 `bundled-managed-script` 更新。 |
| `website-access-password` | 网站访问密码规则及创建时可选配置 | 已公开脚本 `kejilion/sh@1faee13f3faef164efbfa899e244fc19ad58aaff`，根脚本 SHA-256 `5c5acccac56bba480046f28ac0d5d34af736fcfb5ab187647684b52c6689ad23`，CN 脚本 SHA-256 `c1d09c83333802c75a4c6449f988ef457afde7b7ef13aabb6ad5d999606d7c3d` | `k web access-password` 结构化入口，建站输入暂存后由同一脚本配置 Nginx；面板从现有配置及密码文件读取规则 | **待审计**：`scriptLinkageState=coupled`。脚本已公开；面板必须配对验证和发布。隔离 Nginx 与脚本测试已通过，完整双端实机和精确候选门禁尚待完成。包含文件内的认证规则和未声明的任意路径目前不能完整管理；含 `error_page` 或认证前自定义响应正文的相关配置会保守拒绝，Bitwarden 和 Halo 模板不能在创建时启用；认证可能影响回调和证书续签，上游端口也可能仍能直连。Nginx 配置的 `add_header ... always` 自定义响应头可能出现在未认证响应中；多个 master 或无法判定工作进程身份时操作会失败关闭。 |
| `native-libvirt-default-network` | 虚拟机模块的环境安装与默认资源准备 | `kejilion.sh` 没有通用虚拟机管理契约；按 PROJECT_RULES.md 1.3 使用原生 Agent 适配，权威配置为发行版签名包提供的 libvirt 默认网络 | 调用 `virsh net-start/net-autostart default` 使用已有定义，不生成网络 XML、不改写物理网卡；目录存储池使用 libvirt 原生接口 | **已合规（来源链路与已测原生环境）**：GitHub-hosted Ubuntu 24.04.5 / amd64 的原生验收 [40199079468](https://github.com/kejilion/KPanel/actions/runs/40199079468) 绑定候选 `c274e897`，实际安装、systemd 任务、Debian 12 客体 SSH、DNS/HTTPS NAT 和 Docker 主机/同桥访问前后均通过，FORWARD 保持 DROP。默认 XML 由 `libvirt-daemon-config-network 10.0.0-2ubuntu8.19` 提供，SHA-256 `9da5b0ff5481a4b26940af229bc211746e8f3e9c247aeb7331a9d513904ee92b`；原始包记录、有效 XML、规则和源码摘要归档在该运行的 `native-vm-40199079468-1`。不外推为所有发行版、ARM64、完整控制台链路或生产验收，也不声称脚本有对应虚拟机契约。 |
| `shared-waf-configuration` | 环境防护 WAF；原生 `k web waf` | `kejilion/sh@b408d60d7ed1c9a935bb1ff0d6e41b73469898ff`，根脚本 SHA-256 `2f814354d0d0de113e44c788a2b79484eca0762293a168da1baebec8fdac312d`；共享配置固定公开主线 `kejilion/nginx@42698292499f6e6ba4ebe4f833e164805e6b5641` 的七个 `waf/` 资源并逐文件校验；WAF 镜像固定多架构 digest sha256:065a40f37e508787769513aca655fc541acf687afffd57b25241b1a6bac53ef8；常规更新遇到旧 `kjlion/nginx:alpine` 标签时改用固定摘要并预检全量 Nginx 配置，Brotli/Zstd 首次切换也固定摘要；CF 五秒盾固定脚本提交 f02b7b8d59fd090006304a998ea2b3410ae5f736，并校验 SHA-256 781265062ba74bdeccb443177a9580190942c379dbe1e19a78ba1c774400086c | 双端沿用原生 `waf-on` / `waf-off`；脚本直接调用同一 Python 配置工具。保留现有组件和封禁动作，不安装 WAF 常驻服务、不替换封禁后端；状态增加检测/按站点/未知模式，旧脚本 bool 保持兼容 | **已合规（来源和代码链路，KPanel v1.28.0-rc.3 已发布预览）**：`scriptLinkageState=coupled`。共享核心、原生脚本、公共模板和 Nginx 1.31.8 双架构镜像已先发布；KPanel 冻结候选 `a4c812f477af204f10dd484c2fd5d00899247d06` 的云端 CI/L3、六资源摘要、公开镜像脚本标签/实际字节和四组146项浏览器检查已验证，见[验收记录](release-v1.28.0-rc.3-acceptance.md)。源候选 `45f0c6b51b192d5066d4a7504763f27cab366286` 的本地 L2 与上游矩阵/正式服试点属于来源声明，本轮未独立找到其完整原始本地回执，不计为本轮真实宿主 WAF 迁移或拦截验证。稳定版保持 v1.27.2，生产未部署。首次启用要求兼容 ModSecurity/CRS 镜像及 Python 3.11+；旧镜像不静默替换。累计封禁的公共后端仍单独评估，新部署仅请求拦截/限流，已有试点后端保留。<br><br>配套变更集 `waf-migration-compat-20261028`（`scriptLinkageState=coupled`）：脚本根目录与 CN 文件同为 SHA-256 `2f814354d0d0de113e44c788a2b79484eca0762293a168da1baebec8fdac312d`，固定共享包候选 `kejilion/nginx@42698292499f6e6ba4ebe4f833e164805e6b5641`。脚本迁移兼容共享 WAF 历史标记前缀及分隔符（分号、句点、冒号、连字符）、BOM、前置注释和 CRLF、无标记但动作和日志路径可核实的旧 Jail、WAFCTL 封禁及 API Jail，保留阈值、日志路径和停用旧 Jail；未知自定义动作仍拒绝自动接管，并通过结构化状态向 KPanel 报告迁移结果、CF 凭据重录要求、Jail 计数和日志入口；KPanel 保留单独的修复迁移和卸载操作。KPanel 兼容代码已纳入 `v1.28.0-rc.14` 发布候选；未在 108/正式主机完成迁移闭环或运行验证。 |

| `website-http-port` | 新建站点输入 `域名:端口` 或 `IPv4:端口` | `k http-site <端口> <原建站命令> <主机> ...`；`KPANEL_WEB_HTTP_PROTOCOL_VERSION="1"` | Agent 分离主机与端口并保留后台任务恢复；脚本在独立子进程复用原菜单、模板与环境锁，跳过证书，将本站模板转换为指定 HTTP 监听；复用 `open_port` 放行。外部 `.conf` 只读取各 server 块监听并生成访问地址，不自动改写 | **已合规（代码与隔离测试，完整双端实机待验收）**：`scriptLinkageState=coupled`，变更集 `site-http-port-20260912`。配套组合脚本已先发布到 `kejilion/sh@5ef0201947dfb80062d54a0ba8f11009e871cf04`，根脚本 SHA-256 `4adc9e163a6db31a180e3a16489dcec3bf1f1a48a95253a140aaf11100eae048`，CN 脚本 SHA-256 `62b01b5b1ba736fafe1a167733d64eaba64606f9c5a4b77fa1cd136adbf843cc`；KPanel 候选固定该来源。旧脚本拒绝新协议，普通域名沿用原入口。目录/删除仍使用不带端口的主机标识，同主机保留原有重复检查。原流程执行前检查端口占用，重载后确认实际监听；host 网络需要 `ss`，桥接容器需先具备相同端口映射。失败移除本次新配置并尝试恢复原运行中的 Nginx，源码/数据库保留供恢复。 |
| `website-nginx-create` | 静态站、PHP、域名反代、负载均衡、跳转的新建入口 | `k static-site`、`k php-site`、`k domain-proxy`、`k loadbalance-site`、`k redirect-site`；分别固定映射 `k web` 的 30、20、24、28、22 | 面板提交首个域名；重定向额外将目标域名作为独立 argv 传给 `k redirect-site <原域名> <目标域名>`，要求脚本 `KPANEL_WEB_REDIRECT_PROTOCOL_VERSION="1"`，沿用官方 `rewrite.conf` 的 301 HTTPS 跳转及路径/查询参数；其他模板细节仍由脚本原生交互询问。自定义证书继续通过一次性文件协议提供 | **已合规（代码链路，重定向传参待本轮隔离发布验收）**：`scriptLinkageState=coupled`，变更集 `redirect-script-inputs`；当前内置脚本基线仍为下文固定提交，发布前必须换成已发布且通过同步/smoke 的配套脚本提交和摘要。旧版域名单参数交互调用继续兼容；新传参协议缺失时明确失败。证书复用、自动签发和自定义材料仍由脚本处理，失败不继续生成/加载配置，关闭窗口不终止后台任务；不以本地测试代替真实 ACME、Nginx 和双端管理验收 |
| `website-delete` | 网站管理删除站点、应用市场解绑域名 | `k web del <域名>`；`web_del()` 与 `KPANEL_DELETE_SITE` / `KPANEL_DELETE_DATABASE` 机器回执 | 两个入口只提交实际站点 ID 与规范化主域名；Agent 核对身份后通过受限 systemd 单元固定调用可信脚本，并在返回后复核站点目录、Nginx 配置和证书均已移除 | **已合规（代码链路，待隔离 L2）**：不保留仅删 Nginx 的第二路径；数据库失败按脚本回执报告部分成功，正式发布前须在隔离主机验证静态站、PHP 站和应用反代域名闭环 |
| `website-nginx-edit` | 已有静态站、PHP、域名反代、负载均衡、跳转的结构化编辑；`internal/sites/managed_template.go` | `k web` 与脚本官方模板 | KPanel 历史 `renderManagedConfig()` 自行拼接，仅保留旧站兼容维护 | **不合规/冻结**：本次不扩展；后续须迁移到脚本同源编辑协议 |
| `reverse-proxy-ip-port` | IP+端口反向代理；网站页热门入口 | `k fd <domain> <host> <port>`；`ldnmp_Proxy` 与 `reverse-proxy-backend.conf` | Go 后台 PTY 任务直接执行本机可信脚本命令，域名、固定上游参数和可选自定义证书由面板传入，其余提示可交互输入；完成后发现 `/home/web` 产物 | **已合规（代码链路）**：发布前仍需目标机实测创建、脚本管理、面板管理与删除 |
| `wordpress-flow` | WordPress；网站页热门入口 | `k wp <domain>`；`ldnmp_wp`、LDNMP、证书、数据库、`wordpress.com.conf` 和脚本源码地址 | Go 后台 PTY 任务直接执行本机可信脚本命令，域名和可选自定义证书由面板传入；KPanel 不再先进入 `k web` 菜单，也不维护第二套 WordPress 安装器 | **已合规（代码链路）**：发布前仍需目标机实测创建、脚本管理、面板管理与删除 |
| `website-recipes` | Discuz、KodBox、MacCMS、独角数卡、Flarum、Typecho、LinkStack、AI Prompt、Bitwarden、Halo | `k discuz <domain>`、`k bitwarden-site <domain>`、`k halo-site <domain>` 等固定直达命令 | 后台 PTY 直接执行脚本命令并读取 `KPANEL_PROGRESS`；域名和可选自定义证书由面板传入，窗口关闭后任务继续，页面可恢复终端 | **已合规（代码链路）**：发布前仍需按目标脚本版本做实机闭环 |
| `application-market` | 应用安装、更新、卸载、域名与访问控制 | `/root/apps/*.conf`、`https://app.kejilion.sh/` 动态应用目录及脚本非交互协议 | 内置与第三方复用同一目录和脚本任务链路；新应用图标只从目录声明的同源 `icons/<slug>.webp` 有界抓取并缓存，不引入安装命令或第二套业务配置 | **待审计**：图标来源、格式、大小、尺寸、并发、缓存和失败回退已受限；仍须逐应用登记安装入口与来源后才能宣称完全对齐 |
| `dockerhub-update-check` | 左侧 KPanel 更新提醒、应用市场镜像更新检测 | Docker Engine `/distribution/{image}/json`；CN/HK 官方 Docker Hub 查询失败时，依次尝试 `docker.1ms.run/<image>` 与 `gh.kejilion.pro/<image>` | 只对严格解析后的 Docker Hub 公共镜像执行失败回退；官方成功、已知非 CN/HK、私有 Registry 和 digest 固定镜像不走代理；远端结果必须是合法 `sha256` 摘要 | **已合规（代码链路，待 L3）**：不增加后台轮询或第二套更新状态；实际拉取、健康检查和回滚仍使用现有应用任务；发布前须实测 KPanel、双段仓库及 `library/*` 镜像摘要一致性、超时切换和海外不回退 |
| `system-dns` | 概览页 DNS 设置 | `set_dns` 与 `kpanel_set_dns_noninteractive` | Go 仅校验结构化 IP 并调用本机可信 `kejilion.sh dns`；最终配置、后端选择和回滚由脚本负责 | **已合规（代码链路）**：发布前仍需在 systemd-resolved、静态文件和受网络管理器接管的主机完成双端实机闭环 |
| `system-ssh-port` | 概览页 SSH 端口 | `new_ssh_port` 与 `kpanel_ssh_port_noninteractive` | Agent 仅校验结构化端口、备份当前 SSH 配置并调用本机可信 `kejilion.sh ssh-port`；适配层直接复用脚本原有主业务并返回固定结果标记 | **待审计**：代码链路已迁移；发布前必须固定包含该协议的脚本提交与摘要，并完成目标发行版及云安全组实机闭环 |
| `diagnostic-scripts` | 体检页第三方增值测试：IP、线路、性能与报告型综合测试 | `linux_test`、`kpanel_test_catalog`、`kpanel_run_remote_bash` 与 `kpanel_run_test_noninteractive` | KPanel 核心体检由 Agent 原生探针提供；若存在可信脚本，Agent 追加读取固定目录，以 PTY 执行 `KJ_TEST_NONINTERACTIVE=1 k test run <selector>`，固定来源先下载再执行，保留 stdin 与 ANSI 颜色 | **已合规（代码链路）**：原生目录不依赖脚本；脚本目录、拒绝未知 selector、终端偏移、输入保护、后台日志和失败状态已自动验证；各第三方来源的完整实机跑分需在目标服务器按需验收 |
| `managed-script-runtime` | SSH 端口、SSH 防御、DNS、BBRv3、应用、建站、体检、LDNMP 环境管理、系统资源、一条龙系统调优、磁盘与分区管理及轻量节点安装共同使用的宿主机脚本入口 | `kejilion/sh@6f6d8445b3e0884dc96035879b8d76ff97a175b3`；SHA-256 `fe9625222ac3ffa300de131d4f8a9da212a3ca125054ae4a0d658f69c70508b5` | 镜像构建时按提交和摘要下载到 `/release/kejilion.sh`；安装/更新后以 root:root、0700 保存到 `/home/docker/kpanel/bin/kejilion.sh`，只继承既有可信脚本已明确接受的许可及区域、统计设置。应用市场仍优先使用受管脚本；仅当它不包含动态新增的内置 selector 时，才使用通过 root 所有权、写权限、协议和 selector 校验的宿主机 `/usr/local/bin/k`。并行原生脚本任务通过脚本并发协议保护共享的软件包、防火墙、应用目录和安装标记；磁盘写入仅在脚本包含 `KPANEL_DISK_MANAGEMENT_PROTOCOL_VERSION="1"` 时启用；第三方应用继续由受管脚本刷新动态配置；其他固定机器协议不变 | **已合规（代码链路）**：安装、旧版升级、摘要拒绝和回滚由生命周期测试覆盖；并发协议的锁释放、嵌套调用、失败传播、共享写入互斥和路径拒绝由脚本测试覆盖；磁盘协议只接收固定动作、可信 `MAJ:MIN` 与有界参数，事务、回读和恢复凭据由脚本负责；一条龙调优分离原生日志与机器回执，Swap 按 `/swapfile` 文件、激活状态和 `fstab` 回读，自动 DNS 直接复用既有固定 DNS 协议，新机 SSH 项只在一条龙中补齐 OpenSSH Server 和 systemd socket/service 前置条件；一条龙联网下载及其外部脚本执行显式清除代理环境并保持直连，避免宿主机代理变量污染特权调优；轻量节点新增 SSH 登录通知和文件代理的 systemd/OpenRC 生命周期、兼容回执与卸载清理；重新接入用 token 指纹和 root-only 暂存区原子切换身份，失败时保留旧连接，成功后按新 token 与指定名称完成上报；本组合新增手动证书续签协议，限定脚本站点与固定证书路径，失败保留或恢复原证书并恢复 Nginx；自动续签保持不变；发布时必须先发布脚本提交，再构建 KPanel，并复核 OCI 标签与镜像内摘要 |

| `ldnmp-environment` | 网站 → 环境管理；网站 → 流量与安全（只读状态） | `kejilion.sh` 的 `k web env` 固定协议；安装、Fail2Ban/WAF/Cloudflare/DDoS、优化模板、镜像更新、`/home/web_*.tar.gz` 备份与卸载语义 | 防护配置与开关仅在环境管理页开放，流量与安全页只读复用同一摘要中的脚本状态、网站 Jail 与日志；Agent 只调用固定动作并读取真实产物，所有远程模板继续使用脚本内 `gh_proxy` 与原上游地址，KPanel 不增加替代下载源 | **已合规（代码链路）**：Shell/Go/前端测试覆盖协议、枚举、任务凭据、资源版本、备份路径与敏感输入；发布前必须完成 LDNMP 实机矩阵 |
| `system-bbrv3` | 概览 → 网络工具 → BBRv3 管理 | `k bbrv3` 内的 XanMod 仓库、PSABI 包选择、安装/更新/卸载和 `bbr_on`；KPanel 固定入口为 `KJ_BBRV3_NONINTERACTIVE=1 k bbrv3 <action>` | Agent 仅接受 `status/install/update/uninstall` 固定动作并复用系统维护队列；面板不拼接包名、URL 或 Shell，不自动重启 | **已合规（代码链路）**：脚本 smoke、严格 JSON 解析、固定参数任务、并发锁和前端状态已覆盖；发布前仍须在 Debian 12 / Ubuntu 24 的 x86_64 主机完成安装、重启、更新与卸载闭环 |
| `system-resource-adapters` | 概览 → 基础系统设置/网络工具 → 本地 Hosts、定时任务、网卡、防火墙 | `KJ_SYSTEM_RESOURCE_NONINTERACTIVE=1 k kpanel system-resource <resource> <action>` 与 `KPANEL_SYSTEM_RESOURCE_PROTOCOL_VERSION="3"` / `"4"`；Hosts、root Crontab、`/sys/class/net`、iptables/ipset 与脚本既有持久化语义 | Agent 有界读取真实状态，只把固定结构化动作交给可信脚本；Cron 命令正文通过有界 stdin 帧传输；防火墙版本忽略动态生成时间与计数器，v3 仅计算 iptables，v4 在存在 ipset 命令时纳入有界 `ipset save`；国家/地区写入要求 v4，仅支持入站阻止、允许和清除，代码和网段由脚本固定 HTTPS 数据源解析；共享锁位于经过 root owner、权限与 symlink 校验的独立目录 `/run/kejilion-system-resource`；脚本负责锁内资源版本复核、写入、持久化、回读和失败回滚 | **待隔离 L2 验收**：国家/地区动作先完成脚本与 Agent/Panel 双端协议测试，再在 `arena-154` 验证 iptables-nft、ipset、持久化重启和失败回滚；未发布、未合入主线、未改变生产 |
| `network-operations-adapters` | 概览 → 网络工具 → 端口占用查看、限流自动关机 | `KJ_NETWORK_OPERATIONS_NONINTERACTIVE=1 k kpanel network-operations <port-usage|traffic-shutdown> <action>` 与 `KPANEL_NETWORK_OPERATIONS_PROTOCOL_VERSION="1"`；端口事实来自固定 `ss -H -lntup`，累计流量沿用脚本对 `/proc/net/dev` 的 eth/ens/enp/eno 统计目的 | Agent 只解析脚本的有界机器回执；限流脚本由 `kejilion.sh` 内置生成，写入与 root crontab 共用 `/run/kejilion-system-resource` 安全锁、资源版本和事务回滚；cron 只维护带标记的自身区块，不删除无法归属的其他 `reboot` 项 | **已合规（隔离 L2）**：固定脚本提交/摘要已发布；2026-08-11 在隔离 Ubuntu 24.04 root Linux 完成真实 `ss`、启用/更新/停用、保留无关 crontab、可审计关机/重启替身、版本/锁冲突、失败回滚与原状恢复的 Shell→Agent→Panel 闭环；生产只做只读状态验收 |
| `account-management-adapter` | 概览 → 基础系统设置 → 账户管理 | `KJ_ACCOUNT_MANAGEMENT_NONINTERACTIVE=1 k kpanel account-management <action>` 与 `KPANEL_ACCOUNT_MANAGEMENT_PROTOCOL_VERSION="1"`；账户事实来自 `/etc/passwd`、`/etc/group`、`/etc/shadow`、用户 `authorized_keys`、sudo/wheel 与 `sshd -T` 有效配置 | Agent 只提交创建账户、修改密码、公钥增删、角色、SSH 策略、禁用 Root、Root 安全迁移和删除账户的固定动作；密码和公钥正文使用有界单行 stdin，不进入 argv、回执或审计；脚本共用 `/run/kejilion-system-resource` 写锁、资源版本、sshd 语法校验和失败回滚 | **已合规（隔离 L2）**：固定脚本提交/摘要已发布；2026-08-11 在隔离 Ubuntu 24.04 root Linux 完成密码/密钥账户、Root 密码、三种角色、公钥增删、SSH 策略、Root 安全迁移、删除、版本/锁冲突、失败回滚、`rollback-failed`、`needs-attention` 与原状恢复的 Shell→Agent→Panel 闭环；生产不执行危险写验收 |
| `ssh-defense-manager-adapter` | 概览 → 基础系统设置 → SSH 防御 | `KJ_F2B_NONINTERACTIVE=1 k f2b manager <action>` 与 `KPANEL_F2B_MANAGER_PROTOCOL_VERSION="1"`；状态来自 Fail2Ban 服务、SSH jail、有效策略、封禁列表、信任地址和 Fail2Ban 日志 | Agent 只提交温和/标准/严格策略、信任地址增删、单个/全部解封及启停/卸载固定动作；脚本负责安全锁、配置备份、`fail2ban-client -t`、reload、回读和失败回滚；启停/卸载继续走持久化维护任务 | **已合规（154 隔离 L2）**：2026-08-11 在 Ubuntu 24.04 root 容器内使用真实 Fail2Ban 完成 Shell→Agent→Panel 信任地址增删、真实 ban/unban、严格↔标准策略往返、审计和失败回滚；浏览器验证桌面/390px、加载不消失和 0 页面错误；测试容器、目录和隧道均已清理，生产 Panel/Agent 状态未变 |

| `system-tuning-adapter` | 系统中心 → 性能优化 → 一条龙系统调优（概览保留快捷入口） | `KJ_SYSTEM_TUNING_NONINTERACTIVE=1 k kpanel system-tuning <status|apply-item>` 与 `KPANEL_SYSTEM_TUNING_PROTOCOL_VERSION="1"`；固定 12 个项目沿用脚本菜单 66 的原始业务顺序 | KPanel 只提交 12 个固定项目 ID；Agent 以持久化维护任务逐项调用脚本、回读收据并在首个失败项停止。LinuxMirrors 固定 `SuperManito/LinuxMirrors@649e948763042e485e411be540d21c32cface1c1` 与 SHA-256 `2e3b78a460f10ef291f30e3cbf3d3b28a9521d6615364f11b36e4a70ec97d18d`；网络参数脚本固定 `kejilion/sh@e9c3078eb516b05f9df6d2a9294cf3b226ca02bd` 与 SHA-256 `94f86598805b7a8155f444f35a446df4657985ef81b25f96f7799aa465033bbb` | **已合规（154 隔离 L2）**：2026-08-11 在 Ubuntu 24.04 systemd 容器完成固定 12 项 Shell 状态、Panel typed 选择、Agent 后台进度恢复、时区安全项成功、首项故障即停止、后续项未执行、409 版本冲突和审计闭环；Swap、SSH 与全开放防火墙等危险项未在生产宿主执行。证据位于 `/root/kpanel-release-evidence/system-tuning-6dcfcf7` |
| `system-virus-scan-adapter` | 系统中心 → 登录与安全 → 病毒查杀 | `KJ_VIRUS_SCAN_NONINTERACTIVE=1 k kpanel virus-scan <probe|update-db|scan>` 与 `KPANEL_VIRUS_SCAN_PROTOCOL_VERSION="1"`；数据库和扫描镜像沿用脚本现有 `clamav/clamav-debian:latest` 来源，报告固定为 `/home/docker/clamav/log/scan.log` | KPanel 只提交 `full`、`important`、`custom` 与最多 8 个规范绝对路径；Agent 复用单槽维护任务，扫描目标只读挂载且扫描容器禁网，读取有界报告，不复制 ClamAV 执行逻辑，不自动删除或隔离文件 | **配套脚本已发布，KPanel 候选待 L3**：`scriptLinkageState=coupled`，变更集 `virus-scan-20260920`；配套脚本已先发布到权威 `main`：`kejilion/sh@2b90b2d2ca56bc954c9328a51bb5571e896f713d`，根脚本 SHA-256 `806b4715664fad502f7faeccbc75972f2d1a24559d46208221b98f774ef56c99`。根/CN 同步、协议 smoke 及隔离 Linux/Docker/ClamAV 1.5.4 真实病毒库更新和只读扫描均通过，样本前后摘要一致且测试资源已清理；KPanel `Dockerfile` 已固定该精确提交与摘要，回滚点为上一受管脚本 `6ebb945f6d5cb69fdb41e3761de23566acbaf762`。 |
| `system-package-manager` | 系统中心 → 日常维护 → 常用软件包 | `kejilion/sh@1f31dd885ea6887d7f9c42fe5e5643412b89d706` 的 `linux_tools()` 仅作为目录来源；KPanel 固定保留其中 17 项实用工具并排除 5 项屏保/游戏，实际状态和写入使用宿主机原生 APT、DNF/DNF5/YUM、APK、Pacman 或 Zypper | KPanel 只接收固定包 ID、安装/卸载动作和资源版本；每个包为独立后台步骤，首项失败即停止；交互工具通过固定 ID 新建本机独立 PTY 会话，不接受任意包名或命令，也不改动主终端页面的会话 | **本地候选，未发布**：`scriptLinkageState=not-required`；不修改脚本协议、运行时、安装路径或内置脚本摘要，OpenCode 的外部在线安装器明确排除在原生包事务之外；正式准入仍需 Linux 实机覆盖各发行版包可用性与部分失败状态 |
| `system-network` | 系统更新源、V4/V6、内核、BBR | `kejilion.sh` 系统工具对应函数和远程配置 | 多个 Go 适配器独立执行 | **待审计**：凡脚本已有外联模板/远程来源的项目必须迁移为同源；更新源仍不得以当前 Go 自编流程宣称完全对齐 |
| `backup-center-shared-adapter` | 设置 → 备份与恢复；脚本三个备份菜单及 `k backup-center` | `kejilion/sh@5ef0201947dfb80062d54a0ba8f11009e871cf04` 的应用 `/home`、LDNMP `/home/web`、Docker inspect/Compose/挂载数据机制；新协议 `backup-center` 1 | 双端调用同一 `internal/hostbackup` Agent 适配器和 `.kpb` 认证加密格式；恢复归档中的实际配置，不生成外联模板；旧格式保留原脚本入口 | **已合规（组合候选待 L3）**：`scriptLinkageState=coupled`，变更集 `backup-center-20260912`；配套组合脚本已先发布，根/CN 同步、Linux 语法、HTTP 端口兼容、备份可信入口及加密包双向互通已通过，镜像固定上述提交与摘要。跨发行版 LDNMP/数据库迁移仍属于发布画像中的未验证边界，范围见 [备份契约](backup-center.md) |
| `docker-environment` | Docker 安装、换源、维护、迁移、备份与还原 | `kejilion.sh` Docker 工具函数及其远程来源 | KPanel 固定动作适配器 | **待审计**：逐动作核对，不得新增自编外联配置 |
| `cluster-light-node-runtime` | 集群 → 添加主机 → 非面板 Linux 主机（单台或批量接入） | `bash <(curl -fsSL https://kejilion.sh) kpanel node join <本地引用> 3<<< <授权>`；单台使用 `kpl1`，批量使用 `kpb1` 且每台机器保存独立 root-only attempt 身份用于幂等续接；官方短入口按区域加载 `kejilion/sh` 的根目录或 `cn/kejilion.sh`，二者保持同一节点协议；二进制与 `SHA256SUMS` 来自 `https://github.com/kejilion/KPanel/releases/latest/download/` | `kejilion.sh` 固定安装协议按架构下载静态 `kejilion-node`，严格校验 Release 摘要与 `version` 后原子安装；systemd timer 或 OpenRC hourly periodic 使用同一更新器自动更新，并在健康失败时回滚 | **已实现（成对候选待 L3）**：`scriptLinkageState=coupled`，变更集 `light-batch-enrollment-20260914`；配套脚本已先发布到 `kejilion/sh@4d61f7ef123fe5ecd7419cdaa1c93483bbfda403`，根脚本 SHA-256 `a0e6cf5193aa9bfbdc572ad91803d4b53d34549ac95259b3288d436766a229dc`，CN 脚本 SHA-256 `132b38bf1300e529ca88e365d075be599ef3466ac1aece48bce6ce7565f344d0`。GitHub 原始入口和国内代理短入口均已返回新协议；正式发布须继续验证 Release 资产、断网重试、更新回滚及真实 OpenRC PID 1 的重启恢复 |
| `cluster-light-node-update-migration` | 既有轻量节点自动更新恢复 | 配对版本固定到 `kejilion/sh@4d61f7ef123fe5ecd7419cdaa1c93483bbfda403`，完整根脚本 SHA-256 `a0e6cf5193aa9bfbdc572ad91803d4b53d34549ac95259b3288d436766a229dc`；模板摘要与该精确 revision 已同步到 `cmd/kejilion-node/update_runtime/source.json` | `scripts/sync-light-node-runtime.mjs` 原样组合安装器共用生命周期锁与 updater，并提取 systemd service/timer、OpenRC periodic 与 SSH login service 后嵌入节点；普通 Go 测试核对模板摘要，配对验收执行该脚本 `PATH_TO_KEJILION_SH --check`。官方历史 unit 精确匹配后同源迁移，自定义 unit 与 drop-in 保留 | **已实现（候选待 L3）**：配置权限、锁/交接、下载失败、回滚、进程版本、systemd/OpenRC 命名空间迁移有回归；隔离 Ubuntu 24.04 的真实 systemd 历史证据继续有效，新增 OpenRC 仅有自动化契约证据。配套脚本已在权威主线按精确 revision 可用；正式发布须完成真实 Alpine/OpenRC PID 1、公开 Release 资产和最终 SHA 验证 |
| `cluster-notification-channels` | 集群 → 通知；Telegram、飞书、钉钉、企业微信 | `kejilion.sh` 无 KPanel 集群通知配置或发送协议；脚本中的独立 Telegram/OpenClaw 配置不是本业务权威来源 | KPanel 中心端原生发送；只允许 `api.telegram.org`、`open.feishu.cn/open-apis/bot/v2/hook/*`、`oapi.dingtalk.com/robot/send?access_token=*` 和 `qyapi.weixin.qq.com/cgi-bin/webhook/send?key=*`，统一超时、禁止重定向、限制响应体并校验成功结构 | **已合规（KPanel 原生代码与本地隔离契约，真实平台待 L3）**：消息渠道本身不依赖 `kejilion.sh`；交互和平台请求格式参考 `huilang-me/CF-Server-Monitor@1dc0dc49b0e954fa325f1a95f88eaaa1c8fab8bf`，但不在运行时依赖其代码或外部配置；正式发布前须用临时可撤销凭据逐平台验收并立即轮换 |
| `monitoring-operator-latency` | 历史监控 → 三网延迟 | KPanel 原生只读监控；`kejilion.sh` 无同类历史业务。运营商网段归属离线复核自 `gaoyifan/china-operator-ip@4593b6c4d577b61e3c2189bcd06f1e4c24750b7d`，固定目标清单见 `docs/history-monitoring-design.md` | Agent 每 5 分钟对代码内固定九个运营商 DNS 地址执行有界 UDP/53 往返探测；运行时不下载地址列表，不接受 API 自定义目标 | **已合规（代码链路，待 L3）**：固定九目标、3 并发、1.5 秒超时、缺测不记 0、无新增 capability 已自动验证；发布前须在境内外真实 Linux 主机复核目标可达率与历史曲线 |

节点接入命令的凭据传递使用本地 v2 引用与继承 FD3；服务端授权协议仍为 v1。该增量不改变脚本安装协议或外联模板，`scriptLinkageState=not-required`。已对 `kejilion/sh@24f65f9fb8cbf779d03451d528f038b69627ab14` 的原 join 函数与配套候选 Node 完成单台、批量、幂等和低权限进程读取隔离验证；旧 Node 明确拒绝新引用。正式安装须使用同一候选的 Node 发布资产，不能将本地验证视为未发布资产已经可用。表中的旧配套脚本提交保留其历史含义。

<!-- external-config-debt:website-nginx:blocked -->

## KPanel 与 kejilion.sh 发布关系

配套变更集 `fastadmin-php74-20261031` 为 `scriptLinkageState=coupled`。FastAdmin 使用固定命令 `k fastadmin <domain>`（菜单10）及既有 HTTP/custom-certificate 协议，复用 PHP74、MySQL 与 `/home/web` 布局。

镜像内置兼容脚本 `kejilion/sh@5b8327fa9cfed52cfb3a96b92d15280f25499bd4`，通过公开主线合入 `046614235e5ef96cd4a80d39218b68fee75501f7` 可达；根脚本 SHA-256 `2ba489e89be5320537135a1ca0bdd3c1b69f5ff927c548593ec6ee9ae1ed51e4`，CN `e7806a617c2a4fe9247754ee465d0c8a0ab8a6f709fa7b154172177b831711e3`（仅区域入口不同）。该兼容提交在此前镜像脚本基线上增加 FastAdmin，避免夹带其后公开脚本主线的无关更新；公开脚本主线保留这些既有更新。

官方完整包固定 `1.6.8.20261019`、SHA-256 `457bbe56d5a37d69a2e1371bea09bef8ce88e2dd11516da930ea442d70ae906f`；模板 `kejilion/nginx@c830bf34ae6da8e183b4892860fbce30ea6dc651/fastadmin.com.conf`、SHA-256 `986b57db53211332331c1c0022e7894546c8e8d3a1e4baeef5f2c95f01c23f46`，均在写入站点前校验。运行目录 `public`，绑定 PHP74 socket；PATH_INFO 后台路由可用，上传目录 PHP 与隐藏路径拒绝执行/读取。

安装器仅修正固定包两个 ThinkPHP INI 读取点为 `file_get_contents` + `parse_ini_string`，不改变共享 PHP 配置。任务成功表示文件及配置就绪，仍需访问 `/install.php` 完成数据库/管理员初始化并保存随机后台入口。

Linux 隔离验证实际覆盖 PHP74/MySQL 初始化、后台 PATH_INFO 登录、拒绝敏感路径及重启恢复；下载使用摘要一致缓存，证书和建库外层流程由夹具替换，不等同完整原生 TLS/环境安装或生产验证。发布及公开字节回读以本版验收记录为准，原测试环境已停止并清除其临时资源。

失败恢复边界：建库、移动源码之后的权限设置或配置发布失败可能保留数据库与源码，直接重试会因目录已存在而拒绝，需人工检查；Nginx 校验/重载失败会撤回新配置并尝试恢复旧配置，恢复健康仍须实际回读。安装流程不承诺完整原子回滚，不自动删除数据库。

RC4 组合候选变更集 `rc4-light-node-integration-20261005` 为 `scriptLinkageState=coupled`。
配套脚本候选 `c3a8bd895f8878d9e4ced7592c91a20c974472a5` 在 `39a19cd7c1a2ef1193d07a1c40d7d897cc8f5547`
基础上整合接入依赖补齐与下载镜像回退，内置更新器由该同源脚本生成，运行时代数为 6。
配套脚本已在 2026-10-05 经明确授权先发布到脚本主线，根/CN 公开 Git 字节分别为
`d76a3a267117674baf6911201723b2691f11d2964ecac08bfdf380c45485cdc0` 与
`d92c6643df6acfe15e1f4556855f42eb2ada1e831ddd9f055e85a5619102cf4f`，独立实下载与本地精确 blob 一致。
固定 Linux Runner 上 root/CN 分别完成 22 项依赖测试、35 项更新器测试与安装 smoke，零跳过；
根/CN 归一化与 shell 语法通过。此前验证准备失败保留在仓库外原件，不追认为首轮通过。
KPanel 同源生成器 `--check` 已通过；最终 KPanel L3、CI 与公开产物证据仍由本版发布验收记录分别登记。
成对回滚：KPanel `v1.25.0-rc.3`，内置脚本 `c981fb6c8b481981ac7a006e102e111e435f6d30`；
独立脚本 main 可回退本轮基线 `39a19cd7c1a2ef1193d07a1c40d7d897cc8f5547`（共享 main 使用 revert）。

本轮 `light-node-procd-20261002` 为 `scriptLinkageState=coupled`，配套脚本
`c981fb6c8b481981ac7a006e102e111e435f6d30` 已先发布到脚本 `main`，根/CN 公开字节与候选一致。
内置脚本和轻量 Node 更新模板固定同一来源。原生 procd 的服务监管、cron、持久状态、overlay 磁盘和
Dropbear/logd 适配进入 1.24.0-rc.7；Node 无人值守下载仍只跟稳定 Release，新能力需对应 Node 版本。
隔离 OpenWrt 24.10.3 x86_64 夹具已验证，完整路由器启动、联网接入及 arm64 真机仍未验证。
成对回滚：KPanel v1.24.0-rc.6，脚本 cc5d2fe54377bc8b7fe1b0806f3e2efe37031219。

当前轻量节点候选包含 Alpine/OpenRC 变更集 `kpanel-openrc-alpine-v1` 与批量接入变更集
`light-batch-enrollment-20260914`，两者均为 `scriptLinkageState=coupled`。配套脚本
`4d61f7ef123fe5ecd7419cdaa1c93483bbfda403` 已先发布到权威 `main`，根/CN 同步、公开短入口和自动化回归已通过，
KPanel 也已用该精确 revision 重新生成 `cmd/kejilion-node/update_runtime/source.json`。发布 KPanel 前还须
复核最终摘要和 L3 成对证据。

此前应用任务退出码变更集 `kpanel-v1100-native-app-status`：`scriptLinkageState=coupled`。
配对脚本 `9f612efc4f861459c0a525491c7cdf5eda756cf7` 已发布到脚本主线，SHA-256
`9f3eaabaae32fd51511d2c3749cfb874bd600fb4c3b0b139b2f640b9eb877663`。根/CN 同步、完整应用分发器
失败码与成功码、普通 SSH 菜单兼容回归通过，旧脚本被新增负例拒绝。镜像与节点固定该来源，节点更新
模板字节不变；精确候选的真实 Agent/systemd/Docker 更新失败与恢复验收仍按发布门禁执行。
成对回滚点为 KPanel v1.9.0 与脚本 `aac8bc8710bb559ec7ae1d6988770f64564954ca`。

以下为此前已发布的兼容能力与历史来源；上述当前脚本完整保留它们。

重定向传参及证书兼容变更集 `redirect-script-inputs` / `certificate-replacement-compat-20260909`：`scriptLinkageState=coupled`。
组合脚本 `aac8bc8710bb559ec7ae1d6988770f64564954ca` 已发布到 `kejilion/sh` 主线，原始 Git 字节 SHA-256
`583aff02c2f75510edc5135addad31163a7dfeeb9ac99fcf190b064fcbadedee`；该来源已随 v1.9.0 发布。根/中文同步、重定向传参、原生重试/导入、
证书失败恢复及官方历史续签器迁移 smoke 已通过；完整候选 CI、公开 OCI 与本轮实机验收仍按发布门禁执行。
脚本回滚点为 `298f6f23751e36726660d73b5c0c83aef1b404f4`。

网站证书生命周期固定来源：`kejilion/sh@aac8bc8710bb559ec7ae1d6988770f64564954ca`，
`k web certificate-replace` 与创建证书协议共用 `/home/web/certs`；不生成 Nginx 模板。
同源 `auto_cert_renewal.sh` SHA-256 为
`3a63b9e0c1557fae9e18983a8eee284476a946a811c11b3076535aab1432e0d0`。
当前固定脚本仅将精确官方旧续签器 `ffc714440b503d5f8ee082006f31cc0b59b1c3fd8a1d015257a6cf5944153e83`
升级为该字节级一致的受保护版本，保留未知本地改动；来源标记只决定自动续签策略。
兼容修复 `certificate-replacement-compat-20260909`（`coupled`，配套脚本主线已发布）增加对官方
`b3d0d35` 和 `014f450` 续签器的识别，迁移结果仍须等于上述当前摘要；不改写未知自定义脚本。
Agent 将固定回执 `renewal_adapter_unavailable` 映射为 `site_certificate_renewal_unavailable`，
兼容迁移在内部自动完成，不新增用户步骤或迁移提示；前端仅在操作失败时提示稍后重试，不展示续签适配细节或要求用户检查脚本。
当前受管脚本保留上述公开组合提交的证书逻辑，完整验收见对应版本发布记录。
证书生命周期已随历史版本发布；当前修复继续采用 `coupled` 和同源脚本协议。
本地 PEM、事务、旧续签器迁移和失败恢复夹具已验证；真实 TLS、cron/systemd、双端互通和公开产物 L3 未验证。

- KPanel 与 `kejilion.sh` 按协议兼容，不要求版本号同步。
- KPanel 仅修改前端、Go 服务或不涉及脚本协议的功能时，继续固定上一份已验证脚本；
  不提交或发布新的 `kejilion.sh`。
- KPanel 新增或修改脚本协议时，先发布 `kejilion.sh`，再在 KPanel 固定脚本提交和
  SHA-256，并完成双端协议测试。
- `kejilion/apps/kpanel.conf` 不跟随普通 KPanel 或脚本版本发布；它从镜像 OCI 标签、
  `/release/VERSION` 和产物本身读取并交叉验证版本、源码提交、脚本提交及脚本摘要。
- 只有应用安装协议、镜像产物路径或 OCI 契约发生变化时，才修改应用市场配置。

### KPanel 应用市场自更新约束

- 用户入口固定为“应用市场 → KPanel → 更新”；底层增强不得另建第二套更新流程或改变原有确认、
  后台运行和任务日志体验。
- Panel 与 Agent 作为同一事务校验和切换。业务操作统一调用宿主机 `/usr/local/bin/k`，与 SSH 共用；
  不再优先选择或维护专用脚本副本。KPanel 安装和更新把镜像内固定提交及摘要的脚本同步到
  `/root/kejilion.sh` 和 `/usr/local/bin/k`，并将 `/usr/bin/k` 指向后者；与脚本自身安装路径一致，
  保留完整性校验和许可、区域、统计偏好。失败时随安装/更新事务恢复这些入口原来的内容、权限或缺失状态，
  更新中断后的恢复沿用同一份回退材料；卸载面板保留宿主脚本。原有可信文件与各业务协议检查继续适用。
  从旧生命周期首次升级时，新 Agent 等待原更新锁和事务结束后再同步共享入口；迁移前暂缓业务写入，
  健康检查和更新控制仍可用。旧自动更新单元需要的专用路径仅保留受保护的短转发文件，下一次正常更新
  移除该兼容文件；不维护另一份业务脚本。宿主机不需要 Go、Node.js 或其他编译环境。
- 更新前必须从正在运行的容器读取并校验当前镜像 ID 和宿主机端口；更新后继续保留原端口、
  `.env`、Panel 数据、应用、站点、域名和 `/home/web`。
- 新版本健康检查失败时，必须将 `latest` 本地标签恢复到更新前的精确镜像 ID，并同步恢复旧
  Agent、脚本、Compose、systemd unit 与 Agent 环境配置后重新验收。
- systemd 手动/自动更新和 OpenRC 手动更新共用更新事务：停止 Panel 与 Agent 后，完整归档
  `data/panel`、`data/agent`（含节点密钥、SQLite/WAL），验证 SHA-256 后才切换版本；备份失败必须停止更新。
  快照位于 `/home/docker/kpanel/update-state/backups/<事务 ID>/data.tar`，保留最近两份；这是本机更新回退
  快照，不属于设置页的 `.kpb` 备份，不能在该页导入。它不包含网站、应用和 Docker 业务数据。
- 更新失败或中断时先确认两个写者已停止，再恢复运行时及更新前数据；无法停止、快照损坏或回退文件
  缺失时保留事务供排查，不覆盖数据或宣称恢复成功。OpenRC 自动调度支持范围保持不变。
- Panel 或 Agent 切换造成的短暂 API 不可用属于可重试状态；前端不得因此清除后台任务 ID。
  只有任务明确结束或服务确认返回任务不存在时，才结束任务跟踪。
- 发布门禁必须包含自定义端口保持、元数据/版本/脚本摘要拒绝、更新失败镜像回滚、任务重连和
  原安装/卸载体验不变的自动测试；正式发布仍需在真实 Docker 主机执行升级与回滚闭环。

## 每项迁移完成的证据

1. 脚本菜单/函数、模板 URL 或共享生成器的准确版本与 SHA-256；
2. KPanel 调用链证明没有内置第二份业务模板；
3. 相同输入下去除时间戳、随机凭证等易变字段后的有效配置对比；
4. 脚本创建 → KPanel 管理，以及 KPanel 创建 → 脚本管理的实机记录；
5. 更新、删除、失败回滚和脚本来源升级后的兼容测试。

## 2026-10-28 本地候选说明

本轮旧防护迁移使用配套变更集 `waf-migration-compat-20261028`：`kejilion/sh` 主线提交 `b408d60d7ed1c9a935bb1ff0d6e41b73469898ff`，根/CN 脚本 SHA-256 均为 `2f814354d0d0de113e44c788a2b79484eca0762293a168da1baebec8fdac312d`；共享配置包主线提交为 `kejilion/nginx@42698292499f6e6ba4ebe4f833e164805e6b5641`；KPanel 分支为 `codex/waf-migration-compat-20261028`。共享 WAF 包与脚本提交均已发布到各自 `main`，远端 SHA 已核对；KPanel `Dockerfile` 固定公开脚本提交及摘要。环境管理页负责迁移、CF 凭据重录、防护配置与开关；网站流量与安全页只读展示统一链路、网站 Jail 计数及最近日志。KPanel 兼容代码已纳入 `v1.28.0-rc.14` 发布候选；未在 108/正式主机完成迁移闭环或运行验证。封禁清理与卸载在 CF 凭据残留、owner 状态缺失时会先调用共享保护逻辑并 fail-closed。

已发布共享 WAF 配置包 `kejilion/nginx@42698292499f6e6ba4ebe4f833e164805e6b5641` 扩大了可自动识别的旧配置范围：兼容已知共享 WAF 标记的历史写法、BOM、前置注释、空白和 CRLF；无标记配置仅在 Jail、filter、action 和 Nginx WAF 日志路径能共同确认属于受管 WAF 时接管，涵盖旧 `waf-local[reason=attack/rate]` 及历史 reason 别名、已知轮转日志与 `tail` 写法，并支持单 jail、`[DEFAULT]` 继承和 jail 名称大小写差异；将已知 `waf-attack`、`waf-rate`、`waf-api-invalid` 和 WAFCTL 状态迁移到统一后端。脚本升级时识别旧六文件缓存目录，并按新提交摘要导入完整七文件包。迁移保留阈值、日志路径和停用的旧 Nginx Jail；确认属于 WAF 的旧 `error.log` 配置可迁入专用审计日志，同时保留非目标 action 参数。无法确认的自定义 filter、logpath、action 或封禁后端仍保留原件并要求明确迁移，不会被静默覆盖。页面职责为：环境管理负责迁移、CF 凭据重录、防护修复、开关和卸载；网站流量与安全页只读显示统一链路、各站点 Jail 计数和最近日志。108/正式主机的迁移闭环仍待实际操作验证。
此前网站防护监控与开关对齐已随 KPanel v1.28.0-rc.13 发布预览；其配套脚本 `kejilion/sh@594138a9a55ab9d75282948a27fcbcf9835650ec`（SHA-256 `27ce9d8c34040ed30f0ffc360d388f7d9617b83a7dc9b63061812f662639aa01`）现已包含在公开主线 `b408d60d7ed1c9a935bb1ff0d6e41b73469898ff` 中。该轮共享 WAF 包为 `8773850871f991b027f62841fde2795121251620`；DDoS 开启补齐缺失规则且不重复追加，关闭清除重复规则。真实主机闭环仍需按 LDNMP 实机矩阵验收。

### 2026-10-31 WAF 固定来源修正

配套变更集 `waf-pin-correction-20261031`（`scriptLinkageState=coupled`）：受管脚本更新至已公开的 `kejilion/sh@6f6d8445b3e0884dc96035879b8d76ff97a175b3`，根/CN 脚本 SHA-256 均为 `fe9625222ac3ffa300de131d4f8a9da212a3ca125054ae4a0d658f69c70508b5`。相对此前 `b408d60d7ed1c9a935bb1ff0d6e41b73469898ff`，两份脚本仅将错误的 WAF 提交号 `4269829b5be389aa08c22a0c19915a5a451a7e2f` 改为 `42698292499f6e6ba4ebe4f833e164805e6b5641`，修复首次启用下载 `configure.py` 返回 HTTP 404；七文件摘要、机器协议、脚本选择优先级和 WAF 策略不变。旧版本与以上历史记录保留供回滚追溯。本次镜像固定此已公开修订；公共文件下载与摘要验证不代表真实宿主启用/迁移成功，公开版本及验证范围以对应发布验收记录为准。

### 2026-11-01 v1.29.0-rc.3 内置脚本兼容修复已公开

变更集 `linuxmirrors-preview-20261101`，`scriptLinkageState=coupled`。本预览版固定兼容脚本 `kejilion/sh@496d3633d850ddc68bcef654b8d9d11054a28a68`，根 SHA-256 `9cd4b90c9b1d509fba453ab7a68ef6b33cb82c24ae599031bc65430205c5b96d`、CN `9b95e51696ccd08c67aeb994b4c8746ed87499d0af1144b987fb05717cec9a09`；该兼容提交在 rc.1 的 `5b8327f` 基线上重放已公开修复 `38b9fcd` 及其 Armbian 前置 `ed58dea`。保留 FastAdmin 实现、固定模板及七文件 WAF 清单，未采用脚本主线其余更新。

兼容入口先校验系统调优固定上游下载的原始摘要，再在临时副本替换 LinuxMirrors 非通用 ASCII 字符类；保留参数、stdin 与退出状态。Armbian 跳过软件源替换，不跳过其余更新动作。根/CN 同步、八语言语法和正则兼容、FastAdmin smoke 的精确本地证据由发布交付包保存；完整真机换源和 Docker 安装未验证；精确候选 CI/L3、公开产物与受限只读浏览器复核已通过，详见[本版验收](release-v1.29.0-rc.3-acceptance.md)。

兼容脚本已在脚本仓库本地合入 main，并仅推送 `refs/heads/main:refs/heads/main`；公开主线 `5e085c8c23efa01d47d58dce77535ca78017e6b6` 包含该精确兼容提交，主线文件树与此前 `777908e` 相同。匿名 GitHub contents/git-blobs API 已回读根/CN 脚本及 FastAdmin 模板，逐一匹配以上 SHA-256；实际 raw 下载与镜像内字节已由精确候选 CI/L3 和公开产物核对验证。配套脚本先行公开后，KPanel v1.29.0-rc.3 已完成发布与公开验收。rc.1 的脚本及公开产物保持不变。

后续纳入 `54a337da49978015b7015a4222b4669477004c9b` 的完整修复与回归（本地重放 `496d363`）：首次写入 Nginx 模板时通过 `command install` 调用系统命令，避免同名包管理函数遮蔽；重复安装保留现有 Nginx/Compose/WAF 配置，初始化失败在启动容器前返回。八语言首次安装/重复调用/摘要失败/停止边界及离线配置更新测试通过；未声明真实宿主安装已通过。已随 KPanel v1.29.0-rc.3 公开，固定产物和验证边界见本版验收记录。

反代安装修复本地候选：`scriptLinkageState=coupled`，变更集 `proxy-install-feedback-20261101`。配套脚本 `kejilion/sh@d2156444add457973d4a84634653aa10cece712f` 已在脚本主线公开，根 SHA-256 `f60a7023ca0d6dd9ee5f3557669675b84ca7e2c0f3de9fe4b8da22e740478235`、CN `d05a3dc5eb33916ce6cd1e377d08f363cbe144ce41298e719eb0d91fd69998a3`；发布准备已重新匿名下载固定 revision 并匹配两份摘要。该可用性核验不代表 KPanel 镜像或真实宿主安装已通过。候选仅传入保留直连参数 `KJ_WEB_PROXY_KEEP_DIRECT=1`，CLI 默认仅在成功后保持原有封锁行为；不新增容器运行探测或协议门槛。依赖准备、失败停止与页面已有进度反馈须绑定精确候选验收；未将本地测试写作公开镜像或真机安装成功。成对回滚基线：KPanel `5948c2f845de2196c93b2b5181347f457f545561`；脚本 `19fceee107041b61ed7453024be1309e95cda4d3`。

本轮 v1.29.0-rc.4 本地组合候选同时纳入共享脚本入口与更新同步：安装、更新写入 `/root/kejilion.sh` 和 `/usr/local/bin/k`，`/usr/bin/k` 指向共享入口；原内容、权限、链接或缺失状态随既有更新事务回退，卸载保留共享脚本。与 rc.3 内置 `496d363` 相比，配套公开脚本还包含 WAF 固定来源 `1ad9ad8e57c83317d4fe1f418054195f653e79cb`、LDNMP 卸载及基础工具调优更新；不再沿用“保留原 WAF 版本”的 rc.3 范围声明。FastAdmin 固定模板及 LinuxMirrors、`command install` 修复保留。完整 L2、精确候选 CI、可信自动化集成、GitHub-hosted L3、隔离升级/反代与公开产物验收尚待完成；本记录不表示已发布或生产已更新。成对回滚使用已发布 KPanel rc.3 `fd7033717f6f47d66277da760e7d255bd85d3c25` 及原内置脚本 `496d3633d850ddc68bcef654b8d9d11054a28a68`；恢复宿主机自定义脚本须使用更新前保存的原件。


### 2026-11-02 v1.29.0-rc.5 共享脚本同步预览已公开

上文rc.4组合候选在公开前因真实Linux偏好继承缺陷取消，run41316174091保留取消状态、e91标签保留且没有RC4公开Release。本节以实际RC5结果接续：产品 `d52cd0b073b53000a1a682d1addf69ba937c58be`，`sha256:14e6020e825169d1ce479ce6b155b8252dc5621f29e689643559ecad9e8facd9`，[Release](https://github.com/kejilion/KPanel/releases/tag/v1.29.0-rc.5)，发布run41322833168/attempt1。镜像双架构的script revision/SHA-256与公开d2156444及上述根/CN摘要一致；WAF七文件固定1ad9ad8e57c83317d4fe1f418054195f653e79cb。候选CI、可信自动化/主线准入、完整GitHub-hosted L3、公开产物/浏览器已通过；来源资格本身没有替代扫描或公开验收。

RC5按当前SSH脚本重新覆盖旧私有模板的地区/统计偏好（双向切换与global缺失回退已实际验证）。首次旧生命周期升级由新Agent在原锁和事务提交后同步共享入口，短转发文件兼容旧自动更新单元；提交后残留快照必须清理后才恢复写入，下一次失败更新恢复本次更新前版本。精确RC3生命周期、真实flock/故障文件写入/重启清理/下一次更新已进入canonical回归。没有发布apps模板来规避已安装旧函数。真实宿主反代/ACME、全LDNMP/换源及服务崩溃仍待专项准入，不把rootfs或公开浏览器夹具称为这些实测。

FastAdmin固定模板及LinuxMirrors、command install修复保留；前序Linux证据按精确函数字节复用。稳定默认仍v1.28.0，生产未部署，原rc.3与自定义脚本更新前备份保留回滚；详细状态见[本版验收](release-v1.29.0-rc.5-acceptance.md)。
