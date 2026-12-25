import type { VMSnapshot, VMRequest, VMJob } from "@/types/virtualMachines"
import type { SiteTrafficSnapshot } from '@/types/siteTraffic'
import type { TerminalBatch, TerminalBatchList } from '@/types/terminalBatch'
import type { DockerImageUpdateResult } from '@/lib/dockerImageUpdate'
import { TerminalStreamClient } from '@/lib/terminalStream'
import { normalizeDiskVolumes } from '@/lib/diskVolumes'
import { uploadFileInSession, type FileReceiveSession, type FileUploadProgress } from '@/lib/fileReceiveUpload'
import { FileConflictBatch } from '@/lib/fileConflicts'
import { decideRemoteConflict } from '@/lib/fileConflictJobs'
import { watchFileTransferJob } from '@/lib/fileTransferJob'
import type { PasskeyList } from '@/types/api'
import type { SystemServicesSnapshot, SystemServiceDetail, SystemServiceLogs, SystemServiceActionInput, SystemServiceActionResult } from '@/types/systemServices'
import type { ShareThemeList } from '@/lib/shareThemes'
import type { ScenePack, ScenePackList, ScenePackSource } from '@/lib/scenePacks'
import type { PasskeyCreationOptions, PasskeyRequestOptions, PasskeyCredentialJSON } from '@/lib/passkeys'
import type {
	AccountManagementActionInput,
	AccountManagementActionResult,
	AccountManagementSnapshot,
	AutomaticUpdateStatus,
	SSHDefenseActionInput,
	SSHDefenseActionResult,
	SSHDefenseSnapshot,
  ApiList,
  AppearanceSettings,
  UserPreferences,
  UserPreferencesPatch,
  AgentStatus,
  AppInstallPortStatus,
  AppMarketInventory,
  LocalAppDocument,
  LocalAppWriteInput,
  AppImageUpdateResult,
  AppMutationResult,
  AuditEvent,
  AuthSession,
  AuthStatus,
  LoginAppearance,
  ClusterController,
  ClusterHost,
  ClusterHostDetails,
  ClusterHostList,
  ClusterHostOrderPreference,
  ClusterLightBatchEnrollment,
  ClusterLightBatchEnrollmentList,
  ClusterLightEnrollment,
  ClusterNotificationSnapshot,
  NotificationHistoryPage,
  ClusterPairingCode,
  ClusterShareSettings,
  CrossPanelFileTransferEvent,
  CrossPanelFileTransferInput,
  DockerInventory,
  DockerActionResult,
  DockerBackup,
  DockerComposeProject,
  DockerContainerRunCommand,
  DockerContainerStats,
  DockerExecResult,
  DockerEnvironment,
  DockerMaintenanceInput,
  DockerMaintenanceJob,
  CustomWallpaper,
  CustomWallpaperList,
  OfferItem,
  OffersSnapshot,
  CustomWallpaperUpload,
  DesktopShortcutIconResult,
  DesktopWorkspace,
  DesktopWorkspaceUpdate,
  FileActionInput,
  FileArchiveQuery,
  FileArchiveDirectory,
  FileArchiveJob,
  FileActionResult,
  FileTrashDirectory,
  FileDirectory,
  FileEntry,
  OfficeDocument,
  OfficeEdit,
  FileEntryBatchResult,
  FileRemoteDownloadEvent,
  FileRemoteDownloadInput,
  FileRemoteDownloadJob,
  FileRemoteDownloadJobList,
  FileShareAdminView,
  FileShareCreateInput,
  FileShareList,
  FileShareLookup,
  FileWriteResult,
  FirewallSnapshot,
  HostsSnapshot,
  DiagnosticCatalog,
  DiagnosticJob,
  Job,
  JobList,
  JobOwner,
  KPanelReleaseInfo,
  AppInstallJob,
  AppTerminalChunk,
  JobTerminalKind,
  LoginRequest,
  MonitoringHistory,
  MonitoringHistoryQuery,
  MonitoringRange,
  MonitoringCheckSnapshot,
  MonitoringCheckUpdate,
  MonitoringChecksDistribution,
  NetworkInterfacesSnapshot,
  TrafficInterfacesSnapshot,
  TrafficInterfacesUpdate,
	PortUsageSnapshot,
  PanelSettings,
  ProcessQuery,
  ProcessSnapshot,
  PublicClusterShareSnapshot,
  PublicFileShareView,
  PanelAccessStatus,
  PanelDomainCheck,
  SecurityEntranceSettings,
  SetupRequest,
  Site,
  SiteAppearance,
  SiteAccessPasswordRule,
  SiteAccessAccountInput,
  SiteAccessRuleInput,
  SiteDeleteResult,
  SiteInput,
  SiteInstallationProgress,
  SystemActionInput,
  SystemActionResult,
  SystemLogEntries,
  SystemLogQuery,
  SystemLogsSummary,
	VirusScanActionInput,
	VirusScanActionResult,
	VirusScanSnapshot,
  SystemResourceActionInput,
  SystemResourceActionResult,
  SystemOverview,
	SystemTuningActionInput,
	SystemTuningActionResult,
	SystemTuningSnapshot,
	SystemPackagesActionInput,
	SystemPackagesActionResult,
	SystemPackagesSnapshot,
	DiskManagementActionInput,
	DiskManagementJob,
	DiskManagementSnapshot,
	TrafficShutdownActionInput,
	TrafficShutdownActionResult,
	TrafficShutdownSnapshot,
  CronSnapshot,
  TOTPEnrollment,
  TOTPRecoveryCodes,
  TOTPStatus,
  TutorialVideoMetadata,
  TutorialVideoFeed,
  TerminalOutput,
  TerminalQuickCommands,
  TerminalHistory,
  TerminalHistoryAppend,
  TerminalQuickCommandsUpdate,
  TerminalSession,
  WebEnvironmentActionInput,
  WebEnvironmentBackup,
  WebEnvironmentCatalog,
  WebEnvironmentJob,
  WebEnvironmentSummary,
} from '@/types/api'

type QueryValue = string | number | boolean | undefined
export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, QueryValue>
  signal?: AbortSignal
  unwrapEnvelope?: boolean
  /** Override the selected file host for this request; null forces the local panel. */
  fileHostId?: string | null
}
interface ApiEnvelope<T> {
  data?: T
  csrfToken?: string
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
  message?: string
}

interface ProblemPayload {
  title?: string
  status?: number
  code?: string
  detail?: string
  requestId?: string
  retryable?: boolean
  fieldErrors?: Record<string, string>
  details?: unknown
}

interface RawAgentHealth {
  status: string
  version?: string
  protocolVersion?: string
  readOnly?: boolean
  reasons?: string[]
  checkedAt?: string
}

interface RawSystemSummary {
  hostname: string
  os: string
  osId?: string
  osLike?: string[]
  kernel?: string
  architecture?: string
  uptimeSeconds: number
  load: { one: number; five: number; fifteen: number }
  cpu: { model?: string; cores: number; frequencyMHz?: number; usagePercent: number }
  memory: {
    totalBytes: number
    availableBytes: number
    usedBytes: number
    usagePercent: number
    swapTotalBytes?: number
    swapUsedBytes?: number
  }
  disks: Array<{
    device: string
    mountPoint: string
    fileSystem: string
    totalBytes: number
    usedBytes: number
    usagePercent: number
  }>
  network: {
    receivedBytes: number
    sentBytes: number
    tcpConnections?: number
    udpConnections?: number
  }
  publicNetwork?: {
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
  management?: {
    ssh?: {
      ports?: number[]
      source?: string
      defense?: {
        available?: boolean
        installed?: boolean
        running?: boolean
        enabled?: boolean
        autostart?: boolean
        jail?: string
        banned?: number
        message?: string
      }
    }
    dns?: { servers?: string[]; manager?: string }
    timezone?: string
    swap?: {
      activeDevices?: number
      path?: string
      fileExists?: boolean
      fileActive?: boolean
      fileSizeBytes?: number
      fileUsedBytes?: number
      legacyExists?: boolean
      legacyActive?: boolean
      legacySizeBytes?: number
      otherActiveDevices?: number
      otherSwapTotalBytes?: number
      otherSwapUsedBytes?: number
    }
    packageManager?: string
    packageSources?: string[]
    maintenance?: {
      id?: string
      state?: string
      action?: string
      policy?: string
      stage?: string
      progress?: number
      message?: string
      startedAt?: string
      finishedAt?: string
      rebootRequired?: boolean
    }
    ipPreference?: string
    kernelOptimization?: { enabled?: boolean; profile?: string; source?: string }
    bbr?: {
      supported?: boolean
      enabled?: boolean
      congestionControl?: string
      defaultQDisc?: string
      available?: string[]
    }
    bbrv3?: {
      available?: boolean
      supported?: boolean
      installed?: boolean
      active?: boolean
      architecture?: string
      os?: string
      codename?: string
      runningKernel?: string
      installedKernel?: string
      congestionControl?: string
      defaultQDisc?: string
      rebootRequired?: boolean
      reason?: string
    }
  }
  collectedAt: string
}

interface RawPublicNetworkSummary {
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

interface RawSite {
  accessUrls?: string[]
  id: string
  primaryDomain: string
  domains?: string[]
  kind: string
  enabled: boolean
  health?: string
  tls?: {
    enabled: boolean
    status?: string
    expiresAt?: string
    source?: string
  }
  target?: string
  documentRoot?: string
  origin?: string
  consistency?: string
  resourceVersion?: string
  allowedActions?: string[]
  warnings?: string[]
  artifacts?: Array<{ kind: string; path: string; hash?: string }>
  reconciledAt?: string
}

interface RawDockerSummary {
  available: boolean
  serverVersion?: string
  containers: number
  running: number
  paused?: number
  stopped: number
  images: number
  collectedAt: string
}

interface RawContainer {
  id: string
  name: string
  image: string
  state: string
  networkMode?: string
  status?: string
  health?: string
  createdAt?: string
  ports?: Array<{
    privatePort: number
    publicPort?: number
    ip?: string
    type?: string
    protocol?: string
  }>
  composeProject?: string
  composeService?: string
  ownership?: string
  resourceVersion?: string
  allowedActions?: string[]
  mounts?: Array<{ type?: string; name?: string; source?: string; destination?: string }>
  networks?: string[]
}

interface RawDockerImage {
  id: string
  repoTags?: string[]
  repoDigests?: string[]
  createdAt?: number
  sizeBytes: number
  containers?: number
  resourceVersion?: string
}

interface RawDockerNetwork {
  id: string
  name: string
  driver: string
  scope?: string
  containerCount?: number
  resourceVersion?: string
}

interface RawDockerVolume {
  name: string
  driver: string
  mountpoint?: string
  resourceVersion?: string
}

interface RawJob {
  id: string
  action: string
  origin?: string
  state: string
  progress?: number
  stage?: string
  targetKind?: string
  targetId?: string
  targetLabel?: string
  createdAt: string
  startedAt?: string
  finishedAt?: string
  error?: ProblemPayload
}

interface RawAuditEvent {
  id: string
  occurredAt: string
  actorType?: string
  actorId?: string
  sourceIp?: string
  action: string
  targetKind?: string
  targetId?: string
  result?: string
  requestId?: string
}

interface RawSiteInstallJob {
  id: string
  domain: string
  recipe?: string
  interactive?: boolean
  inputOpen?: boolean
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  stage?: string
  progress?: number
  message?: string
  events?: Array<{
    stage: string
    progress: number
    message: string
    at: string
  }>
  site?: RawSite
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown
  readonly requestId?: string

