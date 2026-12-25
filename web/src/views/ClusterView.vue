<script setup lang="ts">
import { focusTextInput } from '../lib/touchFocus'
import ClusterShareThemes from '@/components/cluster/ClusterShareThemes.vue'
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useI18n } from '@/i18n'
import { phrase, usePhraseCatalog } from '@/i18n/phrase'

usePhraseCatalog('ClusterView')

import {
  Activity,
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  ArrowUpRight,
  Bell,
  Settings,
  Check,
  Clock3,
  Copy,
  EllipsisVertical,
  Gauge,
  Globe2,
  GripVertical,
  HardDrive,
  KeyRound,
  LayoutGrid,
  LayoutList,
  LoaderCircle,
  MemoryStick,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  Share2,
  ShieldCheck,
  Trash2,
} from '@lucide/vue'
import ModalDialog from '@/components/common/ModalDialog.vue'
import DiskSwitcherMenu from '@/components/common/DiskSwitcherMenu.vue'
import ClusterNotificationsDialog from '@/components/cluster/ClusterNotificationsDialog.vue'
import ClusterSettingsTabs from '@/components/cluster/ClusterSettingsTabs.vue'
import ClusterRemoteAccessSettings from '@/components/cluster/ClusterRemoteAccessSettings.vue'
import { readClusterSettingsTab, saveClusterSettingsTab, type ClusterSettingsTab } from '@/lib/clusterSettings'
import ClusterTemporarySortMenu from '@/components/cluster/ClusterTemporarySortMenu.vue'
import ClusterHostContextMenu, { type ClusterHostMenuAction } from '@/components/cluster/ClusterHostContextMenu.vue'
import LightNodeHealth from '@/components/cluster/LightNodeHealth.vue'
import ClusterTrafficInterfaces from '@/components/cluster/ClusterTrafficInterfaces.vue'
import ClusterHostDetails from '@/components/cluster/ClusterHostDetails.vue'
import ClusterHostRegionInfo from '@/components/cluster/ClusterHostRegionInfo.vue'
import ClusterHostSystemInfo from '@/components/cluster/ClusterHostSystemInfo.vue'
import ClusterRemainingValue from '@/components/cluster/ClusterRemainingValue.vue'
import EmptyState from '@/components/feedback/EmptyState.vue'
import ErrorState from '@/components/feedback/ErrorState.vue'
import LoadingState from '@/components/feedback/LoadingState.vue'
import StatusBadge from '@/components/feedback/StatusBadge.vue'
import { ApiError, api } from '@/lib/api'
import {
  applyClusterHostOrderPreference,
  cacheClusterHostOrder,
  readClusterHostOrder,
  reconcileClusterHostOrder,
  sortClusterHosts,
} from '@/lib/clusterHostOrder'
import {
  sortClusterHostsTemporarily,
  type ClusterHostTemporarySortDirection,
  type ClusterHostTemporarySortKey,
} from '@/lib/clusterHostTemporarySort'
import {
  clusterHostFilesRoute,
  clusterHostMonitoringRoute,
  clusterHostPanelURL,
  clusterHostTerminalRoute,
} from '@/lib/clusterHostNavigation'
import { contextMenuFocusOrigin, type ContextMenuFocusOrigin } from '@/lib/contextMenu'
import { desktopWindowActiveKey } from '@/lib/desktopRouteKeys'
import { formatCapacityPair, usageTone } from '@/lib/clusterHostIdentity'
import {
  diskMetaText,
  diskShortLabel,
  formatDiskHoverSummary,
  selectActiveDisk,
} from '@/lib/diskVolumes'
import { withoutUnsupportedLightNodes } from '@/lib/nodeFeatureHosts'
import { clusterTrafficCounters, formatNetworkTrafficCounter } from '@/lib/networkTraffic'
import ClusterTrafficHeading from '@/components/cluster/ClusterTrafficHeading.vue'
import type { ClusterTrafficCalculation } from '@/types/api'
import {
  clampPercent,
  formatDateTime,
  formatDuration,
  formatPercent,
  formatRate,
  relativeTime,
} from '@/lib/format'
import { useToast } from '@/stores/toast'
import type {
  ClusterController,
  ClusterHost,
  ClusterHostDetails as ClusterHostDetailsValue,
  ClusterHostList,
  ClusterLightBatchEnrollment,
  ClusterLightEnrollment,
  ClusterPairingCode,
  ClusterShareSettings,
} from '@/types/api'

const ClusterGlobe = defineAsyncComponent(() => import('@/components/cluster/ClusterGlobe.vue'))
const toast = useToast()
const router = useRouter()
const { t } = useI18n()
const windowActive = inject(desktopWindowActiveKey, computed(() => true))
const inventory = ref<ClusterHostList>()
const loading = ref(true)
const refreshing = ref(false)
const refreshWarning = ref('')
const loadError = ref('')
const search = ref('')
const addOpen = ref(false)
const accessOpen = ref(false)
const manageOpen = ref(false)
const settingsOpen = ref(false)
const settingsTab = ref<ClusterSettingsTab>(readClusterSettingsTab())
const notificationBusy = ref(false)
const remoteBusy = ref(false)
const remoteReady = ref(false)
const remoteFormID = `cluster-remote-access-${useId()}`
const settingsBusy = computed(() => notificationBusy.value || remoteBusy.value || shareSaving.value || shareResetting.value)
const shareError = ref('')
let shareLoadedForOpen = false
let shareController: AbortController | undefined
let shareSequence = 0
const adding = ref(false)
const saving = ref(false)
const editDetails = reactive({ expiresOn: '', price: '', trafficResetDay: '' as number | string,
  trafficMonthlyQuotaGiB: '' as number | string, trafficCalculation: 'total' as ClusterTrafficCalculation,
  trafficTotalReceivedThresholdGiB: '' as number | string, trafficTotalSentThresholdGiB: '' as number | string, resourceVersion: '' })
const manageError = ref('')
const savedDetails = ref<ClusterHostDetailsValue>({})
const savedName = ref('')
const manageFormID = `cluster-manage-${useId()}`
const trafficInterfaces = ref<InstanceType<typeof ClusterTrafficInterfaces>>()
const deleting = ref(false)
const enablingMutualFiles = ref(false)
const generatingCode = ref(false)
const generatingLightEnrollment = ref(false)
const generatingLightBatchEnrollment = ref(false)
const lightBatchEnrollmentsLoading = ref(false)
const controllersLoading = ref(false)
const shareLoading = ref(false)
const shareSaving = ref(false)
const shareResetting = ref(false)
const pairingCode = ref<ClusterPairingCode>()
const lightEnrollment = ref<ClusterLightEnrollment>()
const lightPlatform = ref<'linux' | 'windows'>('linux')
const lightCommand = computed(() => lightPlatform.value === 'windows' ? lightEnrollment.value?.windowsCommand : lightEnrollment.value?.command)
const lightBatchCommand = computed(() => lightPlatform.value === 'windows' ? lightBatchEnrollment.value?.windowsCommand : lightBatchEnrollment.value?.command)
const lightEnrollmentConnected = ref(false)
const lightEnrollmentState = ref<'waiting' | 'registered' | 'connected' | 'expired'>('waiting')
type AddMode = 'single' | 'batch'
const addMode = ref<AddMode>('single')
const lightBatchEnrollment = ref<ClusterLightBatchEnrollment>()
const lightBatchEnrollments = ref<ClusterLightBatchEnrollment[]>([])
const lightBatchCommandCopied = ref(false)
const lightBatchEnrollmentsError = ref('')
const revokingLightBatchEnrollmentID = ref('')
const controllers = ref<ClusterController[]>([])
const controllerFileRelayBusy = ref('')
const shareSettings = ref<ClusterShareSettings>()
const selected = ref<ClusterHost>()
const editResourceVersion = ref('')
const addAccessInput = ref<HTMLTextAreaElement>()
const addForm = reactive({ name: '', accessCredential: '' })
const lightBatchForm = reactive({ namePrefix: '', maxUses: 100, expiresInSeconds: 86_400 })
const shareForm = reactive({ enabled: false, title: '', description: '', applyPanelOrder: false })
const editName = ref('')
const originError = ref('')
type HostViewMode = 'list' | 'card' | 'globe'
const hostViewModeStorageKey = 'kpanel:cluster-host-view'
const viewMode = ref<HostViewMode>('list')
const hostOrder = ref<string[]>([])
const hostOrderResourceVersion = ref('')
const hostOrderSaving = ref(false)
const temporarySortKey = ref<ClusterHostTemporarySortKey>('custom')
const temporarySortDirection = ref<ClusterHostTemporarySortDirection>('desc')
const draggedHostId = ref('')
const dragOverHostId = ref('')
const selectedHostDisks = reactive<Record<string, string>>({})

function hostDiskState(host: ClusterHost) {
  const fallback = host.lastSnapshot?.telemetry.disk
  return selectActiveDisk(host.disks, selectedHostDisks[host.id], {
    usedBytes: fallback?.usedBytes || 0,
    totalBytes: fallback?.totalBytes,
    usagePercent: fallback?.usagePercent,
  })
}

function selectHostDisk(hostId: string, key: string): void {
  selectedHostDisks[hostId] = key
}

function hostDiskLabel(host: ClusterHost): string {
  const active = hostDiskState(host).active
  if (!active || active.mountPoint === '/') return phrase('磁盘')
  return diskShortLabel(active, phrase('磁盘'))
}

function hostDiskMeta(host: ClusterHost): string {
  const active = hostDiskState(host).active
  return active ? diskMetaText(active) : ''
}

function hostDiskHoverSummary(host: ClusterHost): string {
  return formatDiskHoverSummary(
    host.disks,
    phrase('磁盘'),
    formatCapacityPair,
    formatPercent,
  )
}
let loadInFlight = false
let loadController: AbortController | undefined
let pollTimer: number | undefined
let lightEnrollmentPollTimer: number | undefined
let lightBatchEnrollmentPollTimer: number | undefined
const delayedRefreshes = new Set<number>()

type OriginSecurityMode = 'empty' | 'tls' | 'e2e_http' | 'invalid'

interface OriginSecurityAssessment {
  mode: OriginSecurityMode
  message: string
}

interface ClusterAccessCredential {
  origin: string
  pairingCode: string
}

const clusterAccessCredentialPrefix = 'KPANEL_CLUSTER_ACCESS_V1'

const parsedAccessCredential = computed(() =>
  parseClusterAccessCredential(addForm.accessCredential),
)
const originAssessment = computed<OriginSecurityAssessment>(() =>
  assessOriginSecurity(parsedAccessCredential.value?.origin || ''),
)
const canSubmitAdd = computed(() => {
  if (!addForm.accessCredential.trim()) return lightEnrollmentConnected.value
  return Boolean(parsedAccessCredential.value) && originAssessment.value.mode !== 'invalid'
})
const remainingHostCapacity = computed(() => Math.max(
  0,
  (inventory.value?.maxHosts || 100) - (inventory.value?.remoteTotal || 0),
))
const addModalDescription = computed(() => addMode.value === 'batch'
  ? phrase('为多台 Linux / Windows 轻量节点生成一条可重复使用的接入命令。')
  : phrase('在目标 KPanel 的“集群 → 接入授权”复制接入凭据，然后在此整段粘贴。'))
const lightEnrollmentPrimaryLabel = computed(() => {
  if (addForm.accessCredential.trim() || !lightEnrollment.value) {
    return adding.value ? '正在安全配对…' : '添加主机'
  }
  if (lightEnrollmentState.value === 'connected') return '添加主机'
  if (lightEnrollmentState.value === 'registered') return '等待首次上报…'
  if (lightEnrollmentState.value === 'expired') return '命令已过期'
  return '等待节点执行…'
})
const panelOrigin = computed(() =>
  typeof window === 'undefined' ? '' : window.location.origin,
)
const accessCredentialText = computed(() =>
  pairingCode.value && panelOrigin.value
    ? formatClusterAccessCredential(panelOrigin.value, pairingCode.value.code)
    : '',
)
const shareURL = computed(() =>
  shareSettings.value?.sharePath && typeof window !== 'undefined'
    ? `${window.location.origin}${shareSettings.value.sharePath}`
    : '',
)

type HostStateTone = 'online' | 'warning' | 'danger' | 'neutral'

/** Mirrors StatusBadge tones so the row accent never contradicts the badge text. */
function hostStateTone(host: ClusterHost): HostStateTone {
  if (host.state === 'online') return 'online'
  if (['degraded', 'stale', 'revoking'].includes(host.state)) return 'warning'
  if (['offline', 'auth_failed', 'tls_error', 'incompatible'].includes(host.state)) return 'danger'
  return 'neutral'
}

function formatHostLatency(host: ClusterHost): string {
  const latency = host.lastSnapshot?.latencyMilliseconds
  return typeof latency === 'number' && Number.isFinite(latency) && latency > 0
    ? `${latency} ms`
    : '--'
}

function lightNodeCapabilitySummary(host: ClusterHost): string {
  if (host.terminalAvailable && host.fileManagementAvailable) {
    return '摘要监控 · 远程终端 · 文件管理'
  }
  if (host.fileManagementAvailable) return '摘要监控 · 文件管理'
  if (host.terminalAvailable) return '摘要监控 · 远程终端'
  return '只读摘要 · 主动 HTTPS 上报'
}

function controllerCapabilitySummary(scope: string): string {
  const scopes = new Set(scope.split(/\s+/).filter(Boolean))
  const terminalAvailable = scopes.has('cluster.terminal.open')
  // `cluster.files.read` is the compatibility scope name; the authenticated
  // relay also permits file writes and actions, so the UI must disclose that.
  const fileManagementAvailable = scopes.has('cluster.files.read')
  if (terminalAvailable && fileManagementAvailable) {
    return '权限：摘要读取 · 远程终端 · 文件管理（含写入与删除）'
  }
  if (fileManagementAvailable) return '权限：摘要读取 · 文件管理（含写入与删除）'
  if (terminalAvailable) return '权限：摘要读取 · 远程终端'
  return '权限：摘要读取'
}

const orderedHosts = computed(() => sortClusterHosts(inventory.value?.items || [], hostOrder.value))

const matchingHosts = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  if (!term) return orderedHosts.value
  return orderedHosts.value.filter((host) => {
    const telemetry = host.lastSnapshot?.telemetry
    return [
      host.name,
      host.origin,
      host.isLocal ? '本机 当前面板' : '',
      telemetry?.hostname,
      telemetry?.os,
      telemetry?.publicNetwork?.ipv4,
      telemetry?.publicNetwork?.ipv6,
      telemetry?.publicNetwork?.country,
      telemetry?.publicNetwork?.city,
      telemetry?.publicNetwork?.isp,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLocaleLowerCase().includes(term))
  })
})

const temporarySortActive = computed(() => temporarySortKey.value !== 'custom')
const temporarySortOptions = computed(() => [
  { value: 'custom' as const, label: phrase('自定义顺序') },
  { value: 'cpu' as const, label: phrase('CPU 使用率') },
  { value: 'memory' as const, label: phrase('内存使用率') },
  { value: 'disk' as const, label: phrase('磁盘使用率') },
  { value: 'traffic' as const, label: phrase('总流量（收发合计）') },
  { value: 'expiresOn' as const, label: t('cluster.details.expiresOn') },
  { value: 'price' as const, label: t('cluster.details.price') },
])
const filteredHosts = computed(() => sortClusterHostsTemporarily(
  matchingHosts.value,
  temporarySortKey.value,
  temporarySortDirection.value,
  inventory.value?.hostDetails,
))
const temporarySortDirectionLabel = computed(() => temporarySortKey.value === 'expiresOn'
  ? t(temporarySortDirection.value === 'asc' ? 'cluster.details.sortEarlier' : 'cluster.details.sortLater')
  : temporarySortDirection.value === 'desc'
  ? phrase('当前从高到低；切换为从低到高')
  : phrase('当前从低到高；切换为从高到低'))
