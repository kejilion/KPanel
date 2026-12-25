export type HealthLevel = 'healthy' | 'warning' | 'critical' | 'unknown'
export type ConsistencyState =
  | 'synced'
  | 'drifted'
  | 'ambiguous'
  | 'conflicted'
  | 'unsupported'
  | 'read_only'
  | 'pending'
  | 'unknown'
export type ResourceAccess = 'managed' | 'read-only' | 'unmanaged'

export interface ApiList<T> {
  items: T[]
  total: number
  nextCursor?: string
}

export interface TutorialVideoMetadata {
  title: string
  thumbnailUrl: string
}

export interface TutorialVideoFeed {
  videos: (TutorialVideoMetadata & { url: string })[]
  stale: boolean
}

export interface AgentStatus {
  connected: boolean
  readOnly: boolean
  compatible: boolean
  version?: string
  protocolVersion?: string
  lastSeenAt?: string
  reason?: string
}

export interface User {
  id: string
  username: string
  displayName?: string
  role?: string
  totpEnabled?: boolean
  avatar?: string
}

export interface AuthStatus {
  setupRequired: boolean
  authenticated: boolean
  user?: User
  csrfToken?: string
  expiresAt?: string
  agent?: AgentStatus
  appearance?: AppearanceSettings
  loginAppearance?: LoginAppearance
}

/** Public login branding, without private wallpaper IDs or management metadata. */
export interface LoginAppearance {
  branding?: SiteBranding
  theme: 'system' | 'light' | 'dark'
  colors: AppearanceSettings['colors']
  wallpaper: { url: string; focusX: number; focusY: number; bright: boolean }
}

export interface SetupRequest {
  token: string
  username: string
  password: string
}

export interface LoginRequest {
  username: string
  password: string
  totpCode?: string
}

export interface AuthSession {
  appearance?: AppearanceSettings
  user: User
  csrfToken?: string
  expiresAt?: string
}

export interface PasskeySummary {
  id: string
  name: string
  createdAt: string
  lastUsedAt?: string
}

export interface PasskeyList {
  available: boolean
  rpId: string
  origin?: string
  detectedOrigin?: string
  configurable: boolean
  originManaged: boolean
  credentials: PasskeySummary[]
}

export interface TOTPStatus {
  enabled: boolean
  enabledAt?: string
  recoveryCodesRemaining: number
}

export interface TOTPEnrollment {
  id: string
  secret: string
  otpauthUri: string
  expiresAt: string
}

export interface TOTPRecoveryCodes {
  recoveryCodes: string[]
}

export interface MetricValue {
  value: number
  total?: number
  unit?: string
  percent?: number
  change?: number
}

export interface ServiceStatus {
  id: string
  name: string
  state: 'running' | 'stopped' | 'degraded' | 'unknown'
  version?: string
  detail?: string
}

export interface NetworkSummary {
  receiveBytesPerSecond: number
  transmitBytesPerSecond: number
  rateAvailable: boolean
  totalReceivedBytes?: number
  totalTransmittedBytes?: number
  tcpConnections: number
  udpConnections: number
}

export interface PublicNetworkSummary {
  ipv4?: string
  ipv6?: string
  isp?: string
  country?: string
  countryCode?: string
  region?: string
  city?: string
  timezone?: string
  source?: string
  updatedAt?: string
}

export type ClusterHostState =
  | 'unknown'
  | 'pairing'
  | 'revoking'
  | 'online'
  | 'degraded'
  | 'stale'
  | 'offline'
  | 'auth_failed'
  | 'tls_error'
  | 'incompatible'

export type ClusterTransportSecurity = 'tls' | 'e2e_http'
export type ClusterHostKind = 'panel' | 'light_node'

export interface ClusterTelemetry {
 unavailableMetrics?: string[]
  agentVersion: string
  agentProtocolVersion: string
  hostname: string
  os: string
  osId?: string
  osLike?: string[]
  kernel?: string
  architecture?: string
  uptimeSeconds: number
  load: { one: number; five: number; fifteen: number }
  cpu: {
    model?: string
    cores: number
    frequencyMHz?: number
    usagePercent: number
  }
  memory: {
    totalBytes: number
    availableBytes: number
    usedBytes: number
    usagePercent: number
  }
  disk: {
    totalBytes: number
    usedBytes: number
    usagePercent: number
  }
  network: {
    receivedBytes: number
    sentBytes: number
    tcpConnections: number
    udpConnections: number
  }
  publicNetwork: PublicNetworkSummary
  sshLogin?: {
    id: string
    occurredAt: string
    username: string
    remoteAddress: string
    method: string
  }
  collectedAt: string
}

export interface ClusterHostSnapshot {
  telemetry: ClusterTelemetry
  receivedAt: string
  latencyMilliseconds: number
  receiveBytesPerSecond: number
  transmitBytesPerSecond: number
}

export interface ClusterRemoteAccess {
  terminalEnabled: boolean
  filesEnabled: boolean
  available: boolean
  resourceVersion: string
  pendingTerminalCleanup?: number
  hostId?: string
  globalTerminalEnabled?: boolean
  globalFilesEnabled?: boolean
  effectiveTerminalEnabled?: boolean
  effectiveFilesEnabled?: boolean
}

export interface DiskVolume {
  device: string
  mountPoint: string
  fileSystem: string
  totalBytes: number
  usedBytes: number
  usagePercent: number
}

export interface ClusterHost {
	platform?: 'linux' | 'windows' | 'unknown'
	terminalShell?: 'posix' | 'powershell'
	trafficPeriod?: ClusterTrafficPeriod
	lightHealth?: LightNodeHealth
	disks?: DiskVolume[]
  id: string
  isLocal: boolean
  name: string
  kind?: ClusterHostKind
  origin: string
  transportSecurity: ClusterTransportSecurity
  peerFingerprint?: string
  remoteNodeId: string
  federationProtocol: string
  scope: string
  terminalAvailable: boolean
  remoteTerminalDisabled?: boolean
  remoteFilesDisabled?: boolean
  fileManagementAvailable?: boolean
  fileTransferAvailable?: boolean
  mutualFileTransferAvailable: boolean
  panelVersion?: string
  securityEntrancePath?: string
  state: ClusterHostState
  lastSnapshot?: ClusterHostSnapshot
  lastAttemptAt?: string
  lastSuccessAt?: string
  consecutiveFailures: number
  lastErrorCode?: string
  lastError?: string
  polling: boolean
  nextPollAt?: string
  resourceVersion: string
  createdAt: string
  updatedAt: string
}

export interface LightNodeServiceHealth {
  loadState: string
  activeState: string
  subState: string
  unitFileState: string
}

export interface LightNodeHealth {
  observedAt: string
  runtimeVersion: string
  update: { state: string; checkedAt?: number; finishedAt?: number; errorCode?: string }
  services: Record<'timer' | 'telemetry' | 'terminal' | 'file' | 'sshLogin', LightNodeServiceHealth>
}

export interface ClusterHostList {
  hostDetails?: Record<string, ClusterHostDetails & { resourceVersion: string }>
  items: ClusterHost[]
  total: number
  remoteTotal: number
  maxHosts: number
  pollIntervalSeconds: number
  nodeId: string
  hostOrder?: ClusterHostOrderPreference
}

export type ClusterTrafficCalculation = 'total' | 'received' | 'sent' | 'max'

export interface ClusterHostDetails {
  expiresOn?: string
  expiryReminderEnabled?: boolean
  price?: string
  trafficResetDay?: number
  trafficMonthlyQuotaGiB?: number
  trafficCalculation?: ClusterTrafficCalculation | ''
  trafficTotalReceivedThresholdGiB?: number
  trafficTotalSentThresholdGiB?: number
}

export interface ClusterTrafficPeriod {
  id?: string
  receivedBytes: number
  sentBytes: number
  available: boolean
  startedAt: string
  endsAt: string
  partial: boolean
  estimated: boolean
}

export interface ClusterHostOrderPreference {
  ids: string[]
  configured: boolean
  resourceVersion: string
}

export interface ClusterShareSettings {
	enabled: boolean
	title: string
	description: string
	sharePath?: string
	resourceVersion: string
	updatedAt?: string
}

export interface ClusterNotificationRules {
  resourceAlerts?: ClusterNotificationResourceRules
  cpuEnabled: boolean
  cpuThresholdPercent: number
  memoryEnabled: boolean
  memoryThresholdPercent: number
  diskEnabled: boolean
  diskThresholdPercent: number
  trafficEnabled: boolean
  trafficThresholdMiBPerSecond: number
  trafficTotalReceivedEnabled: boolean
  trafficTotalReceivedThresholdGiB: number
  trafficTotalSentEnabled: boolean
  trafficTotalSentThresholdGiB: number
  sshLoginEnabled: boolean
  hostOfflineEnabled: boolean
  serviceChecksEnabled?: boolean
  hostExpiryEnabled?: boolean
  panelLoginEnabled?: boolean
  backupEnabled?: boolean
}

export type ClusterNotificationStatus = 'not_configured' | 'waiting_for_chat' | 'ready' | 'error'
export type ClusterNotificationProvider = 'telegram' | 'feishu' | 'dingtalk' | 'wecom' | 'smtp' | 'bark' | 'ntfy' | 'gotify' | 'discord' | 'slack'

export interface ClusterNotificationTelegram {
  configured: boolean
  ready: boolean
  status: ClusterNotificationStatus
  botUsername?: string
  lastCheckedAt?: string
  lastSuccessAt?: string
  lastErrorCode?: string
}

