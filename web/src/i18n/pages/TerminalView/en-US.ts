import type { PhraseCatalog } from '@/i18n/phrase'

export default [
  ['终端布局', 'Terminal layout'],
  ['选择主机或新建终端', 'Choose a host or create a terminal'],
  ['已有终端可从顶部标签切换到此窗格', 'Select an open terminal tab to place it here'],
  ["等待登录","Awaiting sign-in"],
  ['正在关闭终端', 'Closing terminal'],
  ['关闭终端', 'Close terminal'],
  ['收起的主机列表', 'Collapsed host list'],
  ['多主机终端', 'Multi-host terminal'],
  ['通过集群加密通道连接本机、已授权 KPanel 节点和轻量节点，无需开放额外 SSH 或公网端口。', 'Connect to this server, authorized KPanel nodes, and lightweight nodes through the encrypted cluster channel without opening additional SSH or public ports.'],
  ['连接列表加载失败，请检查 Agent 与集群状态。', 'Failed to load connections. Check the Agent and cluster status.'],
  ['所有主机合计的终端数已达上限，请先关闭不用的终端。', 'You have reached the limit of open terminals across all hosts. Close one you no longer need first.'],
  ['终端连接失败，请确认目标节点在线且中心与节点均已更新。', 'Terminal connection failed. Confirm the target node is online and both the center and node are up to date.'],
  ['打开主机选择', 'Open host selector'],
  ['关闭主机选择', 'Close host selector'],
  ['暂无可显示主机', 'No hosts to display'],
  ['已打开终端', 'Open terminals'],
  ['选择主机，打开终端', 'Select a host and open a terminal'],
  ['从连接列表选择一台可用主机，开始加密终端会话。', 'Choose an available host from the connection list to start an encrypted terminal session.'],
  ['关闭窗口将终止 {0} 个终端会话，是否继续？', 'Closing this window will terminate {0} terminal session(s). Continue?'],
] satisfies PhraseCatalog