function onTemporarySortChange(key: ClusterHostTemporarySortKey): void {
  if (key === 'expiresOn' || key === 'price') temporarySortDirection.value = 'asc'
}
const hostOrderControlTitle = computed(() => {
  if (hostOrderSaving.value) return phrase('正在保存主机顺序')
  if (search.value.trim()) return phrase('清除搜索后可调整顺序')
  if (temporarySortActive.value) return phrase('临时排序中，切回自定义顺序后可调整')
  return phrase('拖拽调整顺序；也可使用上下方向键')
})

const onlineCount = computed(
  () => inventory.value?.items.filter((item) => item.state === 'online').length || 0,
)
const attentionCount = computed(
  () =>
    inventory.value?.items.filter((item) => !['online', 'unknown'].includes(item.state)).length ||
    0,
)

function friendlyError(reason: unknown, fallback: string): string {
  if (!(reason instanceof ApiError)) return fallback
  const messages: Record<string, string> = {
    cluster_origin_invalid: '请输入 HTTPS 根地址，或 http://IP:端口。不能包含路径、参数或账号信息。',
    cluster_light_https_required: '轻量节点需要可从节点访问的 HTTPS 根地址。可使用受信任证书的域名，或为直连 IP + 端口启用面板自签 HTTPS 后重新生成命令；HTTP 不支持。',
    cluster_origin_blocked: '该地址被网络安全策略拒绝；私网地址需由部署管理员加入 CIDR 白名单。',
    cluster_pairing_failed: '授权码无效、已过期或已被使用，请在目标 KPanel 重新生成。',
    cluster_duplicate: '该 KPanel 已经添加到主机列表。',
    cluster_host_limit: '已达到 100 台主机上限。',
    cluster_light_batch_invalid: '批量接入参数无效；数量为 1–100 台，有效期为 5 分钟至 7 天。',
    cluster_remote_tls_error: '目标 KPanel 的 HTTPS 证书校验失败。',
    cluster_remote_authentication_failed: '加密响应校验失败，连接已拒绝。',
    cluster_mutual_files_unsupported: '目标 KPanel 版本不支持双向文件互传，请先升级目标面板后重试。',
    federation_incompatible: '目标 KPanel 不支持当前加密直连协议，请更新目标面板后重试。',
    federation_identity_changed: '目标主机加密身份发生变化，已停止连接；确认服务器未被替换后请重新配对。',
    cluster_remote_unreachable: '暂时无法连接目标 KPanel，请检查域名、证书和网络。',
    cluster_resource_changed: '主机信息已变化，请刷新后重试。',
    cluster_host_order_changed: '主机顺序已在其他页面变化，请刷新后重试。',
    cluster_share_changed: '分享设置已在其他页面变化，请重新打开后再保存。',
  }
  return messages[reason.code] || reason.message || fallback
}

function assessOriginSecurity(raw: string): OriginSecurityAssessment {
  const value = raw.trim()
  if (!value) {
    return {
      mode: 'empty',
      message: '支持证书 HTTPS；无域名时可使用 http://IP:端口，集群数据由 KPanel 端到端加密。',
    }
  }
  if (value.length > 512 || /[\r\n\t\u0000]/.test(value)) {
    return { mode: 'invalid', message: '主机 URL 格式无效。' }
  }

  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return { mode: 'invalid', message: '请输入完整的主机 URL。' }
  }
  const authorityAndSuffix = value.slice(value.indexOf('//') + 2)
  const hasSuffix =
    authorityAndSuffix.includes('/') ||
    parsed.search !== '' ||
    parsed.hash !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  if (hasSuffix) {
    return { mode: 'invalid', message: '主机 URL 只能填写根地址，不能包含路径、参数或账号信息。' }
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '')
  if (value.startsWith('https://') && validHTTPSHost(hostname)) {
    return { mode: 'tls', message: 'HTTPS：验证目标证书并使用 TLS 加密。' }
  }
  if (
    value.startsWith('http://') &&
    parsed.port !== '' &&
    parsed.port !== '80' &&
    isLiteralIPAddress(hostname)
  ) {
    return {
      mode: 'e2e_http',
      message: 'IP 加密直连：集群数据端到端加密；浏览器打开管理页面仍是普通 HTTP。',
    }
  }
  if (value.startsWith('http://')) {
    return {
      mode: 'invalid',
      message: 'HTTP 加密直连仅支持明确的 IP 和非 80 端口，例如 http://203.0.113.10:8080。',
    }
  }
  return {
    mode: 'invalid',
    message: '请输入 HTTPS 根地址，或 http://IP:端口。',
  }
}

function validHTTPSHost(hostname: string): boolean {
  if (isLiteralIPAddress(hostname)) return true
  if (
    hostname.length < 1 ||
    hostname.length > 253 ||
    !hostname.includes('.') ||
    !/^[a-z0-9.-]+$/i.test(hostname)
  ) {
    return false
  }
  return hostname.split('.').every(
    (label) =>
      label.length > 0 &&
      label.length <= 63 &&
      !label.startsWith('-') &&
      !label.endsWith('-'),
  )
}

function isLiteralIPAddress(hostname: string): boolean {
  if (hostname.includes(':')) return /^[0-9a-f:.]+$/i.test(hostname)
  const parts = hostname.split('.')
  return (
    parts.length === 4 &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255)
  )
}

function stopLightEnrollmentWatch(): void {
  if (lightEnrollmentPollTimer !== undefined && typeof window !== 'undefined') {
    window.clearInterval(lightEnrollmentPollTimer)
  }
  lightEnrollmentPollTimer = undefined
}

function resetLightEnrollmentTracking(): void {
  stopLightEnrollmentWatch()
  lightEnrollmentConnected.value = false
  lightEnrollmentState.value = 'waiting'
}

function detectLightEnrollmentConnection(): void {
  if (!lightEnrollment.value || lightEnrollmentConnected.value || !inventory.value) return
  const connectedHost = inventory.value.items.find(
    (host) => host.kind === 'light_node' && host.id === lightEnrollment.value?.id,
  )
  if (!connectedHost) {
    lightEnrollmentState.value = lightEnrollmentExpired() ? 'expired' : 'waiting'
    if (lightEnrollmentState.value === 'expired') stopLightEnrollmentWatch()
    return
  }
  if (
    connectedHost.state !== 'online' ||
    !connectedHost.lastSuccessAt ||
    !connectedHost.lastSnapshot
  ) {
    lightEnrollmentState.value = 'registered'
    return
  }
  lightEnrollmentConnected.value = true
  lightEnrollmentState.value = 'connected'
  stopLightEnrollmentWatch()
  toast.success('轻量节点已连接', `${connectedHost.name} 已完成首次状态上报。`)
}

function lightEnrollmentExpired(): boolean {
  const expiresAt = Date.parse(lightEnrollment.value?.expiresAt || '')
  return Number.isFinite(expiresAt) && expiresAt <= Date.now()
}

async function pollLightEnrollmentConnection(): Promise<void> {
  if (!lightEnrollment.value || lightEnrollmentConnected.value) {
    stopLightEnrollmentWatch()
    return
  }
  await load(true)
}

function startLightEnrollmentWatch(): void {
  stopLightEnrollmentWatch()
  if (typeof window === 'undefined' || typeof window.setInterval !== 'function') return
  lightEnrollmentPollTimer = window.setInterval(() => {
    void pollLightEnrollmentConnection()
  }, 2_000)
  void pollLightEnrollmentConnection()
}

async function load(silent = false, replaceInFlight = false): Promise<void> {
  if (loadInFlight && !replaceInFlight) return
  if (replaceInFlight) loadController?.abort()
  loadInFlight = true
  if (!silent && !inventory.value) loading.value = true
  else refreshing.value = true
  const controller = new AbortController()
  loadController = controller
  try {
    const freshInventory = await api.cluster.hosts(controller.signal)
    if (controller.signal.aborted) return
    const visibleHosts = withoutUnsupportedLightNodes(freshInventory.items)
    const hiddenHosts = freshInventory.items.length - visibleHosts.length
    inventory.value = {
      ...freshInventory,
      items: visibleHosts,
      total: visibleHosts.length,
      remoteTotal: Math.max(0, freshInventory.remoteTotal - hiddenHosts),
    }
    await applyPanelHostOrder(inventory.value.items, inventory.value.hostOrder)
    if (controller.signal.aborted) return
    if (selected.value) {
      const fresh = inventory.value.items.find((host) => host.id === selected.value?.id)
      if (fresh) selected.value = fresh
      else if (!saving.value && !deleting.value && !enablingMutualFiles.value) closeManage()
    }
    reconcileHostOrder(inventory.value.items)
    detectLightEnrollmentConnection()
    loadError.value = ''
    refreshWarning.value = ''
  } catch (reason) {
    if (controller.signal.aborted || (reason instanceof DOMException && reason.name === 'AbortError')) return
    const message = friendlyError(reason, '无法读取集群主机，请稍后重试。')
    if (inventory.value) refreshWarning.value = `${message} 当前保留上次成功数据。`
    else loadError.value = message
  } finally {
    if (loadController === controller) {
      loading.value = false
      refreshing.value = false
      loadInFlight = false
    }
  }
}

function openAdd(): void {
  addMode.value = 'single'
  addOpen.value = true
  void nextTick(() => focusTextInput(addAccessInput.value))
}

function closeAdd(): void {
  if (adding.value || generatingLightEnrollment.value || generatingLightBatchEnrollment.value || revokingLightBatchEnrollmentID.value) return
  addOpen.value = false
  addForm.name = ''
  addForm.accessCredential = ''
  originError.value = ''
  lightEnrollment.value = undefined
  resetLightEnrollmentTracking()
  stopLightBatchEnrollmentWatch()
  addMode.value = 'single'
  lightBatchEnrollment.value = undefined
  lightBatchCommandCopied.value = false
  lightBatchEnrollmentsError.value = ''
  lightBatchForm.namePrefix = ''
  lightBatchForm.maxUses = 100
  lightBatchForm.expiresInSeconds = 86_400
}

function stopLightBatchEnrollmentWatch(): void {
  if (lightBatchEnrollmentPollTimer !== undefined && typeof window !== 'undefined') {
    window.clearInterval(lightBatchEnrollmentPollTimer)
  }
  lightBatchEnrollmentPollTimer = undefined
}

function startLightBatchEnrollmentWatch(): void {
  stopLightBatchEnrollmentWatch()
  if (typeof window === 'undefined' || typeof window.setInterval !== 'function') return
  lightBatchEnrollmentPollTimer = window.setInterval(() => {
    if (!document.hidden && addOpen.value && addMode.value === 'batch') {
      void loadLightBatchEnrollments(true)
    }
  }, 5_000)
}

async function setAddMode(mode: AddMode): Promise<void> {
  addMode.value = mode
  if (mode === 'single') {
    stopLightBatchEnrollmentWatch()
    if (lightEnrollment.value && !lightEnrollmentConnected.value && !lightEnrollmentExpired()) {
      startLightEnrollmentWatch()
    }
    await nextTick()
    focusTextInput(addAccessInput.value)
    return
  }
  stopLightEnrollmentWatch()
  await loadLightBatchEnrollments()
  if (addOpen.value && addMode.value === 'batch') startLightBatchEnrollmentWatch()
}

async function loadLightBatchEnrollments(silent = false): Promise<void> {
  if (lightBatchEnrollmentsLoading.value) return
  lightBatchEnrollmentsLoading.value = true
  try {
    lightBatchEnrollments.value = (await api.cluster.lightBatchEnrollments()).items
    lightBatchEnrollmentsError.value = ''
  } catch (reason) {
    lightBatchEnrollmentsError.value = friendlyError(reason, '无法读取批量接入授权，请稍后重试。')
    if (!silent) toast.danger('批量接入授权读取失败', lightBatchEnrollmentsError.value)
  } finally {
    lightBatchEnrollmentsLoading.value = false
  }
}

async function createLightBatchEnrollment(): Promise<void> {
  if (generatingLightBatchEnrollment.value) return
  generatingLightBatchEnrollment.value = true
  lightBatchEnrollment.value = undefined
  lightBatchCommandCopied.value = false
  try {
    const enrollment = await api.cluster.createLightBatchEnrollment({
      namePrefix: lightBatchForm.namePrefix.trim() || undefined,
      maxUses: Number(lightBatchForm.maxUses),
      expiresInSeconds: Number(lightBatchForm.expiresInSeconds),
    })
    lightBatchEnrollment.value = enrollment
    lightBatchEnrollments.value = [
      enrollment,
      ...lightBatchEnrollments.value.filter((item) => item.id !== enrollment.id),
    ]
  } catch (reason) {
    toast.danger('批量接入命令生成失败', friendlyError(reason, '请检查接入数量、有效期和当前 KPanel 的 HTTPS 地址。'))
  } finally {
    generatingLightBatchEnrollment.value = false
  }
}

async function copyLightBatchEnrollment(): Promise<void> {
  if (!lightBatchCommand.value) return
  lightBatchCommandCopied.value = await copyToClipboard(
    lightBatchCommand.value,
    '批量接入命令已复制',
    '请手动选择完整批量命令复制。',
  )
}

async function revokeLightBatchEnrollment(enrollment: ClusterLightBatchEnrollment): Promise<void> {
  if (revokingLightBatchEnrollmentID.value || !window.confirm(t('cluster.confirm.revokeLightBatchEnrollment'))) return
  revokingLightBatchEnrollmentID.value = enrollment.id
  try {
    await api.cluster.revokeLightBatchEnrollment(enrollment.id)
    lightBatchEnrollments.value = lightBatchEnrollments.value.filter((item) => item.id !== enrollment.id)
    if (lightBatchEnrollment.value?.id === enrollment.id) {
      lightBatchEnrollment.value = undefined
      lightBatchCommandCopied.value = false
    }
    toast.success('批量接入授权已撤销')
  } catch (reason) {
    toast.danger('撤销失败', friendlyError(reason, '请稍后重试。'))
  } finally {
    revokingLightBatchEnrollmentID.value = ''
  }
}

async function createLightEnrollment(): Promise<void> {
  if (generatingLightEnrollment.value) return
  generatingLightEnrollment.value = true
  lightEnrollment.value = undefined
  resetLightEnrollmentTracking()
  try {
    if (!inventory.value) await load()
    lightEnrollment.value = await api.cluster.createLightEnrollment(
      addForm.name.trim() || undefined,
    )
    startLightEnrollmentWatch()
  } catch (reason) {
    lightEnrollment.value = undefined
    resetLightEnrollmentTracking()
    toast.danger('轻量节点命令生成失败', friendlyError(reason, '请确认当前 KPanel 已通过 HTTPS 域名访问；轻量节点不使用 HTTP 直连地址。'))
  } finally {
    generatingLightEnrollment.value = false
  }
}

async function copyLightEnrollment(): Promise<void> {
  if (!lightCommand.value) return
  await copyToClipboard(
    lightCommand.value,
    '轻量节点接入命令已复制',
    '请手动选择完整命令复制。',
  )
}

async function addHost(): Promise<void> {
  if (adding.value) return
  const accessCredential = parsedAccessCredential.value
  if (!accessCredential) {
    if (lightEnrollmentConnected.value && !addForm.accessCredential.trim()) {
      closeAdd()
      toast.success('轻量节点已添加', '节点已出现在当前主机列表。')
      return
    }
    originError.value = '接入凭据格式无效，请完整粘贴目标 KPanel 生成的三行内容。'
    void nextTick(() => focusTextInput(addAccessInput.value))
    return
  }
  if (originAssessment.value.mode === 'invalid') {
    originError.value = originAssessment.value.message
    void nextTick(() => focusTextInput(addAccessInput.value))
    return
  }
  originError.value = ''
  adding.value = true
  try {
    const host = await api.cluster.add({
      name: addForm.name.trim() || undefined,
      origin: accessCredential.origin,
      pairingCode: accessCredential.pairingCode,
    })
    adding.value = false
    closeAdd()
    toast.success(
      '主机已加入集群',
      host.state === 'pairing'
        ? `${host.name} 的安全配对正在后台继续。`
        : host.mutualFileTransferAvailable
          ? `${host.name} 已完成配对，双向文件互传已自动启用。`
          : `${host.name} 已完成配对，当前保持单向文件读取；可在主机管理中启用，旧版 KPanel 需先升级。`,
    )
    await load(true)
  } catch (reason) {
    const message = friendlyError(reason, '请检查目标 KPanel 和授权码后重试。')
    if (
      reason instanceof ApiError &&
      ['cluster_origin_invalid', 'cluster_origin_blocked'].includes(reason.code)
    ) {
      originError.value = message
      void nextTick(() => focusTextInput(addAccessInput.value))
    }
    toast.danger('添加主机失败', message)
  } finally {
    adding.value = false
  }
}