export interface ClusterNotificationChannel extends ClusterNotificationTelegram {
	 enabled?: boolean
  provider: ClusterNotificationProvider
}

export interface ClusterNotificationSnapshot {
	telegramBinding?: { command: string; expiresAt: string }
	 multiChannel?: boolean
	 channels?: ClusterNotificationChannel[]
  localRecording?: boolean
  resources?: ClusterNotificationResources
  enabled: boolean
  locale: 'zh-CN' | 'zh-TW' | 'en-US'
  timezone: string
  rules: ClusterNotificationRules
  provider?: ClusterNotificationProvider
  channel?: ClusterNotificationChannel
  telegram: ClusterNotificationTelegram
  resourceVersion: string
  updatedAt: string
}

export interface ClusterNotificationContainerRule {
  id: string
  enabled: boolean
  pausedUntil?: string
}

export interface ClusterNotificationResourceRules {
  certificatesEnabled: boolean
  pausedUntil?: string
  containers: ClusterNotificationContainerRule[]
}

export interface ClusterNotificationResources {
  certificateStatus: 'ready' | 'unknown' | 'limited'
  containerStatus: 'ready' | 'unknown' | 'limited'
  observedAt: string
  stateCapacityReached: boolean
  certificates: { id: string; name: string; fingerprint?: string; expiresAt?: string; maintenance: 'custom' | 'automatic' | 'unknown'; known: boolean }[]
  containers: { id: string; name: string; state: string; health?: string; restartCount?: number; resourceVersion: string; known: boolean }[]
}

export type PublicClusterShareHostState = 'online' | 'degraded' | 'offline' | 'pending'

export interface PublicClusterShareHost extends Pick<ClusterHostDetails, 'expiresOn' | 'price' | 'trafficResetDay' | 'trafficMonthlyQuotaGiB' | 'trafficCalculation'> {
	trafficPeriod?: ClusterTrafficPeriod
	id: string
	name: string
	state: PublicClusterShareHostState
	os?: string
	architecture?: string
	uptimeSeconds?: number
	load: { one: number; five: number; fifteen: number } | null
	cpu: { cores: number; usagePercent: number }
	memory: { totalBytes: number; usedBytes: number; usagePercent: number }
	disk: { totalBytes: number; usedBytes: number; usagePercent: number }
	network: { receivedBytes: number; sentBytes: number; receiveBytesPerSecond: number; transmitBytesPerSecond: number }
	location: {
		isp?: string
		country?: string
		countryCode?: string
		region?: string
		city?: string
	}
	collectedAt?: string
}

export interface PublicClusterShareSnapshot {
 theme?: import('@/lib/shareThemes').ShareTheme
	title: string
	description?: string
	generatedAt: string
	total: number
	online: number
	attention: number
	items: PublicClusterShareHost[]
}

export interface ClusterPairingCode {
  code: string
  scope:
    | 'cluster.summary.read'
    | 'cluster.summary.read cluster.terminal.open'
    | 'cluster.summary.read cluster.terminal.open cluster.files.read'
  expiresAt: string
}

export interface TerminalSession {
  detachable?: boolean
  workspaceVisible?: boolean
  retained?: boolean
  purpose?: 'site-management'
  shortcutId?: string
  title?: string
  closeRequested?: boolean
  launchUncertain?: boolean
  sessionId: string
  hostId: string
  offset: number
  createdAt: string
}

export interface TerminalOutput {
  data: string
  offset: number
  nextOffset: number
  truncated: boolean
  exitedAt?: string
  exitError?: string
  closed: boolean
}

export interface TerminalQuickCommand {
  id: string
  name: string
  command: string
}

export interface TerminalQuickCommands {
  schemaVersion: 1
  resourceVersion: string
  /** False means corrupt or unsupported persisted data was isolated read-only. */
  available: boolean
  warning?: string
  items: TerminalQuickCommand[]
}

export interface TerminalQuickCommandsUpdate {
  expectedResourceVersion: string
  items: TerminalQuickCommand[]
}

export interface TerminalHistoryEntry {
  command: string
  /** Host the command last ran on; empty for a multi-host batch command. */
  hostId: string
  /** Unix milliseconds of the last run. */
  at: number
}

export interface TerminalHistory {
  schemaVersion: 1
  /** False means the stored history is unreadable until it is cleared. */
  available: boolean
  warning?: string
  items: TerminalHistoryEntry[]
}

export interface TerminalHistoryAppend {
  items: Array<Pick<TerminalHistoryEntry, 'command' | 'hostId'>>
}

export interface ClusterLightEnrollment {
 windowsCommand?: string
  id: string
  command: string
  expiresAt: string
}

export interface ClusterLightBatchEnrollment {
 windowsCommand?: string
  id: string
  command?: string
  namePrefix?: string
  maxUses: number
  usedCount: number
  remainingCount: number
  createdAt: string
  expiresAt: string
}

export interface ClusterLightBatchEnrollmentList {
  items: ClusterLightBatchEnrollment[]
  total: number
}

export interface ClusterController {
  id: string
  name?: string
  fingerprint: string
  scope: string
  createdAt: string
  lastSeenAt?: string
  /** Legacy v1 controller whose file management this host grants separately. */
  fileRelayConfigurable?: boolean
}

export interface CapabilityState {
  enabled: boolean
  reason?: string
  methods?: string[]
}

export interface SystemManagement {
  ssh: {
    ports: number[]
    source: 'configured' | 'default' | 'unknown'
    defense: {
      available: boolean
      installed: boolean
      running: boolean
      enabled: boolean
      autostart: boolean
      jail?: string
      banned: number
      message?: string
    }
  }
  dns: {
    servers: string[]
    manager: string
  }
  timezone?: string
  swap: {
    totalBytes: number
    usedBytes: number
    activeDevices: number
    path: string
    fileExists: boolean
    fileActive: boolean
    fileSizeBytes: number
    fileUsedBytes: number
    legacyExists: boolean
    legacyActive: boolean
    legacySizeBytes: number
    otherActiveDevices: number
    otherSwapTotalBytes: number
    otherSwapUsedBytes: number
  }
  packageManager?: string
  packageSources: string[]
  maintenance: {
    id?: string
    state: 'idle' | 'running' | 'succeeded' | 'failed'
    action?: 'update' | 'cleanup' | 'ssh-defense' | 'bbrv3' | 'system-tuning' | 'packages' | 'log-cleanup' | 'virus-scan'
    policy?: string
    stage?: string
    progress: number
    message?: string
    startedAt?: string
    finishedAt?: string
    rebootRequired: boolean
  }
  ipPreference: 'ipv4' | 'system_default' | 'unknown'
  kernelOptimization: {
    enabled: boolean
    profile?: string
    source?: string
  }
  bbr: {
    supported: boolean
    enabled: boolean
    congestionControl?: string
    defaultQDisc?: string
    available: string[]
  }
  bbrv3: {
    available: boolean
    supported: boolean
    installed: boolean
    active: boolean
    architecture?: string
    os?: string
    codename?: string
    runningKernel?: string
    installedKernel?: string
    congestionControl?: string
    defaultQDisc?: string
    rebootRequired: boolean
    reason?: string
  }
  capabilities: Record<string, CapabilityState>
}

export type OverviewReadGroup = 'runtime' | 'config' | 'ssh-defense' | 'bbrv3' | 'capabilities'
export interface OverviewReadState {
  state: 'loading' | 'ready' | 'error'
  observedAt?: string
  refreshing?: boolean
}

export interface SystemOverview {
  reads?: Partial<Record<OverviewReadGroup, OverviewReadState>>
  hostname: string
  os: string
  osId?: string
  osLike: string[]
  kernel?: string
  architecture?: string
  uptimeSeconds: number
  observedAt: string
  cpu: MetricValue & {
    model?: string
    cores: number
    frequencyMHz?: number
  }
  memory: MetricValue
  disk: MetricValue
  disks?: DiskVolume[]
  load: MetricValue & {
    one: number
    five: number
    fifteen: number
  }
  network: NetworkSummary
  publicNetwork: PublicNetworkSummary
  management: SystemManagement
  services: ServiceStatus[]
  agent: AgentStatus
  sites?: {
    total: number
    healthy: number
    drifted: number
  }
  containers?: {
    total: number
    running: number
    stopped: number
  }
  apps?: {
    total: number
    installed: number
    running: number
    updateAvailable: number
  }
}

export type SystemLogSource = 'system' | 'service' | 'security' | 'login'
export type SystemLogPriority = 'all' | 'warning' | 'error'
export type SystemLogLimit = 50 | 100 | 200

export interface SystemLogAvailability {
  available: boolean
  reason?: string
  supportsPriority?: boolean
}

export interface SystemLogsSummary {
  observedAt: string
  varLog: SystemLogAvailability & { bytes?: number }
  journal: SystemLogAvailability & { bytes?: number }
  sources: {
    system?: SystemLogAvailability
    journal: SystemLogAvailability
    login: SystemLogAvailability
    security: SystemLogAvailability
  }
  authSource?: string
  maintenance: SystemManagement['maintenance']
}

export interface SystemLogEntry {
  timestamp?: string
  cursor?: string
  priority?: string
  unit?: string
  identifier?: string
  pid?: number
  message: string
}

export type SystemLogQuery =
  | { source: 'system'; limit: SystemLogLimit; priority: SystemLogPriority; unit?: never }
  | { source: 'service'; limit: SystemLogLimit; priority: SystemLogPriority; unit?: never }
  | { source: 'security' | 'login'; limit: SystemLogLimit; priority?: never; unit?: never }