  constructor(message: string, status = 0, code = 'request_failed', details?: unknown, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.requestId = requestId
  }
}

let csrfToken = ''
let previousNetworkSample:
  | { receivedBytes: number; sentBytes: number; collectedAtMs: number }
  | undefined
let previousNetworkRate = { receive: 0, transmit: 0, available: false }

function networkRates(system: RawSystemSummary): { receive: number; transmit: number; available: boolean } {
  const current = {
    receivedBytes: system.network.receivedBytes,
    sentBytes: system.network.sentBytes,
    collectedAtMs: Date.parse(system.collectedAt),
  }
  const previous = previousNetworkSample
  if (
    previous &&
    current.collectedAtMs === previous.collectedAtMs &&
    current.receivedBytes === previous.receivedBytes &&
    current.sentBytes === previous.sentBytes
  ) {
    return previousNetworkRate
  }
  if (
    !previous ||
    !Number.isFinite(current.collectedAtMs) ||
    current.collectedAtMs <= previous.collectedAtMs ||
    current.receivedBytes < previous.receivedBytes ||
    current.sentBytes < previous.sentBytes
  ) {
    if (!previous || current.collectedAtMs > previous.collectedAtMs) {
      previousNetworkSample = current
      previousNetworkRate = { receive: 0, transmit: 0, available: false }
    }
    return previousNetworkRate
  }
  const elapsedSeconds = (current.collectedAtMs - previous.collectedAtMs) / 1_000
  previousNetworkSample = current
  previousNetworkRate = {
    receive: (current.receivedBytes - previous.receivedBytes) / elapsedSeconds,
    transmit: (current.sentBytes - previous.sentBytes) / elapsedSeconds,
    available: true,
  }
  return previousNetworkRate
}

export type SystemResourceSnapshot = Pick<
  SystemOverview,
  | 'hostname'
  | 'os'
  | 'osId'
  | 'osLike'
  | 'kernel'
  | 'architecture'
  | 'uptimeSeconds'
  | 'observedAt'
  | 'cpu'
  | 'memory'
  | 'disk'
  | 'disks'
  | 'load'
  | 'network'
> & {
  /** Host-configured IANA timezone, independent from public-IP geolocation. */
  timezone?: string
}

function normalizeSystemResources(system: RawSystemSummary): SystemResourceSnapshot {
  const disks = normalizeDiskVolumes(system.disks)
  const rootDisk = disks.find((disk) => disk.mountPoint === '/') || disks[0]
  const rates = networkRates(system)
  return {
    hostname: system.hostname,
    os: system.os,
    osId: system.osId,
    osLike: system.osLike || [],
    kernel: system.kernel,
    architecture: system.architecture,
    timezone: system.management?.timezone,
    uptimeSeconds: system.uptimeSeconds,
    observedAt: system.collectedAt,
    cpu: {
      value: system.cpu.usagePercent,
      percent: system.cpu.usagePercent,
      unit: '%',
      model: system.cpu.model,
      cores: system.cpu.cores,
      frequencyMHz: system.cpu.frequencyMHz,
    },
    memory: {
      value: system.memory.usedBytes,
      total: system.memory.totalBytes,
      percent: system.memory.usagePercent,
      unit: 'bytes',
    },
    disk: {
      value: rootDisk?.usedBytes || 0,
      total: rootDisk?.totalBytes,
      percent: rootDisk?.usagePercent,
      unit: 'bytes',
    },
    disks,
    load: {
      value: system.load.one,
      unit: String(system.cpu.cores),
      one: system.load.one,
      five: system.load.five,
      fifteen: system.load.fifteen,
    },
    network: {
      receiveBytesPerSecond: rates.receive,
      transmitBytesPerSecond: rates.transmit,
      rateAvailable: rates.available,
      totalReceivedBytes: system.network.receivedBytes,
      totalTransmittedBytes: system.network.sentBytes,
      tcpConnections: system.network.tcpConnections || 0,
      udpConnections: system.network.udpConnections || 0,
    },
  }
}

function uploadDesktopIcon(kind: 'shortcuts' | 'sites', id: string, file: File): Promise<DesktopShortcutIconResult> {
  return new Promise<DesktopShortcutIconResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', buildUrl(`/desktop/${kind}/${encodeURIComponent(id)}/icon`))
    xhr.withCredentials = true
    xhr.responseType = 'json'
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
    if (csrfToken) xhr.setRequestHeader('X-CSRF-Token', csrfToken)
    xhr.timeout = 30_000
    xhr.ontimeout = xhr.onerror = () => reject(new ApiError('图标上传连接中断。', 0, 'network_error'))
    xhr.onload = () => {
      const payload = xhr.response
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload as DesktopShortcutIconResult)
        return
      }
      const problem = payload && typeof payload === 'object' ? (payload as ProblemPayload) : undefined
      reject(new ApiError(
        problem?.detail || problem?.title || '图标上传失败。',
        xhr.status,
        problem?.code || 'desktop_icon_upload_failed',
        payload,
        problem?.requestId,
      ))
    }
    xhr.send(file)
  })
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '')
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${base}${normalizedPath}`
  if (!query) return url

  const params = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined) params.set(key, String(value))
  })
  const serialized = params.toString()
  return serialized ? `${url}?${serialized}` : url
}

const lightFileRelayPaths = new Set([
  '/files', '/files/entry', '/files/entries', '/files/trash', '/files/content',
  '/files/archive', '/files/archive-contents', '/files/archive-jobs', '/files/text', '/files/tail', '/files/upload', '/files/actions', '/files/transfer/sessions',
])
const fileTargetQueryPaths = new Set([...lightFileRelayPaths, '/files/transfers'])

function fileRequestQuery(
  path: string,
  query?: Record<string, QueryValue>,
  targetHostId?: string | null,
): Record<string, QueryValue> | undefined {
  if (!fileTargetQueryPaths.has(path) || !targetHostId) return query
  return { ...query, hostId: targetHostId }
}

function fileUploadBody<T>(path: string, method: 'POST' | 'PUT', query: Record<string, QueryValue>, body: Blob,
  onProgress?: FileUploadProgress, signal?: AbortSignal, fileHostId?: string | null): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    let settled = false
    const finish = (callback: () => void): void => {
      if (settled) return
      settled = true
      signal?.removeEventListener('abort', abort)
      callback()
    }
    const abort = (): void => xhr.abort()
    xhr.open(method, buildUrl(path, fileRequestQuery(path, query, fileHostId)))
    xhr.withCredentials = true
    xhr.responseType = 'json'
    xhr.timeout = method === 'PUT' ? 300_000 : 0
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    if (csrfToken) xhr.setRequestHeader('X-CSRF-Token', csrfToken)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(Math.round(event.loaded / event.total * 100),
        { loadedBytes: event.loaded, totalBytes: event.total })
    }
    xhr.onerror = xhr.ontimeout = () => finish(() => reject(new ApiError('文件上传连接中断。', 0, 'network_error')))
    xhr.onabort = () => finish(() => reject(new DOMException('文件上传已取消。', 'AbortError')))
    xhr.onload = () => {
      const payload = xhr.response
      if (xhr.status >= 200 && xhr.status < 300) { finish(() => resolve(payload as T)); return }
      const problem = payload && typeof payload === 'object' ? payload as ProblemPayload : undefined
      finish(() => reject(new ApiError(problem?.detail || problem?.title || '文件上传失败。', xhr.status,
        problem?.code || 'file_upload_failed', payload, problem?.requestId)))
    }
    if (signal?.aborted) { finish(() => reject(new DOMException('文件上传已取消。', 'AbortError'))); return }
    signal?.addEventListener('abort', abort, { once: true })
    xhr.send(body)
  })
}

async function rawFileResponse(
  path: string,
  options: {
    method?: 'GET' | 'POST'
    body?: BodyInit
    query?: Record<string, QueryValue>
    headers?: HeadersInit
    fileHostId?: string | null
    signal?: AbortSignal
  } = {},
): Promise<Response> {
  const headers = new Headers(options.headers)
  if (options.method === 'POST' && csrfToken) headers.set('X-CSRF-Token', csrfToken)
  let response: Response
  try {
    response = await fetch(buildUrl(path, fileRequestQuery(path, options.query, options.fileHostId)), {
      method: options.method || 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      body: options.body,
      signal: options.signal,
    })
  } catch (error) {
    throw new ApiError('无法连接到面板服务，请检查服务状态后重试。', 0, 'network_error', error)
  }
  if (!response.ok) {
    const payload = await parsePayload(response)
    const problem = payload && typeof payload === 'object' ? (payload as ProblemPayload) : undefined
    throw new ApiError(
      problem?.detail || problem?.title || '文件操作失败。',
      response.status,
      problem?.code || 'file_request_failed',
      payload,
      problem?.requestId,
    )
  }
  return response
}

function pickCsrfToken(headers: Headers, payload: unknown): void {
  const headerToken = headers.get('x-csrf-token')
  if (headerToken) {
    csrfToken = headerToken
    return
  }

  if (payload && typeof payload === 'object') {
    const envelope = payload as ApiEnvelope<unknown>
    if (typeof envelope.csrfToken === 'string') csrfToken = envelope.csrfToken
    const data = envelope.data
    if (data && typeof data === 'object' && 'csrfToken' in data) {
      const nestedToken = (data as { csrfToken?: unknown }).csrfToken
      if (typeof nestedToken === 'string') csrfToken = nestedToken
    }
  }
}

async function parsePayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('json')) {
    const text = await response.text()
    return text || undefined
  }
  return response.json()
}

const OFFERS_MEDIA_PATH = /^\/api\/v1\/offers\/media\/([0-9a-f]{64})$/

function offersMediaURL(value: unknown): string | undefined {
  const match = typeof value === 'string' ? OFFERS_MEDIA_PATH.exec(value) : null
  return match ? buildUrl(`/offers/media/${match[1]}`) : undefined
}

function offersTargetURL(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : undefined
  } catch {
    return undefined
  }
}

/** Keeps only well-formed items so a bad payload can never yield a script or off-origin image link. */
export function normalizeOffers(payload: unknown): OffersSnapshot {
  const raw = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {}
  const state = raw.state === 'live' || raw.state === 'stale' ? raw.state : 'unavailable'
  const items: OfferItem[] = []
  for (const value of Array.isArray(raw.items) ? raw.items : []) {
    if (!value || typeof value !== 'object') continue
    const item = value as Record<string, unknown>
    const url = offersTargetURL(item.url)
    const card = offersMediaURL(item.card)
    const wide = item.wide === undefined ? undefined : offersMediaURL(item.wide)
    if (!url || !card || typeof item.id !== 'string' || typeof item.vendor !== 'string' ||
      typeof item.alt !== 'string' || typeof item.host !== 'string' || (item.wide !== undefined && !wide)) continue
    items.push({
      id: item.id, vendor: item.vendor, alt: item.alt, host: item.host, url, card,
      featured: item.featured === true && Boolean(wide),
      ...(wide ? { wide } : {}),
    })
  }
  return {
    state,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    fetchedAt: typeof raw.fetchedAt === 'string' ? raw.fetchedAt : undefined,
    items,
  }
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method || 'GET'
  const headers = new Headers({ Accept: 'application/json' })
  const multipart = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (options.body !== undefined && !multipart) headers.set('Content-Type', 'application/json')
  if (method !== 'GET' && csrfToken) headers.set('X-CSRF-Token', csrfToken)

  let response: Response
  try {
    response = await fetch(buildUrl(path, fileRequestQuery(path, options.query, options.fileHostId)), {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      body: options.body === undefined
        ? undefined
        : multipart
          ? options.body as FormData
          : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('无法连接到面板服务，请检查服务状态后重试。', 0, 'network_error', error)
  }

  const payload = await parsePayload(response)
  if (path === '/auth/bootstrap' || path === '/auth/login' || path === '/auth/session' || path === '/auth/passkeys/login/finish') {
    pickCsrfToken(response.headers, payload)
  }

  if (!response.ok) {
    const envelope = payload && typeof payload === 'object' ? (payload as ApiEnvelope<unknown>) : undefined
    const problem = payload && typeof payload === 'object' ? (payload as ProblemPayload) : undefined
    const fieldError = problem?.fieldErrors
      ? Object.values(problem.fieldErrors).find((value) => value.trim() !== '')
      : undefined
    const textError = typeof payload === 'string'
      ? /<!doctype|<html[\s>]/i.test(payload)
        ? `请求被反向代理或安全网关拒绝（HTTP ${response.status}）`
        : payload
      : ''
    const message =
      envelope?.error?.message ||
      envelope?.message ||
      problem?.detail ||
      fieldError ||
      problem?.title ||
      textError ||
      `请求失败（HTTP ${response.status}）`
    throw new ApiError(
      message,
      response.status,
      envelope?.error?.code || problem?.code || `http_${response.status}`,
      envelope?.error?.details || problem?.details || problem?.fieldErrors,
      problem?.requestId || response.headers.get('x-request-id') || undefined,
    )
  }

  if (options.unwrapEnvelope !== false && payload && typeof payload === 'object' && 'data' in payload) {
    return (payload as ApiEnvelope<T>).data as T
  }
  return payload as T
}

interface FileEntryStreamEvent {
  state: string
  entry?: FileEntry
  code?: string
  detail?: string
}

interface FileEntryStreamMessages {
  failed: string
  failedCode: string
  invalid: string
  invalidCode: string
  incomplete: string
  incompleteCode: string
}

const crossPanelFileEntryStreamStates = new Set(['connecting', 'transferring', 'committing', 'complete', 'error'])
const remoteDownloadStreamStates = new Set(['connecting', 'transferring', 'confirming', 'complete', 'error'])

function isStreamFileEntry(value: unknown): value is FileEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return typeof entry.name === 'string'
    && typeof entry.path === 'string'
    && (entry.kind === 'file' || entry.kind === 'directory' || entry.kind === 'symlink' || entry.kind === 'special')
    && typeof entry.sizeBytes === 'number'
    && Number.isFinite(entry.sizeBytes)
    && entry.sizeBytes >= 0
    && typeof entry.mode === 'string'
    && typeof entry.owner === 'string'
    && typeof entry.group === 'string'
    && typeof entry.modifiedAt === 'string'
    && typeof entry.resourceVersion === 'string'
    && typeof entry.editable === 'boolean'
    && typeof entry.previewable === 'boolean'
    && (entry.mime === undefined || typeof entry.mime === 'string')
}

async function streamFileEntry<TInput, TEvent extends FileEntryStreamEvent>(
  path: string,
  input: TInput,
  onEvent: (event: TEvent) => void,
  signal: AbortSignal | undefined,
  messages: FileEntryStreamMessages,
  allowedStates: ReadonlySet<string>,
  fileHostId?: string | null,
): Promise<FileEntry> {
  const headers = new Headers({ Accept: 'application/x-ndjson', 'Content-Type': 'application/json' })
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken)
  let response: Response
  try {
    response = await fetch(buildUrl(path, fileRequestQuery(path, undefined, fileHostId)), {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', headers,
      body: JSON.stringify(input), signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('无法连接到面板服务，请检查服务状态后重试。', 0, 'network_error', error)
  }
  if (!response.ok) {
    const payload = await parsePayload(response)
    const problem = payload && typeof payload === 'object' ? payload as ProblemPayload : undefined
    throw new ApiError(
      problem?.detail || problem?.title || messages.failed,
      response.status, problem?.code || messages.failedCode, payload, problem?.requestId,
    )
  }
  if (!response.body) throw new ApiError('浏览器不支持流式传输状态。', 0, 'stream_unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  let completed: FileEntry | undefined
  const consume = (line: string): void => {
    if (!line.trim()) return
    let decoded: unknown
    try {
      decoded = JSON.parse(line) as unknown
    } catch {
      throw new ApiError(messages.invalid, 0, messages.invalidCode)
    }
    if (
      !decoded || typeof decoded !== 'object'
      || !('state' in decoded) || typeof decoded.state !== 'string'
      || !allowedStates.has(decoded.state)
      || ('detail' in decoded && decoded.detail !== undefined && typeof decoded.detail !== 'string')
      || ('code' in decoded && decoded.code !== undefined && typeof decoded.code !== 'string')
      || ('name' in decoded && decoded.name !== undefined && typeof decoded.name !== 'string')
      || ('loadedBytes' in decoded && decoded.loadedBytes !== undefined && (
        typeof decoded.loadedBytes !== 'number' || !Number.isFinite(decoded.loadedBytes) || decoded.loadedBytes < 0
      ))
      || ('totalBytes' in decoded && decoded.totalBytes !== undefined && (
        typeof decoded.totalBytes !== 'number' || !Number.isFinite(decoded.totalBytes) || decoded.totalBytes < 0
      ))
      || ('entry' in decoded && decoded.entry !== undefined && !isStreamFileEntry(decoded.entry))
      || (decoded.state === 'complete' && !('entry' in decoded && isStreamFileEntry(decoded.entry)))
    ) {
      throw new ApiError(messages.invalid, 0, messages.invalidCode)
    }
    const event = decoded as TEvent
    onEvent(event)
    if (event.state === 'error') {
      throw new ApiError(event.detail || messages.failed, 0, event.code || messages.failedCode)
    }
    if (event.state === 'complete' && event.entry) completed = event.entry
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffered += decoder.decode(value, { stream: !done })
      const lines = buffered.split('\n')
      buffered = lines.pop() || ''
      for (const line of lines) consume(line)
      if (done) break
    }
    consume(buffered)
  } catch (error) {
    await reader.cancel().catch(() => undefined)
    throw error
  }
  if (!completed) throw new ApiError(messages.incomplete, 0, messages.incompleteCode)
  return completed
}

export function normalizeList<T>(value: ApiList<T> | T[] | null | undefined): ApiList<T> {
  if (Array.isArray(value)) return { items: value, total: value.length }
  if (!value) return { items: [], total: 0 }
  const items = Array.isArray(value.items) ? value.items : []
  return { ...value, items, total: Number.isFinite(value.total) ? value.total : items.length }
}

function normalizeAgent(raw: RawAgentHealth): AgentStatus {
  const status = raw.status?.toLowerCase() || 'unknown'
  const connected = !['offline', 'unavailable', 'unreachable', 'error'].includes(status)
  const compatible = !['incompatible', 'protocol_mismatch'].includes(status)
  return {
    connected,
    compatible,
    readOnly: Boolean(raw.readOnly || !connected || !compatible),
    version: raw.version,
    protocolVersion: raw.protocolVersion,
    lastSeenAt: raw.checkedAt,
    reason: raw.reasons?.join('；'),
  }
}

function normalizeMaintenance(
  raw?: NonNullable<RawSystemSummary['management']>['maintenance'],
): SystemOverview['management']['maintenance'] {
	const actions = ['update', 'cleanup', 'ssh-defense', 'bbrv3', 'system-tuning', 'log-cleanup', 'virus-scan'] as const
	const action = actions.find((candidate) => candidate === raw?.action)
  return {
    id: raw?.id,
    state: ['running', 'succeeded', 'failed'].includes(raw?.state || '')
      ? (raw?.state as 'running' | 'succeeded' | 'failed')
      : 'idle',
    action,
    policy: raw?.policy,
    stage: raw?.stage,
    progress: raw?.progress || 0,
    message: raw?.message,
    startedAt: raw?.startedAt,
    finishedAt: raw?.finishedAt,
    rebootRequired: Boolean(raw?.rebootRequired),
  }
}

function normalizeAccountManagementSnapshot(snapshot: AccountManagementSnapshot): AccountManagementSnapshot {
  return {
    ...snapshot,
    accounts: (Array.isArray(snapshot.accounts) ? snapshot.accounts : []).map((account) => ({
      ...account,
      groups: Array.isArray(account.groups) ? account.groups : [],
      sshKeys: Array.isArray(account.sshKeys) ? account.sshKeys : [],
    })),
  }
}

async function createSite(
  body: SiteInput,
  onProgress?: (progress: SiteInstallationProgress) => void,
): Promise<Site> {
  onProgress?.({
    status: 'running',
    stage: 'submitting',
    progress: 2,
    message: '正在提交建站配置并检查现有产物。',
  })
  const result = await request<RawSite | RawSiteInstallJob>('/sites', { method: 'POST', body })
  const backgroundTypes: SiteInput['type'][] = [
    'wordpress',
    'recipe',
    'proxy',
    'static',
    'php',
    'proxy_domain',
    'load_balance',
    'redirect',
  ]
  if (
    !backgroundTypes.includes(body.type) ||
    !('status' in result) ||
    !('id' in result)
  ) {
    onProgress?.({
      status: 'succeeded',
      stage: 'completed',
      progress: 100,
      message: '网站配置已创建并通过 Nginx 校验。',
    })
    return normalizeSite(result as RawSite)
  }
  let job = result as RawSiteInstallJob
  let connectionFailures = 0
  let disconnectedAt: number | undefined
  const deadline = Date.now() + 30 * 60_000
  for (let attempt = 0; attempt <= 900; attempt += 1) {
    const progress = normalizeSiteInstallationProgress(job)
    if (connectionFailures === 0) onProgress?.(progress)
    if (job.status === 'succeeded') {
      if (!job.site) throw new ApiError('一键建站已完成，但网站对账结果缺失。', 503, 'site_result_missing')
      return normalizeSite(job.site)
    }
    if (job.status === 'failed') {
      throw new ApiError(
        job.message || '一键建站失败，请核对实际产物。',
        422,
        'site_install_failed',
      )
    }
    if (attempt === 900 || Date.now() >= deadline) break
    await new Promise((resolve) => setTimeout(resolve, siteInstallationRetryDelay(connectionFailures)))
    try {
      job = await request<RawSiteInstallJob>(
        `/site-installations/${encodeURIComponent(job.id)}`,
      )
      connectionFailures = 0
      disconnectedAt = undefined
    } catch (reason) {
      if (!isTransientAgentError(reason)) throw reason
      disconnectedAt ??= Date.now()
      if (Date.now() - disconnectedAt >= 5 * 60_000) throw reason
      connectionFailures += 1
      onProgress?.({
        ...progress,
        stage: 'reconnecting',
        message: '连接暂时中断，正在重新获取建站任务状态，请勿重复提交。',
      })
    }
  }
  throw new ApiError('一键建站状态等待超时，请在网站列表中核对实际产物。', 504, 'site_install_timeout')
}

export function isTransientAgentError(reason: unknown): boolean {
  return reason instanceof ApiError && (
    reason.status === 0 ||
    reason.status === 502 ||
    reason.status === 503 ||
    reason.status === 504 ||
    (reason.status >= 520 && reason.status <= 524) ||
    reason.code === 'agent_unavailable' ||
    reason.code === 'network_error'
  )
}

export function siteInstallationRetryDelay(failures: number): number {
  return Math.min(15_000, 2_000 * 2 ** Math.min(Math.max(failures - 1, 0), 3))
}

function normalizeSiteInstallationProgress(job: RawSiteInstallJob): SiteInstallationProgress {
  const progress: SiteInstallationProgress = {
    id: job.id,
    status: job.status,
    stage: job.stage || job.status,
    progress: Math.min(100, Math.max(0, job.progress ?? (job.status === 'queued' ? 0 : 1))),
    message: job.message || '一键建站任务正在执行。',
  }
  if (job.domain) progress.domain = job.domain
  if (job.recipe) progress.recipe = job.recipe
  if (job.interactive !== undefined) progress.interactive = Boolean(job.interactive)
  if (job.inputOpen !== undefined) progress.inputOpen = Boolean(job.inputOpen)
  if (job.events?.length) {
    progress.events = job.events.map((event) => ({
      stage: event.stage,
      progress: Math.min(100, Math.max(0, event.progress)),
      message: event.message,
      at: event.at,
    }))
  }
  return progress
}

function normalizeSite(raw: RawSite): Site {
  const kindMap: Record<string, Site['type']> = {
    static: 'static',
    reverse_proxy: 'proxy',
    proxy: 'proxy',
    domain_proxy: 'proxy_domain',
    load_balance: 'load_balance',
    php: 'php',
    wordpress: 'wordpress',
    redirect: 'redirect',
  }
  const consistencyMap: Record<string, Site['consistency']> = {
    in_sync: 'synced',
    drifted: 'drifted',
    ambiguous: 'ambiguous',
    conflicted: 'conflicted',
    unsupported: 'unsupported',
    read_only: 'read_only',
  }
  const sourceMap: Record<string, Site['source']> = {
    web: 'panel',
    panel: 'panel',
    cli: 'kejilion',
    discovered: 'kejilion',
    external: 'external',
  }
  const actions = raw.allowedActions || []
  const certificateStatus = raw.tls?.enabled ? raw.tls.status || 'unknown' : 'missing'
  return {
    id: raw.id,
    primaryDomain: raw.primaryDomain,
    accessUrls: raw.accessUrls,
    domains: raw.domains || [raw.primaryDomain],
    type: kindMap[raw.kind] || 'unknown',
    enabled: raw.enabled,
    health: (['healthy', 'warning', 'critical'].includes(raw.health || '')
      ? raw.health
      : 'unknown') as Site['health'],
    consistency: consistencyMap[raw.consistency || ''] || 'unknown',
    access:
      actions.length > 0 || (raw.origin === 'web' && raw.consistency === 'in_sync')
        ? 'managed'
        : raw.origin === 'external'
          ? 'unmanaged'
          : 'read-only',
    source: sourceMap[raw.origin || ''] || 'unknown',
    rootPath: raw.documentRoot,
    upstream: raw.target,
    certificate: {
      status: (['valid', 'expiring', 'expired', 'missing'].includes(certificateStatus)
        ? certificateStatus
        : 'unknown') as NonNullable<Site['certificate']>['status'],
      issuer: raw.tls?.source,
      expiresAt: raw.tls?.expiresAt,
    },
    resourceVersion: raw.resourceVersion || '',
    observedAt: raw.reconciledAt,
    reason: raw.warnings?.[0],
    warnings: raw.warnings,
    allowedActions: actions,
    artifacts: raw.artifacts,
  }
}

function normalizeContainer(raw: RawContainer): DockerInventory['containers'][number] {
  const actions = raw.allowedActions || []
  const state = ['running', 'paused', 'restarting', 'exited', 'dead', 'created'].includes(raw.state)
    ? raw.state
    : 'unknown'
  return {
    id: raw.id,
    name: raw.name,
    image: raw.image,
    state: state as DockerInventory['containers'][number]['state'],
    networkMode: raw.networkMode,
    health: (['healthy', 'warning', 'critical'].includes(raw.health || '') ? raw.health : 'unknown') as
      | 'healthy'
      | 'warning'
      | 'critical'
      | 'unknown',
    access: actions.length > 0 ? 'managed' : raw.ownership === 'external' ? 'unmanaged' : 'read-only',
    consistency: raw.ownership === 'ambiguous' ? 'ambiguous' : 'synced',
    project: raw.composeProject,
    service: raw.composeService,
    createdAt: raw.createdAt,
    ports: (raw.ports || []).map((port) => ({
      privatePort: port.privatePort,
      publicPort: port.publicPort,
      ip: port.ip,
      protocol: (port.protocol || port.type || 'tcp') as 'tcp' | 'udp' | 'sctp',
    })),
    networks: raw.networks || [],
    mounts: (raw.mounts || []).map((mount) => ({
      type: mount.type || 'unknown',
      name: mount.name,
      source: mount.source,
      destination: mount.destination || '',
    })),
    allowedActions: actions,
    resourceVersion: raw.resourceVersion,
    statusText: raw.status,
  }
}

function normalizeJob(raw: RawJob): Job {
  const knownStates: Job['status'][] = [
    'queued',
    'running',
    'succeeded',
    'failed_rolled_back',
    'failed_needs_attention',
    'interrupted',
    'cancelled',
  ]
  const status: Job['status'] = knownStates.includes(raw.state as Job['status']) ? (raw.state as Job['status']) : 'failed'
  return {
    id: raw.id,
    action: raw.action,
    resourceType: raw.targetKind,
    resourceName: raw.targetLabel || raw.targetId,
    status,
    progress: raw.progress,
    actor: raw.origin,
    source: (['web', 'cli', 'reconcile', 'system'].includes(raw.origin || '') ? raw.origin : 'system') as Job['source'],
    createdAt: raw.createdAt,
    startedAt: raw.startedAt,
    finishedAt: raw.finishedAt,
    errorCode: raw.error?.code,
    errorMessage: raw.error?.detail || raw.error?.title,
    stages: raw.stage
      ? [
          {
            name: raw.stage,
            status,
          },
        ]
      : undefined,
  }
}

// Keep resize ordering across component unmount/remount for the same running
// job. An older request must finish before a reopened window applies its size.
const appTerminalResizeQueues = new Map<string, Promise<{ accepted: boolean }>>()

async function resizeAppTerminal(id: string, rows: number, columns: number): Promise<{ accepted: boolean }> {
  const previous = appTerminalResizeQueues.get(id)
  const pending = (previous?.catch(() => undefined) ?? Promise.resolve()).then(() =>
    request<{ accepted: boolean }>(`/app-jobs/${encodeURIComponent(id)}/resize`, {
      method: 'POST', body: { rows, columns },
    }),
  )
  appTerminalResizeQueues.set(id, pending)
  try {
    return await pending
  } finally {
    if (appTerminalResizeQueues.get(id) === pending) appTerminalResizeQueues.delete(id)
  }
}

async function getAppInventory(signal?: AbortSignal, after?: Promise<void>) {
  if (after) await after
  return request<AppMarketInventory>('/apps', { signal })
}

export const api = {
  cinema: {
    metadata: (query: import('./cinemaMetadata').CinemaQuery, signal?: AbortSignal) =>
      request<{ items: import('./cinemaMetadata').CinemaMetadata[] }>('/cinema/metadata', { method: 'POST', body: query, signal }),
  },
  browser: {
    component: (signal?: AbortSignal) => request<import('./webBrowser').BrowserComponent>('/browser/component', { signal }),
    componentAction: (action: import('./webBrowser').BrowserComponentAction, expectedResourceVersion: string, kind?: import('./webBrowser').BrowserComponentKind) => request<import('./webBrowser').BrowserComponentJob>('/browser/component/actions', { method: 'POST', body: { action, expectedResourceVersion, ...(kind ? { kind } : {}) } }),
    status: (signal?: AbortSignal) => request<{ ready: boolean; reason?: string; kind?: import('./webBrowser').BrowserComponentKind; maxTabs: number }>('/browser/status', { signal }),
    csrf: () => csrfToken,
  },
  virtualMachines: {
    list: (signal?: AbortSignal) => request<VMSnapshot>('/virtual-machines', { signal }),
    action: (input: VMRequest) => request<VMJob>('/virtual-machines/actions', { method: 'POST', body: input }),
    csrf: () => csrfToken,
  },
  music: {
    cache: (body: import('./musicInfoCache').MusicCacheInput, signal?: AbortSignal): Promise<{ items: import('./musicInfoCache').MusicRecord[] }> =>
      request('/music/cache', { method: 'POST', body, signal }),
    metadata: (body: import('./musicOnline').MusicQuery, signal?: AbortSignal): Promise<import('./musicOnline').OnlineMusic> =>
      request('/music/metadata', { method: 'POST', body, signal }),
  },
  tutorials: {
    videos: (platform: 'bilibili' | 'youtube', signal?: AbortSignal): Promise<TutorialVideoFeed> =>
      request<TutorialVideoFeed>('/tutorials/videos', { query: { platform }, signal }),
    metadata: (url: string, signal?: AbortSignal): Promise<TutorialVideoMetadata> =>
      request<TutorialVideoMetadata>('/tutorials/metadata', { query: { url }, signal }),
  },
  auth: {
    passkeys: {
      status: (signal?: AbortSignal) => request<{ available: boolean; origin?: string; detectedOrigin?: string; configurable: boolean; originManaged: boolean }>('/auth/passkeys/status', { signal }),
      list: (signal?: AbortSignal) => request<PasskeyList>('/auth/passkeys', { signal }),
      configureOrigin: (body: { password: string; totpCode?: string }, signal?: AbortSignal) =>
        request<{ available: boolean; origin?: string; detectedOrigin?: string; originManaged: boolean }>('/auth/passkeys/origin', { method: 'POST', body, signal }),
      disableOrigin: (body: { password: string; totpCode?: string }, signal?: AbortSignal) =>
        request<{ reauthenticate: boolean }>('/auth/passkeys/origin/disable', { method: 'POST', body, signal }),
      registerBegin: (body: { password: string; totpCode?: string; name: string }, signal?: AbortSignal) =>
        request<{ ceremonyId: string; publicKey: PasskeyCreationOptions }>('/auth/passkeys/register/begin', { method: 'POST', body, signal }),
      registerFinish: (body: { ceremonyId: string; credential: PasskeyCredentialJSON }, signal?: AbortSignal) =>
        request<{ reauthenticate: boolean }>('/auth/passkeys/register/finish', { method: 'POST', body, signal }),
      delete: (body: { id: string; password: string; totpCode?: string }, signal?: AbortSignal) =>
        request<{ reauthenticate: boolean }>('/auth/passkeys/delete', { method: 'POST', body, signal }),
      loginBegin: (body: { username: string }, signal?: AbortSignal) =>
        request<{ ceremonyId: string; publicKey: PasskeyRequestOptions }>('/auth/passkeys/login/begin', { method: 'POST', body, signal }),
      loginFinish: async (body: { ceremonyId: string; credential: PasskeyCredentialJSON; totpCode?: string }, signal?: AbortSignal): Promise<AuthStatus> => {
        const session = await request<AuthSession>('/auth/passkeys/login/finish', { method: 'POST', body, signal })
        return { setupRequired: false, authenticated: true, appearance: session.appearance, user: session.user, csrfToken: session.csrfToken, expiresAt: session.expiresAt }
      },
    },
    status: async (signal?: AbortSignal): Promise<AuthStatus> => {
      const bootstrap = await request<{
        required: boolean; appearance?: LoginAppearance; authenticated?: boolean; session?: AuthSession
      }>('/auth/bootstrap', { signal })
      if (bootstrap.required) return { setupRequired: true, authenticated: false }
      if (bootstrap.authenticated === false) {
        return { setupRequired: false, authenticated: false, ...(bootstrap.appearance ? { loginAppearance: bootstrap.appearance } : {}) }
      }
      if (bootstrap.authenticated === true && bootstrap.session) {
        const session = bootstrap.session
        // The token is nested only in the combined status response. Never
        // replace a missing/stale CSRF cookie with a newly issued write token.
        pickCsrfToken(new Headers(), session)
        return { setupRequired: false, authenticated: true, appearance: session.appearance,
          user: session.user, csrfToken: session.csrfToken, expiresAt: session.expiresAt }
      }
      // Older panels do not include authenticated/session in bootstrap status.
      try {
        const session = await request<AuthSession>('/auth/session', { signal })
        return {
          setupRequired: false,
          authenticated: true,
          appearance: session.appearance,
          user: session.user,
          csrfToken: session.csrfToken,
          expiresAt: session.expiresAt,
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          return { setupRequired: false, authenticated: false, ...(bootstrap.appearance ? { loginAppearance: bootstrap.appearance } : {}) }
        }
        throw error
      }
    },
    setup: async (body: SetupRequest): Promise<AuthStatus> => {
      const session = await request<AuthSession>('/auth/bootstrap', { method: 'POST', body })
      return {
        setupRequired: false,
        authenticated: true,
        appearance: session.appearance,
        user: session.user,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
      }
    },
    login: async (body: LoginRequest): Promise<AuthStatus> => {
      const session = await request<AuthSession>('/auth/login', { method: 'POST', body })
      return {
        setupRequired: false,
        authenticated: true,
        appearance: session.appearance,
        user: session.user,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
      }
    },
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
  },
  preferences: {
    get: (signal?: AbortSignal): Promise<UserPreferences> => request<UserPreferences>('/settings/preferences', { signal }),
    update: (body: UserPreferencesPatch & { expectedResourceVersion: string }, signal?: AbortSignal): Promise<UserPreferences> =>
      request<UserPreferences>('/settings/preferences', { method: 'PUT', body, signal }),
  },
  desktop: {
    appearance: (signal?: AbortSignal): Promise<AppearanceSettings> =>
      request<AppearanceSettings>('/settings/appearance', { signal }),
    updateAppearance: (body: Omit<AppearanceSettings, 'configured' | 'resourceVersion'> & { expectedResourceVersion: string }): Promise<AppearanceSettings> =>
      request<AppearanceSettings>('/settings/appearance', { method: 'PUT', body }),
    workspace: (signal?: AbortSignal): Promise<DesktopWorkspace> =>
      request<DesktopWorkspace>('/desktop/workspace', { signal }),
    updateWorkspace: (body: DesktopWorkspaceUpdate): Promise<DesktopWorkspace> =>
      request<DesktopWorkspace>('/desktop/workspace', { method: 'PUT', body }),
    scenePacks: (signal?: AbortSignal): Promise<ScenePackList> =>
      request<ScenePackList>('/desktop/scene-packs', { signal }),
    installScenePack: (id: string, expectedResourceVersion: string): Promise<ScenePack> =>
      request<ScenePack>(`/desktop/scene-packs/${encodeURIComponent(id)}/install`, { method: 'POST', body: { expectedResourceVersion } }),
    deleteScenePack: (id: string, expectedResourceVersion: string): Promise<void> =>
      request<void>(`/desktop/scene-packs/${encodeURIComponent(id)}`, { method: 'DELETE', body: { expectedResourceVersion } }),
    setScenePackSource: (source: ScenePackSource): Promise<{ source: ScenePackSource }> =>
      request<{ source: ScenePackSource }>('/desktop/scene-packs/source', { method: 'PUT', body: { source } }),
    scenePackThumbURL: (id: string, version?: string): string =>
      buildUrl(`/desktop/scene-packs/${encodeURIComponent(id)}/thumb`, version ? { v: version } : undefined),
    /** Poster of an installed pack: the still wallpaper shown before and instead of the live page. */
    scenePackPosterURL: (id: string): string =>
      buildUrl(`/desktop/scene-packs/${encodeURIComponent(id)}/poster`),
    shortcutIconURL: (id: string, version?: string): string =>
      buildUrl(`/desktop/shortcuts/${encodeURIComponent(id)}/icon`, version ? { v: version } : undefined),
    /** Fetches a site's favicon bytes for the shortcut icon preview. The caller decides whether to keep them. */
    previewShortcutIcon: async (url: string, signal?: AbortSignal): Promise<Blob> => {
      const response = await rawFileResponse('/desktop/icon-preview', {
        method: 'POST', body: JSON.stringify({ url }), headers: { 'Content-Type': 'application/json' }, signal,
      })
      return response.blob()
    },
    importIconFromURL: async (url: string, signal?: AbortSignal): Promise<Blob> => {
      const response = await rawFileResponse('/desktop/icon-preview', {
        method: 'POST', body: JSON.stringify({ url, source: 'image' }), headers: { 'Content-Type': 'application/json' }, signal,
      })
      return response.blob()
    },
    uploadShortcutIcon: (id: string, file: File): Promise<DesktopShortcutIconResult> =>
      uploadDesktopIcon('shortcuts', id, file),
    siteIconURL: (id: string, version?: string): string =>
      buildUrl(`/desktop/sites/${encodeURIComponent(id)}/icon`, version ? { v: version } : undefined),
    uploadSiteIcon: (id: string, file: File): Promise<DesktopShortcutIconResult> =>
      uploadDesktopIcon('sites', id, file),
    removeSiteIcon: (id: string): Promise<void> =>
      request<void>(`/desktop/sites/${encodeURIComponent(id)}/icon`, { method: 'DELETE' }),
    removeShortcutIcon: (id: string): Promise<void> =>
      request<void>(`/desktop/shortcuts/${encodeURIComponent(id)}/icon`, { method: 'DELETE' }),
    wallpapers: (signal?: AbortSignal): Promise<CustomWallpaperList> =>
      request<CustomWallpaperList>('/desktop/wallpapers', { signal }),
    /** Uploads a prepared wallpaper; progress is reported from 0 to 1. */
    uploadWallpaper: (upload: CustomWallpaperUpload, onProgress?: (fraction: number) => void): Promise<CustomWallpaper> =>
      new Promise<CustomWallpaper>((resolve, reject) => {
        const form = new FormData()
        const { image, thumb, ...metadata } = upload
        form.append('metadata', JSON.stringify(metadata))
        form.append('image', image, 'wallpaper')
        form.append('thumb', thumb, 'thumbnail')
        const xhr = new XMLHttpRequest()
        xhr.open('POST', buildUrl('/desktop/wallpapers'))
        xhr.withCredentials = true
        xhr.responseType = 'json'
        if (csrfToken) xhr.setRequestHeader('X-CSRF-Token', csrfToken)
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total)
        }
        xhr.onerror = () => reject(new ApiError('壁纸上传连接中断。', 0, 'network_error'))
        xhr.onload = () => {
          const payload = xhr.response
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(payload as CustomWallpaper)
            return
          }
          const problem = payload && typeof payload === 'object' ? (payload as ProblemPayload) : undefined
          reject(new ApiError(
            problem?.detail || problem?.title || '壁纸上传失败。',
            xhr.status,
            problem?.code || 'desktop_wallpaper_upload_failed',
            payload,
            problem?.requestId,
          ))
        }
        xhr.send(form)
      }),
    deleteWallpaper: (id: string): Promise<void> =>
      request<void>(`/desktop/wallpapers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    wallpaperImageURL: (id: string): string =>
      buildUrl(`/desktop/wallpapers/${encodeURIComponent(id)}/image`),
    wallpaperThumbURL: (id: string): string =>
      buildUrl(`/desktop/wallpapers/${encodeURIComponent(id)}/thumb`),
  },
  offers: {
    list: async (options: { refresh?: boolean; signal?: AbortSignal } = {}): Promise<OffersSnapshot> =>
      normalizeOffers(await request<unknown>('/offers', {
        query: options.refresh ? { refresh: 1 } : undefined,
        signal: options.signal,
      })),
  },
  agent: {
    health: async (signal?: AbortSignal) => normalizeAgent(await request<RawAgentHealth>('/agent/health', { signal })),
    capabilities: async (signal?: AbortSignal) => {
      type Capability = { id: string; enabled: boolean; reason?: string; methods?: string[] }
      const result = await request<ApiList<Capability> | Capability[]>('/capabilities', { signal })
      return normalizeList(result).items
    },
  },
  overview: {
    get: async (
      signal?: AbortSignal,
      onUpdate?: (overview: SystemOverview) => void,
      readInventory = getAppInventory,
    ): Promise<SystemOverview> => {
      type Capability = { id: string; enabled: boolean; reason?: string; methods?: string[] }
      // Keep the CPU sample isolated from the optional requests triggered by this page.
      let legacy = false
      let runtimeFailed = false
      const runtime = request<RawSystemSummary>('/system/runtime', { signal }).catch((error) => {
        if (!(error instanceof ApiError) || ![404, 501].includes(error.status)) throw error
        legacy = true
        return request<RawSystemSummary>('/system/summary', { signal })
      }).catch((error) => {
        if (signal?.aborted || (error instanceof ApiError && [401, 403].includes(error.status))) throw error
        runtimeFailed = true
        legacy = false
        // Structural defaults are never displayed as observations; independent
        // management reads can still recover when the runtime collector fails.
        return { hostname: '', os: '', uptimeSeconds: 0, collectedAt: '',
          load: { one: 0, five: 0, fifteen: 0 }, cpu: { cores: 0, usagePercent: 0 },
          memory: { totalBytes: 0, availableBytes: 0, usedBytes: 0, usagePercent: 0 },
          disks: [], network: { receivedBytes: 0, sentBytes: 0 } } as RawSystemSummary
      })
      // Let the shell join the pending read even when health wins the race.
      // Pass just the readiness signal. Runtime results stay in the overview,
      // and its core reads still start before the optional market request.
      const appsRequest = readInventory(signal, runtime.then(() => undefined)).catch(() => undefined)
      const system = await runtime
      const resources = normalizeSystemResources(system)
      const reads: NonNullable<SystemOverview['reads']> = {
        runtime: { state: runtimeFailed ? 'error' : 'ready', observedAt: system.collectedAt || undefined },
        config: { state: legacy ? 'ready' : 'loading' },
        'ssh-defense': { state: legacy ? 'ready' : 'loading' },
        bbrv3: { state: legacy ? 'ready' : 'loading' },
        capabilities: { state: 'loading' },
      }
      const agentRequest = request<RawAgentHealth>('/agent/health', { signal })
      const capabilitiesRequest = request<ApiList<Capability> | Capability[]>('/capabilities', { signal })
        .catch(() => undefined)
      const sitesRequest = request<ApiList<RawSite> | RawSite[]>('/sites', { signal })
        .catch(() => undefined)
      const dockerRequest = request<RawDockerSummary>('/docker/summary', { signal })
        .catch(() => undefined)
      const containersRequest = request<ApiList<RawContainer> | RawContainer[]>('/docker/containers', { signal })
        .catch(() => undefined)
      const publicNetworkRequest = request<RawPublicNetworkSummary>('/system/public-network', { signal })
        .catch(() => undefined)
      let agent: RawAgentHealth | undefined
      let capabilitiesResult: ApiList<Capability> | Capability[] | undefined
      let sitesResult: ApiList<RawSite> | RawSite[] | undefined
      let appsResult: AppMarketInventory | undefined
      let dockerResult: RawDockerSummary | undefined
      let containersResult: ApiList<RawContainer> | RawContainer[] | undefined
      let publicNetwork: RawPublicNetworkSummary | undefined = system.publicNetwork
      let capabilities: SystemOverview['management']['capabilities'] = {}
      let sitesSummary: SystemOverview['sites']
      let containersSummary: SystemOverview['containers']
      let appsSummary: SystemOverview['apps']
      let services: SystemOverview['services'] = []
      let previousOverview: SystemOverview | undefined
      let revision = 0
      let builtRevision = -1
      const knownServices = [
        { id: 'nginx', name: 'Nginx' },
        { id: 'mysql', name: 'MySQL' },
        { id: 'php', name: 'PHP' },
        { id: 'php74', name: 'PHP 7.4' },
        { id: 'redis', name: 'Redis' },
      ]
      const refreshServices = () => {
        if (!dockerResult) {
          services = []
          return
        }
        const containers = normalizeList(containersResult).items
        services = [
          {
            id: 'docker',
            name: 'Docker Engine',
            state: dockerResult.available ? 'running' : 'stopped',
            version: dockerResult.serverVersion,
          },
          ...knownServices.flatMap((known) => {
            const container = containers.find((item) => item.name.replace(/^\/+/, '') === known.id)
            if (!container) return []
            const state: SystemOverview['services'][number]['state'] =
              container.state === 'running'
                ? 'running'
                : container.state === 'paused' || container.state === 'restarting'
                  ? 'degraded'
                  : ['exited', 'dead', 'created'].includes(container.state)
                    ? 'stopped'
                    : 'unknown'
            return [{ id: known.id, name: known.name, state, detail: container.image }]
          }),
        ]
      }
      const publicNetworkSummary = (): SystemOverview['publicNetwork'] => ({
        ipv4: publicNetwork?.ipv4,
        ipv6: publicNetwork?.ipv6,
        isp: publicNetwork?.isp,
        country: publicNetwork?.country,
        countryCode: publicNetwork?.countryCode,
        region: publicNetwork?.region,
        city: publicNetwork?.city,
        timezone: publicNetwork?.timezone,
        source: publicNetwork?.source,
        updatedAt: publicNetwork?.updatedAt,
      })
      const build = (): SystemOverview => {
        if (previousOverview && builtRevision === revision) return previousOverview
        if (previousOverview) {
          previousOverview = {
            ...previousOverview,
            reads: { ...reads },
            agent: agent ? normalizeAgent(agent) : previousOverview.agent,
            publicNetwork: publicNetworkSummary(),
            management:
              previousOverview.management.capabilities === capabilities
                ? previousOverview.management
                : { ...previousOverview.management, capabilities },
            services,
            sites: sitesSummary,
            containers: containersSummary,
            apps: appsSummary,
          }
          builtRevision = revision
          return previousOverview
        }
        const overview: SystemOverview = {
          ...resources,
          reads: { ...reads },
          publicNetwork: publicNetworkSummary(),
          management: {
          ssh: {
            ports: system.management?.ssh?.ports || [],
            source:
              system.management?.ssh?.source === 'configured' || system.management?.ssh?.source === 'default'
                ? system.management.ssh.source
                : 'unknown',
            defense: {
              available: Boolean(system.management?.ssh?.defense?.available),
              installed: Boolean(system.management?.ssh?.defense?.installed),
              running: Boolean(system.management?.ssh?.defense?.running),
              enabled: Boolean(system.management?.ssh?.defense?.enabled),
              autostart: Boolean(system.management?.ssh?.defense?.autostart),
              jail: system.management?.ssh?.defense?.jail,
              banned: Math.max(0, Number(system.management?.ssh?.defense?.banned) || 0),
              message: system.management?.ssh?.defense?.message,
            },
          },
          dns: {
            servers: system.management?.dns?.servers || [],
            manager: system.management?.dns?.manager || 'unknown',
          },
          timezone: system.management?.timezone,
          swap: {
            totalBytes: system.memory.swapTotalBytes || 0,
            usedBytes: system.memory.swapUsedBytes || 0,
            activeDevices: system.management?.swap?.activeDevices || 0,
            path: system.management?.swap?.path || '/swapfile',
            fileExists: Boolean(system.management?.swap?.fileExists),
            fileActive: Boolean(system.management?.swap?.fileActive),
            fileSizeBytes: system.management?.swap?.fileSizeBytes || 0,
            fileUsedBytes: system.management?.swap?.fileUsedBytes || 0,
            legacyExists: Boolean(system.management?.swap?.legacyExists),
            legacyActive: Boolean(system.management?.swap?.legacyActive),
            legacySizeBytes: system.management?.swap?.legacySizeBytes || 0,
            otherActiveDevices: system.management?.swap?.otherActiveDevices || 0,
            otherSwapTotalBytes: system.management?.swap?.otherSwapTotalBytes || 0,
            otherSwapUsedBytes: system.management?.swap?.otherSwapUsedBytes || 0,
          },
          packageManager: system.management?.packageManager,
          packageSources: system.management?.packageSources || [],
          maintenance: normalizeMaintenance(system.management?.maintenance),
          ipPreference:
            system.management?.ipPreference === 'ipv4' || system.management?.ipPreference === 'system_default'
              ? system.management.ipPreference
              : 'unknown',
          kernelOptimization: {
            enabled: Boolean(system.management?.kernelOptimization?.enabled),
            profile: system.management?.kernelOptimization?.profile,
            source: system.management?.kernelOptimization?.source,
          },
          bbr: {
            supported: Boolean(system.management?.bbr?.supported),
            enabled: Boolean(system.management?.bbr?.enabled),
            congestionControl: system.management?.bbr?.congestionControl,
            defaultQDisc: system.management?.bbr?.defaultQDisc,
            available: system.management?.bbr?.available || [],
          },
          bbrv3: {
            available: Boolean(system.management?.bbrv3?.available),
            supported: Boolean(system.management?.bbrv3?.supported),
            installed: Boolean(system.management?.bbrv3?.installed),
            active: Boolean(system.management?.bbrv3?.active),
            architecture: system.management?.bbrv3?.architecture,
            os: system.management?.bbrv3?.os,
            codename: system.management?.bbrv3?.codename,
            runningKernel: system.management?.bbrv3?.runningKernel,
            installedKernel: system.management?.bbrv3?.installedKernel,
            congestionControl: system.management?.bbrv3?.congestionControl,
            defaultQDisc: system.management?.bbrv3?.defaultQDisc,
            rebootRequired: Boolean(system.management?.bbrv3?.rebootRequired),
            reason: system.management?.bbrv3?.reason,
          },
          capabilities,
        },
        services,
        agent: agent ? normalizeAgent(agent) : { connected: false, compatible: false, readOnly: true },
        sites: sitesSummary,
        containers: containersSummary,
        apps: appsSummary,
        }
        previousOverview = overview
        builtRevision = revision
        return overview
      }

      const emit = () => { if (!signal?.aborted) onUpdate?.(build()) }
      emit()
      type Management = NonNullable<RawSystemSummary['management']>
      const readManagement = async (group: 'config' | 'ssh-defense' | 'bbrv3') => {
        if (legacy) return
        try {
          const snapshot = await request<{ state: Management & NonNullable<Management['bbrv3']> & NonNullable<NonNullable<Management['ssh']>['defense']>; observedAt: string }>(`/system/management/${group}`, { signal })
          const existing = system.management || {}
          if (group === 'config') {
            // An independent slow read may have finished first; do not erase it.
            system.management = { ...snapshot.state,
              ssh: { ...snapshot.state.ssh, defense: existing.ssh?.defense }, bbrv3: existing.bbrv3 }
          } else if (group === 'ssh-defense') {
            system.management = { ...existing, ssh: { ...existing.ssh, defense: snapshot.state } }
          } else {
            system.management = { ...existing, bbrv3: snapshot.state }
          }
          const available = group === 'config' || snapshot.state.available === true
          reads[group] = { state: available ? 'ready' : 'error', observedAt: snapshot.observedAt }
        } catch {
          reads[group] = { state: 'error' }
        }
        previousOverview = undefined
        revision += 1
        emit()
      }
      await Promise.allSettled([
        readManagement('config'), readManagement('ssh-defense'), readManagement('bbrv3'),
        agentRequest.then((value) => { agent = value; revision += 1; emit() }),
        capabilitiesRequest.then((value) => {
          reads.capabilities = { state: value === undefined ? 'error' : 'ready' }
          if (value === undefined) { revision += 1; emit(); return }
          capabilitiesResult = value
          capabilities = Object.fromEntries(
            normalizeList(capabilitiesResult).items.map((capability) => [
              capability.id,
              {
                enabled: capability.enabled,
                reason: capability.reason,
                methods: capability.methods,
              },
            ]),
          )
          revision += 1
          emit()
        }),
        sitesRequest.then((value) => {
          if (value === undefined) return
          sitesResult = value
          const sites = normalizeList(sitesResult).items.map(normalizeSite)
          sitesSummary = {
            total: sites.length,
            healthy: sites.filter((site) => site.health === 'healthy').length,
            drifted: sites.filter((site) => site.consistency !== 'synced').length,
          }
          revision += 1
          emit()
        }),
        dockerRequest.then((value) => {
          if (value === undefined) return
          dockerResult = value
          containersSummary = {
            total: dockerResult.containers,
            running: dockerResult.running,
            stopped: dockerResult.stopped,
          }
          refreshServices()
          revision += 1
          emit()
        }),
        containersRequest.then((value) => {
          if (value === undefined) return
          containersResult = value
          refreshServices()
          revision += 1
          emit()
        }),
        publicNetworkRequest.then((value) => {
          if (value === undefined) return
          publicNetwork = value
          revision += 1
          emit()
        }),
        appsRequest.then((value) => {
          if (value === undefined) return
          appsResult = value
          appsSummary = {
            total: appsResult.items.length,
            installed: appsResult.installed,
            running: appsResult.running,
            updateAvailable: appsResult.updateAvailable,
          }
          revision += 1
          emit()
        }),
      ])
      return build()
    },
  },
  cluster: {
    remoteAccess: (signal?: AbortSignal): Promise<import('@/types/api').ClusterRemoteAccess> => request('/cluster/remote-access', { signal }),
    hostRemoteAccess: (id: string, signal?: AbortSignal): Promise<import('@/types/api').ClusterRemoteAccess> => request(`/cluster/hosts/${encodeURIComponent(id)}/remote-access`, { signal }),
    updateHostRemoteAccess: (id: string, body: { terminalEnabled: boolean; filesEnabled: boolean; expectedResourceVersion: string }): Promise<import('@/types/api').ClusterRemoteAccess> => request(`/cluster/hosts/${encodeURIComponent(id)}/remote-access`, { method: 'PUT', body }),
    updateRemoteAccess: (body: { terminalEnabled: boolean; filesEnabled: boolean; expectedResourceVersion: string }): Promise<import('@/types/api').ClusterRemoteAccess> => request('/cluster/remote-access', { method: 'PUT', body }),
    hosts: (signal?: AbortSignal): Promise<ClusterHostList> =>
      request<ClusterHostList>('/cluster/hosts', { signal }),
    hostOrder: (signal?: AbortSignal): Promise<ClusterHostOrderPreference> =>
      request<ClusterHostOrderPreference>('/cluster/host-order', { signal }),
    updateHostOrder: (body: {
      ids: string[]
      expectedResourceVersion: string
    }): Promise<ClusterHostOrderPreference> =>
      request<ClusterHostOrderPreference>('/cluster/host-order', { method: 'PUT', body }),
    shareThemes: (signal?: AbortSignal): Promise<ShareThemeList> => request<ShareThemeList>('/cluster/share-themes', { signal }),
    uploadShareTheme: (file: File, expectedResourceVersion: string, signal?: AbortSignal): Promise<ScenePack> => {
      const form = new FormData()
      form.append('expectedResourceVersion', expectedResourceVersion)
      form.append('file', file)
      return request<ScenePack>('/cluster/share-themes/upload', { method: 'POST', body: form, signal })
    },
    installShareTheme: (id: string, expectedResourceVersion: string): Promise<ScenePack> => request<ScenePack>(`/cluster/share-themes/${encodeURIComponent(id)}/install`, { method: 'POST', body: { expectedResourceVersion } }),
    deleteShareTheme: (id: string, expectedResourceVersion: string): Promise<void> => request<void>(`/cluster/share-themes/${encodeURIComponent(id)}`, { method: 'DELETE', body: { expectedResourceVersion } }),
    selectShareTheme: (selected: string, expectedResourceVersion: string): Promise<void> => request<void>('/cluster/share-themes/selection', { method: 'PUT', body: { selected, expectedResourceVersion } }),
    shareSettings: (signal?: AbortSignal): Promise<ClusterShareSettings> =>
      request<ClusterShareSettings>('/cluster/share', { signal }),
    notificationHistory: (filters: Record<string, string>, signal?: AbortSignal): Promise<NotificationHistoryPage> =>
      request<NotificationHistoryPage>(`/cluster/notifications/history?${new URLSearchParams(filters)}`, { signal }),
    updateNotificationChannel: (body: { provider: NonNullable<ClusterNotificationSnapshot['provider']>; enabled: boolean; credential?: string; remove?: boolean; expectedResourceVersion: string }): Promise<ClusterNotificationSnapshot> =>
      request<ClusterNotificationSnapshot>('/cluster/notifications/channels', { method: 'PUT', body }),
    notificationChannelAction: (action: 'test' | 'discover', body: { provider: NonNullable<ClusterNotificationSnapshot['provider']>; expectedResourceVersion: string }): Promise<ClusterNotificationSnapshot> =>
      request<ClusterNotificationSnapshot>(`/cluster/notifications/channels/${action}`, { method: 'POST', body }),
    notifications: (signal?: AbortSignal): Promise<ClusterNotificationSnapshot> =>
      request<ClusterNotificationSnapshot>('/cluster/notifications', { signal }),
    updateNotifications: (body: {
      enabled: boolean
      locale: ClusterNotificationSnapshot['locale']
      rules: ClusterNotificationSnapshot['rules']
      provider: NonNullable<ClusterNotificationSnapshot['provider']>
      channelCredential?: string
      /** Compatibility input for servers released before multi-channel support. */
      telegramBotToken?: string
      expectedResourceVersion: string
    }): Promise<ClusterNotificationSnapshot> =>
      request<ClusterNotificationSnapshot>('/cluster/notifications', { method: 'PUT', body }),
    discoverNotifications: (expectedResourceVersion: string): Promise<ClusterNotificationSnapshot> =>
      request<ClusterNotificationSnapshot>('/cluster/notifications/discover', {
        method: 'POST', body: { expectedResourceVersion },
      }),
    testNotifications: (): Promise<ClusterNotificationSnapshot> =>
      request<ClusterNotificationSnapshot>('/cluster/notifications/test', {
        method: 'POST', body: {},
      }),
    updateShare: (body: {
      enabled: boolean
      title: string
      description: string
      hostOrder?: string[]
      expectedResourceVersion: string
    }): Promise<ClusterShareSettings> =>
      request<ClusterShareSettings>('/cluster/share', { method: 'PUT', body }),
    resetShareToken: (expectedResourceVersion: string): Promise<ClusterShareSettings> =>
      request<ClusterShareSettings>('/cluster/share/token', {
        method: 'POST',
        body: { expectedResourceVersion },
      }),
    publicShare: (token: string, signal?: AbortSignal): Promise<PublicClusterShareSnapshot> =>
      request<PublicClusterShareSnapshot>(`/public/cluster-share/${encodeURIComponent(token)}`, { signal }),
    host: (id: string, signal?: AbortSignal): Promise<ClusterHost> =>
      request<ClusterHost>(`/cluster/hosts/${encodeURIComponent(id)}`, { signal }),
    saveHostDetails: (id: string, body: ClusterHostDetails & { expectedResourceVersion: string }): Promise<ClusterHostDetails & { resourceVersion: string }> =>
      request(`/cluster/hosts/${encodeURIComponent(id)}/details`, { method: 'PUT', body }),
    add: (body: { name?: string; origin: string; pairingCode: string }): Promise<ClusterHost> =>
      request<ClusterHost>('/cluster/hosts', { method: 'POST', body }),
    rename: (
      id: string,
      body: { name: string; expectedResourceVersion: string },
    ): Promise<ClusterHost> =>
      request<ClusterHost>(`/cluster/hosts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body,
      }),
    remove: (
      id: string,
      expectedResourceVersion: string,
    ): Promise<{ deleted: boolean; remoteRevoked: boolean; credentialRemoved?: boolean }> =>
      request<{ deleted: boolean; remoteRevoked: boolean; credentialRemoved?: boolean }>(
        `/cluster/hosts/${encodeURIComponent(id)}`,
        { method: 'DELETE', body: { expectedResourceVersion } },
      ),
    refresh: (id: string): Promise<ClusterHost> =>
      request<ClusterHost>(`/cluster/hosts/${encodeURIComponent(id)}/refresh`, {
        method: 'POST',
      }),
    enableMutualFiles: (id: string): Promise<ClusterHost> =>
      request<ClusterHost>(`/cluster/hosts/${encodeURIComponent(id)}/mutual-files`, {
        method: 'POST',
      }),
    createPairingCode: (): Promise<ClusterPairingCode> =>
      request<ClusterPairingCode>('/cluster/pairing-codes/v2', { method: 'POST' }),
    createLightEnrollment: (name?: string): Promise<ClusterLightEnrollment> =>
      request<ClusterLightEnrollment>('/cluster/light-enrollments', {
        method: 'POST',
        body: { name: name?.trim() || undefined },
      }),
    lightBatchEnrollments: (signal?: AbortSignal): Promise<ClusterLightBatchEnrollmentList> =>
      request<ClusterLightBatchEnrollmentList>('/cluster/light-batch-enrollments', { signal }),
    createLightBatchEnrollment: (body: {
      namePrefix?: string
      maxUses: number
      expiresInSeconds: number
    }): Promise<ClusterLightBatchEnrollment> =>
      request<ClusterLightBatchEnrollment>('/cluster/light-batch-enrollments', {
        method: 'POST',
        body,
      }),
    revokeLightBatchEnrollment: (id: string): Promise<{ deleted: boolean }> =>
      request<{ deleted: boolean }>(
        `/cluster/light-batch-enrollments/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      ),
    controllers: async (signal?: AbortSignal): Promise<ApiList<ClusterController>> =>
      normalizeList(
        await request<ApiList<ClusterController> | ClusterController[]>(
          '/cluster/controllers',
          { signal },
        ),
      ),
    revokeController: (id: string): Promise<{ deleted: boolean }> =>
      request<{ deleted: boolean }>(`/cluster/controllers/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    setControllerFileRelay: (id: string, enabled: boolean): Promise<ClusterController> =>
      request<ClusterController>(`/cluster/controllers/${encodeURIComponent(id)}/file-relay`, {
        method: 'PUT',
        body: { enabled },
      }),
  },
  jobTerminals: {
    inputTransport: (kind: JobTerminalKind, id: string, signal?: AbortSignal): Promise<{ protocol: string }> =>
      request<{ protocol: string }>(`/job-terminals/${kind}/${encodeURIComponent(id)}/input-transport`, { method: 'POST', body: {}, signal }),
    inputBatch: (
      kind: JobTerminalKind,
      id: string,
      frames: Array<{ stream: string; seq: number; data: string }>,
      signal?: AbortSignal,
    ): Promise<{ acked: number; epoch?: string }> =>
      request<{ acked: number; epoch?: string }>(`/job-terminals/${kind}/${encodeURIComponent(id)}/input-batch`, { method: 'POST', body: { frames }, signal }),
    inputSocket: (kind: JobTerminalKind, id: string): { url: string; csrf: string } => {
      const url = new URL(buildUrl(`/job-terminals/${kind}/${encodeURIComponent(id)}/input-stream`), window.location.href)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      return { url: url.toString(), csrf: csrfToken }
    },
  },
  terminals: {
    batches: (signal?: AbortSignal): Promise<TerminalBatchList> => request('/terminal-batches', { signal }),
    getBatch: (id: string, signal?: AbortSignal): Promise<TerminalBatch> => request('/terminal-batches/' + encodeURIComponent(id), { signal }),
    startBatch: (body: { id: string; command: string; hostIds: string[] }): Promise<TerminalBatch> => request('/terminal-batches', { method: 'POST', body }),
    stopBatch: (id: string): Promise<{ accepted: boolean }> => request('/terminal-batches/' + encodeURIComponent(id) + '/stop', { method: 'POST', body: {} }),
    removeBatch: (id: string): Promise<{ accepted: boolean }> => request('/terminal-batches/' + encodeURIComponent(id) + '/record', { method: 'DELETE' }),
    list: (signal?: AbortSignal): Promise<{ items: TerminalSession[] }> =>
      request<{ items: TerminalSession[] }>('/terminal-sessions', { signal }),
	inputBatch: (sessionId: string, frames: Array<{ stream: string; seq: number; data: string }>, signal?: AbortSignal): Promise<{ acked: number }> =>
	  request<{ acked: number }>(`/terminal-sessions/${encodeURIComponent(sessionId)}/input-batch`, { method: 'POST', body: { frames }, signal }),
	inputTransport: (sessionId: string, signal?: AbortSignal): Promise<{ protocol: string }> =>
	  request<{ protocol: string }>(`/terminal-sessions/${encodeURIComponent(sessionId)}/input-transport`, { method: 'POST', body: {}, signal }),
	inputSocket: (sessionId: string): { url: string; csrf: string } => {
	  const url = new URL(buildUrl(`/terminal-sessions/${encodeURIComponent(sessionId)}/input-stream`), window.location.href)
	  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
	  return { url: url.toString(), csrf: csrfToken }
	},
    commands: (signal?: AbortSignal): Promise<TerminalQuickCommands> =>
      request<TerminalQuickCommands>('/terminal-commands', { signal }),
    updateCommands: (body: TerminalQuickCommandsUpdate): Promise<TerminalQuickCommands> =>
      request<TerminalQuickCommands>('/terminal-commands', { method: 'PUT', body }),
    history: (signal?: AbortSignal): Promise<TerminalHistory> =>
      request<TerminalHistory>('/terminal-history', { signal }),
    appendHistory: (body: TerminalHistoryAppend): Promise<TerminalHistory> =>
      request<TerminalHistory>('/terminal-history', { method: 'POST', body }),
    removeHistory: (command: string): Promise<TerminalHistory> =>
      request<TerminalHistory>('/terminal-history/remove', { method: 'POST', body: { command } }),
    clearHistory: (): Promise<TerminalHistory> =>
      request<TerminalHistory>('/terminal-history', { method: 'DELETE' }),
    prepareShortcut: (hostId: string, shortcutId: string): Promise<{ launchId: string; expiresAt: string }> =>
      request('/terminal-sessions', { method: 'POST', body: { hostId, shortcutId, rows: 30, columns: 120, prepareOnly: true } }),
    preparePurpose: (purpose: 'site-management'): Promise<{ launchId: string; expiresAt: string }> =>
      request('/terminal-sessions', { method: 'POST', body: { hostId: 'local', purpose, rows: 30, columns: 120, prepareOnly: true } }),
    resolvePurpose: (purpose: 'site-management', launchId?: string, signal?: AbortSignal): Promise<TerminalSession> =>
      request('/terminal-sessions', { method: 'POST', signal, body: { hostId: 'local', purpose, launchId, rows: 30, columns: 120, lookupOnly: true } }),
    resolveShortcut: (hostId: string, shortcutId: string, launchId?: string, signal?: AbortSignal): Promise<TerminalSession> =>
      request<TerminalSession>('/terminal-sessions', { method: 'POST', signal, body: { hostId, shortcutId, launchId, rows: 30, columns: 120, lookupOnly: true } }),
    acknowledgeLaunch: (sessionId: string, launchId: string): Promise<{ acknowledged: boolean }> =>
      request(`/terminal-sessions/${encodeURIComponent(sessionId)}/launch-ack`, { method: 'POST', body: { launchId }, signal: AbortSignal.timeout(5_000) }),
    open: (hostId: string, rows: number, columns: number, options?: { containerId?: string; resourceVersion?: string; retained?: boolean; shortcutId?: string; shortcutVersion?: string; launchId?: string; purpose?: 'site-management' }): Promise<TerminalSession> =>
      request<TerminalSession>('/terminal-sessions', {
        method: 'POST',
        body: { hostId, rows, columns, ...options },
      }),
    output: (
      sessionId: string,
      offset: number,
      signal?: AbortSignal,
    ): Promise<TerminalOutput> =>
      request<TerminalOutput>(`/terminal-sessions/${encodeURIComponent(sessionId)}/output`, {
        query: { offset, wait: 1000 },
        signal,
        // TerminalOutput has its own `data` field and is not an API envelope.
        unwrapEnvelope: false,
      }),
    input: (sessionId: string, data: string): Promise<{ accepted: boolean }> =>
      request<{ accepted: boolean }>(`/terminal-sessions/${encodeURIComponent(sessionId)}/input`, {
        method: 'POST', body: { data },
      }),
    resize: (sessionId: string, rows: number, columns: number): Promise<{ accepted: boolean }> =>
      request<{ accepted: boolean }>(`/terminal-sessions/${encodeURIComponent(sessionId)}/resize`, {
        method: 'POST', body: { rows, columns },
      }),
    close: (sessionId: string, signal: AbortSignal = AbortSignal.timeout(12_000)): Promise<{ closed: boolean }> =>
      request<{ closed: boolean }>(`/terminal-sessions/${encodeURIComponent(sessionId)}/close`, {
        method: 'POST', body: {}, signal,
      }),
    detach: (sessionId: string, signal: AbortSignal = AbortSignal.timeout(5_000)): Promise<{ detached: boolean }> =>
      request<{ detached: boolean }>(`/terminal-sessions/${encodeURIComponent(sessionId)}/detach`, {
        method: 'POST', body: {}, signal,
      }),
    // For a page that is going away: nothing can read the answer, and a
    // keepalive request is the only kind the browser lets finish afterwards.
    closeOnUnload: (sessionId: string): void => {
      const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' }
      if (csrfToken) headers['X-CSRF-Token'] = csrfToken
      void fetch(buildUrl(`/terminal-sessions/${encodeURIComponent(sessionId)}/close`), {
        method: 'POST', credentials: 'same-origin', keepalive: true, headers, body: '{}',
      }).catch(() => undefined)
    },
  },
  system: {
    services: (signal?: AbortSignal): Promise<SystemServicesSnapshot> =>
      request<SystemServicesSnapshot>('/system/services', { signal }),
    service: (name: string, signal?: AbortSignal): Promise<SystemServiceDetail> =>
      request<SystemServiceDetail>(`/system/services/${encodeURIComponent(name)}`, { signal }),
    serviceLogs: (name: string, signal?: AbortSignal): Promise<SystemServiceLogs> =>
      request<SystemServiceLogs>(`/system/services/${encodeURIComponent(name)}/logs`, { signal }),
    serviceAction: (body: SystemServiceActionInput): Promise<SystemServiceActionResult> =>
      request<SystemServiceActionResult>('/system/service-actions', { method: 'POST', body }),
    resources: async (signal?: AbortSignal): Promise<SystemResourceSnapshot> =>
      normalizeSystemResources(await request<RawSystemSummary>('/system/summary', { signal })),
    processes: (query: ProcessQuery = {}, signal?: AbortSignal): Promise<ProcessSnapshot> =>
      request<ProcessSnapshot>('/system/processes', {
        query: {
          q: query.search,
          sort: query.sort,
          order: query.order,
          limit: query.limit,
        },
        signal,
      }),
    action: (body: SystemActionInput): Promise<SystemActionResult> =>
      request<SystemActionResult>('/system/actions', { method: 'POST', body }),
    logsSummary: (signal?: AbortSignal): Promise<SystemLogsSummary> =>
      request<SystemLogsSummary>('/system/logs/summary', { signal }),
    logs: (query: SystemLogQuery, signal?: AbortSignal): Promise<SystemLogEntries> =>
      request<SystemLogEntries>('/system/logs', {
        query: {
          source: query.source,
          limit: query.limit,
          priority: query.source === 'system' || query.source === 'service' ? query.priority : undefined,
        },
        signal,
      }),
    hosts: (signal?: AbortSignal): Promise<HostsSnapshot> =>
      request<HostsSnapshot>('/system/hosts', { signal }),
    cron: (signal?: AbortSignal): Promise<CronSnapshot> =>
      request<CronSnapshot>('/system/cron', { signal }),
    networkInterfaces: (signal?: AbortSignal): Promise<NetworkInterfacesSnapshot> =>
      request<NetworkInterfacesSnapshot>('/system/network-interfaces', { signal }),
    trafficInterfaces: (signal?: AbortSignal): Promise<TrafficInterfacesSnapshot> =>
      request<TrafficInterfacesSnapshot>('/system/traffic-interfaces', { signal }),
    updateTrafficInterfaces: (body: TrafficInterfacesUpdate): Promise<TrafficInterfacesSnapshot> =>
      request<TrafficInterfacesSnapshot>('/system/traffic-interfaces', { method: 'PUT', body }),
    firewall: (signal?: AbortSignal): Promise<FirewallSnapshot> =>
      request<FirewallSnapshot>('/system/firewall', { signal }),
	portUsage: (signal?: AbortSignal): Promise<PortUsageSnapshot> =>
		request<PortUsageSnapshot>('/system/port-usage', { signal }),
	trafficShutdown: (signal?: AbortSignal): Promise<TrafficShutdownSnapshot> =>
		request<TrafficShutdownSnapshot>('/system/traffic-shutdown', { signal }),
	trafficShutdownAction: (body: TrafficShutdownActionInput): Promise<TrafficShutdownActionResult> =>
		request<TrafficShutdownActionResult>('/system/traffic-shutdown/actions', { method: 'POST', body }),
	accounts: async (signal?: AbortSignal): Promise<AccountManagementSnapshot> =>
		normalizeAccountManagementSnapshot(await request<AccountManagementSnapshot>('/system/accounts', { signal })),
	accountAction: (body: AccountManagementActionInput): Promise<AccountManagementActionResult> =>
		request<AccountManagementActionResult>('/system/account-actions', { method: 'POST', body }),
	sshDefense: (signal?: AbortSignal): Promise<SSHDefenseSnapshot> =>
		request<SSHDefenseSnapshot>('/system/ssh-defense', { signal }),
	sshDefenseAction: (body: SSHDefenseActionInput): Promise<SSHDefenseActionResult> =>
		request<SSHDefenseActionResult>('/system/ssh-defense/actions', { method: 'POST', body }),
	systemTuning: (signal?: AbortSignal): Promise<SystemTuningSnapshot> =>
		request<SystemTuningSnapshot>('/system/system-tuning', { signal }),
	 systemTuningAction: (body: SystemTuningActionInput): Promise<SystemTuningActionResult> =>
		request<SystemTuningActionResult>('/system/system-tuning/actions', { method: 'POST', body }),
	packages: (signal?: AbortSignal): Promise<SystemPackagesSnapshot> =>
		request<SystemPackagesSnapshot>('/system/packages', { signal }),
	packagesAction: (body: SystemPackagesActionInput): Promise<SystemPackagesActionResult> =>
		request<SystemPackagesActionResult>('/system/packages/actions', { method: 'POST', body }),
	virusScan: (signal?: AbortSignal): Promise<VirusScanSnapshot> =>
		request<VirusScanSnapshot>('/system/virus-scan', { signal }),
	virusScanAction: (body: VirusScanActionInput): Promise<VirusScanActionResult> =>
		request<VirusScanActionResult>('/system/virus-scan/actions', { method: 'POST', body }),
	disks: (signal?: AbortSignal): Promise<DiskManagementSnapshot> =>
		request<DiskManagementSnapshot>('/system/disk-partitions', { signal }),
	diskAction: (body: DiskManagementActionInput): Promise<DiskManagementJob> =>
		request<DiskManagementJob>('/system/disk-partition-actions', { method: 'POST', body }),
    resourceAction: (body: SystemResourceActionInput): Promise<SystemResourceActionResult> =>
      request<SystemResourceActionResult>('/system/resource-actions', { method: 'POST', body }),
    maintenance: async (
      signal?: AbortSignal,
    ): Promise<SystemOverview['management']['maintenance']> => {
      try {
        const snapshot = await request<{ state: NonNullable<RawSystemSummary['management']> }>('/system/management/config', { signal })
        return normalizeMaintenance(snapshot.state.maintenance)
      } catch (error) {
        if (!(error instanceof ApiError) || ![404, 501].includes(error.status)) throw error
        const summary = await request<RawSystemSummary>('/system/summary', { signal })
        return normalizeMaintenance(summary.management?.maintenance)
      }
    },
    publicNetwork: (signal?: AbortSignal): Promise<RawPublicNetworkSummary> =>
      request<RawPublicNetworkSummary>('/system/public-network', { signal }),
  },
  siteTraffic: {
    summary: (query: { period: string; host?: string }, signal?: AbortSignal): Promise<SiteTrafficSnapshot> =>
      request<SiteTrafficSnapshot>('/site-traffic', { query, signal }),
    action: (action: 'enable' | 'pause' | 'clear'): Promise<{ ok: boolean }> =>
      request<{ ok: boolean }>('/site-traffic/actions', { method: 'POST', body: { action } }),
  },
  sites: {
    accessPasswords: async (id: string, signal?: AbortSignal): Promise<SiteAccessPasswordRule[]> => {
      const result = normalizeList(await request<ApiList<SiteAccessPasswordRule> | SiteAccessPasswordRule[]>(
        `/sites/${encodeURIComponent(id)}/access-passwords`, { signal },
      ))
      return result.items
    },
    updateAccessAccount: async (id: string, body: SiteAccessAccountInput): Promise<SiteAccessPasswordRule[]> => {
      const result = normalizeList(await request<ApiList<SiteAccessPasswordRule> | SiteAccessPasswordRule[]>(
        `/sites/${encodeURIComponent(id)}/access-passwords/accounts`, { method: 'POST', body },
      ))
      return result.items
    },
    updateAccessRule: async (id: string, body: SiteAccessRuleInput): Promise<SiteAccessPasswordRule[]> => {
      const result = normalizeList(await request<ApiList<SiteAccessPasswordRule> | SiteAccessPasswordRule[]>(
        `/sites/${encodeURIComponent(id)}/access-passwords/rules`, { method: 'POST', body },
      ))
      return result.items
    },
    iconURL: (id: string): string =>
      buildUrl(`/sites/${encodeURIComponent(id)}/icon`),
    appearance: (id: string, signal?: AbortSignal): Promise<SiteAppearance> =>
      request<SiteAppearance>(`/sites/${encodeURIComponent(id)}/appearance`, { signal }),
    list: async (query?: { search?: string; cursor?: string }, signal?: AbortSignal): Promise<ApiList<Site>> => {
      const result = normalizeList(await request<ApiList<RawSite> | RawSite[]>('/sites', { query, signal }))
      return { ...result, items: result.items.map(normalizeSite) }
    },
    create: createSite,
    installations: async (signal?: AbortSignal): Promise<SiteInstallationProgress[]> => {
      const result = normalizeList(
        await request<ApiList<RawSiteInstallJob> | RawSiteInstallJob[]>('/site-installations', { signal }),
      )
      return result.items.map(normalizeSiteInstallationProgress)
    },
    installation: async (id: string, signal?: AbortSignal): Promise<SiteInstallationProgress> =>
      normalizeSiteInstallationProgress(
        await request<RawSiteInstallJob>(`/site-installations/${encodeURIComponent(id)}`, { signal }),
      ),
    terminal: (
      id: string,
      offset = 0,
      inputOpen = false,
      signal?: AbortSignal,
    ): Promise<AppTerminalChunk> =>
      request<AppTerminalChunk>(`/site-installations/${encodeURIComponent(id)}/terminal`, {
        query: { offset, wait: 1000, inputOpen },
        signal,
      }),
    terminalInput: (id: string, data: string): Promise<{ ok: boolean }> =>
      request<{ ok: boolean }>(`/site-installations/${encodeURIComponent(id)}/input`, {
        method: 'POST',
        body: { data },
      }),
    update: async (id: string, body: SiteInput): Promise<Site> =>
      normalizeSite(await request<RawSite>(`/sites/${encodeURIComponent(id)}`, { method: 'PATCH', body })),
    renewCertificate: async (id: string, primaryDomain: string, expectedResourceVersion?: string): Promise<Site> =>
      normalizeSite(
        await request<RawSite>(`/sites/${encodeURIComponent(id)}/certificate-renewal`, {
          method: 'POST',
          body: { primaryDomain, expectedResourceVersion },
        }),
      ),
    remove: (id: string, primaryDomain: string) =>
      request<SiteDeleteResult>(
        `/sites/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          body: { primaryDomain },
        },
      ),
  },
  webEnvironment: {
    summary: (signal?: AbortSignal): Promise<WebEnvironmentSummary> =>
      request<WebEnvironmentSummary>('/web-environment', { signal }),
    catalog: (signal?: AbortSignal): Promise<WebEnvironmentCatalog> =>
      request<WebEnvironmentCatalog>('/web-environment/catalog', { signal }),
    backups: async (signal?: AbortSignal): Promise<ApiList<WebEnvironmentBackup>> =>
      normalizeList(
        await request<ApiList<WebEnvironmentBackup> | WebEnvironmentBackup[]>(
          '/web-environment/backups',
          { signal },
        ),
      ),
    jobs: async (signal?: AbortSignal): Promise<ApiList<WebEnvironmentJob>> =>
      normalizeList(
        await request<ApiList<WebEnvironmentJob> | WebEnvironmentJob[]>('/web-environment/jobs', {
          signal,
        }),
      ),
    job: (id: string, signal?: AbortSignal): Promise<WebEnvironmentJob> =>
      request<WebEnvironmentJob>(`/web-environment/jobs/${encodeURIComponent(id)}`, { signal }),
    terminal: (
      id: string,
      offset = 0,
      inputOpen = false,
      signal?: AbortSignal,
    ): Promise<AppTerminalChunk> =>
      request<AppTerminalChunk>(`/web-environment/jobs/${encodeURIComponent(id)}/terminal`, {
        query: { offset, wait: 1000, inputOpen },
        signal,
      }),
    terminalInput: (id: string, data: string): Promise<void> =>
      request<void>(`/web-environment/jobs/${encodeURIComponent(id)}/input`, {
        method: 'POST',
        body: { data },
      }),
    start: (body: WebEnvironmentActionInput): Promise<WebEnvironmentJob> =>
      request<WebEnvironmentJob>('/web-environment/jobs', { method: 'POST', body }),
    backupDownloadURL: (id: string): string =>
      buildUrl(`/web-environment/backups/${encodeURIComponent(id)}`),
  },
  apps: {
    inventory: getAppInventory,
    localApp: (token: string, signal?: AbortSignal): Promise<LocalAppDocument> =>
      request<LocalAppDocument>(`/apps/local/${encodeURIComponent(token)}`, { signal }),
    createLocalApp: (body: LocalAppWriteInput): Promise<LocalAppDocument> =>
      request<LocalAppDocument>('/apps/local', { method: 'POST', body }),
    updateLocalApp: (token: string, body: LocalAppWriteInput): Promise<LocalAppDocument> =>
      request<LocalAppDocument>(`/apps/local/${encodeURIComponent(token)}`, { method: 'PUT', body }),
    deleteLocalApp: (token: string, resourceVersion: string): Promise<void> =>
      request<void>(`/apps/local/${encodeURIComponent(token)}`, { method: 'DELETE', body: { resourceVersion } }),
    installPort: (
      id: string,
      port: number,
      signal?: AbortSignal,
    ): Promise<AppInstallPortStatus> =>
      request<AppInstallPortStatus>(`/apps/${encodeURIComponent(id)}/install-port`, {
        query: { port },
        signal,
      }),
    install: (
      id: string,
      body: {
        hostPort?: number
        accessMode?: 'direct' | 'domain_only'
      },
    ): Promise<AppInstallJob> =>
      request<AppInstallJob>(`/apps/${encodeURIComponent(id)}/install`, { method: 'POST', body }),
    job: (id: string, signal?: AbortSignal): Promise<AppInstallJob> =>
      request<AppInstallJob>(`/app-jobs/${encodeURIComponent(id)}`, { signal }),
    jobs: async (signal?: AbortSignal): Promise<ApiList<AppInstallJob>> =>
      normalizeList(await request<ApiList<AppInstallJob> | AppInstallJob[]>('/app-jobs', { signal })),
    terminal: (
      id: string,
      offset: number,
      inputOpen = false,
      signal?: AbortSignal,
    ): Promise<AppTerminalChunk> =>
      request<AppTerminalChunk>(`/app-jobs/${encodeURIComponent(id)}/terminal`, {
        query: { offset, wait: 1000, inputOpen },
        signal,
      }),
    terminalInput: (id: string, data: string): Promise<{ ok: boolean }> =>
      request<{ ok: boolean }>(`/app-jobs/${encodeURIComponent(id)}/input`, {
        method: 'POST',
        body: { data },
      }),
    terminalResize: resizeAppTerminal,
    cancelJob: (id: string, signal?: AbortSignal): Promise<AppInstallJob> =>
      request<AppInstallJob>(`/app-jobs/${encodeURIComponent(id)}/cancel`, {
        method: 'POST', signal,
      }),
    action: (
      id: string,
      action: 'start' | 'stop' | 'restart' | 'update' | 'uninstall' | 'direct_access' | 'manage',
      body: { resourceVersion: string; accessMode?: 'direct' | 'domain_only'; jobId?: string },
      signal?: AbortSignal,
    ): Promise<AppMutationResult | AppInstallJob> =>
      request<AppMutationResult | AppInstallJob>(`/apps/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        signal,
        body,
      }),
    checkUpdate: (id: string, resourceVersion: string, signal?: AbortSignal): Promise<AppImageUpdateResult> =>
      request<AppImageUpdateResult>(`/apps/${encodeURIComponent(id)}/check_update`, {
        method: 'POST',
        signal,
        body: { resourceVersion },
      }),
  },
  diagnostics: {
    catalog: (signal?: AbortSignal): Promise<DiagnosticCatalog> =>
      request<DiagnosticCatalog>('/diagnostics', { signal }),
    jobs: async (signal?: AbortSignal): Promise<ApiList<DiagnosticJob>> =>
      normalizeList(
        await request<ApiList<DiagnosticJob> | DiagnosticJob[]>('/diagnostic-jobs', { signal }),
      ),
    job: (id: string, signal?: AbortSignal): Promise<DiagnosticJob> =>
      request<DiagnosticJob>(`/diagnostic-jobs/${encodeURIComponent(id)}`, { signal }),
    terminal: (
      id: string,
      offset = 0,
      inputOpen = false,
      signal?: AbortSignal,
    ): Promise<AppTerminalChunk> =>
      request<AppTerminalChunk>(`/diagnostic-jobs/${encodeURIComponent(id)}/terminal`, {
        query: { offset, wait: 1000, inputOpen },
        signal,
      }),
    terminalInput: (id: string, data: string): Promise<{ ok: boolean }> =>
      request<{ ok: boolean }>(`/diagnostic-jobs/${encodeURIComponent(id)}/input`, {
        method: 'POST',
        body: { data },
      }),
    start: (checkId: string): Promise<DiagnosticJob> =>
      request<DiagnosticJob>('/diagnostic-jobs', {
        method: 'POST',
        body: { checkId },
      }),
  },
  files: {
    entry: (
      path: string,
      signal?: AbortSignal,
      fileHostId?: string | null,
    ): Promise<FileEntry> =>
      request<FileEntry>('/files/entry', { query: { path }, signal, fileHostId }),
    entries: (
      paths: readonly string[],
      signal?: AbortSignal,
      fileHostId?: string | null,
    ): Promise<FileEntryBatchResult> =>
      request<FileEntryBatchResult>('/files/entries', {
        method: 'POST',
        body: { paths },
        signal,
        fileHostId,
      }),
    list: (
      path = '/',
      options?: { offset?: number; search?: string; limit?: number },
      signal?: AbortSignal,
      fileHostId?: string | null,
    ): Promise<FileDirectory> =>
      request<FileDirectory>('/files', {
        query: { path, limit: options?.limit ?? 100, offset: options?.offset, search: options?.search },
        signal,
        fileHostId,
      }),
    contentUrl: (
      path: string,
      disposition: 'inline' | 'attachment' = 'inline',
      fileHostId?: string | null,
    ): string =>
      buildUrl('/files/content', fileRequestQuery('/files/content', { path, disposition }, fileHostId)),
    archiveUrl: (
      entries: readonly Pick<FileEntry, 'path' | 'resourceVersion'>[],
      name: string,
      fileHostId?: string | null,
    ): string => buildUrl('/files/archive', fileRequestQuery('/files/archive', {
      selection: JSON.stringify({
        sources: entries.map((entry) => entry.path),
        expectedResourceVersions: Object.fromEntries(
          entries.map((entry) => [entry.path, entry.resourceVersion]),
        ),
      }),
      name,
    }, fileHostId)),
    archiveMemberUrl: (
      entry: Pick<FileEntry, 'path' | 'resourceVersion'>,
      members: readonly string[],
      name: string,
      raw = false,
      fileHostId?: string | null,
    ): string => buildUrl('/files/archive', fileRequestQuery('/files/archive', {
      selection: JSON.stringify({ sources: [entry.path], expectedResourceVersions: { [entry.path]: entry.resourceVersion } }),
      members: JSON.stringify({ entries: members, raw }),
      name,
    }, fileHostId)),
    archiveContents: (input: FileArchiveQuery, signal?: AbortSignal, fileHostId?: string | null): Promise<FileArchiveDirectory> =>
      request<FileArchiveDirectory>('/files/archive-contents', { method: 'POST', body: input, signal, fileHostId }),
    archiveJobs: (signal?: AbortSignal, fileHostId?: string | null): Promise<{ items: FileArchiveJob[] }> =>
      request<{ items: FileArchiveJob[] }>('/files/archive-jobs', { signal, fileHostId }),
    createArchiveJob: (input: FileActionInput, fileHostId?: string | null): Promise<FileArchiveJob> =>
      request<FileArchiveJob>('/files/archive-jobs', { method: 'POST', body: { operation: 'create', input }, fileHostId }),
    decideArchiveJob: (id: string, decision: import('@/types/api').FileConflictDecision, fileHostId?: string | null): Promise<{ ok: boolean }> =>
      request('/files/archive-jobs', { method: 'POST', body: { operation: 'decide', id, decision }, fileHostId }),
    changeArchiveJob: (id: string, operation: 'cancel' | 'clear', fileHostId?: string | null): Promise<{ ok: boolean }> =>
      request<{ ok: boolean }>('/files/archive-jobs', { method: 'POST', body: { operation, id }, fileHostId }),
    share: (
      path: string,
      resourceVersion: string,
      signal?: AbortSignal,
    ): Promise<FileShareLookup> =>
      request<FileShareLookup>('/files/shares', {
        query: { path, resourceVersion },
        signal,
      }),
    shares: (signal?: AbortSignal): Promise<FileShareList> =>
      request<FileShareList>('/files/shares', { signal }),
    createShare: (body: FileShareCreateInput): Promise<FileShareAdminView> =>
      request<FileShareAdminView>('/files/shares', {
        method: 'POST',
        body,
      }),
    deleteShare: (id: string): Promise<void> =>
      request<void>(`/files/shares/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    publicShare: (token: string, signal?: AbortSignal): Promise<PublicFileShareView> =>
      request<PublicFileShareView>(`/public/file-shares/${encodeURIComponent(token)}`, { signal }),
    transferFromPanel: async (
      input: CrossPanelFileTransferInput,
      onEvent: (event: CrossPanelFileTransferEvent) => void,
      signal?: AbortSignal,
      fileHostId?: string | null,
    ): Promise<FileEntry> => {
      if (input.background) {
        // Observe creation even if the caller detaches, so an explicit cancel
        // can always address an accepted job rather than lose its response ID.
        const job = await request<FileRemoteDownloadJob>('/files/transfers', { method: 'POST', body: input, fileHostId })
        return watchFileTransferJob(job, {
          resolve: async job => {
            if (!job.conflict) return
            const batch = new FileConflictBatch('跨主机复制', fileHostId || '本机', signal)
            try {
              await decideRemoteConflict({
                decideRemoteDownloadJob: (id,decision) => request(`/files/remote-downloads/${encodeURIComponent(id)}/decide`,{method:'POST',body:decision}),
                cancelRemoteDownloadJob: id => request(`/files/remote-downloads/${encodeURIComponent(id)}/cancel`,{method:'POST'}),
              },job,batch)
            } catch (error) {
              if (signal?.aborted && signal.reason !== 'file-transfer-detach') await request(`/files/remote-downloads/${encodeURIComponent(job.id)}/cancel`, {method:'POST'})
              throw error
            } finally { batch.close() }
          },
          get: (id) => request<FileRemoteDownloadJob>(`/files/remote-downloads/${encodeURIComponent(id)}`),
          cancel: (id) => request<FileRemoteDownloadJob>(`/files/remote-downloads/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
        }, onEvent, signal)
      }
      return streamFileEntry('/files/transfers', input, onEvent, signal,
      {
        failed: '跨主机复制失败。', failedCode: 'file_transfer_failed',
        invalid: '面板返回了无效的传输状态。', invalidCode: 'file_transfer_response_invalid',
        incomplete: '跨主机复制未正常结束。', incompleteCode: 'file_transfer_incomplete',
      },
      crossPanelFileEntryStreamStates,
      fileHostId,
      )
    },
    remoteDownload: async (
      input: FileRemoteDownloadInput,
      onEvent: (event: FileRemoteDownloadEvent) => void,
      signal?: AbortSignal,
    ): Promise<FileEntry> => streamFileEntry(
      '/files/remote-downloads', input, onEvent, signal,
      {
        failed: '远程下载失败。', failedCode: 'remote_download_failed',
        invalid: '面板返回了无效的下载状态。', invalidCode: 'remote_download_response_invalid',
        incomplete: '远程下载未正常结束。', incompleteCode: 'remote_download_incomplete',
      },
      remoteDownloadStreamStates,
    ),
    createRemoteDownloadJob: (input: FileRemoteDownloadInput): Promise<FileRemoteDownloadJob> =>
      request<FileRemoteDownloadJob>('/files/remote-downloads', {
        method: 'POST',
        body: { ...input, background: true },
      }),
    remoteDownloadJobs: (signal?: AbortSignal): Promise<FileRemoteDownloadJobList> =>
      request<FileRemoteDownloadJobList>('/files/remote-downloads', { signal }),
    remoteDownloadJob: (id: string, signal?: AbortSignal): Promise<FileRemoteDownloadJob> =>
      request<FileRemoteDownloadJob>(`/files/remote-downloads/${encodeURIComponent(id)}`, { signal }),
    decideRemoteDownloadJob: (id: string, decision: import('@/types/api').FileConflictDecision): Promise<{ok:boolean}> => request(`/files/remote-downloads/${encodeURIComponent(id)}/decide`, {method:'POST',body:decision}),
    cancelRemoteDownloadJob: (id: string): Promise<FileRemoteDownloadJob> =>
      request<FileRemoteDownloadJob>(`/files/remote-downloads/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
      }),
    deleteRemoteDownloadJob: (id: string): Promise<void> =>
      request<void>(`/files/remote-downloads/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    previewUrl: (path: string, version: string, fileHostId?: string | null): string =>
      buildUrl('/files/content', fileRequestQuery('/files/content', {
        path, disposition: 'inline', mode: 'preview', version,
      }, fileHostId)),
    thumbnailUrl: (path: string, version: string, fileHostId?: string | null): string =>
      buildUrl('/files/content', fileRequestQuery('/files/content', {
        path, disposition: 'inline', mode: 'thumbnail', version,
      }, fileHostId)),
    text: async (path: string, fileHostId?: string | null, signal?: AbortSignal): Promise<string> =>
      (
        await rawFileResponse('/files/content', {
          query: { path, disposition: 'inline', mode: 'text' },
          fileHostId,
          signal,
        })
      ).text(),
    office: (path: string, fileHostId?: string | null, signal?: AbortSignal): Promise<OfficeDocument> =>
      request<OfficeDocument>('/files/content', {
        query: { path, mode: 'office', disposition: 'inline' }, fileHostId, signal,
      }),
    writeOffice: (path: string, officeEdits: OfficeEdit[], expectedResourceVersion: string,
      expectedContentVersion: string, fileHostId?: string | null): Promise<FileWriteResult> =>
      request<FileWriteResult>('/files/content', {
        method: 'PUT', query: { path }, fileHostId,
        body: { officeEdits, expectedResourceVersion, expectedContentVersion },
      }),
    write: (
      path: string,
      content: string,
      expectedResourceVersion: string,
      fileHostId?: string | null,
    ): Promise<FileWriteResult> =>
      request<FileWriteResult>('/files/content', {
        method: 'PUT',
        query: { path },
        body: { content, expectedResourceVersion },
        fileHostId,
      }),
    upload: async (
      path: string, file: File, overwrite = false, onProgress?: FileUploadProgress,
      signal?: AbortSignal, fileHostId?: string | null,
      expectedTargetResourceVersion?: string, expectedDirectoryIdentity?: string,
    ): Promise<FileEntry> => uploadFileInSession(path, file, overwrite, fileHostId || '', {
      command: (body, signal) => request<FileReceiveSession>('/files/transfer/sessions', { method: 'POST', body, signal, fileHostId }),
      status: (id, sourceKey, signal) => request<FileReceiveSession>('/files/transfer/sessions', { query: { id, sourceKey }, signal, fileHostId }),
      chunk: (id, sourceKey, offset, sha256, blob, progress, signal) => fileUploadBody<FileReceiveSession>(
        '/files/transfer/sessions', 'PUT', { id, sourceKey, offset, sha256 }, blob, progress, signal, fileHostId,
      ),
      legacy: () => fileUploadBody<FileEntry>('/files/upload', 'POST', { path, name: file.name, overwrite, expectedTargetResourceVersion, expectedDirectoryIdentity }, file, onProgress, signal, fileHostId),
    }, onProgress, signal, expectedTargetResourceVersion, expectedDirectoryIdentity),
    action: (
      input: FileActionInput,
      signal?: AbortSignal,
      fileHostId?: string | null,
    ): Promise<FileActionResult> =>
      request<FileActionResult>('/files/actions', { method: 'POST', body: input, signal, fileHostId }),
    trash: (fileHostId?: string | null): Promise<FileTrashDirectory> =>
      request<FileTrashDirectory>('/files/trash', { fileHostId }),
  },
  docker: {
    checkUpdate: (id: string, resourceVersion: string, signal?: AbortSignal) =>
      request<DockerImageUpdateResult>(`/docker/containers/${encodeURIComponent(id)}/check_update`, {
        method: 'POST', body: { resourceVersion }, signal,
      }),
    environment: (signal?: AbortSignal): Promise<DockerEnvironment> =>
      request<DockerEnvironment>('/docker/environment', { signal }),
    inventory: async (
      signal?: AbortSignal,
      onUpdate?: (inventory: DockerInventory) => void,
    ): Promise<DockerInventory> => {
      const [summary, containersResult, composeProjectsResult] = await Promise.all([
        request<RawDockerSummary>('/docker/summary', { signal }),
        request<ApiList<RawContainer> | RawContainer[]>('/docker/containers', { signal }),
        request<ApiList<{ name: string }> | { name: string }[]>('/docker/compose-projects', { signal })
          .catch(() => ({ items: [], total: 0 })),
      ])
      const inventory: DockerInventory = {
        available: summary.available,
        version: summary.serverVersion,
        observedAt: summary.collectedAt,
        containers: normalizeList(containersResult).items.map(normalizeContainer),
        composeProjects: normalizeList(composeProjectsResult).items.map((item) => item.name),
        images: [],
        networks: [],
        volumes: [],
        loading: { images: true, networks: true, volumes: true },
        errors: {},
      }
      const emit = () =>
        onUpdate?.({
          ...inventory,
          images: [...inventory.images],
          networks: [...inventory.networks],
          volumes: [...inventory.volumes],
          loading: { ...inventory.loading },
          errors: { ...inventory.errors },
        })
      emit()
      const loadResource = async <K extends 'images' | 'networks' | 'volumes'>(
        key: K,
        path: string,
      ): Promise<void> => {
        try {
          if (key === 'images') {
            const result = await request<ApiList<RawDockerImage> | RawDockerImage[]>(path, { signal })
            inventory.images = normalizeList(result).items.map((item) => ({
              id: item.id,
              tags: item.repoTags || [],
              digests: item.repoDigests || [],
              sizeBytes: item.sizeBytes,
              createdAt: item.createdAt ? new Date(item.createdAt * 1_000).toISOString() : undefined,
              inUse: Number(item.containers || 0) > 0,
              resourceVersion: item.resourceVersion,
            }))
          } else if (key === 'networks') {
            const result = await request<ApiList<RawDockerNetwork> | RawDockerNetwork[]>(path, { signal })
            // Docker's network list never fills in attached containers, so count
            // them from the containers' own network membership instead.
            const attached = new Map<string, number>()
            for (const container of normalizeList(containersResult).items) {
              for (const name of container.networks || []) attached.set(name, (attached.get(name) || 0) + 1)
            }
            inventory.networks = normalizeList(result).items.map((item) => ({
              id: item.id,
              name: item.name,
              driver: item.driver,
              scope: item.scope,
              containers: item.containerCount || attached.get(item.name) || 0,
              resourceVersion: item.resourceVersion,
            }))
          } else {
            const result = await request<ApiList<RawDockerVolume> | RawDockerVolume[]>(path, { signal })
            const usedVolumes = new Set(
              normalizeList(containersResult).items.flatMap((container) =>
                (container.mounts || [])
                  .filter((mount) => mount.type === 'volume' && mount.name)
                  .map((mount) => String(mount.name)),
              ),
            )
            inventory.volumes = normalizeList(result).items.map((item) => ({
              name: item.name,
              driver: item.driver,
              mountpoint: item.mountpoint,
              inUse: usedVolumes.has(item.name),
              resourceVersion: item.resourceVersion,
            }))
          }
        } catch (reason) {
          if (reason instanceof DOMException && reason.name === 'AbortError') throw reason
          inventory.errors![key] = reason instanceof ApiError ? reason.message : `${key} 读取失败`
        } finally {
          inventory.loading![key] = false
          emit()
        }
      }
      await Promise.allSettled([
        loadResource('images', '/docker/images'),
        loadResource('networks', '/docker/networks'),
        loadResource('volumes', '/docker/volumes'),
      ])
      return inventory
    },
    action: (
      id: string,
      action: 'start' | 'stop' | 'restart' | 'pause' | 'unpause' | 'remove',
      resourceVersion: string,
    ) =>
      request<DockerActionResult>(`/docker/containers/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        body: { resourceVersion },
      }),
    logs: (id: string, tail = 200, signal?: AbortSignal) =>
      request<{ lines: string[]; truncated?: boolean }>(`/docker/containers/${encodeURIComponent(id)}/logs`, {
        query: { tail },
        signal,
      }),
    stats: (id: string, signal?: AbortSignal): Promise<DockerContainerStats> =>
      request<DockerContainerStats>(`/docker/containers/${encodeURIComponent(id)}/stats`, { signal }),
    runCommand: (id: string, signal?: AbortSignal): Promise<DockerContainerRunCommand> =>
      request<DockerContainerRunCommand>(`/docker/containers/${encodeURIComponent(id)}/run-command`, { signal }),
    exec: (id: string, resourceVersion: string, command: string): Promise<DockerExecResult> =>
      request<DockerExecResult>(`/docker/containers/${encodeURIComponent(id)}/exec`, {
        method: 'POST',
        body: { resourceVersion, command },
      }),
    backups: async (signal?: AbortSignal): Promise<ApiList<DockerBackup>> =>
      normalizeList(await request<ApiList<DockerBackup> | DockerBackup[]>('/docker/backups', { signal })),
    composeProject: (name: string, signal?: AbortSignal): Promise<DockerComposeProject> =>
      request<DockerComposeProject>(`/docker/compose-projects/${encodeURIComponent(name)}`, { signal }),
    task: (body: DockerMaintenanceInput): Promise<DockerMaintenanceJob> =>
      request<DockerMaintenanceJob>('/docker/tasks', { method: 'POST', body }),
    job: (id: string, signal?: AbortSignal): Promise<DockerMaintenanceJob> =>
      request<DockerMaintenanceJob>(`/docker/jobs/${encodeURIComponent(id)}`, { signal }),
    jobs: async (signal?: AbortSignal): Promise<ApiList<DockerMaintenanceJob>> =>
      normalizeList(await request<ApiList<DockerMaintenanceJob> | DockerMaintenanceJob[]>('/docker/jobs', { signal })),
  },
  monitoring: {
    history: (
      range: MonitoringRange,
      query?: MonitoringHistoryQuery,
      signal?: AbortSignal,
      hostId?: string,
    ): Promise<MonitoringHistory> =>
      request<MonitoringHistory>(hostId && hostId !== 'local' ? '/monitoring/cluster-history' : '/monitoring/history', {
        query: { range, start: query?.start, end: query?.end, ...(hostId && hostId !== 'local' ? { hostId } : {}) },
        signal,
      }),
    checks: (signal?: AbortSignal): Promise<MonitoringCheckSnapshot> =>
      request<MonitoringCheckSnapshot>('/monitoring/checks', { signal }),
    updateChecks: (body: MonitoringCheckUpdate): Promise<MonitoringCheckSnapshot> =>
      request<MonitoringCheckSnapshot>('/monitoring/checks', { method: 'PUT', body }),
    checksDistribution: (signal?: AbortSignal): Promise<MonitoringChecksDistribution> =>
      request<MonitoringChecksDistribution>('/monitoring/checks/distribution', { signal }),
    updateChecksDistribution: (enabled: boolean): Promise<MonitoringChecksDistribution> =>
      request<MonitoringChecksDistribution>('/monitoring/checks/distribution', { method: 'PUT', body: { enabled } }),
  },
  jobs: {
    list: async (query?: { limit?: number }, signal?: AbortSignal): Promise<JobList> => {
      const raw = await request<(ApiList<RawJob> & Pick<JobList, 'sources' | 'partial'>) | RawJob[]>('/jobs', { query, signal })
      const result = normalizeList(raw)
      return { ...result, items: result.items.map(normalizeJob),
        ...(!Array.isArray(raw) ? { sources: raw.sources, partial: raw.partial } : {}) }
    },
    detail: async (owner: JobOwner, id: string, signal?: AbortSignal): Promise<Job> =>
      normalizeJob(await request<RawJob>(`/jobs/${encodeURIComponent(owner)}/${encodeURIComponent(id)}`, { signal })),
  },
  audit: {
    list: async (
      query?: { source?: string; outcome?: string; cursor?: string },
      signal?: AbortSignal,
    ): Promise<ApiList<AuditEvent>> => {
      const result = normalizeList(await request<ApiList<RawAuditEvent> | RawAuditEvent[]>('/audit', { query, signal }))
      return {
        ...result,
        items: result.items.map((item) => ({
          id: item.id,
          occurredAt: item.occurredAt,
          actor: item.actorId || item.actorType || 'system',
          source: (['web', 'cli', 'reconcile', 'system', 'external'].includes(item.actorType || '')
            ? item.actorType
            : 'system') as AuditEvent['source'],
          action: item.action,
          resourceType: item.targetKind,
          resourceName: item.targetId,
          outcome: (['success', 'failure', 'denied', 'observed'].includes(item.result || '')
            ? item.result
            : item.result === 'failed'
              ? 'failure'
              : 'observed') as AuditEvent['outcome'],
          requestId: item.requestId,
          remoteAddress: item.sourceIp,
        })),
      }
    },
  },
	settings: {
    get: (signal?: AbortSignal) => request<PanelSettings>('/settings', { signal }),
	automaticUpdate: {
		get: (signal?: AbortSignal) => request<AutomaticUpdateStatus>('/settings/automatic-update', { signal }),
		update: (input: { enabled: boolean; channel: 'stable' | 'preview'; expectedResourceVersion: string }) =>
			request<AutomaticUpdateStatus>('/settings/automatic-update', { method: 'PUT', body: input }),
		check: () => request<AutomaticUpdateStatus>('/settings/automatic-update/check', { method: 'POST' }),
		install: (input: { expectedResourceVersion: string }) =>
			request<AutomaticUpdateStatus>('/settings/automatic-update/install', { method: 'POST', body: input }),
	},
	kpanelRelease: {
		get: (channel: 'stable' | 'preview', signal?: AbortSignal) =>
			request<KPanelReleaseInfo>('/settings/kpanel-release', { query: { channel }, signal }),
	},
	panelAccess: {
		get: (signal?: AbortSignal) => request<PanelAccessStatus>('/settings/panel-access', { signal }),
		updateSelfSignedTLS: (input: { enabled: boolean; regenerate?: boolean }) =>
			request<PanelAccessStatus>('/settings/panel-access/self-signed-tls', { method: 'PUT', body: input }),
		certificateURL: (): string => buildUrl('/settings/panel-access/self-signed-tls/certificate'),
		checkDomain: (domain: string, signal?: AbortSignal) =>
			request<PanelDomainCheck>('/settings/panel-access/domain-check', { method: 'POST', body: { domain }, signal }),
	},
	securityEntrance: {
		get: (signal?: AbortSignal) => request<SecurityEntranceSettings>('/settings/security-entry', { signal }),
		update: (input: {
			enabled: boolean
			path?: string
			regenerate?: boolean
			expectedResourceVersion: string
		}) => request<SecurityEntranceSettings>('/settings/security-entry', { method: 'PUT', body: input }),
	},
	totp: {
		status: (signal?: AbortSignal) => request<TOTPStatus>('/settings/totp', { signal }),
		startEnrollment: (currentPassword: string) =>
			request<TOTPEnrollment>('/settings/totp/enrollment', {
				method: 'POST',
				body: { currentPassword },
			}),
		confirmEnrollment: (enrollmentId: string, code: string) =>
			request<TOTPRecoveryCodes>('/settings/totp/enrollment', {
				method: 'PUT',
				body: { enrollmentId, code },
			}),
		regenerateRecoveryCodes: (currentPassword: string, secondFactor: string) =>
			request<TOTPRecoveryCodes>('/settings/totp/recovery-codes', {
				method: 'POST',
				body: { currentPassword, secondFactor },
			}),
		disable: (currentPassword: string, secondFactor: string) =>
			request<{ ok: boolean }>('/settings/totp', {
				method: 'DELETE',
				body: { currentPassword, secondFactor },
			}),
	},
    changePassword: (currentPassword: string, newPassword: string) =>
      request<void>('/settings/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      }),
    changeUsername: (currentPassword: string, newUsername: string) =>
      request<void>('/settings/username', {
        method: 'PUT',
        body: { currentPassword, newUsername },
      }),
    updateAvatar: (file: File) => {
      const body = new FormData()
      body.set('avatar', file, file.name)
      return request<{ avatar: string }>('/settings/avatar', { method: 'PUT', body })
    },
  },
}

export function resetApiSecurityState(): void {
  csrfToken = ''
  previousNetworkSample = undefined
  terminalStream.reset()
}

/** Shared push channel for terminal output; see lib/terminalStream.ts. */
export const terminalStream = new TerminalStreamClient({
  url: () => buildUrl('/terminal-stream'),
  subscribe: (body, signal) => request<{ accepted: boolean }>('/terminal-stream/subscriptions', { method: 'POST', body, signal }),
})

export function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return request<T>(path, options)
}