async function openAccess(): Promise<void> {
  accessOpen.value = true
  await loadControllers()
}

function closeAccess(): void {
  accessOpen.value = false
  pairingCode.value = undefined
}

async function loadControllers(): Promise<void> {
  controllersLoading.value = true
  try {
    controllers.value = (await api.cluster.controllers()).items
  } catch (reason) {
    toast.danger('无法读取授权列表', friendlyError(reason, '请稍后重试。'))
  } finally {
    controllersLoading.value = false
  }
}

async function createPairingCode(): Promise<void> {
  generatingCode.value = true
  try {
    pairingCode.value = await api.cluster.createPairingCode()
  } catch (reason) {
    toast.danger('授权码生成失败', friendlyError(reason, '请稍后重试。'))
  } finally {
    generatingCode.value = false
  }
}

function formatClusterAccessCredential(origin: string, code: string): string {
  return [clusterAccessCredentialPrefix, origin.trim(), code.trim()].join('\n')
}

function parseClusterAccessCredential(raw: string): ClusterAccessCredential | undefined {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines[0] === clusterAccessCredentialPrefix) lines.shift()
  if (lines.length !== 2) return undefined
  const [origin, pairingCode] = lines
  if (
    !origin ||
    origin.length > 512 ||
    !pairingCode ||
    pairingCode.length > 1024 ||
    /\s/.test(pairingCode)
  ) {
    return undefined
  }
  return { origin, pairingCode }
}

async function copyAccessCredential(): Promise<void> {
  if (!accessCredentialText.value) return
  await copyToClipboard(
    accessCredentialText.value,
    '接入凭据已复制',
    '请手动选择完整接入凭据复制。',
  )
}

async function openShare(): Promise<void> {
  shareLoading.value = true
  shareError.value = ''
  const sequence = ++shareSequence
  shareController?.abort()
  shareController = new AbortController()
  try {
    const settings = await api.cluster.shareSettings(shareController.signal)
    if (sequence !== shareSequence) return
    applyShareSettings(settings)
  } catch (reason) {
    if (sequence !== shareSequence) return
    toast.danger('分享设置读取失败', friendlyError(reason, '请稍后重试。'))
    shareError.value = '分享设置读取失败，请重试。'
  } finally {
    if (sequence === shareSequence) shareLoading.value = false
  }
}

function closeShare(): void {
  if (settingsBusy.value) return
  settingsOpen.value = false
}

function chooseSettingsTab(tab: ClusterSettingsTab): void {
  if (settingsBusy.value) return
  settingsTab.value = tab
  saveClusterSettingsTab(tab)
}
watch(() => [settingsOpen.value, settingsTab.value] as const, ([open, tab]) => {
  if (!open) { shareLoadedForOpen = false; shareSequence++; shareController?.abort(); shareLoading.value = false }
  else if (tab === 'share' && !shareLoadedForOpen) { shareLoadedForOpen = true; void openShare() }
})

function applyShareSettings(settings: ClusterShareSettings): void {
  shareSettings.value = settings
  shareForm.enabled = settings.enabled
  shareForm.title = settings.title
  shareForm.description = settings.description
  shareForm.applyPanelOrder = false
}

async function saveShare(): Promise<void> {
  if (!shareSettings.value || shareSaving.value) return
  shareSaving.value = true
  try {
    const settings = await api.cluster.updateShare({
      enabled: shareForm.enabled,
      title: shareForm.title,
      description: shareForm.description,
      // The anonymous page keeps its own order (cluster-public-share.md); the
      // panel order is copied only when the administrator asks for it.
      ...(shareForm.applyPanelOrder ? { hostOrder: [...hostOrder.value] } : {}),
      expectedResourceVersion: shareSettings.value.resourceVersion,
    })
    applyShareSettings(settings)
    toast.success(settings.enabled ? '公开分享已开启' : '公开分享已关闭')
  } catch (reason) {
    toast.danger('分享设置保存失败', friendlyError(reason, '请稍后重试。'))
  } finally {
    shareSaving.value = false
  }
}

async function resetShareLink(): Promise<void> {
  if (!shareSettings.value || shareResetting.value) return
  if (!window.confirm(t('cluster.confirm.resetShare'))) return
  shareResetting.value = true
  try {
    const settings = await api.cluster.resetShareToken(shareSettings.value.resourceVersion)
    applyShareSettings(settings)
    toast.success('公开链接已重置', '旧链接已经失效。')
  } catch (reason) {
    toast.danger('公开链接重置失败', friendlyError(reason, '请稍后重试。'))
  } finally {
    shareResetting.value = false
  }
}

async function copyShareLink(): Promise<void> {
  if (!shareURL.value) return
  await copyToClipboard(shareURL.value, '公开链接已复制', '请手动选择完整链接复制。')
}

function previewShare(): void {
  if (shareURL.value) window.open(shareURL.value, '_blank', 'noopener,noreferrer')
}

async function copyToClipboard(value: string, success: string, fallback: string): Promise<boolean> {
  if (await writeClipboardText(value)) {
    toast.success(success)
    return true
  }
  toast.danger('复制失败', fallback)
  return false
}

async function writeClipboardText(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value)
      return true
    } catch {
      // HTTP IP、WebView 或浏览器拒绝剪贴板权限时，继续使用兼容复制。
    }
  }
  return legacyCopyText(value)
}

function legacyCopyText(value: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof document.createElement !== 'function' ||
    typeof document.execCommand !== 'function'
  ) {
    return false
  }

  const input = document.createElement('textarea')
  input.value = value
  input.readOnly = true
  input.setAttribute('aria-hidden', 'true')
  input.style.position = 'fixed'
  input.style.inset = '0 auto auto -9999px'
  input.style.opacity = '0'
  document.body.appendChild(input)
  try {
    input.focus()
    input.select()
    input.setSelectionRange(0, input.value.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    input.remove()
  }
}

function setViewMode(mode: HostViewMode): void {
  viewMode.value = mode
  try {
    window.localStorage.setItem(hostViewModeStorageKey, mode)
  } catch {
    // 浏览器禁止持久化时仍保留本次页面选择。
  }
}

function restoreViewMode(): void {
  try {
    const stored = window.localStorage.getItem(hostViewModeStorageKey)
    if (stored === 'list' || stored === 'card' || stored === 'globe') viewMode.value = stored
  } catch {
    // 隐私模式或存储被禁用时使用默认行列表。
  }
}

function restoreHostOrder(): void {
  hostOrder.value = readClusterHostOrder()
}

function reconcileHostOrder(items: ClusterHost[]): void {
  const next = reconcileClusterHostOrder(items, hostOrder.value)
  if (
    next.length !== hostOrder.value.length ||
    next.some((id, index) => id !== hostOrder.value[index])
  ) {
    hostOrder.value = next
  }
}

async function applyPanelHostOrder(
  items: ClusterHost[],
  preference: ClusterHostList['hostOrder'],
): Promise<void> {
  const legacyOrder = readClusterHostOrder()
  hostOrderResourceVersion.value = preference?.resourceVersion || ''
  hostOrder.value = applyClusterHostOrderPreference(preference)
  reconcileHostOrder(items)
  if (preference && !preference.configured && legacyOrder.length > 0) {
    await persistHostOrder([...hostOrder.value], false)
  }
}

async function persistHostOrder(next: string[], showError = true): Promise<boolean> {
  if (hostOrderSaving.value) return false
  const previous = [...hostOrder.value]
  hostOrder.value = next
  if (!hostOrderResourceVersion.value) {
    cacheClusterHostOrder(next)
    return true
  }

  hostOrderSaving.value = true
  let reloadAfterConflict = false
  try {
    const preference = await api.cluster.updateHostOrder({
      ids: next,
      expectedResourceVersion: hostOrderResourceVersion.value,
    })
    hostOrderResourceVersion.value = preference.resourceVersion
    hostOrder.value = applyClusterHostOrderPreference(preference)
    reconcileHostOrder(inventory.value?.items || [])
    return true
  } catch (reason) {
    hostOrder.value = previous
    reloadAfterConflict = reason instanceof ApiError && reason.code === 'cluster_host_order_changed'
    if (showError) {
      toast.danger('保存排序失败', friendlyError(reason, '主机顺序未保存，请稍后重试。'))
    }
    return false
  } finally {
    hostOrderSaving.value = false
    if (reloadAfterConflict && !loadInFlight) void load(true)
  }
}

async function moveHost(hostID: string, offset: number): Promise<void> {
  if (search.value.trim() || temporarySortActive.value || hostOrderSaving.value) return
  const ids = orderedHosts.value.map((host) => host.id)
  const current = ids.indexOf(hostID)
  const target = Math.max(0, Math.min(ids.length - 1, current + offset))
  if (current < 0 || current === target) return
  ids.splice(current, 1)
  ids.splice(target, 0, hostID)
  await persistHostOrder(ids)
}

function startHostDrag(event: DragEvent, hostID: string): void {
  if (search.value.trim() || temporarySortActive.value || hostOrderSaving.value) {
    event.preventDefault()
    return
  }
  draggedHostId.value = hostID
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', hostID)
  }
}

async function dropHost(targetID: string): Promise<void> {
  const sourceID = draggedHostId.value
  dragOverHostId.value = ''
  draggedHostId.value = ''
  if (
    !sourceID
    || sourceID === targetID
    || search.value.trim()
    || temporarySortActive.value
    || hostOrderSaving.value
  ) return
  const ids = orderedHosts.value.map((host) => host.id)
  const source = ids.indexOf(sourceID)
  const target = ids.indexOf(targetID)
  if (source < 0 || target < 0) return
  ids.splice(source, 1)
  ids.splice(target, 0, sourceID)
  await persistHostOrder(ids)
}

function finishHostDrag(): void {
  draggedHostId.value = ''
  dragOverHostId.value = ''
}

function controllerFileRelayEnabled(controller: ClusterController): boolean {
  return controller.scope.split(/\s+/).includes('cluster.files.read')
}

// A legacy v1 pairing only reads summaries. This host's administrator grants
// file management to such a controller explicitly and can withdraw it.
async function toggleControllerFileRelay(controller: ClusterController): Promise<void> {
  const enabled = !controllerFileRelayEnabled(controller)
  if (
    enabled
    && !window.confirm(t('cluster.confirm.enableControllerFileRelay', { name: controller.name || controller.fingerprint }))
  ) return
  controllerFileRelayBusy.value = controller.id
  try {
    const updated = await api.cluster.setControllerFileRelay(controller.id, enabled)
    controllers.value = controllers.value.map((item) => (item.id === updated.id ? updated : item))
    toast.success(enabled ? '已允许该控制端管理本机文件' : '已停用该控制端的文件管理')
  } catch (reason) {
    toast.danger('文件管理授权更新失败', friendlyError(reason, '请刷新后重试。'))
  } finally {
    controllerFileRelayBusy.value = ''
  }
}

async function revokeController(controller: ClusterController): Promise<void> {
  if (!window.confirm(t('cluster.confirm.revokeController', { name: controller.name || controller.fingerprint }))) return
  try {
    await api.cluster.revokeController(controller.id)
    controllers.value = controllers.value.filter((item) => item.id !== controller.id)
    toast.success('控制端授权已撤销')
  } catch (reason) {
    toast.danger('撤销失败', friendlyError(reason, '请刷新后重试。'))
  }
}

function openManage(host: ClusterHost): void {
  selected.value = host
  editResourceVersion.value = host.resourceVersion
  editName.value = host.name
  savedName.value = host.name
  const details = inventory.value?.hostDetails?.[host.id]
  savedDetails.value = { ...details }
  editDetails.expiresOn = details?.expiresOn || ''
  editDetails.price = details?.price || ''
  editDetails.trafficResetDay = details?.trafficResetDay || ''
  editDetails.trafficMonthlyQuotaGiB = details?.trafficMonthlyQuotaGiB || ''
  editDetails.trafficCalculation = details?.trafficCalculation || 'total'
  editDetails.trafficTotalReceivedThresholdGiB = details?.trafficTotalReceivedThresholdGiB || ''
  editDetails.trafficTotalSentThresholdGiB = details?.trafficTotalSentThresholdGiB || ''
  editDetails.resourceVersion = details?.resourceVersion || ''
  manageError.value = ''
  manageOpen.value = true
}

function closeManage(): void {
  if (saving.value || deleting.value || enablingMutualFiles.value) return
  manageOpen.value = false
  selected.value = undefined
}

function mutualFilesHostEligible(host: ClusterHost): boolean {
  return !host.isLocal
    && host.kind !== 'light_node'
    && host.federationProtocol === 'v2'
    && !['pairing', 'revoking'].includes(host.state)
    && host.fileTransferAvailable === true
    && host.scope.split(/\s+/).includes('cluster.files.read')
}

async function enableMutualFiles(): Promise<void> {
  const host = selected.value
  if (
    !host
    || enablingMutualFiles.value
    || !mutualFilesHostEligible(host)
  ) return
  const refreshing = host.mutualFileTransferAvailable
  enablingMutualFiles.value = true
  try {
    const updated = await api.cluster.enableMutualFiles(host.id)
    upsertHost(updated)
    if (selected.value?.id === host.id) {
      selected.value = updated
      editResourceVersion.value = updated.resourceVersion
    }
    toast.success(
      refreshing ? '双向文件互传连接已刷新' : '双向文件互传已启用',
      refreshing
        ? `${updated.name} 已使用当前 KPanel 地址刷新互传连接。`
        : `${updated.name} 现在可以与当前 KPanel 互相复制文件。`,
    )
  } catch (reason) {
    toast.danger(
      refreshing ? '刷新双向文件互传连接失败' : '启用双向文件互传失败',
      friendlyError(reason, '请确认双方 KPanel 在线后重试。'),
    )
  } finally {
    enablingMutualFiles.value = false
  }
}