export interface SystemLogEntries {
  source: SystemLogSource
  unit?: string
  authSource?: string
  entries: SystemLogEntry[]
  truncated: boolean
  observedAt: string
}

export type VirusScanMode = 'full' | 'important' | 'custom'

export interface VirusScanSnapshot {
  reportAvailable: boolean
  reportPath: string
  source?: 'kpanel' | 'script'
  status: 'never' | 'running' | 'clean' | 'infected' | 'completed-with-errors' | 'unknown'
  mode?: VirusScanMode
  paths: string[]
  scannedFiles: number
  infectedFiles: number
  errors: number
  findings: string[]
  truncated: boolean
  completedAt?: string
  observedAt: string
  maintenance: SystemManagement['maintenance']
}

export interface VirusScanActionInput {
  mode: VirusScanMode
  paths?: string[]
}

export interface VirusScanActionResult {
  status: string
  taskId: string
  mode: VirusScanMode
  paths?: string[]
  message: string
  appliedAt: string
}

export type ProcessSort = 'cpu' | 'memory' | 'pid' | 'name' | 'user' | 'state' | 'threads'
export type ProcessOrder = 'asc' | 'desc'

export interface ProcessQuery {
  search?: string
  sort?: ProcessSort
  order?: ProcessOrder
  limit?: number
}

export interface ProcessMetric {
  pid: number
  parentPid: number
  name: string
  state: string
  userId: number
  user?: string
  cpuPercent: number
  memoryBytes: number
  threads: number
  nice: number
  startTimeTicks: number
}

export interface ProcessSummary {
  cpuPercent: number
  memoryUsedBytes: number
  memoryTotalBytes: number
  total: number
  running: number
  sleeping: number
  stopped: number
  zombie: number
}

export interface ProcessSnapshot {
  items: ProcessMetric[]
  total: number
  summary: ProcessSummary
  scanned: number
  truncated: boolean
  sampleDuration: number
  collectedAt: string
}

export interface SystemActionInput {
  action:
    | 'hostname'
    | 'ssh-port'
    | 'ssh-defense'
    | 'dns'
    | 'timezone'
    | 'process-signal'
    | 'swap'
    | 'mirror'
    | 'ip-preference'
    | 'kernel-tuning'
    | 'bbr'
    | 'bbrv3'
    | 'update'
    | 'cleanup'
    | 'log-cleanup'
    | 'reboot'
  hostname?: string
  port?: number
  servers?: string[]
  timezone?: string
  swapSizeMiB?: number
  mirrorPreset?: 'cn-default' | 'cn-edu' | 'abroad' | 'smart'
  preference?: 'ipv4' | 'system_default'
  profile?: 'high' | 'balanced' | 'web' | 'stream' | 'game' | 'off'
  maintenancePolicy?:
    | 'full'
    | 'cache'
    | 'standard'
    | 'install'
    | 'update'
    | 'uninstall'
    | 'retain-7d'
    | 'retain-3d'
    | 'max-500m'
  enabled?: boolean
  pid?: number
  startTimeTicks?: number
  signal?: 'term' | 'kill'
}

export interface SystemActionResult {
  action: string
  status: string
  changed: boolean
  message: string
  taskId?: string
  maintenancePolicy?: SystemActionInput['maintenancePolicy']
  backupPath?: string
  appliedAt: string
}

export interface SystemResourceSnapshot<Entry> {
  resourceVersion: string
  entries: Entry[]
  total: number
  truncated: boolean
}

export interface HostsEntry {
  line: number
  address: string
  hostnames: string[]
  comment?: string
  raw: string
}

export type HostsSnapshot = SystemResourceSnapshot<HostsEntry>

export interface CronEntry {
  line: number
  kind: string
  expression: string
  command: string
  raw: string
}

export type CronSnapshot = SystemResourceSnapshot<CronEntry>

export interface NetworkInterfaceEntry {
  name: string
  state: string
  macAddress?: string
  addresses: string[]
  loopback: boolean
  resourceVersion: string
}

export type NetworkInterfacesSnapshot = SystemResourceSnapshot<NetworkInterfaceEntry>

export type TrafficInterfaceReason =
  | 'default-route'
  | 'not-default-route'
  | 'automatic'
  | 'virtual'
  | 'loopback'
  | 'selected'
  | 'not-selected'
  | 'excluded'
  | 'missing'

export interface TrafficInterfaceSelection {
  include: string[]
  exclude: string[]
}

export interface TrafficInterfaceStatus {
  name: string
  receivedBytes: number
  sentBytes: number
  counted: boolean
  reason: TrafficInterfaceReason
  /** Container, bridge or tunnel name; absent from Agents before the field existed. */
  virtual?: boolean
}

/** Interfaces counted toward this host's traffic; see docs/cluster-monitoring.md. */
export interface TrafficInterfacesSnapshot {
  selection: TrafficInterfaceSelection
  interfaces: TrafficInterfaceStatus[]
  selectionError?: string
  resourceVersion: string
}

export interface TrafficInterfacesUpdate extends TrafficInterfaceSelection {
  expectedResourceVersion: string
}

export interface FirewallRule {
  line: number
  chain: string
  target: string
  protocol: string
  source: string
  destination: string
  options: string[]
  raw: string
}

export interface FirewallSnapshot {
  resourceVersion: string
  backend: string
  inputPolicy: string
  rules: FirewallRule[]
  countryRules?: FirewallCountryRule[]
  total: number
  truncated: boolean
  pingAllowed: boolean
  ddosEnabled: boolean
}

export interface FirewallCountryRule {
  code: string
  decision: 'allow' | 'block'
  zone: 'inbound'
  networkCount: number
}

export type SystemResourceActionInput =
  | {
      action: 'hosts-add'
      address: string
      hostnames: string[]
      comment?: string
      expectedResourceVersion: string
    }
  | { action: 'hosts-delete'; line: number; expectedResourceVersion: string }
  | {
      action: 'cron-add'
      expression: string
      command: string
      expectedResourceVersion: string
    }
  | {
      action: 'cron-update'
      line: number
      expression: string
      command: string
      expectedResourceVersion: string
    }
  | { action: 'cron-delete'; line: number; expectedResourceVersion: string }
  | {
      action: 'network-interface-state'
      interfaceName: string
      enabled: boolean
      expectedResourceVersion: string
    }
  | {
      action: 'firewall-open-port' | 'firewall-close-port'
      port: number
      expectedResourceVersion: string
    }
  | {
      action: 'firewall-allow-ip' | 'firewall-block-ip' | 'firewall-remove-ip'
      address: string
      expectedResourceVersion: string
    }
  | {
      action: 'firewall-allow-country' | 'firewall-block-country' | 'firewall-remove-country'
      countryCode: string
      expectedResourceVersion: string
    }
  | {
      action:
        | 'firewall-open-all'
        | 'firewall-close-all'
        | 'firewall-enable-ping'
        | 'firewall-disable-ping'
        | 'firewall-enable-ddos'
        | 'firewall-disable-ddos'
      expectedResourceVersion: string
    }

export interface SystemResourceActionResult {
  action: SystemResourceActionInput['action']
  status: string
  changed: boolean
  message: string
  backupPath?: string
  resourceVersion: string
  appliedAt: string
}

export interface PortUsageContainer {
  id: string
  name: string
  image?: string
  containerPort?: number
  composeProject?: string
  composeService?: string
}

export interface PortUsageEntry {
  protocol: string
  state: string
  localAddress: string
  localPort: string
  peerAddress: string
  peerPort: string
  process?: string
  pid?: number
  raw: string
  container?: PortUsageContainer
}

export interface PortUsageSnapshot {
  resourceVersion: string
  entries: PortUsageEntry[]
  total: number
  truncated: boolean
  observedAt: string
}

export interface TrafficShutdownSnapshot {
  resourceVersion: string
  enabled: boolean
  health: 'disabled' | 'ready' | 'inconsistent'
  rxBytes: number
  txBytes: number
  rxThresholdGiB: number
  txThresholdGiB: number
  resetDay: number
  observedAt: string
}

export type TrafficShutdownActionInput =
  | {
      action: 'enable'
      expectedResourceVersion: string
      rxThresholdGiB: number
      txThresholdGiB: number
      resetDay: number
    }
  | { action: 'disable'; expectedResourceVersion: string }

export interface TrafficShutdownActionResult {
  action: TrafficShutdownActionInput['action']
  status: string
  changed: boolean
  message: string
  backupPath?: string
  resourceVersion: string
  appliedAt: string
}

export type SystemTuningItemID =
	| 'system-update'
	| 'system-cleanup'
	| 'swap-1g'
	| 'ssh-port-5522'
	| 'ssh-defense'
	| 'firewall-open-all'
	| 'bbr'
	| 'timezone-shanghai'
	| 'dns-auto'
	| 'ipv4-preferred'
	| 'basic-tools'
	| 'kernel-auto'

export interface SystemTuningSnapshot {
	resourceVersion: string
	items: Array<{ id: SystemTuningItemID; state: 'ready' | 'pending' }>
	maintenance: SystemManagement['maintenance']
	observedAt: string
}

export interface SystemTuningActionInput {
	action: 'apply'
	items: SystemTuningItemID[]
	expectedResourceVersion: string
}

export interface SystemTuningActionResult {
	action: 'apply'
	items: SystemTuningItemID[]
	status: string
	changed: boolean
	message: string
	resourceVersion: string
	acceptedAt: string
}

export type SystemPackageID =
	| 'curl' | 'wget' | 'sudo' | 'socat' | 'htop' | 'iftop' | 'unzip' | 'tar'
	| 'tmux' | 'ffmpeg' | 'btop' | 'ranger' | 'ncdu' | 'fzf' | 'vim' | 'nano' | 'git'

export interface SystemPackageItem {
	id: SystemPackageID
	category: 'network' | 'system' | 'monitor' | 'archive' | 'terminal' | 'media' | 'editor' | 'developer'
	installed: boolean
	launchable: boolean
}

export interface SystemPackagesSnapshot {
	manager: string
	items: SystemPackageItem[]
	maintenance: SystemManagement['maintenance']
	resourceVersion: string
	observedAt: string
	runtimes?: SystemRuntime[]
}

export interface SystemRuntime {
	id: 'python' | 'node' | 'java' | 'go'
	installed: boolean
	version?: string
	path?: string
}

export interface SystemPackagesActionInput {
	action: 'install' | 'remove'
	items: SystemPackageID[]
	expectedResourceVersion: string
}

export interface SystemPackagesActionResult {
	taskId: string
	action: SystemPackagesActionInput['action']
	items: SystemPackageID[]
	status: string
	changed: boolean
	message: string
	resourceVersion: string
	acceptedAt: string
}

export type DiskManagementAction = 'mount' | 'unmount' | 'format' | 'check' | 'repair'
export type DiskFilesystem = 'ext4' | 'xfs' | 'ntfs' | 'vfat'

export interface DiskOperationAvailability {
	enabled: boolean
	reason?: string
}

export interface DiskMount {
	path: string
	persistent: boolean
	totalBytes?: number
	usedBytes?: number
	availableBytes?: number
	usagePercent?: number
}

export interface DiskDevice {
	id: string
	path: string
	name: string
	type: string
	parentId?: string
	sizeBytes: number
	readOnly: boolean
	removable: boolean
	virtual: boolean
	model?: string
	serial?: string
	transport?: string
	filesystem?: {
		type: string
		version?: string
		label?: string
		uuid?: string
		partUuid?: string
	}
	mounts: DiskMount[]
	protected: boolean
	protectionReasons: string[]
	operations: Record<DiskManagementAction, DiskOperationAvailability>
}

export interface DiskManagementJob {
	id: string
	action: DiskManagementAction
	deviceId: string
	devicePath: string
	status: 'queued' | 'running' | 'succeeded' | 'failed' | 'needs_attention'
	stage: string
	progress: number
	message: string
	recoveryPath?: string
	createdAt: string
	startedAt?: string
	finishedAt?: string
}

export interface DiskManagementSnapshot {
	resourceVersion: string
	platform: {
		kind: 'linux' | 'wsl1' | 'wsl2' | 'container' | 'unknown'
		label: string
		writable: boolean
		reason?: string
	}
	devices: DiskDevice[]
	job?: DiskManagementJob
	observedAt: string
}

export interface DiskManagementActionInput {
	action: DiskManagementAction
	deviceId: string
	expectedResourceVersion: string
	mountPoint?: string
	persist?: boolean
	removePersistence?: boolean
	filesystem?: DiskFilesystem
}

export interface SSHAuthorizedKey {
	id: string
	type: string
	fingerprint: string
	comment?: string
}

export interface SystemAccount {
	username: string
	uid: number
	gid: number
	home: string
	shell: string
	kind: 'root' | 'human' | 'system'
	passwordStatus: 'enabled' | 'locked' | 'unset' | 'unknown'
	role: 'root' | 'standard' | 'administrator' | 'passwordless-admin'
	groups: string[]
	sshKeys: SSHAuthorizedKey[]
}

export interface AccountManagementSnapshot {
	resourceVersion: string
	accounts: SystemAccount[]
	total: number
	truncated: boolean
	sshPolicy: {
		passwordAuthentication: boolean
		publicKeyAuthentication: boolean
		rootLogin: 'enabled' | 'key-only' | 'disabled' | 'custom'
	}
	observedAt: string
}

type AccountActionBase = { expectedResourceVersion: string }

export type AccountManagementActionInput =
	| (AccountActionBase & { action: 'create'; username: string; role: 'standard' | 'administrator' | 'passwordless-admin'; credential: 'password' | 'key'; secret: string })
	| (AccountActionBase & { action: 'set-password'; username: string; secret: string })
	| (AccountActionBase & { action: 'add-key'; username: string; secret: string })
	| (AccountActionBase & { action: 'delete-key'; username: string; keyId: string })
	| (AccountActionBase & { action: 'set-role'; username: string; role: 'standard' | 'administrator' | 'passwordless-admin' })
	| (AccountActionBase & { action: 'set-ssh-policy'; passwordAuthentication: boolean; rootLogin: 'enabled' | 'key-only' | 'disabled' })
	| (AccountActionBase & { action: 'disable-root' })
	| (AccountActionBase & { action: 'create-admin-disable-root'; username: string; credential: 'password' | 'key'; secret: string })
	| (AccountActionBase & { action: 'delete'; username: string; removeHome: boolean })

export interface AccountManagementActionResult {
	action: AccountManagementActionInput['action']
	status: string
	changed: boolean
	message: string
	backupPath?: string
	resourceVersion: string
	appliedAt: string
}

export interface SSHDefenseEvent {
	occurredAt: string
	action: 'found' | 'ban' | 'unban'
	address: string
}

export interface SSHDefenseSnapshot {
	resourceVersion: string
	installed: boolean
	running: boolean
	enabled: boolean
	autostart: boolean
	jail: 'sshd' | 'alpine-sshd'
	profile: 'mild' | 'standard' | 'strict' | 'custom'
	banTimeSeconds: number
	findTimeSeconds: number
	maxRetry: number
	currentFailed: number
	totalFailed: number
	currentBanned: number
	totalBanned: number
	bannedIps: string[]
	bansTruncated: boolean
	trustedAddresses: string[]
	recentEvents: SSHDefenseEvent[]
	maintenance: SystemManagement['maintenance']
	observedAt: string
}

type SSHDefenseActionBase = { expectedResourceVersion: string }

export type SSHDefenseActionInput =
	| (SSHDefenseActionBase & { action: 'enable' | 'disable' | 'uninstall' | 'unban-all' })
	| (SSHDefenseActionBase & { action: 'set-profile'; profile: 'mild' | 'standard' | 'strict' })
	| (SSHDefenseActionBase & { action: 'add-trusted' | 'remove-trusted' | 'unban'; address: string })

export interface SSHDefenseActionResult {
	action: SSHDefenseActionInput['action']
	status: string
	changed: boolean
	message: string
	backupPath?: string
	resourceVersion: string
	appliedAt: string
}

export interface AppMarketCategory {
  key: string
  zh: string
  zh_tw?: string
  en: string
}

export interface AppActionCapability {
  enabled: boolean
  reason?: string
}

export interface AppMarketRuntime {
  installed: boolean
  state: string
  status?: string
  containerId?: string
  containerName?: string
  image?: string
  ports: Array<{
    privatePort: number
    publicPort?: number
    ip?: string
    type: string
  }>
  accessMode: 'direct' | 'domain_only' | 'unknown' | 'not_applicable'
  updateStatus: 'available' | 'current' | 'check_required' | 'unknown' | 'not_installed'
  resourceVersion?: string
  detectedBy: string[]
  warning?: string
}

export interface AppMarketItem {
  id: string
  num?: number
  source: 'builtin' | 'thirdparty' | 'local'
  token: string
  name_zh: string
  name_zh_tw?: string
  name_en: string
  desc_zh: string
  desc_zh_tw?: string
  desc_en: string
  cat: string
  url?: string
  icon: string
  iconSha256: string
  slug: string
  addedAt?: string
  defaultPort?: number
  installPortConfigurable?: boolean
  installer: 'declarative' | 'kejilion' | 'guided'
  runtime: AppMarketRuntime
  capabilities: Record<string, AppActionCapability>
}

export interface AppInstallPortStatus {
  port: number
  available: boolean
  conflicts: Array<{
    source: 'docker' | 'listener'
    protocol: string
    container?: string
  }>
  checkedAt: string
}

export interface AppMarketInventory {
  schemaVersion: number
  source: string
  scriptSha256: string
  catalogMode: 'live' | 'cached' | 'embedded'
  catalogWarning?: string
  catalogRefreshedAt?: string
  categories: AppMarketCategory[]
  items: AppMarketItem[]
  installed: number
  running: number
  updateAvailable: number
  collectedAt: string
}

/** A ~/apps-local kejilion.sh config as the app market editor sees it. */
export interface LocalAppDocument {
  token: string
  content: string
  resourceVersion: string
  iconUrl?: string
  installed: boolean
  containerName: string
}

export interface LocalAppWriteInput {
  token: string
  content: string
  resourceVersion: string
  /** Base64 file bytes; PNG or WebP, square, at most 64 KiB. */
  icon?: { contentType: 'image/png' | 'image/webp'; data: string }
  removeIcon?: boolean
}

export interface AppMutationResult {
  containerId?: string
  action: string
  status: string
  resourceVersion?: string
}