async function saveHost(): Promise<void> {
  const host = selected.value
  if (!host || saving.value || deleting.value || enablingMutualFiles.value || !editName.value.trim()) return
  const name = editName.value.trim()
  const quota = Number(editDetails.trafficMonthlyQuotaGiB)
  if (!Number.isInteger(quota) || quota < 0 || quota > 1_048_576) {
    manageError.value = t('cluster.traffic.quotaInvalid')
    return
  }
  const trafficLimits = {
    trafficTotalReceivedThresholdGiB: Number(editDetails.trafficTotalReceivedThresholdGiB),
    trafficTotalSentThresholdGiB: Number(editDetails.trafficTotalSentThresholdGiB),
  }
  if (Object.values(trafficLimits).some(value => !Number.isInteger(value) || value < 0 || value > 1_048_576)) {
    manageError.value = t('cluster.details.trafficLimitInvalid')
    return
  }
  const details = {
    expiresOn: editDetails.expiresOn, price: editDetails.price.trim(), trafficResetDay: Number(editDetails.trafficResetDay) || 0,
    trafficMonthlyQuotaGiB: quota, trafficCalculation: quota ? editDetails.trafficCalculation : '' as const,
    ...trafficLimits,
    ...(editDetails.expiresOn && savedDetails.value.expiryReminderEnabled ? { expiryReminderEnabled: true } : {}),
  }
  const detailsChanged = details.expiresOn !== (savedDetails.value.expiresOn || '')
    || details.price !== (savedDetails.value.price || '')
    || details.trafficResetDay !== (savedDetails.value.trafficResetDay || 0)
    || details.trafficMonthlyQuotaGiB !== (savedDetails.value.trafficMonthlyQuotaGiB || 0)
    || details.trafficCalculation !== (savedDetails.value.trafficCalculation || '')
    || details.trafficTotalReceivedThresholdGiB !== (savedDetails.value.trafficTotalReceivedThresholdGiB || 0)
    || details.trafficTotalSentThresholdGiB !== (savedDetails.value.trafficTotalSentThresholdGiB || 0)
  const trafficResetChanged = details.trafficResetDay !== (savedDetails.value.trafficResetDay || 0)
  manageError.value = ''
  if (detailsChanged && !editDetails.resourceVersion) {
    manageError.value = t('cluster.details.unavailable')
    return
  }
  const interfacesInvalid = trafficInterfaces.value?.validate()
  if (interfacesInvalid) {
    manageError.value = interfacesInvalid
    return
  }
  saving.value = true
  let phase: 'details' | 'interfaces' | 'name' = 'details'
  let detailsWritten = false
  try {
    if (detailsChanged) {
      const updated = await api.cluster.saveHostDetails(host.id, {
        ...details, expectedResourceVersion: editDetails.resourceVersion,
      })
      // A request started before this write may contain stale inventory.
      loadController?.abort()
      if (inventory.value) inventory.value.hostDetails = { ...inventory.value.hostDetails, [host.id]: updated }
      editDetails.resourceVersion = updated.resourceVersion
      savedDetails.value = { ...updated }
      detailsWritten = true
      if (trafficResetChanged) {
        const current = inventory.value?.items.find(item => item.id === host.id)
        if (current) current.trafficPeriod = details.trafficResetDay
          ? { available: false, receivedBytes: 0, sentBytes: 0, startedAt: '', endsAt: '', partial: true, estimated: false }
          : undefined
      }
    }
    phase = 'interfaces'
    if (trafficInterfaces.value?.dirty) await trafficInterfaces.value.save()
    phase = 'name'
    if (name !== savedName.value) {
      const updated = await api.cluster.rename(host.id, { name, expectedResourceVersion: editResourceVersion.value })
      loadController?.abort()
      upsertHost(updated)
      selected.value = updated
      editResourceVersion.value = updated.resourceVersion
      savedName.value = updated.name
    }
    toast.success(t('cluster.details.saved'))
  } catch (reason) {
    if (phase === 'details') {
      manageError.value = reason instanceof ApiError && reason.code === 'cluster_host_details_changed'
        ? t('cluster.details.conflict')
        : reason instanceof ApiError && reason.code === 'cluster_host_details_invalid'
          ? t('cluster.details.invalid')
          : t('cluster.details.failed')
    } else if (phase === 'interfaces') {
      manageError.value = reason instanceof ApiError && reason.code === 'traffic_interfaces_changed'
        ? t('cluster.trafficInterfaces.conflict')
        : reason instanceof ApiError && reason.code === 'validation_failed'
          ? t('cluster.trafficInterfaces.invalid')
          : t(detailsWritten ? 'cluster.trafficInterfaces.failedAfterDetails' : 'cluster.trafficInterfaces.failed')
    } else {
      manageError.value = (detailsWritten ? `${t('cluster.details.nameFailedAfterDetails')} ` : '')
        + friendlyError(reason, t('cluster.details.failed'))
    }
  } finally {
    saving.value = false
    if (detailsWritten && trafficResetChanged) await load(true, true)
  }
}

async function removeHost(target?: ClusterHost): Promise<void> {
  const host = target ?? selected.value
  if (!host || host.isLocal || deleting.value || enablingMutualFiles.value) return
  if (!window.confirm(t('cluster.confirm.removeHost', { name: host.name }))) return
  deleting.value = true
  try {
    const result = await api.cluster.remove(host.id, host.resourceVersion)
    if (inventory.value) {
      inventory.value.items = inventory.value.items.filter((item) => item.id !== host.id)
      inventory.value.total = inventory.value.items.length
    }
    deleting.value = false
    if (selected.value?.id === host.id) closeManage()
    if (result.credentialRemoved === false) {
      toast.danger('主机已移除，但凭据清理失败', '请检查 KPanel 数据目录权限；服务重启时会再次清理孤立凭据。')
    } else {
      toast.success(
        '主机已移除',
        result.remoteRevoked ? '远端授权也已撤销。' : '远端不可达；可稍后在目标 KPanel 撤销残留授权。',
      )
    }
  } catch (reason) {
    toast.danger('移除失败', friendlyError(reason, '请刷新后重试。'))
    await load(true)
    const fresh = inventory.value?.items.find((item) => item.id === host.id)
    if (selected.value?.id !== host.id) {
      // Removed from the row menu: the manage dialog is not showing this host.
    } else if (fresh) {
      selected.value = fresh
      editResourceVersion.value = fresh.resourceVersion
      editName.value = fresh.name
    } else {
      manageOpen.value = false
      selected.value = undefined
    }
  } finally {
    deleting.value = false
  }
}

async function refreshHost(host: ClusterHost): Promise<void> {
  if (host.polling) return
  try {
    const queued = await api.cluster.refresh(host.id)
    upsertHost(queued)
    const timer = window.setTimeout(async () => {
      delayedRefreshes.delete(timer)
      await load(true)
    }, 1_200)
    delayedRefreshes.add(timer)
  } catch (reason) {
    toast.danger('刷新失败', friendlyError(reason, '请稍后重试。'))
  }
}

function upsertHost(host: ClusterHost): void {
  if (!inventory.value) return
  const index = inventory.value.items.findIndex((item) => item.id === host.id)
  // Individual mutation responses contain raw telemetry, not center accounting.
  if (index >= 0) inventory.value.items[index] = { ...host, trafficPeriod: host.trafficPeriod ?? inventory.value.items[index]?.trafficPeriod }
  else inventory.value.items.unshift(host)
  inventory.value.total = inventory.value.items.length
}

const hostMenu = ref<InstanceType<typeof ClusterHostContextMenu>>()

function openHostMenu(request: {
  host: ClusterHost
  x: number
  y: number
  anchor: Element | null
  opener?: HTMLElement | null
  origin: ContextMenuFocusOrigin
}): void {
  void hostMenu.value?.open({ ...request, address: displayHostAddress(request.host) })
}

function onHostContextMenu(event: MouseEvent, host: ClusterHost): void {
  // Shift+right-click and the panel address link keep the browser's own menu.
  if (event.shiftKey) return
  if (event.target instanceof Element && event.target.closest('a.cluster-card__origin')) return
  event.preventDefault()
  const anchor = event.currentTarget instanceof Element ? event.currentTarget : null
  const rect = anchor?.getBoundingClientRect()
  const origin = contextMenuFocusOrigin(event)
  // Some keyboard-initiated contextmenu events carry no pointer position.
  const unpositioned = event.clientX === 0 && event.clientY === 0 && Boolean(rect)
  openHostMenu({
    host,
    x: unpositioned ? rect!.left + 24 : event.clientX,
    y: unpositioned ? rect!.top + 24 : event.clientY,
    anchor,
    // Escape returns to the control that had focus when the key opened the menu.
    opener: origin === 'keyboard' && event.target instanceof HTMLElement ? event.target : null,
    origin,
  })
}

function onHostMenuButton(event: MouseEvent, host: ClusterHost): void {
  const button = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  if (hostMenu.value?.isOpen && hostMenu.value.hostId === host.id) {
    hostMenu.value.close(true)
    return
  }
  const rect = button?.getBoundingClientRect()
  openHostMenu({
    host,
    x: rect ? rect.right : event.clientX,
    y: rect ? rect.bottom + 4 : event.clientY,
    anchor: button,
    opener: button,
    origin: contextMenuFocusOrigin(event),
  })
}

async function onHostMenuSelect(action: ClusterHostMenuAction, menuHost: ClusterHost): Promise<void> {
  // The inventory refreshes while the menu is open; act on the current record.
  const host = inventory.value?.items.find((item) => item.id === menuHost.id)
  if (!host) return
  if (action === 'open-panel') openPanel(host)
  else if (action === 'history') void router.push(clusterHostMonitoringRoute(host, 'cpu'))
  else if (action === 'terminal') void router.push(clusterHostTerminalRoute(host))
  else if (action === 'files') void router.push(clusterHostFilesRoute(host))
  else if (action === 'refresh') await refreshHost(host)
  else if (action === 'manage') openManage(host)
  else if (action === 'copy-address') {
    const address = displayHostAddress(host)
    if (address) await copyToClipboard(address, '地址已复制', '请手动选择地址复制。')
  } else if (action === 'remove') await removeHost(host)
}

function openPanel(host: ClusterHost): void {
  if (host.kind === 'light_node') return
  if (
    !host.isLocal &&
    host.transportSecurity === 'e2e_http' &&
    !window.confirm(t('cluster.confirm.openHttpPanel'))
  ) {
    return
  }
  window.open(panelURL(host), '_blank', 'noopener,noreferrer')
}

function displayHostAddress(host: ClusterHost): string {
  if (host.kind !== 'light_node') {
    return host.isLocal ? window.location.origin : host.origin
  }
  const network = host.lastSnapshot?.telemetry.publicNetwork
  return [network?.ipv4, network?.ipv6]
    .map((address) => address?.trim())
    .filter((address): address is string => Boolean(address))
    .join(' · ')
}

function panelURL(host: ClusterHost): string {
  return clusterHostPanelURL(host)
}

function transportSecurityLabel(host: ClusterHost): string {
  if (host.isLocal) return '本机 Agent'
  if (host.kind === 'light_node') return '轻量节点'
  return host.transportSecurity === 'e2e_http' ? '加密直连' : 'HTTPS'
}

function transportSecurityDescription(host: ClusterHost): string {
  if (host.isLocal) return '本机通过 Unix Socket 读取 Agent 摘要'
  if (host.kind === 'light_node') return '低权限 Agent 主动通过 HTTPS 上报只读主机摘要'
  if (host.transportSecurity === 'e2e_http') {
    return '集群监控数据端到端加密；普通浏览器管理页面仍是 HTTP'
  }
  return '验证目标证书并通过 TLS 加密集群连接'
}

function onVisibilityChange(): void {
  if (!document.hidden && windowActive.value) void load(true)
}

onMounted(() => {
  restoreViewMode()
  restoreHostOrder()
  if (windowActive.value) {
    void load()
    pollTimer = window.setInterval(() => {
      if (!document.hidden && windowActive.value) void load(true)
    }, 15_000)
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
})

watch(windowActive, (active) => {
  if (!active) {
    loadController?.abort()
    if (pollTimer) window.clearInterval(pollTimer)
    pollTimer = undefined
    return
  }
  void load(Boolean(inventory.value))
  if (!pollTimer) {
    pollTimer = window.setInterval(() => {
      if (!document.hidden && windowActive.value) void load(true)
    }, 15_000)
  }
})

onBeforeUnmount(() => {
  shareSequence++; shareController?.abort()
  loadController?.abort()
  if (pollTimer) window.clearInterval(pollTimer)
  stopLightEnrollmentWatch()
  stopLightBatchEnrollmentWatch()
  delayedRefreshes.forEach((timer) => window.clearTimeout(timer))
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <div class="page cluster-page">
    <section class="cluster-hero" aria-label="集群概况与操作">
      <div class="cluster-stats">
        <div><strong>{{ inventory?.total || 0 }}</strong><span>全部节点</span></div>
        <div><strong>{{ onlineCount }}</strong><span>在线</span></div>
        <div><strong>{{ attentionCount }}</strong><span>需关注</span></div>
        <div><strong>{{ inventory?.maxHosts || 100 }}</strong><span>远程上限</span></div>
        <ClusterRemainingValue v-if="inventory?.items.length" :hosts="inventory.items" :details="inventory.hostDetails || {}" @manage="openManage" />
      </div>
      <div class="cluster-hero__actions">
        <button
          class="icon-button"
          type="button"
          :disabled="refreshing"
          title="刷新集群状态"
          aria-label="刷新集群状态"
          @click="load(true)"
        >
          <RefreshCw :size="15" :class="{ spin: refreshing }" />
        </button>
        <button class="button button--secondary button--small" type="button" @click="settingsOpen = true">
          <Settings :size="15" /> 集群设置
        </button>
        <button class="button button--secondary button--small" type="button" @click="openAccess">
          <KeyRound :size="15" /> 接入授权
        </button>
        <button class="button button--primary button--small cluster-hero__add" type="button" @click="openAdd">
          <Plus :size="15" /> 添加主机
        </button>
      </div>
    </section>

    <div v-if="refreshWarning" class="inline-alert inline-alert--warning" role="status">
      {{ refreshWarning }}
    </div>

    <div v-if="inventory?.items.length" class="cluster-toolbar-block">
      <div class="cluster-toolbar">
        <label class="cluster-search">
          <Server :size="17" />
          <input
            v-model="search"
            type="search"
            aria-label="搜索集群主机"
            placeholder="搜索名称、系统、地区或运营商…"
          />
        </label>
        <div class="cluster-toolbar__controls">
          <div class="cluster-sort" role="group" aria-label="临时主机排序">
            <ClusterTemporarySortMenu
              v-model="temporarySortKey"
              :title="temporarySortKey === 'price' ? t('cluster.details.priceSortHint') : undefined"
              @update:model-value="onTemporarySortChange"
              :options="temporarySortOptions"
              :label="phrase('临时排序方式')"
              :prefix="phrase('临时排序')"
            />
            <button
              type="button"
              :disabled="!temporarySortActive"
              :title="temporarySortDirectionLabel"
              :aria-label="temporarySortDirectionLabel"
              @click="temporarySortDirection = temporarySortDirection === 'desc' ? 'asc' : 'desc'"
            >
              <ArrowDown v-if="temporarySortDirection === 'desc'" :size="15" />
              <ArrowUp v-else :size="15" />
            </button>
          </div>
          <div class="cluster-view-switch" role="group" aria-label="主机排列方式">
            <button
              type="button"
              :class="{ 'is-active': viewMode === 'list' }"
              :aria-pressed="viewMode === 'list'"
              title="行列表"
              @click="setViewMode('list')"
            >
              <LayoutList :size="15" /> 列表
            </button>
            <button
              type="button"
              :class="{ 'is-active': viewMode === 'card' }"
              :aria-pressed="viewMode === 'card'"
              title="卡片排列"
              @click="setViewMode('card')"
            >
              <LayoutGrid :size="15" /> 卡片
            </button>
            <button
              type="button"
              :class="{ 'is-active': viewMode === 'globe' }"
              :aria-pressed="viewMode === 'globe'"
              title="地球展示"
              @click="setViewMode('globe')"
            >
              <Globe2 :size="15" /> 地球
            </button>
          </div>
        </div>
      </div>
    </div>

    <LoadingState v-if="loading" title="正在读取集群主机…" />
    <ErrorState v-else-if="loadError && !inventory" :message="loadError" @retry="load()" />
    <EmptyState
      v-else-if="!inventory?.items.length"
      title="尚未添加主机"
      description="先在目标 KPanel 生成一次性授权码，再将它添加到当前面板。"
    >
      <button class="button button--primary" type="button" @click="openAdd">
        <Plus :size="16" /> 添加第一台主机
      </button>
    </EmptyState>
    <EmptyState
      v-else-if="!filteredHosts.length"
      title="没有匹配的主机"
      description="请清除搜索词后重试。"
    />

    <ClusterGlobe
      v-else-if="viewMode === 'globe'"
      :hosts="filteredHosts"
      :searchable="false"
      :aria-busy="refreshing"
      @manage="openManage"
      @open-panel="openPanel"
    />

    <section
      v-else
      class="cluster-grid"
      :class="`is-${viewMode}`"
      :aria-busy="refreshing || hostOrderSaving"
      :aria-label="viewMode === 'list' ? '集群主机行列表' : '集群主机卡片列表'"
      :tabindex="viewMode === 'list' ? 0 : undefined"
    >
      <article
        v-for="host in filteredHosts"
        :key="host.id"
        class="cluster-card"
        :class="[`is-state-${hostStateTone(host)}`, { 'is-drag-over': dragOverHostId === host.id }]"
        @dragenter.prevent="dragOverHostId = host.id"
        @dragover.prevent
        @drop.prevent="dropHost(host.id)"
        @contextmenu="onHostContextMenu($event, host)"
      >
        <header class="cluster-card__header">
          <button
            class="cluster-card__drag"
            type="button"
            :draggable="!search.trim() && !temporarySortActive && !hostOrderSaving"
            :disabled="Boolean(search.trim()) || temporarySortActive || hostOrderSaving"
            :title="hostOrderControlTitle"
            :aria-label="`调整 ${host.name} 的显示顺序`"
            @dragstart="startHostDrag($event, host.id)"
            @dragend="finishHostDrag"
            @keydown.up.prevent="moveHost(host.id, -1)"
            @keydown.down.prevent="moveHost(host.id, 1)"
          >
            <GripVertical :size="15" />
          </button>
          <ClusterHostSystemInfo class="cluster-card__system" :system="host.lastSnapshot?.telemetry" />
          <div class="cluster-card__identity">
            <span class="cluster-card__title">
              <ClusterHostRegionInfo
                v-if="host.lastSnapshot"
                class="cluster-card__region"
                :location="host.lastSnapshot.telemetry.publicNetwork"
              />
              <strong>{{ host.name }}</strong>
              <em v-if="host.isLocal" class="cluster-card__local">本机</em>
              <em v-else-if="host.kind === 'light_node'" class="cluster-card__transport is-light_node">
                轻量节点
              </em>
              <em
                v-else
                class="cluster-card__transport"
                :class="`is-${host.transportSecurity}`"
                :title="transportSecurityDescription(host)"
              >
                {{ transportSecurityLabel(host) }}
              </em>
              <StatusBadge :status="host.state" subtle />
            </span>
            <a
              v-if="host.kind !== 'light_node' && (host.isLocal || host.transportSecurity === 'tls')"
              class="cluster-card__origin"
              :href="panelURL(host)"
              :title="displayHostAddress(host)"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ displayHostAddress(host) }} <ArrowUpRight :size="12" />
            </a>
            <button
              v-else-if="host.kind !== 'light_node'"
              class="cluster-card__origin"
              type="button"
              :title="transportSecurityDescription(host)"
              @click="openPanel(host)"
            >
              {{ displayHostAddress(host) }} <ArrowUpRight :size="12" />
            </button>
            <span
              v-else
              class="cluster-card__origin cluster-card__origin--static"
              :title="displayHostAddress(host) || phrase('公网 IP 未获取')"
            >
              {{ displayHostAddress(host) || phrase('公网 IP 未获取') }}
            </span>
            <ClusterHostDetails :details="inventory?.hostDetails?.[host.id]" />
          </div>
          <span class="cluster-card__actions">
            <button
              class="icon-button icon-button--small"
              type="button"
              :disabled="host.polling"
              :aria-label="`刷新 ${host.name}`"
              @click="refreshHost(host)"
            >
              <LoaderCircle v-if="host.polling" class="spin" :size="15" />
              <RefreshCw v-else :size="15" />
            </button>
            <button
              class="icon-button icon-button--small"
              type="button"
              aria-haspopup="menu"
              :title="phrase('更多操作')"
              :aria-label="`${phrase('更多操作')} · ${host.name}`"
              @click="onHostMenuButton($event, host)"
            >
              <EllipsisVertical :size="15" />
            </button>
          </span>
        </header>

        <div v-if="host.lastSnapshot" class="cluster-card__metrics">
          <RouterLink class="cluster-metric-link" :to="clusterHostMonitoringRoute(host, 'cpu')" :title="phrase('查看历史趋势')" :aria-label="`${phrase('查看历史趋势')} · ${host.name} · CPU`">
            <span><Gauge :size="14" /> CPU</span>
            <strong>{{ formatPercent(host.lastSnapshot.telemetry.cpu.usagePercent) }}</strong>
            <i
              role="progressbar"
              aria-label="CPU 使用率"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="clampPercent(host.lastSnapshot.telemetry.cpu.usagePercent)"
              :class="`is-${usageTone(host.lastSnapshot.telemetry.cpu.usagePercent)}`"
            >
              <b :style="{ width: `${clampPercent(host.lastSnapshot.telemetry.cpu.usagePercent)}%` }" />
            </i>
            <small>{{ host.lastSnapshot.telemetry.cpu.cores }} 核</small>
          </RouterLink>
          <RouterLink class="cluster-metric-link" :to="clusterHostMonitoringRoute(host, 'memory')" :title="phrase('查看历史趋势')" :aria-label="`${phrase('查看历史趋势')} · ${host.name} · ${phrase('内存')}`">
            <span><MemoryStick :size="14" /> 内存</span>
            <strong>{{ formatPercent(host.lastSnapshot.telemetry.memory.usagePercent) }}</strong>
            <i
              role="progressbar"
              aria-label="内存使用率"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="clampPercent(host.lastSnapshot.telemetry.memory.usagePercent)"
              :class="`is-${usageTone(host.lastSnapshot.telemetry.memory.usagePercent)}`"
            >
              <b :style="{ width: `${clampPercent(host.lastSnapshot.telemetry.memory.usagePercent)}%` }" />
            </i>
            <small>{{ formatCapacityPair(host.lastSnapshot.telemetry.memory.usedBytes, host.lastSnapshot.telemetry.memory.totalBytes) }}</small>
          </RouterLink>
          <div v-if="hostDiskState(host).volumes.length > 1" class="cluster-metric-slot">
            <RouterLink
              class="cluster-metric-link cluster-metric-link--has-switcher"
              :to="clusterHostMonitoringRoute(host, 'disk')"
              :title="hostDiskHoverSummary(host) || phrase('查看历史趋势')"
              :aria-label="`${phrase('查看历史趋势')} · ${host.name} · ${hostDiskLabel(host)}`"
            >
              <span class="cluster-metric-disk-heading" :title="hostDiskMeta(host) || undefined">
                <HardDrive :size="14" />
                <em class="cluster-metric-disk-name">{{ hostDiskLabel(host) }}</em>
              </span>
              <strong>{{ formatPercent(hostDiskState(host).usagePercent) }}</strong>
              <i
                role="progressbar"
                aria-label="磁盘使用率"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="clampPercent(hostDiskState(host).usagePercent)"
                :class="`is-${usageTone(hostDiskState(host).usagePercent)}`"
              >
                <b :style="{ width: `${clampPercent(hostDiskState(host).usagePercent)}%` }" />
              </i>
              <small>{{ formatCapacityPair(hostDiskState(host).usedBytes, hostDiskState(host).totalBytes) }}</small>
            </RouterLink>
            <DiskSwitcherMenu
              class="cluster-metric-slot__switcher"
              :disks="hostDiskState(host).volumes"
              :model-value="hostDiskState(host).activeKey"
              :system-label="phrase('磁盘')"
              variant="compact"
              :trigger-title="hostDiskHoverSummary(host)"
              @update:model-value="selectHostDisk(host.id, $event)"
            />
          </div>
          <RouterLink v-else class="cluster-metric-link" :to="clusterHostMonitoringRoute(host, 'disk')" :title="phrase('查看历史趋势')" :aria-label="`${phrase('查看历史趋势')} · ${host.name} · ${phrase('磁盘')}`">
            <span><HardDrive :size="14" /> 磁盘</span>
            <strong>{{ formatPercent(host.lastSnapshot.telemetry.disk.usagePercent) }}</strong>
            <i
              role="progressbar"
              aria-label="磁盘使用率"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="clampPercent(host.lastSnapshot.telemetry.disk.usagePercent)"
              :class="`is-${usageTone(host.lastSnapshot.telemetry.disk.usagePercent)}`"
            >
              <b :style="{ width: `${clampPercent(host.lastSnapshot.telemetry.disk.usagePercent)}%` }" />
            </i>
            <small>{{ formatCapacityPair(host.lastSnapshot.telemetry.disk.usedBytes, host.lastSnapshot.telemetry.disk.totalBytes) }}</small>
          </RouterLink>
        </div>

        <div v-if="host.lastSnapshot" class="cluster-card__details">
          <RouterLink class="cluster-metric-link cluster-card__rate" :to="clusterHostMonitoringRoute(host, 'network')" :title="phrase('查看历史趋势')">
            <span class="sr-only">{{ phrase('查看历史趋势') }} · {{ host.name }} · </span>
            <span><Activity :size="14" /> 实时网速</span>
            <strong class="cluster-card__flow is-down" :title="phrase('实时下行')">
              <ArrowDown :size="13" aria-hidden="true" />
              <span class="sr-only">{{ phrase('实时下行') }}</span>
              {{ formatRate(host.lastSnapshot.receiveBytesPerSecond) }}
            </strong>
            <strong class="cluster-card__flow is-up" :title="phrase('实时上行')">
              <ArrowUp :size="13" aria-hidden="true" />
              <span class="sr-only">{{ phrase('实时上行') }}</span>
              {{ formatRate(host.lastSnapshot.transmitBytesPerSecond) }}
            </strong>
          </RouterLink>
          <RouterLink class="cluster-metric-link cluster-card__traffic" :to="clusterHostMonitoringRoute(host, 'network')" :title="phrase('查看历史趋势')">
            <span class="sr-only">{{ phrase('查看历史趋势') }} · {{ host.name }} · </span>
            <span><ArrowDownUp :size="14" /> <ClusterTrafficHeading :period="host.trafficPeriod" :details="inventory?.hostDetails?.[host.id]" /></span>
            <small class="cluster-card__flow is-down" :title="phrase('累计接收')">
              <ArrowDown :size="13" aria-hidden="true" />
              <span class="sr-only">{{ phrase('累计接收') }}</span>
              {{ formatNetworkTrafficCounter(clusterTrafficCounters(host), 'received') }}
            </small>
            <small class="cluster-card__flow is-up" :title="phrase('累计传送')">
              <ArrowUp :size="13" aria-hidden="true" />
              <span class="sr-only">{{ phrase('累计传送') }}</span>
              {{ formatNetworkTrafficCounter(clusterTrafficCounters(host), 'sent') }}
            </small>
          </RouterLink>
          <div class="cluster-card__uptime">
            <span><Clock3 :size="14" /> 运行时间</span>
            <strong>{{ formatDuration(host.lastSnapshot.telemetry.uptimeSeconds) }}</strong>
            <small>延迟 {{ formatHostLatency(host) }}</small>
          </div>
        </div>
        <div v-else class="cluster-card__empty">
          <ShieldCheck :size="20" />
          <div>
            <strong>等待首次主机摘要</strong>
            <small>{{ host.lastError || '配对已完成，后端正在安全轮询。' }}</small>
          </div>
        </div>

        <div v-if="host.lastError" class="cluster-card__warning" role="status">
          {{ host.lastError }}
        </div>

        <footer class="cluster-card__footer">
          <span>
            最近在线 {{ relativeTime(host.lastSuccessAt) }}
            <small v-if="host.lastSnapshot">采集于 {{ formatDateTime(host.lastSnapshot.receivedAt) }}</small>
          </span>
          <div>
            <button
              class="button button--ghost button--small"
              type="button"
              @click="openManage(host)"
            >
              <Pencil :size="14" /> 管理
            </button>
            <button
              v-if="host.kind !== 'light_node'"
              class="button button--primary button--small"
              type="button"
              @click="openPanel(host)"
            >
              {{ host.isLocal ? '当前面板' : '打开面板' }} <ArrowUpRight :size="14" />
            </button>
          </div>
        </footer>
      </article>
    </section>



    <ModalDialog
      :open="addOpen"
      :title="phrase('添加 KPanel 主机')"
      :description="addModalDescription"
      :size="addMode === 'batch' ? 'medium' : 'small'"
      @close="closeAdd"
    >
      <div class="cluster-add-mode" role="tablist" :aria-label="phrase('添加方式')">
        <button
          class="button"
          :class="addMode === 'single' ? 'button--primary is-active' : 'button--secondary'"
          type="button"
          role="tab"
          :aria-selected="addMode === 'single'"
          @click="setAddMode('single')"
        >
          <Server :size="16" /> {{ phrase('单台添加') }}
        </button>
        <button
          class="button"
          :class="addMode === 'batch' ? 'button--primary is-active' : 'button--secondary'"
          type="button"
          role="tab"
          :aria-selected="addMode === 'batch'"
          @click="setAddMode('batch')"
        >
          <Copy :size="16" /> {{ phrase('批量接入') }}
        </button>
      </div>
      <form
        v-if="addMode === 'single'"
        id="cluster-add-form"
        class="form-stack"
        autocomplete="off"
        data-form-type="other"
        @submit.prevent="addHost"
      >
        <label class="field">
          {{ phrase('主机名称（可选）') }}
          <input
            v-model="addForm.name"
            name="cluster-host-label"
            maxlength="80"
            :placeholder="phrase('例如：香港生产机')"
            autocomplete="off"
            data-1p-ignore
            data-lpignore="true"
          />
          <small>{{ phrase('留空时使用目标主机名。') }}</small>
        </label>
        <label class="field">
          {{ phrase('接入凭据') }}
          <textarea
            ref="addAccessInput"
            v-model="addForm.accessCredential"
            name="cluster-access-credential"
            rows="4"
            :required="!lightEnrollmentConnected"
            maxlength="1600"
            :placeholder="phrase('在目标 KPanel 一键复制，然后完整粘贴到这里')"
            autocomplete="one-time-code"
            autocapitalize="off"
            spellcheck="false"
            data-1p-ignore
            data-lpignore="true"
            data-bwignore
            aria-describedby="cluster-origin-help"
            :aria-invalid="originError || originAssessment.mode === 'invalid' ? 'true' : undefined"
            @input="originError = ''"
          />
          <small
            id="cluster-origin-help"
            class="cluster-origin-help"
            :class="{
              'is-danger': originError || originAssessment.mode === 'invalid',
              'is-secure':
                !originError && ['tls', 'e2e_http'].includes(originAssessment.mode),
            }"
            :role="originError || originAssessment.mode === 'invalid' ? 'alert' : undefined"
          >
            {{ phrase(
              originError ||
              (parsedAccessCredential
                ? originAssessment.message
                : '凭据同时包含主机 URL 与一次性授权码，不会保存到浏览器或审计日志。')
            ) }}
          </small>
        </label>
        <section class="cluster-light-enrollment">
          <div>
            <Server :size="17" />
            <span>
              <strong>{{ phrase('非面板 Linux / Windows 主机') }}</strong>
              <small>{{ phrase('无需 Docker；Linux 以 root、Windows 以管理员 PowerShell 执行命令，接入实时与历史监控、文件管理（含写入与删除）和命令行终端。') }}</small>
            </span>
          </div>
          <label class="field">
            {{ phrase('节点系统') }}
            <select v-model="lightPlatform" :aria-label="phrase('节点系统')"><option value="linux">Linux</option><option value="windows">Windows / PowerShell</option></select>
          </label>
          <button
            v-if="!lightEnrollment"
            class="button button--secondary button--small"
            type="button"
            :disabled="generatingLightEnrollment"
            @click="createLightEnrollment()"
          >
            <LoaderCircle v-if="generatingLightEnrollment" class="spin" :size="14" />
            <Plus v-else :size="14" /> {{ phrase('生成接入命令') }}
          </button>
          <div v-if="lightEnrollment" class="cluster-light-enrollment__command">
            <pre v-if="lightCommand">{{ lightCommand }}</pre>
            <p v-else role="status">{{ phrase('当前版本未提供 Windows 安装器，请升级中心。') }}</p>
            <button class="button button--secondary button--small" type="button" :disabled="!lightCommand" @click="copyLightEnrollment">
              <Copy :size="14" /> {{ phrase('复制命令') }}
            </button>
            <button
              class="button button--ghost button--small"
              type="button"
              :disabled="generatingLightEnrollment"
              @click="createLightEnrollment()"
            >
              <LoaderCircle v-if="generatingLightEnrollment" class="spin" :size="14" />
              <RefreshCw v-else :size="14" /> {{ phrase('重新生成') }}
            </button>
            <small>{{ phrase(`一次性命令，${formatDateTime(lightEnrollment.expiresAt)} 前有效。`) }}</small>
            <small class="cluster-light-enrollment__status" role="status">
              {{ phrase(
                lightEnrollmentState === 'connected'
                  ? '连接成功，已收到轻量节点的首次状态上报。'
                  : lightEnrollmentState === 'registered'
                    ? '节点身份已创建，正在等待首次状态上报…'
                    : lightEnrollmentState === 'expired'
                      ? '命令已过期，请重新生成。'
                      : '复制命令并在目标节点以管理员身份执行，连接成功后这里会自动更新。'
              ) }}
            </small>
          </div>
        </section>
      </form>
      <form
        v-else
        id="cluster-batch-add-form"
        class="form-stack cluster-light-batch"
        autocomplete="off"
        data-form-type="other"
        @submit.prevent="createLightBatchEnrollment"
      >
        <div class="cluster-light-batch__fields">
          <label class="field">
            {{ phrase('名称前缀（可选）') }}
            <input
              v-model="lightBatchForm.namePrefix"
              name="cluster-light-batch-prefix"
              maxlength="40"
              :placeholder="phrase('例如：香港')"
              autocomplete="off"
            />
            <small>{{ phrase('节点会显示为“前缀 · 主机名”，便于按机房或用途识别。') }}</small>
          </label>
          <label class="field">
            {{ phrase('最多接入') }}
            <input
              v-model.number="lightBatchForm.maxUses"
              name="cluster-light-batch-max-uses"
              type="number"
              min="1"
              max="100"
              required
              inputmode="numeric"
            />
            <small>{{ phrase('单条授权最多 100 台；已有远程主机仍占用总名额。') }}</small>
          </label>
          <label class="field">
            {{ phrase('有效期') }}
            <select v-model.number="lightBatchForm.expiresInSeconds" name="cluster-light-batch-expiry">
              <option :value="3600">{{ phrase('1 小时') }}</option>
              <option :value="86400">{{ phrase('24 小时') }}</option>
              <option :value="604800">{{ phrase('7 天') }}</option>
            </select>
            <small>{{ phrase(`当前主机列表还可接入 ${remainingHostCapacity} 台。`) }}</small>
          </label>
        </div>

        <label class="field">
            {{ phrase('节点系统') }}
            <select v-model="lightPlatform" :aria-label="phrase('节点系统')"><option value="linux">Linux</option><option value="windows">Windows / PowerShell</option></select>
          </label>
        <section v-if="lightBatchEnrollment" class="cluster-light-batch__command" aria-live="polite">
          <div>
            <ShieldCheck :size="18" />
            <span>
              <strong>{{ phrase('批量命令已生成') }}</strong>
              <small>{{ phrase('命令只在本次生成后展示；复制后可在每台目标机以管理员身份执行。') }}</small>
            </span>
          </div>
          <pre v-if="lightBatchCommand">{{ lightBatchCommand }}</pre>
          <p v-else role="status">{{ phrase('当前版本未提供 Windows 安装器，请升级中心。') }}</p>
          <small>
            {{ phrase(`最多 ${lightBatchEnrollment.maxUses} 台 · ${formatDateTime(lightBatchEnrollment.expiresAt)} 前有效。`) }}
          </small>
        </section>

        <section class="cluster-light-batch__active">
          <header>
            <span>
              <strong>{{ phrase('有效的批量授权') }}</strong>
              <small>{{ phrase('撤销只阻止新节点接入，已经接入的节点不受影响。') }}</small>
            </span>
            <button
              class="icon-button icon-button--small"
              type="button"
              :aria-label="phrase('刷新批量授权')"
              :disabled="lightBatchEnrollmentsLoading"
              @click="loadLightBatchEnrollments()"
            >
              <RefreshCw :size="15" :class="{ spin: lightBatchEnrollmentsLoading }" />
            </button>
          </header>
          <p v-if="lightBatchEnrollmentsError" class="cluster-light-batch__error" role="alert">
            {{ phrase(lightBatchEnrollmentsError) }}
          </p>
          <p v-else-if="lightBatchEnrollmentsLoading && !lightBatchEnrollments.length" class="cluster-light-batch__empty">
            {{ phrase('正在读取批量授权…') }}
          </p>
          <p v-else-if="!lightBatchEnrollments.length" class="cluster-light-batch__empty">
            {{ phrase('暂无有效的批量授权。') }}
          </p>
          <template v-else>
            <article v-for="enrollment in lightBatchEnrollments" :key="enrollment.id">
              <span>
                <strong>{{ enrollment.namePrefix || phrase('无名称前缀') }}</strong>
                <small>{{ phrase(`已使用 ${enrollment.usedCount} / ${enrollment.maxUses}`) }}</small>
                <small>{{ phrase(`${formatDateTime(enrollment.expiresAt)} 到期`) }}</small>
              </span>
              <button
                class="button button--ghost button--small"
                type="button"
                :disabled="Boolean(revokingLightBatchEnrollmentID)"
                @click="revokeLightBatchEnrollment(enrollment)"
              >
                <LoaderCircle v-if="revokingLightBatchEnrollmentID === enrollment.id" class="spin" :size="14" />
                <Trash2 v-else :size="14" />
                {{ phrase('撤销') }}
              </button>
            </article>
          </template>
        </section>
      </form>
      <template #footer>
        <button
          class="button button--secondary"
          type="button"
          :disabled="adding || generatingLightBatchEnrollment || Boolean(revokingLightBatchEnrollmentID)"
          @click="closeAdd"
        >{{ phrase('取消') }}</button>
        <button
          v-if="addMode === 'single'"
          class="button button--primary"
          type="submit"
          form="cluster-add-form"
          :disabled="adding || !canSubmitAdd"
        >
          <LoaderCircle v-if="adding" class="spin" :size="16" />
          <Plus v-else :size="16" />
          {{ phrase(lightEnrollmentPrimaryLabel) }}
        </button>
        <button
          v-else-if="!lightBatchEnrollment"
          class="button button--primary"
          type="submit"
          form="cluster-batch-add-form"
          :disabled="generatingLightBatchEnrollment"
        >
          <LoaderCircle v-if="generatingLightBatchEnrollment" class="spin" :size="16" />
          <Plus v-else :size="16" />
          {{ phrase(generatingLightBatchEnrollment ? '正在生成…' : '生成批量命令') }}
        </button>
        <button
          v-else
          class="button button--primary"
          type="button"
          @click="lightBatchCommandCopied ? closeAdd() : copyLightBatchEnrollment()"
        >
          <Check v-if="lightBatchCommandCopied" :size="16" />
          <Copy v-else :size="16" />
          {{ phrase(lightBatchCommandCopied ? '完成' : '复制命令') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="accessOpen"
      :title="phrase('本机接入授权')"
      :description="phrase('其他 KPanel 可按授权范围读取摘要、打开远程终端和管理文件（含写入与删除）；授权可随时撤销。')"
      size="medium"
      @close="closeAccess"
    >
      <div class="cluster-access">
        <section class="cluster-access__code">
          <div>
            <KeyRound :size="20" />
            <span>
              <strong>{{ phrase('本机接入凭据') }}</strong>
              <small>{{ phrase('同时包含当前主机 URL 与一次性授权码；5 分钟内只能使用一次，权限包含摘要读取、远程终端和文件管理（含写入与删除）。') }}</small>
            </span>
          </div>
          <button
            v-if="!pairingCode"
            class="button button--primary"
            type="button"
            :disabled="generatingCode"
            @click="createPairingCode"
          >
            <LoaderCircle v-if="generatingCode" class="spin" :size="16" />
            <KeyRound v-else :size="16" /> {{ phrase('生成接入凭据') }}
          </button>
          <div v-else class="cluster-access__token">
            <pre>{{ accessCredentialText }}</pre>
            <button
              class="button button--secondary button--small"
              type="button"
              :aria-label="phrase('复制完整接入凭据')"
              @click="copyAccessCredential"
            >
              <Copy :size="14" /> {{ phrase('复制接入凭据') }}
            </button>
            <small>{{ phrase(`到期时间：${formatDateTime(pairingCode.expiresAt)}`) }}</small>
          </div>
        </section>

        <section class="cluster-access__controllers">
          <header>
            <div>
                <strong>{{ phrase('已授权控制端') }}</strong>
                <small>{{ phrase('这里列出可访问本机的 KPanel，并按每个控制端的实际授权显示权限；授权可随时撤销。') }}</small>
            </div>
            <button
              class="icon-button icon-button--small"
              type="button"
              :aria-label="phrase('刷新已授权控制端')"
              :disabled="controllersLoading"
              @click="loadControllers"
            >
              <RefreshCw :size="14" :class="{ spin: controllersLoading }" />
            </button>
          </header>
          <p v-if="controllersLoading && !controllers.length">{{ phrase('正在读取授权列表…') }}</p>
          <p v-else-if="!controllers.length">{{ phrase('暂无已授权控制端。') }}</p>
          <template v-else>
            <article v-for="controller in controllers" :key="controller.id">
              <span>
                <strong>{{ controller.name || phrase('未命名 KPanel') }}</strong>
                <code>{{ controller.fingerprint }}</code>
                <small>{{ phrase(controllerCapabilitySummary(controller.scope)) }}</small>
                <small>
                  {{ phrase(`授权于 ${formatDateTime(controller.createdAt)} · 最近访问 ${relativeTime(controller.lastSeenAt)}`) }}
                </small>
              </span>
              <div class="cluster-access__controller-actions">
                <button
                  v-if="controller.fileRelayConfigurable"
                  class="button button--secondary button--small"
                  type="button"
                  :disabled="controllerFileRelayBusy === controller.id"
                  @click="toggleControllerFileRelay(controller)"
                >
                  {{ phrase(controllerFileRelayEnabled(controller) ? '停用文件管理' : '允许文件管理') }}
                </button>
                <button
                  class="icon-button icon-button--small icon-button--danger"
                  type="button"
                  :aria-label="phrase(`撤销 ${controller.name || '控制端'} 授权`)"
                  @click="revokeController(controller)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </article>
          </template>
        </section>
      </div>
    </ModalDialog>

    <ModalDialog
      :open="manageOpen"
      :title="selected ? phrase(`管理 ${selected.name}`) : phrase('管理主机')"
      :description="
        selected?.isLocal
          ? phrase('修改本机在集群列表中的显示名称；本机节点始终保留。')
          : phrase('修改仅影响当前中心端显示；移除不会停止目标主机业务。')
      "
      size="small"
      @close="closeManage"
    >
      <form v-if="selected" :id="manageFormID" class="form-stack" @submit.prevent="saveHost">
        <label class="field">
          {{ phrase('显示名称') }}
          <input v-model="editName" required maxlength="80" autocomplete="off" :disabled="saving || deleting || enablingMutualFiles" />
        </label>
        <div class="cluster-manage__details form-stack">
          <strong>{{ t('cluster.details.title') }}</strong>
          <div class="field">
            <label :for="`${manageFormID}-expiry`">{{ t('cluster.details.expiresOn') }}</label>
            <input :id="`${manageFormID}-expiry`" v-model="editDetails.expiresOn" type="date" min="0001-01-01" max="9999-12-31" :disabled="saving || deleting || enablingMutualFiles" />
          </div>
          <label class="field">
            {{ t('cluster.details.price') }}
            <input v-model="editDetails.price" maxlength="40" :placeholder="t('cluster.details.pricePlaceholder')" :disabled="saving || deleting || enablingMutualFiles" />
          </label>
          <label class="field">
            {{ t('cluster.details.resetDay') }}
            <input v-model="editDetails.trafficResetDay" type="number" min="1" max="31" step="1" :placeholder="t('cluster.details.resetPlaceholder')" :disabled="saving || deleting || enablingMutualFiles" />
          </label>
          <small>{{ t('cluster.details.hint') }}</small>
        </div>
        <div class="cluster-manage__details cluster-manage__traffic-limits form-stack">
          <strong>{{ t('cluster.traffic.monthly') }}</strong>
          <label class="field">
            {{ t('cluster.traffic.quota') }}
            <input v-model="editDetails.trafficMonthlyQuotaGiB" type="number" min="1" max="1048576" step="1" :placeholder="t('cluster.traffic.quotaPlaceholder')" :disabled="saving || deleting || enablingMutualFiles" />
          </label>
          <label class="field">
            {{ t('cluster.traffic.calculation') }}
            <select v-model="editDetails.trafficCalculation" :disabled="!Number(editDetails.trafficMonthlyQuotaGiB) || saving || deleting || enablingMutualFiles">
              <option v-for="method in (['total', 'sent', 'received', 'max'] as const)" :key="method" :value="method">{{ t(`cluster.traffic.calculation.${method}`) }}</option>
            </select>
          </label>
          <small>{{ t('cluster.traffic.quotaHint') }}</small>
        </div>
        <div class="cluster-manage__details cluster-manage__traffic-limits form-stack">
          <strong>{{ t('cluster.details.trafficLimits') }}</strong>
          <label class="field">
            {{ t('cluster.details.receivedLimit') }}
            <input v-model="editDetails.trafficTotalReceivedThresholdGiB" type="number" min="1" max="1048576" step="1" :placeholder="t('cluster.details.inheritGlobal')" :disabled="saving || deleting || enablingMutualFiles" />
          </label>
          <label class="field">
            {{ t('cluster.details.sentLimit') }}
            <input v-model="editDetails.trafficTotalSentThresholdGiB" type="number" min="1" max="1048576" step="1" :placeholder="t('cluster.details.inheritGlobal')" :disabled="saving || deleting || enablingMutualFiles" />
          </label>
          <small>{{ t('cluster.details.trafficLimitsHint') }}</small>
        </div>
        <ClusterTrafficInterfaces ref="trafficInterfaces" :host="selected" :disabled="saving || deleting || enablingMutualFiles" />
        <p v-if="manageError" class="cluster-manage__details-error" role="alert">{{ manageError }}</p>
        <div class="cluster-manage__identity">
          <template v-if="selected.kind !== 'light_node'">
            <span>{{ phrase('目标地址') }}</span><code>{{ displayHostAddress(selected) }}</code>
          </template>
          <template v-else>
            <span>{{ phrase('公网 IP') }}</span>
            <code :title="displayHostAddress(selected) || phrase('公网 IP 未获取')">
              {{ displayHostAddress(selected) || '--' }}
            </code>
          </template>
          <span>{{ phrase('连接方式') }}</span><code>{{ phrase(transportSecurityLabel(selected)) }}</code>
          <template v-if="selected.kind === 'light_node'">
            <span>{{ phrase('轻量节点') }}</span><span>{{ phrase(lightNodeCapabilitySummary(selected)) }}</span>
          </template>
          <template v-if="selected.peerFingerprint">
            <span>{{ phrase('身份指纹') }}</span><code>{{ selected.peerFingerprint }}</code>
          </template>
          <span>{{ phrase('节点 ID') }}</span><code>{{ selected.remoteNodeId }}</code>
          <span>{{ phrase(selected.kind === 'light_node' ? '节点程序' : 'Panel / Agent') }}</span>
          <code v-if="selected.kind === 'light_node'">{{ selected.panelVersion || selected.lastSnapshot?.telemetry.agentVersion || phrase('未知') }}</code>
          <code v-else>{{ selected.panelVersion || phrase('未知') }} / {{ selected.lastSnapshot?.telemetry.agentVersion || phrase('未知') }}</code>
          <template v-if="mutualFilesHostEligible(selected)">
          <span>{{ phrase('文件互传') }}</span>
            <div
              v-if="selected.mutualFileTransferAvailable"
              class="cluster-manage__mutual-controls"
            >
              <strong class="cluster-manage__mutual-state">
                <Check :size="14" /> {{ phrase('双向文件互传已启用') }}
              </strong>
              <button
                class="button button--ghost button--small cluster-manage__mutual-button"
                type="button"
                :disabled="enablingMutualFiles || saving || deleting"
                @click="enableMutualFiles"
              >
                <LoaderCircle v-if="enablingMutualFiles" class="spin" :size="14" />
                <RefreshCw v-else :size="14" />
                {{ phrase(enablingMutualFiles ? '正在刷新…' : '刷新连接') }}
              </button>
            </div>
            <button
              v-else
              class="button button--secondary button--small cluster-manage__mutual-button"
              type="button"
              :disabled="enablingMutualFiles || saving || deleting"
              @click="enableMutualFiles"
            >
              <LoaderCircle v-if="enablingMutualFiles" class="spin" :size="14" />
              <ShieldCheck v-else :size="14" />
              {{ phrase(enablingMutualFiles ? '正在启用…' : '启用双向文件互传') }}
            </button>
          </template>
        </div>
        <RouterLink class="button button--secondary" :to="{ path: '/activity', query: { tab: 'notifications', host: selected.id } }" @click="closeManage">
          <Bell :size="16" /> {{ phrase('查看通知记录') }}
        </RouterLink>
        <LightNodeHealth v-if="selected.kind === 'light_node'" :health="selected.lightHealth" />
      </form>
      <template #footer>
        <button
          v-if="selected && !selected.isLocal"
          class="button button--danger"
          type="button"
          :disabled="saving || deleting || enablingMutualFiles"
          @click="removeHost()"
        >
          <LoaderCircle v-if="deleting" class="spin" :size="16" />
          <Trash2 v-else :size="16" /> {{ phrase('移除主机') }}
        </button>
        <button class="button button--secondary" type="button" :disabled="saving || deleting || enablingMutualFiles" @click="closeManage">{{ phrase('关闭') }}</button>
        <button
          class="button button--primary"
          type="submit"
          :form="manageFormID"
          :disabled="saving || deleting || enablingMutualFiles || !editName.trim()"
        >
          <LoaderCircle v-if="saving" class="spin" :size="16" />
          <Check v-else :size="16" /> {{ t('cluster.details.save') }}
        </button>
      </template>
    </ModalDialog>

    <ClusterNotificationsDialog :open="settingsOpen" :settings-tab="settingsTab" :busy="settingsBusy" @busy="notificationBusy = $event" @close="closeShare">
      <template #tabs><ClusterSettingsTabs :model-value="settingsTab" :disabled="settingsBusy" @update:model-value="chooseSettingsTab" /></template>
      <section v-show="settingsTab === 'share'" id="cluster-settings-share" role="tabpanel" aria-labelledby="cluster-settings-tab-share">
      <p class="cluster-share__hint">{{ phrase('生成匿名只读页面，向其他人展示当前集群的机器状态。') }}</p>
      <LoadingState v-if="shareLoading" :title="phrase('正在读取分享设置…')" />
      <div v-else-if="shareError" class="cluster-share" role="alert"><p>{{ phrase(shareError) }}</p><button class="button button--secondary" type="button" @click="openShare">{{ phrase('重试') }}</button></div>
      <form v-else-if="shareSettings" id="cluster-share-form" class="cluster-share" @submit.prevent="saveShare">
        <label class="cluster-share__switch">
          <span>
            <strong>{{ phrase('启用公开分享') }}</strong>
            <small>{{ phrase('默认关闭；关闭后现有链接立即返回 404。') }}</small>
          </span>
          <input v-model="shareForm.enabled" type="checkbox" role="switch" />
        </label>

        <label class="field">
          {{ phrase('展示标题') }}
          <input v-model="shareForm.title" maxlength="80" :placeholder="phrase('我的 KPanel 集群')" />
        </label>
        <label class="field">
          {{ phrase('一句话介绍（可选）') }}
          <input
            v-model="shareForm.description"
            maxlength="240"
            :placeholder="phrase('例如：这些是我正在运行的服务器。')"
          />
        </label>

        <label class="cluster-share__switch">
          <span>
            <strong>{{ phrase('按当前面板顺序排列公开页') }}</strong>
            <small>{{ phrase('仅在本次保存时复制；之后调整面板顺序不会改变公开页。') }}</small>
          </span>
          <input v-model="shareForm.applyPanelOrder" type="checkbox" role="switch" />
        </label>

        <ClusterShareThemes />

        <section class="cluster-share__privacy">
          <ShieldCheck :size="19" />
          <span>
            <strong>{{ phrase('公开字段经过白名单过滤') }}</strong>
            <small>{{ phrase('展示名称、状态、地区、系统、资源使用情况及已填写的服务器信息；不公开 IP、面板地址、节点 ID、身份指纹、错误详情、版本或管理入口。') }}</small>
          </span>
        </section>

        <section v-if="shareURL" class="cluster-share__link">
          <span>
            <strong>{{ phrase(shareSettings?.enabled ? '当前公开链接' : '已暂停的公开链接') }}</strong>
            <small>{{ phrase(shareSettings?.enabled ? '任何获得链接的人都可以查看。' : '保存并开启后，此链接恢复访问。') }}</small>
          </span>
          <pre>{{ shareURL }}</pre>
          <div>
            <button class="button button--secondary button--small" type="button" @click="copyShareLink">
              <Copy :size="14" /> {{ phrase('复制链接') }}
            </button>
            <button class="button button--secondary button--small" type="button" @click="previewShare">
              <ArrowUpRight :size="14" /> {{ phrase('预览') }}
            </button>
            <button
              class="button button--ghost button--small"
              type="button"
              :disabled="shareResetting"
              @click="resetShareLink"
            >
              <LoaderCircle v-if="shareResetting" class="spin" :size="14" />
              <RotateCcw v-else :size="14" /> {{ phrase('重置链接') }}
            </button>
          </div>
        </section>
        <p v-else class="cluster-share__hint">{{ phrase('首次开启并保存后生成随机公开链接。') }}</p>
      </form>

      </section>
      <section v-show="settingsTab === 'remote'" id="cluster-settings-remote" role="tabpanel" aria-labelledby="cluster-settings-tab-remote">
        <ClusterRemoteAccessSettings :open="settingsOpen" :active="settingsTab === 'remote'" :form-id="remoteFormID" :hosts="inventory?.items ?? []" @busy="remoteBusy = $event" @ready="remoteReady = $event" @saved="load(true)" />
      </section>
      <template #footer>
        <template v-if="settingsTab === 'share'">
        <button class="button button--secondary" type="button" :disabled="shareSaving" @click="closeShare">{{ phrase('取消') }}</button>
        <button
          class="button button--primary"
          type="submit"
          form="cluster-share-form"
          :disabled="shareLoading || shareSaving || !shareSettings || !!shareError"
        >
          <LoaderCircle v-if="shareSaving" class="spin" :size="16" />
          <Share2 v-else :size="16" />
          {{ phrase(shareSaving ? '正在保存…' : '保存分享设置') }}
        </button>
</template>
        <div v-else class="cluster-settings-actions">
          <span class="cluster-settings-save-hint">{{ phrase('保存后立即生效，重启后保留') }}</span>
          <button class="button button--secondary" type="button" :disabled="settingsBusy" @click="closeShare">{{ phrase('关闭') }}</button>
          <button class="button button--primary" type="submit" :form="remoteFormID" :disabled="!remoteReady || settingsBusy"><LoaderCircle v-if="remoteBusy" class="spin" :size="15" />{{ phrase(remoteBusy ? '正在保存…' : '保存设置') }}</button>
        </div>
      </template>
    </ClusterNotificationsDialog>
    <ClusterHostContextMenu ref="hostMenu" @select="onHostMenuSelect" />
  </div>
</template>

<style scoped>
.cluster-settings-save-hint { margin-right:auto; color:var(--muted); font-size:13px; }
.cluster-settings-actions { display:flex; align-items:center; gap:9px; width:100%; min-width:0; flex-wrap:wrap; }
.cluster-settings-actions .button { flex-shrink:0; white-space:nowrap; }
@media (max-width:480px) { .cluster-settings-save-hint { flex-basis:100%; margin-right:0; } }
.cluster-manage__details {
  padding-block: 1rem;
  border-block: 1px solid var(--border);
}
.cluster-manage__details small { font-size: 0.8125rem; line-height: 1.5; color: var(--text-soft); }
.cluster-manage__traffic-limits .field,
.cluster-manage__traffic-limits input,
.cluster-manage__traffic-limits select { font-size: .875rem; }
.cluster-manage__details-error { color: var(--danger); }
.cluster-page {
  --cluster-accent: #6d5dfc;
  align-content: start;
  gap: 18px;
}

.cluster-hero {
  position: relative;
  display: flex;
  overflow: hidden;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  isolation: isolate;
  gap: 12px 20px;
  padding: 12px 14px;
  background:
    radial-gradient(circle at 86% 0%, color-mix(in srgb, var(--cluster-accent) 10%, transparent), transparent 34%),
    linear-gradient(110deg, color-mix(in srgb, var(--cluster-accent) 6%, var(--surface)) 0%, var(--surface) 58%);
  border: 1px solid color-mix(in srgb, var(--cluster-accent) 22%, var(--border));
  border-radius: 15px;
  box-shadow: var(--shadow-sm);
}

.cluster-hero::before {
  position: absolute;
  z-index: 0;
  top: 50%;
  right: 42px;
  width: 190px;
  height: 190px;
  border: 30px solid color-mix(in srgb, var(--cluster-accent) 7%, transparent);
  border-radius: 50%;
  content: '';
  pointer-events: none;
  transform: translateY(-50%);
}

.cluster-hero > * {
  position: relative;
  z-index: 1;
}

/* Wraps onto its own row once the stats and actions no longer fit side by
   side, instead of overflowing the hero and clipping the refresh button. */
.cluster-hero__actions {
  display: flex;
  flex: 0 1 auto;
  flex-wrap: wrap;
  justify-content: flex-end;
  margin-left: auto;
  gap: 8px;
  white-space: nowrap;
}

.cluster-hero__actions > .button {
  min-height: 40px;
  font-size: max(14px, .875rem);
}

.cluster-stats {
  display: grid;
  min-width: 0;
  flex: 0 1 auto;
  grid-template-columns: repeat(4, minmax(96px, 132px));
}

.cluster-stats div {
  display: grid;
  min-height: 48px;
  padding: 5px 14px;
  place-content: center;
  text-align: center;
  border-left: 1px solid var(--border);
}

.cluster-stats:has(> .cluster-value) { grid-template-columns: repeat(4, minmax(80px, 112px)) minmax(140px, 180px); }

.cluster-stats div:first-child {
  border-left: 0;
}

.cluster-stats strong {
  font-size: 19px;
}

.cluster-stats span {
  margin-top: 2px;
  color: var(--muted);
  font-size: 12px;
}

.cluster-toolbar-block {
  display: grid;
  container: cluster-toolbar / inline-size;
  gap: 8px;
}

.cluster-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cluster-toolbar__controls {
  display: flex;
  flex: 0 0 auto;
  min-width: 0;
  align-items: center;
  justify-content: flex-end;
  margin-left: auto;
  gap: 8px;
}

.cluster-search {
  display: flex;
  flex: 1 1 0;
  min-width: 10.625rem;
  max-width: 32.5rem;
  height: 42px;
  align-items: center;
  gap: 9px;
  padding: 0 13px;
  color: var(--muted);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.cluster-search:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 16%, transparent);
}

.cluster-search input {
  width: 100%;
  color: var(--text);
  background: transparent;
  border: 0;
  outline: 0;
}

.cluster-sort {
  display: inline-flex;
  min-height: 40px;
  align-items: stretch;
  position: relative;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.cluster-sort:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 16%, transparent);
}