export interface AppInstallJob {
  id: string
  appId: string
  appName: string
  action: 'install' | 'update' | 'uninstall' | 'direct_access' | 'manage'
  interactive?: boolean
  inputOpen?: boolean
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'
  stage: string
  progress: number
  message?: string
  logs: string[]
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

export type JobTerminalKind = 'app' | 'site' | 'diagnostic' | 'environment'

export interface AppTerminalChunk {
  dataBase64: string
  nextOffset: number
  inputOpen: boolean
  finished: boolean
  /** Output before this chunk was rotated out of the bounded task log. */
  truncated?: boolean
}

export interface DockerImageUpdateResult {
  containerId: string
  image: string
  status: 'available' | 'current' | 'fixed'
  updateAvailable: boolean
  localDigest?: string
  remoteDigest?: string
  resourceVersion: string
  checkedAt: string
}

export type AppImageUpdateResult = DockerImageUpdateResult

export interface DiagnosticCategory {
  id: string
  name: string
}

export interface DiagnosticCheck {
  id: string
  category: string
  name: string
  description: string
  sourceUrl: string
  provider?: 'native' | 'script'
  estimatedMinutes: number
  impact: 'light' | 'network' | 'intensive'
}

export interface DiagnosticCatalog {
  categories: DiagnosticCategory[]
  items: DiagnosticCheck[]
}

export interface DiagnosticSummaryMetric {
  key: string
  value: string
}

export interface DiagnosticSummaryDimension {
  metrics: DiagnosticSummaryMetric[]
}

export interface DiagnosticSummary {
  parser?: string
  reportUrl?: string
  dimensions: Record<string, DiagnosticSummaryDimension>
}

export interface DiagnosticJob {
  id: string
  checkId: string
  checkName: string
  category: string
  sourceUrl: string
  provider?: 'native' | 'script'
  estimatedMinutes: number
  impact: 'light' | 'network' | 'intensive'
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  stage: string
  progress: number
  message?: string
  interactive?: boolean
  inputOpen?: boolean
  logs: string[]
  summary?: DiagnosticSummary
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

export interface CertificateSummary {
  status: 'valid' | 'expiring' | 'expired' | 'missing' | 'unknown'
  issuer?: string
  expiresAt?: string
  daysRemaining?: number
}

export interface Site {
  accessUrls?: string[]
  id: string
  primaryDomain: string
  domains: string[]
  type: 'static' | 'proxy' | 'proxy_domain' | 'load_balance' | 'php' | 'wordpress' | 'redirect' | 'unknown'
  enabled: boolean
  health: HealthLevel
  consistency: ConsistencyState
  access: ResourceAccess
  source: 'kejilion' | 'panel' | 'external' | 'unknown'
  rootPath?: string
  upstream?: string
  certificate?: CertificateSummary
  resourceVersion: string
  observedAt?: string
  reason?: string
  allowedActions?: string[]
  warnings?: string[]
  artifacts?: Array<{
    kind: string
    path: string
    hash?: string
  }>
}

export interface SiteAppearance {
  name?: string
}

export interface SiteAccessPasswordRule {
  id: string
  path: string
  modifier?: string
  scope: 'server' | 'location'
  realm: string
  usernames: string[]
  accountsReadable: boolean
  resourceVersion: string
}

export interface SiteAccessAccountInput {
  ruleId: string
  resourceVersion: string
  action: 'add' | 'update' | 'delete'
  username: string
  previousUsername?: string
  password?: string
}

export interface SiteAccessRuleInput {
  action: 'add' | 'delete'
  resourceVersion: string
  ruleId?: string
  scope?: 'server' | 'location'
  path?: string
  modifier?: '' | '=' | '^~' | '~' | '~*'
  username?: string
  password?: string
}

export interface SiteInput {
  primaryDomain: string
  aliases?: string[]
  type: 'wordpress' | 'recipe' | 'static' | 'php' | 'proxy' | 'proxy_domain' | 'load_balance' | 'redirect'
  /** PEM chain for script-backed creation or a separate certificate replacement. */
  certificate?: string
  /** Unencrypted PEM key; replacement sends identity/version and no settings edits. */
  privateKey?: string