.cluster-sort button {
  display: inline-grid;
  width: 40px;
  min-height: 38px;
  place-items: center;
  padding: 0;
  color: var(--muted);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-left: 1px solid var(--border);
}

.cluster-sort button:hover:not(:disabled) {
  color: var(--brand);
  background: var(--brand-soft);
}

.cluster-sort button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.cluster-view-switch {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 3px;
  padding: 3px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.cluster-view-switch button {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  color: var(--muted);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: calc(var(--radius-sm) - 3px);
  font-size: .875rem;
  font-weight: 600;
}

.cluster-view-switch button:hover {
  color: var(--text);
  background: var(--interaction-hover);
}

.cluster-view-switch button.is-active {
  color: var(--brand);
  background: var(--brand-soft);
}

.cluster-grid {
  display: grid;
  container: cluster-layout / inline-size;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 22.5rem), 1fr));
  gap: 16px;
}

.cluster-grid.is-list {
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.cluster-grid.is-list:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.cluster-card {
  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-sm);
  transition: border-color var(--motion-duration-fast) var(--motion-ease-fade), box-shadow var(--motion-duration-fast) var(--motion-ease-fade);
}

/* State accent mirrors the status badge tone; the badge text stays the primary signal. */
.cluster-card::before {
  position: absolute;
  z-index: 1;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--cluster-card-accent, transparent);
  content: '';
  pointer-events: none;
}