  accessPassword?: { scope: 'server' | 'location'; path?: string; username: string; password: string }
  recipe?: 'discuz' | 'kodbox' | 'maccms' | 'dujiaoka' | 'flarum' | 'typecho' | 'linkstack' | 'fastadmin' | 'ai-prompt' | 'bitwarden' | 'halo'
  upstream?: string
  upstreams?: string[]
  redirectTarget?: string
  redirectCode?: 301 | 302 | 307 | 308
  phpVersion?: 'latest' | '7.4'
  enabled?: boolean
  expectedResourceVersion?: string
}

export interface SiteInstallationProgress {
  id?: string
  domain?: string
  recipe?: string
  interactive?: boolean
  inputOpen?: boolean
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  stage: string
  progress: number
  message: string
  events?: Array<{
    stage: string
    progress: number
    message: string
    at: string
  }>
}

export interface SiteDeleteResult {
  id: string
  primaryDomain: string
  status: 'deleted'
  mode: 'full'
  resourceVersion: string
  removed: string[]
  databaseDropped: boolean
  warnings?: string[]
}

export interface WebEnvironmentComponent {
  name: 'nginx' | 'mysql' | 'php' | 'php74' | 'redis' | string
  required: boolean
  exists: boolean
  running: boolean
  state: string
  image?: string
  version?: string
  repoDigest?: string
  updateStatus: 'available' | 'current' | 'unknown' | string
  updateReason?: string
}

export interface WebProtectionSummary {
  fail2ban: boolean
  fail2banInstalled?: boolean
  waf: boolean
  wafMode?: 'on' | 'off' | 'detect' | 'mixed' | 'legacy' | 'unknown'
  cloudflare: boolean
  cloudflareStatus?: {
    mode: 'cloudflare' | 'local' | 'unknown' | string
    configured: boolean
    running: boolean
    healthy: boolean
    pending: boolean
    cleanupPending: boolean
    activeBans: number
  }
  cloudflareShield?: {
    available: boolean
    scheduled: boolean
    scriptPresent: boolean
  }
  ddos: boolean
  ddosRuleCount?: number
  ddosRuleExpected?: number
  ddosRulesAvailable?: boolean
  siteJails?: Array<{
    name: string
    available: boolean
    currentlyBanned: number
    totalBanned: number
  }>
  fail2banLogs?: {
    available: boolean
    entries: string[]
  }
  banMigration?: {
    state: 'current' | 'legacy-pending' | 'legacy-imported' | 'legacy-compatible' | 'unknown' | string
    importedRecords: number
    apiJailEnabled: boolean
    legacyCFDetected: boolean
    cfReentryRequired: boolean
    legacyReconcilerStopped: boolean
  }
}

export interface WebOptimizationSummary {
  mode: 'standard' | 'high' | 'custom' | string
  gzip: boolean
  brotli: boolean
  zstd: boolean
}

export interface WebEnvironmentSummary {
  protocolVersion: string
  state: 'absent' | 'partial' | 'installed'
  profile: 'none' | 'full' | 'nginx' | 'custom'
  health: 'unknown' | 'healthy' | 'degraded'
  webRoot: string
  diskBytes: number
  siteCount: number
  databaseCount: number
  certificateCount: number
  composeValid: boolean
  nginxValid: boolean
  resourceVersion: string
  scriptVersion: string
  latestBackup?: string
  portConflicts: string[]
  components: WebEnvironmentComponent[]
  protection: WebProtectionSummary
  optimization: WebOptimizationSummary
  observedAt: string
}

export interface WebEnvironmentCatalog {
  protocolVersion: string
  installProfiles: Array<{ id: 'full' | 'nginx'; label: string }>
  protectionActions: string[]
  optimizationActions: string[]
  updateComponents: Array<{ id: string; versions: string[] }>
}

export interface WebEnvironmentBackup {
  id: string
  sizeBytes: number
  createdAt: string
  verified: boolean
  format: 'kejilion-ldnmp-v1' | 'legacy' | string
}

export interface WebEnvironmentActionInput {
  action:
    | 'install'
    | 'protection.configure'
    | 'optimization.apply'
    | 'update.component'
    | 'update.all'
    | 'backup.create'
    | 'backup.delete'
    | 'restore'
    | 'uninstall'
  profile?: 'full' | 'nginx'
  operation?: string
  component?: string
  version?: string
  backupId?: string
  backupBeforeChange?: boolean
  expectedResourceVersion: string
  cloudflareAccount?: string
  cloudflareToken?: string
  cloudflareZoneId?: string
}

export interface WebEnvironmentJob {
  id: string
  action: WebEnvironmentActionInput['action']
  target?: string
  status: 'queued' | 'running' | 'waiting_input' | 'succeeded' | 'failed' | 'needs_attention'
  stage: string
  progress: number
  message: string
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

export interface DockerPort {
  privatePort: number
  publicPort?: number
  protocol: 'tcp' | 'udp' | 'sctp'
  ip?: string
}

export interface DockerContainer {
  id: string
  name: string
  image: string
  state: 'running' | 'paused' | 'restarting' | 'exited' | 'dead' | 'created' | 'unknown'
  networkMode?: string
  health?: HealthLevel
  access: ResourceAccess
  consistency: ConsistencyState
  project?: string
  service?: string
  ports: DockerPort[]
  networks: string[]
  mounts: Array<{
    type: string
    name?: string
    source?: string
    destination: string
  }>
  createdAt?: string
  startedAt?: string
  cpuPercent?: number
  memoryBytes?: number
  memoryLimitBytes?: number
  reason?: string
  allowedActions?: string[]
  resourceVersion?: string
  statusText?: string
}

export interface DockerImage {
  id: string
  tags: string[]
  digests?: string[]
  sizeBytes: number
  createdAt?: string
  inUse: boolean
  resourceVersion?: string
}

export interface DockerNetwork {
  id: string
  name: string
  driver: string
  scope?: string
  containers?: number
  resourceVersion?: string
}

export interface DockerVolume {
  name: string
  driver: string
  mountpoint?: string
  inUse?: boolean
  resourceVersion?: string
}

export interface DockerInventory {
  available: boolean
  version?: string
  observedAt: string
  containers: DockerContainer[]
  composeProjects?: string[]
	images: DockerImage[]
  networks: DockerNetwork[]
  volumes: DockerVolume[]
  loading?: Partial<Record<'images' | 'networks' | 'volumes', boolean>>
  errors?: Partial<Record<'images' | 'networks' | 'volumes', string>>
}

export interface DockerContainerStats {
  containerId: string
  cpuPercent: number
  memoryBytes: number
  memoryLimitBytes: number
  memoryPercent: number
  networkRxBytes: number
  networkTxBytes: number
  blockReadBytes: number
  blockWriteBytes: number
  pids: number
  collectedAt: string
}

/** One `docker run` flag; a missing value marks a switch such as `-d`. */
export interface DockerRunOption {
  flag: string
  value?: string
}

export interface DockerRunNetwork {
  name: string
  ip?: string
  ipv6?: string
  linkLocalIps?: string[]
  aliases?: string[]
}

/** An equivalent `docker run` reconstructed from the container's current configuration. */
export interface DockerContainerRunCommand {
  containerId: string
  name: string
  image: string
  composeProject?: string
  composeService?: string
  options: DockerRunOption[]
  command: string[]
  networks: DockerRunNetwork[]
  unsupported: string[]
  imageDefaults: boolean
  collectedAt: string
}

export type MonitoringRange = '1h' | '6h' | '24h' | '7d' | '30d' | '3m' | '6m' | '12m'

export interface MonitoringHistoryQuery {
  start: string
  end: string
}

export interface MonitoringHostPoint {
  collectedAt: string
  cpuPercent: number
  cpuAveragePercent?: number
  cpuSampleCount?: number
  cpuCores: number
  loadOne: number
  loadFive: number
  loadFifteen: number
  memoryUsedBytes: number
  memoryTotalBytes: number
  swapUsedBytes: number
  swapTotalBytes: number
  diskUsedBytes: number
  diskTotalBytes: number
  diskPercent: number
  diskIoAvailable?: boolean
  diskReadBytes?: number
  diskWriteBytes?: number
  diskReadBytesPerSecond?: number
  diskWriteBytesPerSecond?: number
  networkRxBytes: number
  networkTxBytes: number
  networkRxBytesPerSecond: number
  networkTxBytesPerSecond: number
  tcpConnections: number
  udpConnections: number
}

export interface MonitoringContainerPoint {
  collectedAt: string
  cpuPercent: number
  cpuAveragePercent?: number
  cpuSampleCount?: number
  memoryBytes: number
  memoryLimitBytes: number
  memoryPercent: number
  networkRxBytes: number
  networkTxBytes: number
  networkRxBytesPerSecond: number
  networkTxBytesPerSecond: number
  blockReadBytes: number
  blockWriteBytes: number
  blockReadBytesPerSecond?: number
  blockWriteBytesPerSecond?: number
  pids: number
}

export interface MonitoringContainerSeries {
  containerId: string
  name: string
  image: string
  points: MonitoringContainerPoint[]
}

export interface MonitoringOperatorLatencyPoint {
  collectedAt: string
  // Highest successful latency of the interval; null when every probe failed.
  latencyMilliseconds: number | null
  // Median and lowest of the same interval. Absent for intervals covered only
  // by hourly rollups written before these fields existed.
  medianMilliseconds?: number | null
  minimumMilliseconds?: number | null
  successCount?: number
  failureCount?: number
}

export interface MonitoringOperatorLatencySeries {
  id: string
  kind?: MonitoringCheckKind
  name?: string
  operator?: string
  region?: string
  address: string
  target?: string
  points: MonitoringOperatorLatencyPoint[]
}

export type MonitoringCheckKind = 'ping' | 'tcp' | 'http'

export interface MonitoringCheck {
  id: string
  kind: MonitoringCheckKind
  name: string
  target: string
  operator?: string
  region?: string
}

export interface MonitoringCheckSnapshot {
  schemaVersion: number
  resourceVersion: string
  available: boolean
  warning?: string
  maxItems: number
  items: MonitoringCheck[]
}

export interface MonitoringCheckUpdate {
  expectedResourceVersion: string
  items: MonitoringCheck[]
}

export type MonitoringChecksDistributionState = 'synced' | 'pending' | 'waiting' | 'unsupported' | 'failed'

export interface MonitoringChecksDistributionNode {
  hostId: string
  name: string
  state: MonitoringChecksDistributionState
  errorCode?: string
  syncedAt?: string
}

/** The center's own checks list pushed to every light node; the center is the only source. */
export interface MonitoringChecksDistribution {
  enabled: boolean
  centerChecksAvailable: boolean
  desiredResourceVersion?: string
  nodes: MonitoringChecksDistributionNode[]
}

export interface MonitoringStorageStatus {
  enabled: boolean
  retentionDays: number
  hostIntervalSeconds: number
  containerIntervalSeconds: number
  operatorLatencyIntervalSeconds?: number
  maxContainers: number
  storageBytes: number
  maxStorageBytes: number
  lastSampleAt?: string
  lastError?: string
  lastContainerTotal: number
  lastContainerRecorded: number
  lastContainerFailed: number
  lastContainerTruncated: number
  lastDockerAvailable: boolean
  operatorLatencyAvailable?: boolean
  lastOperatorLatencyAt?: string
  lastOperatorLatencySuccessful?: number
  lastOperatorLatencyFailed?: number
  storageLimitReached: boolean
  rollupRetentionDays?: number
  rollupStorageBytes?: number
  maxRollupStorageBytes?: number
  lastRollupAt?: string
  rollupStorageLimitReached?: boolean
}

export interface MonitoringHistory {
 unavailableMetrics?: string[]
  range: MonitoringRange
  startedAt: string
  endedAt: string
  bucketSeconds: number
  host: MonitoringHostPoint[]
  containers: MonitoringContainerSeries[]
  operatorLatency?: MonitoringOperatorLatencySeries[]
  storage: MonitoringStorageStatus
  scannedBytes: number
  skippedLines: number
  truncatedSeries: number
}

export interface DockerExecResult {
  containerId: string
  exitCode: number
  output: string
  truncated: boolean
  finishedAt: string
}

export interface DockerBackup {
  id: string
  sizeBytes: number
  createdAt: string
  format: 'kpanel-home-docker-v1'
}

export interface DockerEnvironment {
  available: boolean
  engineVersion?: string
  storageDriver?: string
  dataRoot?: string
  containers: number
  images: number
  mirrorPreset: 'cn' | 'official' | 'custom'
  registryMirrors: string[]
  ipv6Enabled: boolean
  ipv6Cidr?: string
  daemonConfig: 'missing' | 'valid' | 'invalid'
  daemonWarning?: string
  observedAt: string
}

export interface DockerComposeProjectFile {
  path: string
  name: string
  source: string
  resourceVersion: string
}

export interface DockerComposeProject {
  name: string
  workingDirectory: string
  configFiles: DockerComposeProjectFile[]
  environmentFile?: DockerComposeProjectFile
  services: string[]
  resourceVersion: string
}

export interface DockerContainerCreatePort {
  privatePort: number
  publicPort: number
  protocol?: 'tcp' | 'udp'
  hostIp?: string
}

export interface DockerContainerCreateMount {
  type?: 'volume' | 'bind'
  source: string
  target: string
  readOnly?: boolean
}

export interface DockerContainerCreateEnvironment {
  name: string
  value: string
}

export type DockerMaintenanceAction =
  | 'container_create'
  | 'container_upgrade'
  | 'compose_deploy'
  | 'compose_redeploy'
  | 'compose_start'
  | 'compose_stop'
  | 'compose_restart'
  | 'compose_update'
  | 'compose_update_service'
  | 'compose_remove'
  | 'container_access'
  | 'image_pull'
  | 'image_remove'
  | 'network_create'
  | 'network_remove'
  | 'network_connect'
  | 'network_disconnect'
  | 'volume_create'
  | 'volume_remove'
  | 'backup_create'
  | 'backup_restore'
  | 'backup_migrate'
  | 'daemon_mirror'
  | 'daemon_ipv6'
  | 'container_prune'
  | 'image_prune'
  | 'network_prune'
  | 'volume_prune'
  | 'prune'

export interface DockerMaintenanceInput {
  action: DockerMaintenanceAction
  image?: string
  target?: string
  name?: string
  driver?: string
  containerId?: string
  containerResourceVersion?: string
  expectedResourceVersion?: string
  preset?: 'cn' | 'official'
  enabled?: boolean
  ipv6Cidr?: string
  ports?: DockerContainerCreatePort[]
  mounts?: DockerContainerCreateMount[]
  environment?: DockerContainerCreateEnvironment[]
  command?: string[]
  network?: string
  restartPolicy?: 'no' | 'always' | 'unless-stopped' | 'on-failure'
  compose?: string
  composeEnvironment?: string
  composeFile?: string
  removeComposeFiles?: boolean
  removeVolumes?: boolean
  allowedIp?: string
  backupId?: string
  migrationHost?: string
  migrationUser?: string
  migrationPort?: number
}

export interface DockerMaintenanceJob {
  id: string
  action: DockerMaintenanceAction
  target?: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  stage: string
  progress: number
  message?: string
  resultPath?: string
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

export type JobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'failed_rolled_back'
  | 'failed_needs_attention'
  | 'interrupted'
  | 'cancelled'

export interface JobStage {
  name: string
  status: JobStatus
  startedAt?: string
  finishedAt?: string
  message?: string
}

export type JobOwner = 'docker' | 'app' | 'webenv' | 'file-archive' | 'backup'

export interface JobSourceStatus {
  source: JobOwner | 'audit'
  state: 'available' | 'unavailable' | 'invalid'
}

export interface JobList extends ApiList<Job> {
  partial?: boolean
  sources?: JobSourceStatus[]
}

export interface Job {
  id: string
  action: string
  resourceType?: string
  resourceName?: string
  status: JobStatus
  progress?: number
  actor?: string
  source?: 'web' | 'cli' | 'reconcile' | 'system'
  createdAt: string
  startedAt?: string
  finishedAt?: string
  errorCode?: string
  errorMessage?: string
  stages?: JobStage[]
}

export interface AuditEvent {
  id: string
  occurredAt: string
  actor: string
  source: 'web' | 'cli' | 'reconcile' | 'system' | 'external'
  action: string
  resourceType?: string
  resourceName?: string
  outcome: 'success' | 'failure' | 'denied' | 'observed'
  requestId?: string
  summary?: string
  remoteAddress?: string
}

export interface PanelSettings {
  panelVersion?: string
  agent: AgentStatus
  serverTime?: string
  sessionExpiresAt?: string
  publicUrl?: string
  reconcileIntervalSeconds?: number
  telemetryEnabled?: boolean
}

export type AutomaticUpdateState =
  | 'disabled'
  | 'idle'
  | 'waiting'
  | 'available'
  | 'queued'
  | 'updating'
  | 'succeeded'
  | 'failed'
  | 'blocked'
  | 'check_failed'

export type KPanelReleaseNoteKind =
  | 'added'
  | 'changed'
  | 'fixed'
  | 'security'
  | 'performance'
  | 'compatibility'

export interface KPanelReleaseNote {
  kind: KPanelReleaseNoteKind
  text: string
}

export interface KPanelReleaseInfo {
  channel: 'stable' | 'preview'
  version: string
  imageDigest: string
  releaseUrl?: string
  publishedAt?: string
  notes?: KPanelReleaseNote[]
  upgradeNotes?: string[]
  cached: boolean
  stale: boolean
}

export interface AutomaticUpdateStatus {
  available: boolean
  enabled: boolean
  state: AutomaticUpdateState
  channel: 'stable' | 'preview'
  canInstall: boolean
  installRequested: boolean
  schedule: string
  observationHours: number
  currentVersion?: string
  candidateVersion?: string
  candidateImageDigest?: string
  candidateReleaseUrl?: string
  candidatePublishedAt?: string
  candidateNotes?: KPanelReleaseNote[]
  candidateUpgradeNotes?: string[]
  candidateFirstSeenAt?: string
  lastCheckedAt?: string
  lastAttemptAt?: string
  lastSuccessAt?: string
  lastErrorCode?: string
  lastError?: string
  failedVersion?: string
  failedImageDigest?: string
  resourceVersion: string
}

export interface DesktopIconPosition {
  /** Normalized horizontal coordinate in the current work area, from 0 to 1. */
  x: number
  /** Paged normalized vertical coordinate, from 0 to 512; values above 1 are below the first view. */
  y: number
}

export interface DesktopShortcut {
  id: string
  name: string
  description: string
  targetType: 'url' | 'command' | 'remote-command' | 'file' | 'directory'
  command?: string
  hostId?: string
  url?: string
  path?: string
  iconVersion?: string
  iconURL?: string
  createdAt: string
  updatedAt: string
}

export interface DesktopGroup {
  id: string
  name: string
  members: string[]
  columns: number
  collapsed: boolean
  /** Minimum logical rows; zero/omitted grows with content. */
  rows?: number
  /** Stable member key to logical row-major cell. Empty cells are intentional. */
  slots?: Record<string, number>
}

export interface DesktopWorkspace {
  schemaVersion: 3 | 4 | 5
  groups?: DesktopGroup[]
  resourceVersion: string
  /** False means corrupt/unsupported persisted data was isolated read-only. */
  available: boolean
  warning?: string
  hiddenEntryKeys: string[]
  /** Optional for compatibility with workspaces created before widget visibility was persisted. */
  hiddenWidgetKeys?: string[]
  positions: Record<string, DesktopIconPosition>
  widgetPositions: Record<string, DesktopIconPosition>
  labels: Record<string, string>
  /** Custom desktop site icon versions; host favicons remain unchanged. */
  siteIcons?: Record<string, string>
  shortcuts: DesktopShortcut[]
}

export interface DesktopWorkspaceUpdate {
  groups?: DesktopGroup[]
  expectedResourceVersion: string
  hiddenEntryKeys: string[]
  hiddenWidgetKeys?: string[]
  positions: Record<string, DesktopIconPosition>
  widgetPositions: Record<string, DesktopIconPosition>
  labels: Record<string, string>
  shortcuts: Array<Pick<DesktopShortcut, 'id' | 'name' | 'description' | 'targetType' | 'url' | 'path' | 'command' | 'hostId'>>
}

export interface SiteBranding {
  name: string
  icon: string
}

export interface DesktopSessionPreferences {
  mode: 'classic' | 'desktop'
  windows: Array<{
    id: number
    path: string
    geometry: { left: number; top: number; width: number; height: number }
    minimized: boolean
    maximized: boolean
    snap: '' | 'left' | 'right'
    z: number
    pinned?: boolean
    pinnedGeometry?: { left: number; top: number; width: number; height: number }
  }>
  windowSizes: Array<{ path: string; width: number; height: number }>
  sideSplitRatio: number
  focusedId: number
}

export interface UserPreferences {
	 browser?: { startURL: string }
  resourceVersion: string
  locale?: 'zh-CN' | 'zh-TW' | 'en-US'
  desktop?: DesktopSessionPreferences
  galleryLocation?: MediaLocation
  musicLocation?: MediaLocation
  cinemaLocation?: MediaLocation
  cinemaPlayback?: CinemaPlaybackPreference
  musicPlayback?: MusicPlaybackPreference
}

export interface MediaLocation { path: string; hostId: string }
export type UserPreferencesPatch = Partial<Pick<UserPreferences, 'locale' | 'desktop' | 'browser' | 'galleryLocation' | 'musicLocation' | 'cinemaLocation' | 'musicPlayback' | 'cinemaPlayback'>>
export interface MusicQueueItem { path: string; hostId: string }
export interface MusicPlaybackPreference { path: string; hostId: string; position: number; playing: boolean; repeat: 'off' | 'all' | 'one'; shuffle: boolean; queue?: MusicQueueItem[] }
export interface CinemaCheckpoint { path: string; hostId: string; fileVersion: string; position: number; duration: number; completed: boolean }
export interface CinemaPlaybackPreference { entries: CinemaCheckpoint[] }

export interface AppearanceSettings {
  branding?: SiteBranding
  configured: boolean
  resourceVersion: string
  theme: 'system' | 'light' | 'dark'
  colors: { brand: string; neutral: string; signature: string; signatureLinked: boolean } | null
  wallpaper: string
  classicLevel: 'off' | 'ambient' | 'clear'
}

/** Colors suggested from an uploaded wallpaper, applied when it is chosen. */
export interface CustomWallpaperTheme {
  brand: string
  neutral: string
  signature: string
}

/** A wallpaper the administrator uploaded; its images never change after upload. */
export interface CustomWallpaper {
  id: string
  name: string
  format: 'webp' | 'jpeg'
  width: number
  height: number
  imageBytes: number
  thumbBytes: number
  /** Focal point, 0–1000 on each axis: kept in view whatever the screen shape. */
  focusX: number
  focusY: number
  /** Mean brightness 0–100, measured by the panel. */
  luminance: number
  theme?: CustomWallpaperTheme
  createdAt: string
  imageDigest: string
}

/** 广告专栏 manifest state: live, cached after a failed refresh, or none yet. */
export type OffersState = 'live' | 'stale' | 'unavailable'

export interface OfferItem {
  id: string
  vendor: string
  alt: string
  featured: boolean
  /** Sponsored target, always https. */
  url: string
  /** Target host shown under the banner, without a leading www. */
  host: string
  /** Same-origin 2:1 banner (960×480). */
  card: string
  /** Same-origin 4:1 carousel banner (1600×400), featured items only. */
  wide?: string
}

export interface OffersSnapshot {
  state: OffersState
  updatedAt?: string
  fetchedAt?: string
  items: OfferItem[]
}

export interface CustomWallpaperList {
  wallpapers: CustomWallpaper[]
  usage: { count: number, bytes: number, maxCount: number, maxBytes: number }
}

export interface CustomWallpaperUpload {
  name: string
  focusX: number
  focusY: number
  theme?: CustomWallpaperTheme
  image: Blob
  thumb: Blob
}

export interface DesktopShortcutIconResult {
  iconVersion: string
  iconURL: string
}

export interface SelfSignedTLSInfo {
  enabled: boolean
  fingerprintSha256?: string
  notBefore?: string
  notAfter?: string
  hosts?: string[]
}

export interface PanelAccessStatus {
  allowIpHosts: boolean
  publicUrl?: string
  requestTls: boolean
  requestProxyHttps: boolean
  requestIpHost: boolean
  selfSignedTls: SelfSignedTLSInfo
  selfSignedError?: string
}

export type PanelDomainCheckProblem =
  | 'dns_unresolved'
  | 'internal_target'
  | 'certificate_invalid'
  | 'timeout'
  | 'connection_refused'
  | 'unreachable'
  | 'unexpected_status'
  | 'host_rejected'
  | 'not_this_panel'
  | 'request_invalid'

export interface PanelDomainCheck {
  domain: string
  reachable: boolean
  matched: boolean
  problem?: PanelDomainCheckProblem
}

export interface SecurityEntranceSettings {
  enabled: boolean
  path?: string
  resourceVersion: string
}

export type FileKind = 'file' | 'directory' | 'symlink' | 'special'

export interface FileEntry {
 directoryIdentity?: string
  name: string
  path: string
  kind: FileKind
  mime?: string
  sizeBytes: number
  mode: string
  owner: string
  group: string
  modifiedAt: string
  resourceVersion: string
  editable: boolean
  previewable: boolean
  officeEditable?: boolean
}

export interface OfficeDocument {
  entry: FileEntry
  kind: 'docx' | 'xlsx' | 'pptx'
  contentVersion: string
  sections: OfficeSection[]
  notes: string[]
}
export interface OfficeSection {
  name: string
  items: OfficeItem[]
  width?: number
  height?: number
  rows?: number
  columns?: number
}
export interface OfficeItem {
  id?: string
  kind: 'text' | 'cell' | 'image' | 'table'
  text: string
  editable: boolean
  row?: number
  column?: number
  x?: number
  y?: number
  width?: number
  height?: number
  bold?: boolean
  italic?: boolean
  fontSize?: number
  align?: string
  image?: string
  formula?: string
  table?: OfficeItem[][]
}
export interface OfficeEdit { id: string; text: string }

export interface FileEntryBatchResult {
  entries: FileEntry[]
  unavailable: string[]
}

export interface FileDirectory {
  fileConflictVersion?: number
  path: string
  entries: FileEntry[]
  offset: number
  nextOffset?: number
  total?: number
  totalKnown?: boolean
  truncated: boolean
  scanTruncated?: boolean
  archiveManagementAvailable?: boolean
  archiveMemberDownloadAvailable?: boolean
  fileReceiveVersion?: number
  panelFileReceiveVersion?: number
  readAt: string
}

export type FileShareExpiry = '7d' | '30d' | 'never'

export interface FileShareAdminView {
  id: string
  createdAt: string
  expiresAt?: string
  linksAvailable: boolean
  sharePath?: string
  directPath?: string
}

export interface FileShareLookup {
  share: FileShareAdminView | null
}

export interface FileShareListItem extends FileShareAdminView {
  path: string
}

export interface FileShareList {
  shares: FileShareListItem[]
}

export interface FileShareCreateInput {
  path: string
  expectedResourceVersion: string
  expectedShareID: string
  expiresIn: FileShareExpiry
}

export interface PublicFileShareView {
  name: string
  mime?: string
  sizeBytes: number
  expiresAt?: string
  directPath: string
  downloadPath: string
}

export interface CrossPanelFileTransferInput {
  conflictPolicies?: FileConflictPolicies
  batchId?: string
  sourceNodeId: string
  path: string
  resourceVersion: string
  targetDirectory: string
  background?: boolean
}

export type CrossPanelFileTransferState =
  | 'connecting'
  | 'transferring'
  | 'committing'
  | 'complete'
  | 'error'

export interface CrossPanelFileTransferEvent {
  state: CrossPanelFileTransferState
  /** Accepted background task; shared by the live view and restored task list. */
  job?: FileRemoteDownloadJob
  loadedBytes?: number
  totalBytes?: number
  name?: string
  entry?: FileEntry
  code?: string
  detail?: string
}

export interface FileRemoteDownloadInput {
  conflictPolicies?: FileConflictPolicies
  url: string
  targetDirectory: string
  name?: string
  acceleration?: 'auto' | 'off'
  torrent?: string
  sourceKind?: 'torrent'
}

export type FileRemoteDownloadState =
  | 'connecting'
  | 'transferring'
  | 'confirming'
  | 'complete'
  | 'error'

export interface FileRemoteDownloadEvent {
  state: FileRemoteDownloadState
  loadedBytes?: number
  totalBytes?: number
  name?: string
  entry?: FileEntry
  code?: string
  detail?: string
}

export type FileRemoteDownloadJobState =
  | 'waiting_input'
  | 'skipped'
  | 'partial'
  | 'queued'
  | 'connecting'
  | 'transferring'
  | 'confirming'
  | 'complete'
  | 'cancelled'
  | 'error'
  | 'interrupted'

export interface FileRemoteDownloadJob {
  conflictPolicies?: FileConflictPolicies
  conflict?: FileConflict
  revision?: number
  result?: FileActionResult
  id: string
  state: FileRemoteDownloadJobState
  source: string
  sourceKind?: 'cross-host' | 'bittorrent'
  targetHostId?: string
  targetDirectory: string
  name?: string
  loadedBytes?: number
  totalBytes?: number
  entry?: FileEntry
  code?: string
  createdAt: string
  updatedAt: string
  finishedAt?: string
  transferMode?: 'single' | 'probing' | 'parallel' | 'bt-standard' | 'bt-adaptive' | 'bt-publish'
  sourceBytes?: number
  peers?: number
  speedBytes?: number
}

export interface FileRemoteDownloadJobList {
  items: FileRemoteDownloadJob[]
}

export type FileAction =
  | 'resolve'
  | 'rmdir'
  | 'mkdir'
  | 'rename'
  | 'copy'
  | 'move'
  | 'compress'
  | 'extract'
  | 'trash'
  | 'chmod'
  | 'trash_restore'
  | 'trash_delete'
  | 'trash_empty'

export interface FileConflictPolicies { file?: 'ask' | 'overwrite' | 'keep-both' | 'skip'; directory?: 'ask' | 'merge' | 'keep-both' | 'skip' }
export interface FileConflict { source: FileEntry; target: FileEntry; changed?: boolean }
export interface FileConflictDecision { revision: number; policy: 'overwrite' | 'merge' | 'keep-both' | 'skip'; applyToRest?: boolean }
export interface FileConflictResolution { name: string; overwrite?: boolean; merge?: boolean; skipped?: boolean; version?: string }

export interface FileActionInput {
 expectedDirectoryIdentity?: string
  conflictPolicies?: FileConflictPolicies
  sourceKind?: 'file' | 'directory'
  destinationName?: string
  overwrite?: boolean
  expectedTargetResourceVersion?: string
  action: FileAction
  sources?: string[]
  trashIds?: string[]
  target?: string
  name?: string
  format?: 'zip' | 'tar' | 'tar.gz'
  mode?: string
  expectedResourceVersion?: string
  expectedResourceVersions?: Record<string, string>
  archiveEntries?: string[]
}

export interface FileArchiveEntry {
  path: string
  name: string
  kind: 'file' | 'directory'
  sizeBytes: number
  modifiedAt: string
}
export interface FileArchiveQuery {
  path: string
  resourceVersion: string
  directory?: string
  search?: string
  offset?: number
}
export interface FileArchiveDirectory {
  path: string
  resourceVersion: string
  directory: string
  entries: FileArchiveEntry[]
  total: number
  truncated: boolean
  nextOffset?: number
}
export interface FileArchiveJob {
  id: string
  action: 'compress' | 'extract' | 'copy' | 'move' | 'rename' | 'trash_restore'
  conflictPolicies?: FileConflictPolicies
  conflict?: FileConflict
  revision?: number
  name: string
  target: string
  sources: string[]
  archiveEntries?: string[]
  format?: 'tar.gz' | 'zip' | 'tar'
  state: 'queued' | 'running' | 'cancelling' | 'waiting_input' | 'skipped' | 'complete' | 'partial' | 'error' | 'cancelled' | 'interrupted'
  entries: number
  processedBytes: number
  createdAt: string
  updatedAt: string
  result: FileActionResult
  detail?: string
}

export interface FileTrashEntry {
  id: string
  name: string
  originalPath?: string
  kind: FileKind
  sizeBytes: number
  mode: string
  owner: string
  group: string
  deletedAt: string
  resourceVersion: string
  restorable: boolean
}

export interface FileTrashDirectory {
  entries: FileTrashEntry[]
  total: number
  truncated: boolean
  readAt: string
}

export interface FileActionResult {
  completedCount?: number
  skippedCount?: number
  skipped?: string[]
  resolution?: FileConflictResolution
  action: FileAction
  succeeded: Array<{
    directoryIdentity?: string
    path: string
    destination?: string
    resourceVersion?: string
  }>
  failed: Array<{
    path: string
    code?: string
    detail: string
  }>
}

export interface FileWriteResult {
  entry: FileEntry
}

export interface DockerActionResult {
  jobId?: string
  containerId?: string
  action?: string
  status?: string
  resourceVersion?: string
}

export interface NotificationEvent {
  id: string
  createdAt: string
  hostId: string
  hostName: string
  isLocal: boolean
  rule: string
  kind: 'alert' | 'recovery' | 'info'
  message: string
  relatedEventId?: string
  delivery: 'local_only' | 'pending' | 'sent' | 'failed' | 'cancelled' | 'partial'
  deliveries?: { provider: ClusterNotificationProvider; status: 'pending' | 'sent' | 'failed' | 'cancelled'; attempts: number; lastAttemptAt?: string; lastErrorCode?: string; message?: string }[]
  provider?: ClusterNotificationProvider
  attempts: number
  lastAttemptAt?: string
  lastErrorCode?: string
}

export interface NotificationHistoryPage {
  items: NotificationEvent[]
  hosts: { id: string; name: string; isLocal: boolean }[]
  nextCursor?: string
  retentionDays: number
  maxEvents: number
  maxBytes: number
}