.cluster-card.is-state-warning {
  --cluster-card-accent: var(--warning);
}

.cluster-card.is-state-danger {
  --cluster-card-accent: var(--danger);
}

.cluster-card:hover {
  border-color: color-mix(in srgb, var(--brand) 24%, var(--border));
  box-shadow: var(--shadow-md);
}

.cluster-card.is-drag-over {
  border-color: color-mix(in srgb, var(--brand) 56%, var(--border));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 14%, transparent);
}

/* Cards in one row share section tracks, so a wrapped title never pushes its
   meters out of line with the neighbouring cards. */
@supports (grid-template-rows: subgrid) {
  .cluster-grid.is-card {
    row-gap: 0;
  }

  .cluster-grid.is-card .cluster-card {
    display: grid;
    grid-row: span 5;
    grid-template-rows: subgrid;
    row-gap: 0;
    margin-bottom: 16px;
  }

  .cluster-grid.is-card .cluster-card__empty {
    grid-row: 2 / span 2;
  }

  .cluster-grid.is-card .cluster-card__warning {
    grid-row: 4;
  }

  .cluster-grid.is-card .cluster-card__footer {
    grid-row: 5;
  }
}

.cluster-card__header {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 14px 14px 12px 8px;
}

.cluster-card__header :deep(.os-identity__mark) {
  width: 40px;
  height: 40px;
  border-radius: var(--radius);
}

.cluster-card__header :deep(.os-identity__mark svg),
.cluster-card__header :deep(.os-identity__mark img) {
  width: 22px;
  height: 22px;
}

.cluster-card__actions {
  display: inline-flex;
  align-self: start;
  align-items: center;
  gap: 4px;
}

.cluster-card__drag {
  display: grid;
  width: 24px;
  height: 34px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  background: transparent;
  cursor: grab;
}

.cluster-card__drag:hover,
.cluster-card__drag:focus-visible {
  color: var(--brand);
  background: var(--brand-soft);
}

.cluster-card__drag:active {
  cursor: grabbing;
}

.cluster-card__drag:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.cluster-card__identity {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.cluster-card__title {
  display: flex;
  flex-wrap: wrap;
  min-width: 0;
  align-items: center;
  gap: 6px 8px;
}

.cluster-card__title strong {
  min-width: 0;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.cluster-card__title :deep(.country-flag) {
  width: 20px;
  height: 20px;
}

.cluster-card__local,
.cluster-card__transport {
  flex: 0 0 auto;
  padding: 1px 7px;
  font-size: .75rem;
  font-style: normal;
  font-weight: 700;
  line-height: 1.5;
  border-radius: 999px;
}

.cluster-card__local,
.cluster-card__transport.is-tls {
  color: var(--brand);
  background: var(--brand-soft);
  border: 1px solid color-mix(in srgb, var(--brand) 22%, var(--border));
}

.cluster-card__transport.is-e2e_http {
  color: var(--blue);
  background: var(--blue-soft);
  border: 1px solid color-mix(in srgb, var(--blue) 22%, var(--border));
}

.cluster-card__transport.is-light_node {
  color: var(--brand);
  background: var(--brand-soft);
  border: 1px solid color-mix(in srgb, var(--brand) 22%, var(--border));
}

.cluster-card__origin {
  display: inline-flex;
  max-width: 100%;
  justify-self: start;
  align-items: center;
  gap: 4px;
  overflow: hidden;
  color: var(--muted);
  font-size: .8125rem;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cluster-card__origin:is(button) {
  padding: 0;
  cursor: pointer;
  background: transparent;
  border: 0;
}

.cluster-card__origin:is(a, button):hover {
  color: var(--brand);
}

.cluster-origin-help.is-secure {
  color: var(--brand);
}

.cluster-origin-help.is-danger {
  color: var(--danger);
}

.cluster-add-mode {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 16px;
  padding: 4px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.cluster-add-mode .button {
  justify-content: center;
  min-height: 40px;
  font-size: 14px;
}

.cluster-light-batch {
  display: grid;
  gap: 16px;
}

.cluster-light-batch__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.cluster-light-batch__fields .field:last-child {
  grid-column: 1 / -1;
}

.cluster-light-batch__fields small,
.cluster-light-batch__command small,
.cluster-light-batch__active small,
.cluster-light-batch__empty,
.cluster-light-batch__error {
  font-size: 13px;
  line-height: 1.5;
}

.cluster-light-batch__command,
.cluster-light-batch__active {
  display: grid;
  gap: 10px;
  padding: 14px;
  border: 1px solid color-mix(in srgb, var(--brand) 22%, var(--border));
  border-radius: var(--radius-md);
}

.cluster-light-batch__command {
  color: var(--muted);
  background: color-mix(in srgb, var(--brand-soft) 42%, var(--surface));
}

.cluster-light-batch__command > div,
.cluster-light-batch__active header,
.cluster-light-batch__active article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cluster-light-batch__command > div {
  justify-content: flex-start;
}

.cluster-light-batch__command span,
.cluster-light-batch__active span {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.cluster-light-batch__command strong,
.cluster-light-batch__active strong {
  color: var(--text);
  font-size: 14px;
}

.cluster-light-batch__command pre {
  max-height: 150px;
  margin: 0;
  padding: 11px;
  overflow: auto;
  color: var(--brand);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  user-select: all;
}

.cluster-light-batch__active {
  border-color: var(--border);
}

.cluster-light-batch__active article {
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.cluster-light-batch__empty,
.cluster-light-batch__error {
  margin: 0;
  color: var(--muted);
}

.cluster-light-batch__error {
  color: var(--danger);
}

.cluster-light-enrollment {
  display: grid;
  gap: 10px;
  padding: 12px;
  color: var(--muted);
  background: color-mix(in srgb, var(--brand-soft) 42%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--brand) 22%, var(--border));
  border-radius: var(--radius-md);
}

.cluster-light-enrollment > div:first-child {
  display: flex;
  align-items: center;
  gap: 9px;
}

.cluster-light-enrollment span {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 2px;
}

.cluster-light-enrollment strong {
  color: var(--text);
  font-size: 14px;
}

.cluster-light-enrollment small {
  font-size: 13px;
  line-height: 1.45;
}

.cluster-light-enrollment__status {
  color: var(--success);
}

.cluster-light-enrollment__command {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}

.cluster-light-enrollment__command pre {
  min-width: 0;
  margin: 0;
  padding: 9px 10px;
  overflow: auto;
  color: var(--brand);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  user-select: all;
}

.cluster-light-enrollment__command small {
  grid-column: 1 / -1;
}

.cluster-card__metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 0 14px 10px;
}

.cluster-card__metrics > .cluster-metric-link,
.cluster-card__metrics > .cluster-metric-slot > .cluster-metric-link {
  display: grid;
  min-width: 0;
  align-content: start;
  gap: 6px;
  padding: 10px 11px;
  background: var(--surface-subtle);
  border: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
  border-radius: var(--radius);
}

.cluster-metric-slot {
  position: relative;
  display: grid;
  min-width: 0;
}

.cluster-metric-slot__switcher {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
}

.cluster-metric-link--has-switcher .cluster-metric-disk-heading {
  padding-right: 3.5rem;
}

.cluster-metric-disk-name {
  min-width: 0;
  overflow: hidden;
  font-style: normal;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cluster-card__metrics span,
.cluster-card__details > * > span:not(.sr-only) {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 5px;
  color: var(--text-soft);
  font-size: .8125rem;
  line-height: 1.4;
}

.cluster-card__metrics strong {
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.cluster-card__metrics small {
  color: var(--text-soft);
  font-size: .75rem;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.cluster-card__metrics i {
  display: block;
  height: 4px;
  overflow: hidden;
  background: color-mix(in srgb, var(--text-soft) 14%, transparent);
  border-radius: 999px;
}

.cluster-card__metrics b {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, var(--brand), #3bbfa3);
  border-radius: inherit;
  transition: width var(--motion-duration-layout) var(--motion-ease-fade);
}

.cluster-card__metrics i.is-warning b {
  background: var(--warning);
}

.cluster-card__metrics i.is-danger b {
  background: var(--danger);
}

.cluster-card__details {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 0 14px 12px;
}

.cluster-card__details > :is(div, a) {
  display: grid;
  min-width: 0;
  align-content: start;
  gap: 3px;
  padding: 6px 11px;
}

.cluster-card__details strong,
.cluster-card__details small {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 4px;
  font-size: .875rem;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.cluster-card__details strong {
  font-weight: 600;
}

.cluster-card__details small {
  color: var(--text-soft);
}

.cluster-card__uptime small {
  font-size: .8125rem;
}

.cluster-card__flow > svg {
  flex: 0 0 auto;
}

.cluster-card__flow.is-down > svg {
  color: var(--blue);
}

.cluster-card__flow.is-up > svg {
  color: var(--success);
}

.cluster-metric-link {
  color: inherit;
  text-decoration: none;
  transition: background-color 150ms ease;
}

.cluster-metric-link:hover,
.cluster-metric-link:focus-visible {
  background: var(--brand-soft);
}

.cluster-metric-link:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: -2px;
}

.cluster-card__details > .cluster-metric-link {
  border-radius: var(--radius-sm);
}

.cluster-card__empty {
  display: flex;
  min-height: 120px;
  align-items: center;
  justify-content: center;
  gap: 11px;
  padding: 16px 20px;
  color: var(--muted);
}

.cluster-card__empty div {
  display: grid;
  gap: 4px;
}

.cluster-card__empty small {
  max-width: 280px;
  line-height: 1.5;
}

.cluster-card__warning {
  padding: 9px 16px;
  color: var(--danger);
  background: var(--danger-soft);
  border-top: 1px solid color-mix(in srgb, var(--danger) 18%, transparent);
  font-size: 14px;
}

.cluster-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  margin-top: auto;
  background: color-mix(in srgb, var(--surface-subtle) 60%, var(--surface));
  border-top: 1px solid var(--border);
}

.cluster-card__footer > span {
  display: grid;
  min-width: 0;
  color: var(--text-soft);
  font-size: .8125rem;
  line-height: 1.45;
}

.cluster-card__footer small {
  color: var(--muted);
  font-size: .75rem;
}

.cluster-card__footer > div {
  display: flex;
  flex: 0 0 auto;
  gap: 6px;
}

/* Rows: identity, data and actions as bands while the window is mid-width,
   one line once every group fits. */
@container cluster-layout (min-width: 42.5rem) {
  .cluster-grid.is-list .cluster-card {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    grid-template-areas:
      "header header"
      "metrics details"
      "warning warning"
      "footer footer";
    align-items: stretch;
  }

  .cluster-grid.is-list .cluster-card__header {
    grid-area: header;
    padding: 12px 12px 12px 6px;
  }

  .cluster-grid.is-list .cluster-card__metrics {
    grid-area: metrics;
    gap: 0;
    padding: 0;
    border-top: 1px solid var(--border);
    border-right: 1px solid var(--border);
  }

  .cluster-grid.is-list .cluster-card__metrics > .cluster-metric-link,
  .cluster-grid.is-list .cluster-card__metrics > .cluster-metric-slot > .cluster-metric-link {
    align-content: center;
    padding: 12px 14px;
    background: transparent;
    border: 0;
    border-radius: 0;
  }

  .cluster-grid.is-list .cluster-metric-slot__switcher {
    top: 10px;
    right: 8px;
  }

  .cluster-grid.is-list .cluster-card__details {
    grid-area: details;
    align-content: stretch;
    gap: 0;
    padding: 0;
    border-top: 1px solid var(--border);
  }

  .cluster-grid.is-list .cluster-card__details > :is(div, a) {
    align-content: center;
    padding: 12px 14px;
  }

  .cluster-grid.is-list .cluster-card__details > .cluster-metric-link {
    border-radius: 0;
  }

  .cluster-grid.is-list .cluster-card__empty {
    grid-column: 1 / -1;
    grid-row: 2;
    min-height: 92px;
    border-top: 1px solid var(--border);
  }

  .cluster-grid.is-list .cluster-card__warning {
    grid-area: warning;
  }

  .cluster-grid.is-list .cluster-card__footer {
    grid-area: footer;
    margin-top: 0;
  }
}

@container cluster-layout (min-width: 74rem) {
  .cluster-grid.is-list .cluster-card {
    grid-template-columns:
      minmax(18rem, 1.5fr)
      minmax(18rem, 1.1fr)
      minmax(21rem, 1.3fr)
      minmax(13.5rem, .75fr);
    grid-template-areas:
      "header metrics details footer"
      "warning warning warning warning";
  }

  .cluster-grid.is-list .cluster-card__header {
    border-right: 1px solid var(--border);
  }

  .cluster-grid.is-list .cluster-card__actions {
    align-self: center;
    flex-direction: column;
    gap: 2px;
  }

  .cluster-grid.is-list .cluster-card__metrics,
  .cluster-grid.is-list .cluster-card__details {
    border-top: 0;
  }

  .cluster-grid.is-list .cluster-card__metrics > .cluster-metric-link,
  .cluster-grid.is-list .cluster-card__metrics > .cluster-metric-slot > .cluster-metric-link {
    padding: 12px 8px;
  }

  .cluster-grid.is-list .cluster-card__metrics > .cluster-metric-link:first-child {
    padding-left: 14px;
  }

  .cluster-grid.is-list .cluster-card__details {
    border-right: 1px solid var(--border);
  }

  .cluster-grid.is-list .cluster-card__details > :is(div, a) {
    padding: 12px 8px;
  }

  .cluster-grid.is-list .cluster-card__details > :first-child {
    padding-left: 14px;
  }

  .cluster-grid.is-list .cluster-card__empty {
    grid-area: 1 / 2 / 2 / 4;
    border-top: 0;
    border-right: 1px solid var(--border);
  }

  .cluster-grid.is-list .cluster-card__footer {
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
    padding: 12px 14px;
    background: transparent;
    border-top: 0;
  }

  .cluster-grid.is-list .cluster-card__footer > div {
    width: 100%;
  }

  .cluster-grid.is-list .cluster-card__footer .button {
    flex: 1 1 auto;
    justify-content: center;
  }
}

@container cluster-layout (max-width: 30rem) {
  .cluster-card__header {
    padding: 12px 12px 10px 6px;
  }

  .cluster-card__metrics,
  .cluster-card__details {
    padding-inline: 10px;
    gap: 6px;
  }

  .cluster-card__footer {
    align-items: stretch;
    flex-direction: column;
  }

  .cluster-card__footer > div {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .cluster-card__footer .button {
    justify-content: center;
  }
}

.cluster-access {
  display: grid;
  gap: 16px;
}

.cluster-access__code,
.cluster-access__controllers {
  padding: 16px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.cluster-access__code > div:first-child,
.cluster-access__controllers header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.cluster-access__code > div:first-child {
  justify-content: flex-start;
  margin-bottom: 14px;
}

.cluster-access__code span,
.cluster-access__controllers header div,
.cluster-access__controllers article span {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.cluster-access small {
  color: var(--muted);
  font-size: 11px;
  line-height: 1.5;
}

.cluster-access__token {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}

.cluster-access__token pre {
  min-width: 0;
  margin: 0;
  padding: 10px;
  overflow: auto;
  color: var(--brand);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-size: 11px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  user-select: all;
}

.cluster-access__token small {
  grid-column: 1 / -1;
}

.cluster-access__controllers header {
  margin-bottom: 10px;
}

.cluster-access__controllers > p {
  margin: 12px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.cluster-access__controllers article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 0;
  border-top: 1px solid var(--border);
}

.cluster-access__controller-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}

.cluster-access__controllers code {
  overflow: hidden;
  color: var(--muted);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cluster-manage__identity {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px 12px;
  padding: 13px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.cluster-manage__identity span {
  color: var(--muted);
  font-size: 11px;
}

.cluster-manage__identity code {
  overflow-wrap: anywhere;
  font-size: 11px;
}

.cluster-share {
  display: grid;
  gap: 15px;
}

.cluster-share__switch,
.cluster-share__privacy,
.cluster-share__link > span {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.cluster-share__switch {
  align-items: center;
  padding: 14px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.cluster-share__switch > span,
.cluster-share__privacy > span,
.cluster-share__link > span {
  display: grid;
  gap: 4px;
}

.cluster-share__switch small,
.cluster-share__privacy small,
.cluster-share__link small,
.cluster-share__hint {
  color: var(--muted);
  font-size: 11px;
  line-height: 1.5;
}

.cluster-share__switch input {
  width: 38px;
  height: 21px;
  flex: 0 0 auto;
  accent-color: var(--brand);
}

.cluster-share__privacy {
  justify-content: flex-start;
  padding: 13px;
  color: var(--success);
  background: color-mix(in srgb, var(--success) 8%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--success) 18%, var(--border));
  border-radius: var(--radius-sm);
}

.cluster-share__privacy small {
  color: var(--text-soft);
}

.cluster-share__link {
  display: grid;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.cluster-share__link pre {
  padding: 10px;
  margin: 0;
  overflow: auto;
  color: var(--brand);
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: all;
}

.cluster-share__link > div {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.cluster-share__hint {
  margin: 0;
  text-align: center;
}

.cluster-manage__mutual-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--brand);
  font-size: 12px;
}

.cluster-manage__mutual-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.cluster-manage__mutual-button {
  width: fit-content;
}

@media (max-width: 680px) {
  .cluster-hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    padding: 10px;
    border-radius: 14px;
  }

  .cluster-hero__actions {
    width: 100%;
    gap: 6px;
  }

  .cluster-hero__actions > * {
    flex: 1 0 auto;
    max-width: 100%;
    min-height: 40px;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .cluster-hero__actions > .icon-button {
    flex: 0 0 40px;
  }

  .cluster-hero__actions > .cluster-hero__add {
    flex-basis: 100%;
  }

  .cluster-stats {
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .cluster-stats:has(> .cluster-value) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cluster-stats .cluster-value { grid-column: 1 / -1; border-top: 1px solid var(--border); border-left: 0; }

  .cluster-stats div:nth-child(3) {
    border-top: 1px solid var(--border);
    border-left: 0;
  }

  .cluster-stats div:nth-child(4) {
    border-top: 1px solid var(--border);
  }

  .cluster-light-batch__fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .cluster-light-batch__fields .field:last-child {
    grid-column: auto;
  }
}

@container cluster-toolbar (max-width: 56rem) {
  .cluster-search {
    flex-basis: 100%;
    max-width: none;
  }

  .cluster-toolbar__controls {
    width: 100%;
    justify-content: space-between;
    margin-left: 0;
  }
}

@container cluster-toolbar (max-width: 42.5rem) {
  .cluster-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .cluster-search {
    flex: 0 0 auto;
    width: 100%;
    min-width: 0;
    max-width: none;
  }

  .cluster-toolbar__controls {
    width: 100%;
    align-items: stretch;
    flex-direction: column;
    margin-left: 0;
  }

  .cluster-sort,
  .cluster-view-switch {
    width: 100%;
  }

  .cluster-view-switch button {
    flex: 1;
    justify-content: center;
  }
}
</style>
