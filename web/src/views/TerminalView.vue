<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useRoute } from 'vue-router'
import { ListChecks, LoaderCircle, Menu, PanelLeftClose, PanelLeftOpen, Plus, RefreshCw, Search, SquareTerminal, X } from '@lucide/vue'
import { translatePhrase } from '@/i18n/phrase'
import { clusterRemoteAccessChanged } from '@/lib/clusterSettings'
import BatchTerminalPanel from '@/components/terminal/BatchTerminalPanel.vue'
import HostTerminal from '@/components/terminal/HostTerminal.vue'
import TerminalWorkspace from '@/components/terminal/TerminalWorkspace.vue'
import TerminalLayoutSelector from '@/components/terminal/TerminalLayoutSelector.vue'
import TerminalQuickCommands from '@/components/terminal/TerminalQuickCommands.vue'
import TerminalToolbar from '@/components/terminal/TerminalToolbar.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import OperatingSystemIcon from '@/components/overview/OperatingSystemIcon.vue'
import { useTerminalFullscreen } from '@/composables/useTerminalFullscreen'
import { api, ApiError } from '@/lib/api'
import { localizeError } from '@/i18n/errors'
import { closeTerminalQuietly, deferTerminalClose, retryPendingTerminalCloses } from '@/lib/terminalClose'
import { useSession } from '@/stores/session'
import {
  applyClusterHostOrderPreference,
  readClusterHostOrder,
  sortClusterHosts,
  subscribeClusterHostOrder,
} from '@/lib/clusterHostOrder'
import { detectOperatingSystemIdentity } from '@/lib/operatingSystem'
import { withoutUnsupportedLightNodes } from '@/lib/nodeFeatureHosts'
import type { ClusterHost, ClusterHostList } from '@/types/api'
import { usePhraseCatalog } from '@/i18n/phrase'
import { useI18n } from '@/i18n'
import { useToast } from '@/stores/toast'
import { desktopCloseGuardCoordinator, desktopWindowCloseGuardKey, desktopWindowIdentityKey, desktopWindowLaunchKey } from '@/lib/desktopRouteKeys'
import { readWindowIdentities, windowIdentityKey, writeWindowIdentities } from '@/lib/windowSessionIdentities'

usePhraseCatalog((locale) => locale === 'en-US'
  ? import('@/i18n/pages/TerminalView/en-US').then((module) => module.default)
  : import('@/i18n/pages/TerminalView/zh-TW').then((module) => module.default))
const { locale, t } = useI18n()
const toast = useToast()
const desktopWindowCloseGuards = inject(desktopWindowCloseGuardKey, undefined)
const windowId = inject(desktopWindowIdentityKey, undefined)
const consumeWindowLaunch = inject(desktopWindowLaunchKey, () => false)
let unregisterWindowCloseGuard: (() => void) | undefined

interface OpenTerminal {
  id: string
  hostId: string
  hostName: string
  // Several terminals may be open on one host. Each keeps the number it got
  // when it opened, so closing one never renames the others.
  title?: string
  retained?: boolean
  ordinal: number
  offset: number
  state: 'pending' | 'connecting' | 'connected' | 'reconnecting' | 'finished'
  closing?: boolean
  closeFailed?: boolean
  launchUncertain?: boolean
}

interface HostTerminalHandle {
  focusTerminal: () => void
  executeCommand: (command: string) => boolean
  fillCommand: (command: string) => boolean
  scheduleResize: () => void
  closeSession: () => Promise<void>
  markDetached: () => void
}

const inventory = ref<ClusterHostList>()
const phrase = (value: string): string => { locale.value; return translatePhrase(value) }
const hostConnectable = (host: ClusterHost): boolean => host.terminalAvailable
const sessions = ref<OpenTerminal[]>([])
const activeSessionId = ref('')
const loading = ref(true)
const openingHostId = ref('')
const errorMessage = ref('')
const limitReached = ref(false)
const search = ref('')
const terminalMode = ref<'interactive' | 'batch'>('interactive')
const selectedBatchHostIDs = ref<Set<string>>(new Set())
const batchSelectionAnchor = ref('')
const batchRunning = ref(false)
const connectionsCollapsed = ref(false)
const mobileConnectionsOpen = ref(false)
const quickCommandsOpen = ref(false)
const clusterHostOrderRevision = ref(0)
const terminalRefs = new Map<string, HostTerminalHandle>()
const workspaceRef = ref<InstanceType<typeof TerminalWorkspace>>()
const workspaceSessions = computed(() => sessions.value.map((item) => ({
  ...item, label: sessionLabel(item), stateLabel: sessionStateLabel(item.state),
})))
const route = useRoute()
let controller: AbortController | undefined
let initialHostLoad = true
let hostsRequest: Promise<void> | undefined
let openingRequest: ReturnType<typeof api.terminals.open> | undefined
let checkingWindowClose = false
let disposed = false
let userClosed = false
const account = useSession()
const owner = account.state.authenticated ? account.state.user?.id || '' : ''
let identityKey = ''
let identityReady: Promise<void> = Promise.resolve()
let restoredSessionIDs: string[] = []
function rememberSessions(): void {
  writeWindowIdentities(identityKey, sessions.value.map(item => item.id).filter(id => /^[a-f0-9]{64}$/.test(id)))
}
function cleanupLateSession(id: string): void {
  if (owner && (!account.state.authenticated || account.state.user?.id !== owner)) {
    deferTerminalClose(id, owner)
    return
  }
  void closeTerminalQuietly(id, async () => {
    if (!(await api.terminals.close(id)).closed) throw new Error('Terminal close was not confirmed')
  })
}
let unsubscribeClusterHostOrder: (() => void) | undefined
const connectionsCollapsedStorageKey = 'kpanel:terminal:connections-collapsed'

function refreshActiveTerminal(): void {
  for (const handle of terminalRefs.values()) handle.scheduleResize()
}

function focusActiveTerminal(): void {
  terminalRefs.get(activeSessionId.value)?.focusTerminal()
}

const {
  fullscreen: workspaceFullscreen,
  toggleFullscreen: toggleWorkspaceFullscreen,
  exitFullscreen: exitWorkspaceFullscreen,
} = useTerminalFullscreen(refreshActiveTerminal)

const orderedHosts = computed(() => {
  clusterHostOrderRevision.value
  return sortClusterHosts(inventory.value?.items || [], readClusterHostOrder())
})

const hosts = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return orderedHosts.value
    .filter((host) => !needle || `${host.name} ${host.origin}`.toLowerCase().includes(needle))
})

const activeSession = computed(() => sessions.value.find((item) => item.id === activeSessionId.value))
const hostNames = computed(() => Object.fromEntries((inventory.value?.items || []).map((host) => [host.id, host.name])))
const selectedBatchHosts = computed(() => orderedHosts.value.filter((host) => selectedBatchHostIDs.value.has(host.id)))
const selectableBatchHosts = computed(() => hosts.value.filter((host) => host.terminalAvailable))
watch(hosts, () => { batchSelectionAnchor.value = '' })
const activeInteractiveSessionCount = computed(() => sessions.value.filter((item) => item.state !== 'finished').length)
const activeTerminalSessionCount = activeInteractiveSessionCount
function restoreBatchSelection(ids: string[]) { selectedBatchHostIDs.value = new Set(ids) }
const batchSessionCapacity = computed(() => Math.max(0, 4 - activeTerminalSessionCount.value))

const hostOperatingSystemIdentity = (host: ClusterHost) =>
  detectOperatingSystemIdentity(host.lastSnapshot?.telemetry)

function loadHosts(): Promise<void> {
  hostsRequest = performLoadHosts()
  return hostsRequest
}

async function performLoadHosts(): Promise<void> {
  controller?.abort()
  const request = new AbortController()
  controller = request
  loading.value = true
  errorMessage.value = ''
  try {
    const loadedInventory = await api.cluster.hosts(request.signal)
    if (request.signal.aborted || controller !== request) return
    inventory.value = { ...loadedInventory, items: withoutUnsupportedLightNodes(loadedInventory.items) }
    // A renamed host renames its open tabs too, so every terminal on one host
    // carries one name; only the number each got when it opened stays fixed.
    const names = new Map(inventory.value.items.map((host) => [host.id, host.name]))
    for (const item of sessions.value) item.hostName = names.get(item.hostId) ?? item.hostName
    const terminalHostIDs = new Set(inventory.value.items.filter((host) => host.terminalAvailable).map((host) => host.id))
    selectedBatchHostIDs.value = new Set([...selectedBatchHostIDs.value].filter((id) => terminalHostIDs.has(id)))
    applyClusterHostOrderPreference(inventory.value.hostOrder)
    if (initialHostLoad) {
      // Restore from the authenticated server inventory before creating anything.
      // A failed lookup must never become a new terminal or replay a shortcut.
      const retained = await api.terminals.list(request.signal)
      if (request.signal.aborted || controller !== request) return
      for (const session of retained.items) {
        const visible = session.workspaceVisible && (session.retained || session.closeRequested)
        if (!visible || sessions.value.some(item => item.id === session.sessionId)) continue
        if (session.closeRequested && session.detachable) {
          // The user already closed this session before a reload. Finish the
          // local dismissal without restoring a prompt or replaying input.
          void api.terminals.detach(session.sessionId).catch(() => undefined)
          continue
        }
        sessions.value.push({ id: session.sessionId, hostId: session.hostId,
          hostName: names.get(session.hostId) || session.hostId, title: session.title,
          retained: session.retained, ordinal: nextOrdinal(session.hostId), offset: 0,
          state: 'connecting', closeFailed: session.closeRequested, launchUncertain: session.launchUncertain })
      }
      activeSessionId.value = sessions.value[0]?.id || ''
      rememberSessions()
      initialHostLoad = false
      if (userClosed) return
      const startHost = requestedTerminalHost() || inventory.value.items.find((host) => host.isLocal && host.terminalAvailable)
      if (startHost && (requestedTerminalHost() || !sessions.value.length)) await openHost(startHost)
    }
  } catch {
    if (!request.signal.aborted && controller === request) errorMessage.value = t('terminal.connectionsLoadFailed')
  } finally {
    if (controller === request) loading.value = false
  }
}

function requestedTerminalHost(): ClusterHost | undefined {
  const hostId = route.query.hostId
  // The shared route can already point at another page while this view unmounts.
  if (route.path !== '/terminal' || typeof hostId !== 'string' || !hostId) return undefined
  return inventory.value?.items.find((host) => host.id === hostId && hostConnectable(host))
}

function sessionLabel(item: OpenTerminal): string {
	return item.title || (item.ordinal > 1 ? `${item.hostName} ${item.ordinal}` : item.hostName)
}

function nextOrdinal(hostId: string): number {
	const taken = new Set(sessions.value.filter((item) => item.hostId === hostId).map((item) => item.ordinal))
  let ordinal = 1
  while (taken.has(ordinal)) ordinal += 1
  return ordinal
}

// Choosing a host goes to its terminal: the active one if it is on that host,
// otherwise the one opened last. Only a host without a terminal gets a new one.
async function openHost(host: ClusterHost): Promise<void> {
	if (initialHostLoad || checkingWindowClose || !hostConnectable(host)) return
	const onHost = sessions.value.filter((item) => item.hostId === host.id)
	const existing = onHost.find((item) => item.id === activeSessionId.value) ?? onHost.at(-1)
  if (existing) {
    selectSession(existing.id)
    mobileConnectionsOpen.value = false
    return
  }
	await openSession(host)
}

async function openSession(host: ClusterHost, retained = true): Promise<void> {
	if (initialHostLoad || checkingWindowClose || !host.terminalAvailable || openingHostId.value) return
  mobileConnectionsOpen.value = false
  openingHostId.value = host.id
  errorMessage.value = ''
  limitReached.value = false
  try {
	openingRequest = api.terminals.open(host.id, 30, 120, { retained }).catch((reason) => {
      if (disposed || !retained || !(reason instanceof ApiError)
        || reason.code !== 'terminal_retention_unavailable') throw reason
      // Only an explicit capability rejection permits fallback; generic upstream failure may have created a PTY.
      return api.terminals.open(host.id, 30, 120, { retained: false })
    })
	const opened = await openingRequest
	if (disposed) {
      if (userClosed || !opened.retained) cleanupLateSession(opened.sessionId)
      return
    }
	const item: OpenTerminal = { id: opened.sessionId, hostId: host.id, hostName: host.name, retained: opened.retained, ordinal: nextOrdinal(host.id), offset: opened.offset, state: 'connecting' }
    sessions.value.push(item)
    rememberSessions()
    activeSessionId.value = item.id
    void nextTick(() => {
      workspaceRef.value?.selectSession(item.id)
      refreshActiveTerminal()
      focusActiveTerminal()
    })
  } catch (reason) {
    if (reason instanceof ApiError && reason.code === 'terminal_limit') limitReached.value = true
    else if (reason instanceof ApiError && reason.code === 'host_script_migration_pending') errorMessage.value = localizeError(reason)
    else errorMessage.value = t('terminal.connectionFailed')
  } finally {
    openingRequest = undefined
    openingHostId.value = ''
  }
}

async function closeSession(id: string): Promise<boolean> {
  const item = sessions.value.find((session) => session.id === id)
  const handle = terminalRefs.get(id)
  if (!item) return true
  if (item.closing) return false
  item.closing = true
  item.closeFailed = false
  handle?.markDetached?.()
  if (owner && (!account.state.authenticated || account.state.user?.id !== owner)) {
    deferTerminalClose(id, owner)
    removeSession(id)
    return true
  }
  const cleanup = closeTerminalQuietly(id, async () => {
    if (handle) await handle.closeSession()
    else {
      const result = await api.terminals.close(id)
      if (!result.closed) throw new Error('Terminal close was not confirmed')
    }
  })
  removeSession(id)
  void cleanup.catch(() => undefined)
  return true
}

function removeSession(id: string): void {
  const index = sessions.value.findIndex((item) => item.id === id)
  if (index < 0) return
  sessions.value.splice(index, 1)
  rememberSessions()
  terminalRefs.delete(id)
  // A closed terminal frees a slot, so the limit notice no longer holds.
  limitReached.value = false
  if (activeSessionId.value === id) {
    activeSessionId.value = sessions.value[Math.max(0, index - 1)]?.id || ''
    if (activeSessionId.value) {
      void nextTick(() => {
        refreshActiveTerminal()
        focusActiveTerminal()
      })
    }
  }
  if (!sessions.value.length && terminalMode.value === 'interactive') {
    quickCommandsOpen.value = false
    exitWorkspaceFullscreen()
  }
}

function setTerminalRef(
  id: string,
  instance: Element | ComponentPublicInstance | null,
): void {
  const handle = instance as unknown as Partial<HostTerminalHandle> | null
  if (
    typeof handle?.focusTerminal === 'function' &&
    typeof handle.executeCommand === 'function' &&
    typeof handle.scheduleResize === 'function' &&
    typeof handle.closeSession === 'function'
  ) {
    terminalRefs.set(id, handle as HostTerminalHandle)
  } else {
    terminalRefs.delete(id)
  }
}

function selectSession(id: string): void {
  activeSessionId.value = id
  workspaceRef.value?.selectSession(id)
  void nextTick(() => {
    refreshActiveTerminal()
    focusActiveTerminal()
  })
}

function updateSessionState(item: OpenTerminal, state: OpenTerminal['state']): void {
  item.state = state
}

function updateWorkspaceSessionState(id: string, state: OpenTerminal['state']): void {
  const item = sessions.value.find((session) => session.id === id)
  if (item) updateSessionState(item, state)
}

function toggleQuickCommands(): void {
  if (terminalMode.value === 'interactive' && !activeSessionId.value) return
  quickCommandsOpen.value = !quickCommandsOpen.value
  void nextTick(refreshActiveTerminal)
}

function closeQuickCommands(): void {
  quickCommandsOpen.value = false
  void nextTick(refreshActiveTerminal)
}

function executeQuickCommand(command: string): void {
  if (terminalMode.value === 'batch') {
    if (batchRunning.value) return
    batchPanelRef.value?.applyQuickCommand(command)
    closeQuickCommands()
    return
  }
  terminalRefs.get(activeSessionId.value)?.executeCommand(command)
}

// The composer holds one line; a multi-line batch command can only be run.
function fillHistoryCommand(command: string): void {
  if (command.includes('\n')) {
    toast.danger(t('terminal.historyFillUnavailable'))
    return
  }
  terminalRefs.get(activeSessionId.value)?.fillCommand(command)
}

function toggleConnections(): void {
  if (terminalMode.value === 'batch') return
  connectionsCollapsed.value = !connectionsCollapsed.value
  try {
    window.localStorage.setItem(
      connectionsCollapsedStorageKey,
      connectionsCollapsed.value ? '1' : '0',
    )
  } catch {
    // Storage can be unavailable in privacy modes; collapsing still works for this visit.
  }
  void nextTick(refreshActiveTerminal)
}

interface BatchPanelHandle {
  applyQuickCommand: (command: string) => void
}

const batchPanelRef = ref<BatchPanelHandle>()

function setBatchPanelRef(
  instance: Element | ComponentPublicInstance | null,
): void {
  const handle = instance as unknown as Partial<BatchPanelHandle> | null
  if (typeof handle?.applyQuickCommand === 'function') {
    batchPanelRef.value = handle as BatchPanelHandle
  } else {
    batchPanelRef.value = undefined
  }
}

function toggleTerminalMode(): void {
  quickCommandsOpen.value = false
  if (terminalMode.value === 'interactive') {
    terminalMode.value = 'batch'
    connectionsCollapsed.value = false
    mobileConnectionsOpen.value = false
    exitWorkspaceFullscreen()
    return
  }
  terminalMode.value = 'interactive'
  void nextTick(() => {
    refreshActiveTerminal()
    focusActiveTerminal()
  })
}

function selectBatchHost(host: ClusterHost, event: MouseEvent, checkbox = false): void {
  if (batchRunning.value || !host.terminalAvailable) return
  const visibleIDs = selectableBatchHosts.value.map((item) => item.id)
  const anchorIndex = visibleIDs.indexOf(batchSelectionAnchor.value)
  const targetIndex = visibleIDs.indexOf(host.id)
  const additive = event.ctrlKey || event.metaKey
  let next = new Set(selectedBatchHostIDs.value)
  if (event.shiftKey && anchorIndex >= 0 && targetIndex >= 0) {
    // Ranges follow the displayed, filtered order and never include unavailable hosts.
    if (!additive) for (const id of visibleIDs) next.delete(id)
    for (const id of visibleIDs.slice(Math.min(anchorIndex, targetIndex), Math.max(anchorIndex, targetIndex) + 1)) next.add(id)
  } else {
    if (checkbox || additive) {
      if (next.has(host.id)) next.delete(host.id)
      else next.add(host.id)
    } else next = new Set([host.id])
    batchSelectionAnchor.value = host.id
  }
  selectedBatchHostIDs.value = next
  if (checkbox) {
    // A range may keep the reactive value unchanged after the browser toggles it.
    const input = event.currentTarget as HTMLInputElement
    void nextTick(() => { input.checked = selectedBatchHostIDs.value.has(host.id) })
  }
  // Preventing label activation avoids a second synthetic checkbox click.
  if (!checkbox) (event.currentTarget as HTMLElement).querySelector<HTMLInputElement>('input')?.focus()
}

function selectAllBatchHosts(): void {
  if (batchRunning.value) return
  const next = new Set(selectedBatchHostIDs.value)
  for (const host of selectableBatchHosts.value) {
    next.add(host.id)
  }
  selectedBatchHostIDs.value = next
  batchSelectionAnchor.value = ''
}

function onBatchSelectionKeydown(event: KeyboardEvent): void {
  if (terminalMode.value !== 'batch' || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'a') return
  event.preventDefault()
  selectAllBatchHosts()
}

function hostStateLabel(host: ClusterHost): string {
  locale.value
  if (host.remoteTerminalDisabled) return phrase('当前中心已禁用远程终端')
  if (!hostConnectable(host)) {
    return host.kind === 'light_node'
      ? t('terminal.hostState.monitoringOnly')
      : t('terminal.hostState.repairPairing')
  }
  const open = sessions.value.filter((item) => item.hostId === host.id).length
  if (open > 1) return t('terminal.hostState.openCount', { count: open })
  if (open) return t('terminal.hostState.open')
  return t('terminal.hostState.available')
}

function hostKindLabel(host: ClusterHost): string {
  locale.value
  if (host.isLocal) return t('terminal.hostKind.local')
  return host.kind === 'light_node'
    ? t('terminal.hostKind.lightNode')
    : t('terminal.hostKind.panel')
}

function hostDescription(host: ClusterHost): string {
  const details = [host.name, hostKindLabel(host), hostStateLabel(host)]
  if (host.origin) details.push(host.origin)
  return details.join(' · ')
}

function sessionStateLabel(state: OpenTerminal['state']): string {
  locale.value
  if (state === 'pending') return phrase('等待登录')
  if (state === 'connected') return t('terminal.connected')
  if (state === 'finished') return t('terminal.finished')
  if (state === 'reconnecting') return t('terminal.reconnecting')
  return t('terminal.connecting')
}

// A reused desktop window keeps this view mounted while the cluster page asks for another host.
watch(() => route.query.hostId, () => {
  if (initialHostLoad) return
  const host = requestedTerminalHost()
  if (host) void openHost(host)
})

function reloadHostsAfterIdentity(): void {
  void identityReady.then(() => { if (!disposed) void loadHosts() })
}

onMounted(() => {
  retryPendingTerminalCloses()

  const fresh = consumeWindowLaunch()
  identityReady = (async () => {
    identityKey = await windowIdentityKey('terminal', owner, windowId || 'classic')
    if (fresh) writeWindowIdentities(identityKey, [])
    else restoredSessionIDs = readWindowIdentities(identityKey, /^[a-f0-9]{64}$/, 16)
    if (!disposed) void loadHosts()
  })()
	window.addEventListener(clusterRemoteAccessChanged, reloadHostsAfterIdentity)
  unsubscribeClusterHostOrder = subscribeClusterHostOrder(() => {
    clusterHostOrderRevision.value += 1
  })
  try {
    connectionsCollapsed.value = window.localStorage.getItem(connectionsCollapsedStorageKey) === '1'
  } catch {
    connectionsCollapsed.value = false
  }
  const guard = async () => {
    if (checkingWindowClose) return false
    checkingWindowClose = true
    userClosed = true
    disposed = true
    controller?.abort()
    await identityReady
    if (initialHostLoad) for (const id of restoredSessionIDs) cleanupLateSession(id)
    for (const item of [...sessions.value]) void closeSession(item.id)
    return true
  }
  unregisterWindowCloseGuard = desktopWindowCloseGuards
    ? desktopWindowCloseGuards.register(guard)
    : desktopCloseGuardCoordinator.register('classic-terminal', guard)
})
onBeforeUnmount(() => {
	window.removeEventListener(clusterRemoteAccessChanged, reloadHostsAfterIdentity)
  disposed = true
  unsubscribeClusterHostOrder?.()
  unregisterWindowCloseGuard?.()
  controller?.abort()
})
</script>

<template>
  <div class="page terminal-page" :data-locale="locale">
    <PageHeader title="多主机终端" description="通过集群加密通道连接本机、已授权 KPanel 节点和轻量节点，无需开放额外 SSH 或公网端口。" />

    <div v-if="errorMessage" class="terminal-alert" role="alert">
      {{ errorMessage }}
    </div>
    <div v-for="item in sessions.filter(session => session.launchUncertain)" :key="`launch-${item.id}`" class="terminal-alert" role="alert">
      <strong>{{ sessionLabel(item) }}</strong>：{{ t('terminal.launchUncertain') }}
    </div>
    <div v-if="limitReached" class="terminal-alert" role="alert">{{ t('terminal.sessionLimitReached') }}</div>

    <section
      class="terminal-workspace terminal-theme-scope"
      :class="{
        'is-connections-collapsed': connectionsCollapsed && terminalMode === 'interactive',
        'is-connections-drawer-open': mobileConnectionsOpen,
      }"
    >
      <button
        v-if="mobileConnectionsOpen"
        class="terminal-connections-overlay"
        type="button"
        aria-label="关闭主机选择"
        @click="mobileConnectionsOpen = false"
      />
      <aside id="terminal-connections-drawer" class="terminal-connections">
        <header>
          <div class="terminal-connections__heading">
            <strong>{{ terminalMode === 'batch' ? t('terminal.selectBatchHosts') : t('terminal.hostList') }}</strong>
            <small>{{ terminalMode === 'batch' ? t('terminal.selectedHostCount', { count: selectedBatchHostIDs.size }) : t('terminal.hostCountShort', { count: hosts.length }) }}</small>
          </div>
          <div class="terminal-connections__actions">
            <button
              class="terminal-connections__toggle terminal-connections__refresh"
              type="button"
              :disabled="loading"
              :title="t('terminal.refreshConnections')"
              :aria-label="t('terminal.refreshConnections')"
              @click="loadHosts"
            >
              <RefreshCw :size="17" :class="{ spin: loading }" />
            </button>
            <button
              v-if="terminalMode === 'interactive'"
              class="terminal-connections__toggle terminal-connections__collapse"
              type="button"
              aria-controls="terminal-connection-selector"
              :aria-expanded="!connectionsCollapsed"
              :title="t(connectionsCollapsed ? 'terminal.expandConnections' : 'terminal.collapseConnections')"
              :aria-label="t(connectionsCollapsed ? 'terminal.expandConnections' : 'terminal.collapseConnections')"
              @click="toggleConnections"
            >
              <PanelLeftOpen v-if="connectionsCollapsed" :size="18" />
              <PanelLeftClose v-else :size="18" />
            </button>
            <button
              class="terminal-connections__toggle terminal-connections__mobile-close"
              type="button"
              aria-label="关闭主机选择"
              @click="mobileConnectionsOpen = false"
            >
              <X :size="17" />
            </button>
          </div>
        </header>
        <div v-show="!connectionsCollapsed || mobileConnectionsOpen" class="terminal-mode-row">
          <button class="terminal-mode-button" type="button" @click="toggleTerminalMode">
            <SquareTerminal v-if="terminalMode === 'batch'" :size="16" aria-hidden="true" />
            <ListChecks v-else :size="16" aria-hidden="true" />
            {{ t(terminalMode === 'batch' ? 'terminal.interactiveTerminal' : 'terminal.batchExecution') }}
            <LoaderCircle v-if="batchRunning" class="spin" :size="14" :aria-label="t('terminal.batchRunning')" />
          </button>
        </div>
        <label v-show="!connectionsCollapsed || mobileConnectionsOpen" class="terminal-search">
          <Search :size="15" aria-hidden="true" />
          <input
            v-model="search"
            type="search"
            :aria-label="t('terminal.searchHosts')"
            :placeholder="t('terminal.searchPlaceholder')"
          />
        </label>
        <div id="terminal-connection-selector" v-show="!connectionsCollapsed || mobileConnectionsOpen" class="terminal-connections__list" @keydown="onBatchSelectionKeydown">
          <div v-if="!loading && !hosts.length" class="terminal-connections__empty">暂无可显示主机</div>
          <template v-if="terminalMode === 'interactive'">
            <div v-for="host in hosts" :key="host.id" class="terminal-host-row">
              <button
                class="terminal-host"
                :class="{
                  'is-active': activeSession?.hostId === host.id,
                  'is-opening': openingHostId === host.id,
                  'is-unavailable': !hostConnectable(host),
                  'has-new': host.terminalAvailable,
                }"
                type="button"
                :disabled="openingHostId === host.id || !hostConnectable(host)"
                :title="hostDescription(host)"
                :aria-label="hostDescription(host)"
                @click="openHost(host)"
              >
                <OperatingSystemIcon
                  class="terminal-host__os"
                  :distro="hostOperatingSystemIdentity(host).key"
                  :label="hostOperatingSystemIdentity(host).label"
                  :show-tooltip="false"
                />
                <span class="terminal-host__content">
                  <strong>{{ host.name }}</strong>
                  <span class="terminal-host__meta">
                    <small>{{ hostKindLabel(host) }}</small>
                    <span class="terminal-host__separator" aria-hidden="true">·</span>
                    <span
                      class="terminal-host__state"
                      :class="{
                        'is-ready': hostConnectable(host),
                        'is-attention': !hostConnectable(host) && host.kind !== 'light_node',
                      }"
                    >
                      <i aria-hidden="true" />
                      {{ hostStateLabel(host) }}
                    </span>
                  </span>
                </span>
                <LoaderCircle v-if="openingHostId === host.id" class="spin" :size="17" />
              </button>
              <button
                v-if="host.terminalAvailable && openingHostId !== host.id"
                type="button"
                class="terminal-host__new"
                :disabled="Boolean(openingHostId)"
                :title="t('terminal.newSessionOnHost', { host: host.name })"
                :aria-label="t('terminal.newSessionOnHost', { host: host.name })"
                @click="openSession(host)"
              >
                <Plus :size="16" />
              </button>
            </div>
          </template>
          <template v-else>
            <label v-for="host in hosts" :key="host.id" class="terminal-host terminal-host--batch" :class="{ 'is-active': selectedBatchHostIDs.has(host.id), 'is-disabled': !host.terminalAvailable }" @click.prevent="selectBatchHost(host, $event)">
              <input type="checkbox" :checked="selectedBatchHostIDs.has(host.id)" :disabled="batchRunning || !host.terminalAvailable" @click.stop="selectBatchHost(host, $event, true)" />
              <OperatingSystemIcon class="terminal-host__os" :distro="hostOperatingSystemIdentity(host).key" :label="hostOperatingSystemIdentity(host).label" :show-tooltip="false" />
              <span class="terminal-host__content">
                <strong>{{ host.name }}</strong>
                <span class="terminal-host__meta">
                  <small>{{ hostKindLabel(host) }}</small>
                  <span class="terminal-host__separator" aria-hidden="true">·</span>
                  <span class="terminal-host__state" :class="{ 'is-ready': host.terminalAvailable }"><i aria-hidden="true" />{{ hostStateLabel(host) }}</span>
                </span>
              </span>
            </label>
          </template>
        </div>
        <div v-show="terminalMode === 'interactive' && connectionsCollapsed && !mobileConnectionsOpen" class="terminal-connections__rail" aria-label="收起的主机列表">
          <button
            v-for="host in hosts"
            :key="host.id"
            class="terminal-host-rail"
            :class="{ 'is-active': activeSession?.hostId === host.id }"
            type="button"
            :disabled="openingHostId === host.id || !hostConnectable(host)"
            :title="hostDescription(host)"
            :aria-label="hostDescription(host)"
            @click="openHost(host)"
          >
            <OperatingSystemIcon
              class="terminal-host-rail__os"
              :distro="hostOperatingSystemIdentity(host).key"
              :label="hostOperatingSystemIdentity(host).label"
              :show-tooltip="false"
            />
            <i :class="{ 'is-ready': hostConnectable(host) }" aria-hidden="true" />
          </button>
        </div>
      </aside>

      <main v-show="terminalMode === 'interactive'" class="terminal-stage"
        :class="{
          'is-fullscreen': workspaceFullscreen,
          'is-quick-commands-open': quickCommandsOpen,
        }"
      >
        <button
          v-if="!sessions.length"
          class="terminal-stage__mobile-selector"
          type="button"
          aria-controls="terminal-connections-drawer"
          :aria-expanded="mobileConnectionsOpen"
          aria-label="打开主机选择"
          @click="mobileConnectionsOpen = true"
        >
          <Menu :size="18" />
          <span>{{ activeSession ? sessionLabel(activeSession) : t('terminal.selectHost') }}</span>
          <small>{{ sessions.length ? t('terminal.sessionCount', { count: sessions.length }) : t('terminal.hostCount', { count: hosts.length }) }}</small>
        </button>
        <div v-if="sessions.length" class="terminal-tabs-bar">
          <button
            class="terminal-tabs-bar__connections"
            type="button"
            aria-controls="terminal-connections-drawer"
            :aria-expanded="mobileConnectionsOpen"
            :title="t('terminal.expandConnections')"
            :aria-label="t('terminal.expandConnections')"
            @click="mobileConnectionsOpen = true"
          >
            <Menu :size="18" />
          </button>
          <nav v-if="sessions.length" class="terminal-tabs" aria-label="已打开终端">
            <div v-for="item in sessions" :key="item.id" class="terminal-tab" :class="{ 'is-active': item.id === activeSessionId }" :title="`${sessionLabel(item)} · ${sessionStateLabel(item.state)}`">
              <button type="button" class="terminal-tab__select" @click="selectSession(item.id)">
              <span class="terminal-tab__status" :class="`is-${item.state}`" aria-hidden="true" />
              <SquareTerminal :size="14" /><span class="terminal-tab__name">{{ sessionLabel(item) }}</span>
              <span class="sr-only">{{ sessionStateLabel(item.state) }}</span>
              </button>
              <button type="button" class="terminal-tab__close" :disabled="item.closing" aria-label="关闭终端" @click="closeSession(item.id)" @keydown.enter.prevent="closeSession(item.id)" @keydown.space.prevent="closeSession(item.id)">
              <LoaderCircle v-if="item.closing" class="spin" :size="14" aria-label="正在关闭终端" />
              <X v-else :size="14" />
              </button>
            </div>
          </nav>
          <TerminalLayoutSelector :model-value="workspaceRef?.layout || 'single'" :compact="workspaceRef?.compact"
            @update:model-value="workspaceRef?.setLayout($event)" />
          <TerminalToolbar
            :fullscreen="workspaceFullscreen"
            :quick-commands="true"
            :quick-commands-expanded="quickCommandsOpen"
            @toggle-quick-commands="toggleQuickCommands"
            @toggle-fullscreen="toggleWorkspaceFullscreen"
          />
        </div>
        <div v-if="!sessions.length" class="terminal-empty"><span><SquareTerminal :size="32" /></span><h2>{{ t('terminal.emptyTitle') }}</h2><p>{{ t('terminal.emptyDescription') }}</p></div>
        <TerminalWorkspace v-if="sessions.length" ref="workspaceRef" :sessions="workspaceSessions" :active-id="activeSessionId"
          @activate="activeSessionId = $event" @close="closeSession" @resize="refreshActiveTerminal"
          @choose-host="connectionsCollapsed = false; mobileConnectionsOpen = true">
          <template #default="{ item, visible }">
            <HostTerminal :ref="(instance) => setTerminalRef(item.id, instance)" :session-id="item.id"
              :retained="item.retained" :close-pending="item.closeFailed || item.closing" :host-name="item.label" :history-host-id="item.hostId" :initial-offset="item.offset" :visible="visible && terminalMode === 'interactive'" :auto-focus="false"
              @state-change="updateWorkspaceSessionState(item.id, $event)" />
          </template>
        </TerminalWorkspace>
        <TerminalQuickCommands
          :open="quickCommandsOpen && terminalMode === 'interactive'"
          :disabled="!activeSession || activeSession.state === 'finished'"
          :host-names="hostNames"
          @close="closeQuickCommands"
          @execute="executeQuickCommand"
          @fill="fillHistoryCommand"
        />
      </main>
      <main v-show="terminalMode === 'batch'" class="terminal-stage terminal-stage--batch" :class="{ 'is-fullscreen': workspaceFullscreen, 'is-quick-commands-open': quickCommandsOpen }">
        <div class="terminal-tabs-bar terminal-tabs-bar--batch">
          <button
            class="terminal-tabs-bar__connections"
            type="button"
            aria-controls="terminal-connections-drawer"
            :aria-expanded="mobileConnectionsOpen"
            :title="t('terminal.expandConnections')"
            :aria-label="t('terminal.expandConnections')"
            @click="mobileConnectionsOpen = true"
          >
            <Menu :size="18" />
          </button>
          <div class="terminal-tabs-bar__heading">
            <ListChecks :size="16" aria-hidden="true" />
            <strong>{{ t('terminal.batchExecution') }}</strong>
            <small>{{ t('terminal.selectedHostCount', { count: selectedBatchHostIDs.size }) }}</small>
          </div>
          <TerminalToolbar
            quick-commands
            :quick-commands-expanded="quickCommandsOpen"
            :fullscreen="workspaceFullscreen && terminalMode === 'batch'"
            @toggle-quick-commands="toggleQuickCommands"
            @toggle-fullscreen="toggleWorkspaceFullscreen"
          />
        </div>
        <BatchTerminalPanel :ref="setBatchPanelRef" class="batch-terminal-stage" :hosts="selectedBatchHosts" :host-inventory="orderedHosts" :session-capacity="batchSessionCapacity" @running-change="batchRunning = $event" @restore-selection="restoreBatchSelection" />
        <TerminalQuickCommands
          mode="batch"
          :open="quickCommandsOpen && terminalMode === 'batch'"
          :disabled="batchRunning"
          :host-names="hostNames"
          @close="closeQuickCommands"
          @execute="executeQuickCommand"
        />
      </main>
    </section>
  </div>
</template>

<style scoped>
.terminal-connection-options { display: grid; gap: 12px; }
.terminal-connection-options .button { justify-content: flex-start; min-height: 52px; }
.terminal-connection-options small { color: var(--muted); line-height: 1.6; }
.terminal-page { min-height:calc(100vh - 100px); gap:18px; }
.terminal-alert { border:1px solid color-mix(in srgb,var(--danger) 34%,var(--border)); border-radius:10px; padding:11px 13px; color:var(--danger); background:color-mix(in srgb,var(--danger) 8%,var(--surface)); }
.terminal-alert button { margin-left:8px; padding:4px 8px; border:1px solid currentColor; border-radius:var(--radius-sm); color:inherit; background:transparent; font:inherit; font-size:14px; cursor:pointer; }
.terminal-tab__select { display:flex; align-items:center; gap:7px; min-width:0; padding:0; border:0; color:inherit; background:transparent; font:inherit; cursor:pointer; }
.terminal-tab__close { display:grid; place-items:center; flex:0 0 24px; width:24px; height:24px; padding:0; border:0; border-radius:var(--radius-sm); color:inherit; background:transparent; cursor:pointer; }
.terminal-tab__close:disabled { cursor:wait; }
.terminal-tab__close:focus-visible,.terminal-tab__select:focus-visible { outline:2px solid var(--brand); outline-offset:2px; }
.terminal-workspace { position:relative; display:grid; height:var(--terminal-workspace-height); min-height:var(--terminal-workspace-min-height); grid-template-columns:256px minmax(0,1fr); overflow:hidden; border:1px solid var(--terminal-shell-border,#29383a); border-radius:var(--terminal-workspace-radius); background:var(--terminal-shell-background,#0b1214); box-shadow:var(--shadow-sm); transition:grid-template-columns 180ms ease; }
:global(:root:not([data-theme='dark'])) .terminal-workspace { --terminal-shell-border:rgb(255 255 255 / 18%); }
.terminal-workspace.is-connections-collapsed { grid-template-columns:52px minmax(0,1fr); }
.terminal-connections { display:grid; min-width:0; min-height:0; grid-template-rows:auto auto auto minmax(0,1fr); overflow:hidden; border-right:1px solid var(--terminal-shell-border,#29383a); color:var(--terminal-shell-text,#d8dddc); background:var(--terminal-shell-panel,#111a1d); }
.terminal-connections>header { display:flex; align-items:center; justify-content:space-between; padding:10px 10px 8px; color:var(--brand); }
.terminal-connections__heading { display:flex; min-width:0; align-items:center; gap:7px; color:var(--terminal-shell-text,#d8dddc); }
.terminal-connections__heading strong { font-size:15px; line-height:1.2; }
.terminal-connections__heading small { border:1px solid var(--terminal-shell-border,#29383a); border-radius:999px; padding:1px 6px; color:var(--terminal-shell-muted,#8a9695); font-size:12px; font-weight:500; line-height:1.35; }
.terminal-connections__actions { display:flex; flex:0 0 auto; align-items:center; gap:6px; }
.terminal-connections__toggle { display:grid; width:30px; height:30px; flex:0 0 auto; place-items:center; border:1px solid var(--terminal-shell-border,#29383a); border-radius:8px; color:var(--terminal-shell-muted,#8a9695); background:var(--terminal-shell-background,#0b1214); cursor:pointer; transition:border-color .16s ease,color .16s ease,background-color .16s ease; }
.terminal-connections__toggle:hover,.terminal-connections__toggle:focus-visible { border-color:color-mix(in srgb,var(--brand) 62%,var(--terminal-shell-border,#29383a)); color:var(--brand); outline:none; }
.terminal-mode-row { padding:0 10px 8px; }
.terminal-mode-button { display:flex; width:100%; min-height:34px; align-items:center; gap:7px; padding:0 10px; color:var(--terminal-shell-muted,#8a9695); background:transparent; border:1px solid var(--terminal-shell-border,#29383a); border-radius:var(--radius-sm); font:inherit; font-size:14px; font-weight:500; text-align:left; cursor:pointer; }
.terminal-mode-button:hover,.terminal-mode-button:focus-visible { color:var(--terminal-shell-text,#d8dddc); background:color-mix(in srgb,var(--terminal-shell-text,#d8dddc) 4%,transparent); border-color:color-mix(in srgb,var(--terminal-shell-muted,#8a9695) 58%,var(--terminal-shell-border,#29383a)); outline:none; }
.terminal-mode-button:focus-visible { box-shadow:0 0 0 2px color-mix(in srgb,var(--brand) 20%,transparent); }
.terminal-mode-button .spin { margin-left:auto; }
.terminal-connections__mobile-close,.terminal-connections-overlay,.terminal-stage__mobile-selector { display:none; }
.terminal-stage__mobile-selector { width:100%; min-width:0; grid-row:1; grid-column:1; align-items:center; gap:8px; min-height:48px; border:0; border-bottom:1px solid var(--terminal-shell-border,#29383a); padding:7px 18px; color:var(--terminal-shell-text,#d8dddc); background:var(--terminal-shell-panel,#111a1d); font:inherit; font-weight: 600; text-align:left; cursor:pointer; }
.terminal-stage__mobile-selector:hover,.terminal-stage__mobile-selector:focus-visible { color:var(--brand); background:color-mix(in srgb,var(--brand) 7%,var(--terminal-shell-panel,#111a1d)); outline:none; }
.terminal-stage__mobile-selector span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.terminal-stage__mobile-selector small { flex:0 0 auto; margin-left:auto; color:var(--terminal-shell-muted,#8a9695); font-weight: 500; }
.terminal-workspace.is-connections-collapsed .terminal-connections>header { justify-content:center; padding:12px 9px; }
.terminal-workspace.is-connections-collapsed .terminal-connections__heading,.terminal-workspace.is-connections-collapsed .terminal-connections__refresh { display:none; }
.terminal-search { position:relative; display:block; padding:0 10px 8px; color:var(--terminal-shell-muted,#8a9695); }
.terminal-search>svg { position:absolute; z-index:1; top:50%; left:21px; transform:translateY(calc(-50% - 4px)); pointer-events:none; }
.terminal-search input { width:100%; border:1px solid var(--terminal-shell-border,#29383a); border-radius:9px; padding:8px 10px 8px 34px; color:var(--terminal-shell-text,#d8dddc); background:var(--terminal-shell-background,#0b1214); transition:border-color .16s ease,box-shadow .16s ease; }
.terminal-search input::placeholder { color:var(--terminal-shell-muted,#8a9695); }
.terminal-search input:focus { border-color:color-mix(in srgb,var(--brand) 62%,var(--terminal-shell-border,#29383a)); outline:none; box-shadow:0 0 0 2px color-mix(in srgb,var(--brand) 14%,transparent); }
.terminal-connections__list { --scrollbar-size:8px; --scrollbar-track:var(--terminal-shell-panel,#111a1d); --scrollbar-thumb:var(--terminal-shell-scrollbar,#35474a); --scrollbar-thumb-hover:var(--terminal-shell-scrollbar-hover,#506367); --scrollbar-thumb-active:var(--brand); min-height:0; overflow-y:auto; overscroll-behavior:contain; padding-bottom:8px; scrollbar-color:var(--scrollbar-thumb) var(--scrollbar-track); scrollbar-width:thin; scrollbar-gutter:stable; }
.terminal-connections__rail { display:grid; grid-row:2 / -1; min-height:0; align-content:start; justify-items:center; gap:6px; overflow-y:auto; overscroll-behavior:contain; padding:7px 6px 10px; scrollbar-width:none; }
.terminal-connections__rail::-webkit-scrollbar { display:none; }
.terminal-host-rail { position:relative; display:grid; width:36px; height:36px; flex:0 0 auto; place-items:center; border:1px solid transparent; border-radius:9px; color:var(--terminal-shell-muted,#8a9695); background:transparent; cursor:pointer; }
.terminal-host-rail:hover,.terminal-host-rail:focus-visible,.terminal-host-rail.is-active { border-color:color-mix(in srgb,var(--brand) 58%,var(--terminal-shell-border,#29383a)); color:var(--brand); background:color-mix(in srgb,var(--brand) 12%,var(--terminal-shell-panel,#111a1d)); outline:none; }
.terminal-host-rail:disabled { cursor:wait; opacity:.55; }
.terminal-host-rail[aria-disabled='true']:not(:disabled) { cursor:not-allowed; }
.terminal-host-rail :deep(.terminal-host-rail__os) { width:26px; height:26px; border-radius:8px; box-shadow:none; }
.terminal-host-rail :deep(.terminal-host-rail__os svg) { width:16px; height:16px; }
.terminal-host-rail :deep(.terminal-host-rail__os img) { width:19px; height:19px; }
.terminal-host-rail i { position:absolute; right:3px; bottom:3px; width:7px; height:7px; border:1px solid var(--terminal-shell-panel,#111a1d); border-radius:50%; background:var(--terminal-shell-muted,#8a9695); }
.terminal-host-rail i.is-ready { background:var(--success); }
.terminal-host { position:relative; display:grid; width:calc(100% - 12px); min-height:50px; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:8px; margin:1px 6px; border:1px solid transparent; border-radius:10px; padding:7px 9px; text-align:left; color:var(--terminal-shell-text,#d8dddc); background:transparent; cursor:pointer; transition:border-color .16s ease,background-color .16s ease; }
.terminal-host:hover,.terminal-host:focus-visible,.terminal-host.is-active { border-color:color-mix(in srgb,var(--brand) 48%,var(--terminal-shell-border,#29383a)); background:color-mix(in srgb,var(--brand) 9%,var(--terminal-shell-panel,#111a1d)); outline:none; }
.terminal-host.is-active { box-shadow:inset 3px 0 0 var(--brand); }
.terminal-host-row { position:relative; }
.terminal-host.has-new { padding-right:46px; }
.terminal-host__new { position:absolute; top:50%; right:16px; display:grid; width:30px; height:30px; place-items:center; padding:0; border:1px solid var(--terminal-shell-border,#29383a); border-radius:var(--radius-sm); color:var(--terminal-shell-muted,#8a9695); background:var(--terminal-shell-panel,#111a1d); cursor:pointer; transform:translateY(-50%); }
.terminal-host__new:hover:not(:disabled),.terminal-host__new:focus-visible { border-color:var(--brand); color:var(--terminal-shell-text,#d8dddc); outline:none; }
.terminal-host__new:disabled { cursor:progress; opacity:.6; }
.terminal-host.is-opening { cursor:wait; opacity:.64; }
.terminal-host.is-unavailable { cursor:not-allowed; }
.terminal-host.is-disabled { cursor:not-allowed; opacity:.58; }
.terminal-host--batch input:focus-visible { outline:2px solid var(--brand); outline-offset:2px; }
.terminal-host--batch { grid-template-columns:auto auto minmax(0,1fr); user-select:none; }
.terminal-host--batch input { width:17px; height:17px; margin:0; accent-color:var(--brand); }
.terminal-host :deep(.terminal-host__os) { width:32px; height:32px; flex:0 0 auto; border-radius:9px; box-shadow:none; }
.terminal-host__content { display:grid; min-width:0; gap:3px; }
.terminal-host__content>strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.terminal-host__meta { display:flex; min-width:0; align-items:center; gap:5px; color:var(--terminal-shell-muted,#8a9695); white-space:nowrap; }
.terminal-host__meta small { overflow:hidden; text-overflow:ellipsis; font-size:13px; }
.terminal-host__separator { opacity:.64; }
.terminal-host__state { display:flex; min-width:0; align-items:center; gap:5px; overflow:hidden; text-overflow:ellipsis; font-size:12px; }
.terminal-host__state>i { width:7px; height:7px; flex:0 0 auto; border-radius:50%; background:currentColor; }
.terminal-host__state.is-ready { color:var(--success); }
.terminal-host__state.is-attention { color:var(--warning); }
.terminal-connections__empty { display:flex; align-items:center; justify-content:center; gap:8px; min-height:180px; padding:20px; color:var(--terminal-shell-muted,#8a9695); text-align:center; }
.terminal-stage { position:relative; display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr); min-width:0; min-height:0; overflow:hidden; padding:0; background:var(--terminal-shell-background,#0b1214); }
.terminal-stage.is-quick-commands-open { grid-template-columns:minmax(0,1fr) 272px; }
.terminal-stage--batch .batch-terminal-stage { grid-column:1; grid-row:2; min-height:0; }
.terminal-tabs-bar--batch { border-bottom:1px solid var(--terminal-shell-border,#29383a); }
.terminal-tabs-bar__heading { display:flex; min-width:0; align-items:center; gap:9px; margin-right:auto; }
.terminal-tabs-bar__heading svg { color:var(--brand); }
.terminal-tabs-bar__heading strong { font-size:14px; color:var(--terminal-shell-text,#d8dddc); }
.terminal-tabs-bar__heading small { color:var(--terminal-shell-muted,#8a9695); font-size:13px; }
.terminal-stage.is-fullscreen { position:fixed; z-index:6000; inset:0; width:100vw; height:100dvh; min-height:0; grid-template-rows:auto minmax(0,1fr); padding:0; border:0; }
.terminal-tabs-bar { display:flex; min-width:0; grid-row:1; grid-column:1 / -1; align-items:center; gap:12px; padding:8px 10px; border:0; border-bottom:1px solid var(--terminal-shell-border,#29383a); background:var(--terminal-shell-panel,#111a1d); }
.terminal-tabs-bar__connections { display:none; width:34px; height:34px; flex:0 0 auto; place-items:center; border:1px solid var(--terminal-shell-border,#29383a); border-radius:8px; color:var(--terminal-shell-muted,#8a9695); background:transparent; cursor:pointer; }
.terminal-tabs-bar__connections:hover,.terminal-tabs-bar__connections:focus-visible { border-color:var(--brand); color:var(--terminal-shell-text,#d8dddc); outline:none; }
.terminal-tabs { display:flex; min-width:0; flex:1; gap:5px; overflow-x:auto; scrollbar-width:thin; }
/* Follows the last tab, and stays on the visible edge once the tabs scroll. */
.terminal-stage :deep(.host-terminal) { grid-row:2; grid-column:1; border:0; border-radius:0; box-shadow:none; }
.terminal-stage>.terminal-pane-workspace { grid-row:2; grid-column:1; }
.terminal-stage :deep(.terminal-quick-commands) { grid-row:2; grid-column:2; }
.terminal-tab { display:flex; flex:0 0 auto; align-items:center; gap:7px; max-width:220px; border:1px solid var(--terminal-shell-border,#29383a); border-radius:8px; padding:7px 9px; color:var(--terminal-shell-muted,#8a9695); background:var(--terminal-shell-panel,#111a1d); }
.terminal-tab.is-active { color:var(--terminal-shell-text,#d8dddc); border-color:var(--brand); }
.terminal-tab__name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.terminal-tab__status { width:7px; height:7px; flex:0 0 auto; border-radius:999px; background:var(--terminal-shell-muted,#8a9695); box-shadow:0 0 0 2px color-mix(in srgb,currentColor 10%,transparent); }
.terminal-tab__status.is-connected { color:var(--success); background:var(--success); }
.terminal-tab__status.is-connecting { color:var(--warning); background:var(--warning); animation:terminal-pulse 1.4s ease-in-out infinite; }
.terminal-tab__status.is-reconnecting { color:var(--danger); background:var(--danger); animation:terminal-pulse 1s ease-in-out infinite; }
.terminal-tab__status.is-finished { color:var(--terminal-shell-muted,#8a9695); background:var(--terminal-shell-muted,#8a9695); }
.terminal-empty { display:grid; grid-row:2; grid-column:1; place-content:center; justify-items:center; padding:32px; color:var(--terminal-shell-muted,#8a9695); text-align:center; }
.terminal-empty span { display:grid; width:58px; height:58px; place-items:center; border-radius:18px; color:var(--brand); background:color-mix(in srgb,var(--brand) 10%,var(--terminal-shell-panel,#111a1d)); }
.terminal-empty h2 { margin:16px 0 6px; color:var(--terminal-shell-text,#d8dddc); font-size:22px; line-height:1.25; }
.terminal-empty p { max-width:420px; margin:0; line-height:1.65; }
.spin { animation:spin .8s linear infinite; }
@keyframes spin { to { transform:rotate(360deg); } }
@keyframes terminal-pulse { 50% { opacity:.38; } }
@media (prefers-reduced-motion: reduce) { .terminal-workspace,.terminal-connections { transition:none; } }
@media (max-width: 900px) {
  .terminal-workspace,.terminal-workspace.is-connections-collapsed { height:min(760px,calc(100dvh - 110px)); min-height:560px; grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(0,1fr); }
  .terminal-connections { position:absolute; z-index:22; inset:0 auto 0 0; width:min(320px,calc(100% - 48px)); border-right:1px solid var(--terminal-shell-border,#29383a); border-bottom:0; box-shadow:var(--shadow-md); transform:translateX(-105%); transition:transform .2s ease; }
  .terminal-workspace.is-connections-drawer-open .terminal-connections { transform:translateX(0); }
  .terminal-connections-overlay { position:absolute; z-index:21; inset:0; display:block; border:0; background:rgb(5 16 13 / 42%); }
  .terminal-connections__collapse { display:none; }
  .terminal-connections__mobile-close { display:grid; }
  .terminal-workspace.is-connections-drawer-open .terminal-connections>header { min-height:42px; justify-content:flex-end; padding:6px 8px 0; }
  .terminal-workspace.is-connections-drawer-open .terminal-connections__heading,.terminal-workspace.is-connections-drawer-open .terminal-connections__refresh { display:none; }
  .terminal-stage { min-height:0; grid-template-rows:auto minmax(0,1fr); padding:0; }
  .terminal-stage.is-quick-commands-open { grid-template-columns:minmax(0,1fr); }
  .terminal-stage :deep(.terminal-quick-commands) { grid-row:auto; grid-column:auto; position:absolute; z-index:20; top:51px; right:0; bottom:0; width:min(300px,calc(100% - 32px)); box-shadow:var(--shadow-md); }
  .terminal-stage--batch .batch-terminal-stage { grid-row:2; }
  .terminal-stage__mobile-selector { display:flex; }
  .terminal-tabs-bar__connections { display:grid; }
  .terminal-stage.is-fullscreen .terminal-stage__mobile-selector { display:none; }
  .terminal-stage.is-fullscreen .terminal-tabs-bar__connections { display:none; }
  .terminal-tabs-bar { border-right:0; border-left:0; border-radius:0; }
  .terminal-stage :deep(.host-terminal) { border-right:0; border-bottom:0; border-left:0; border-radius:0; }
}
@media (max-width: 480px) { .terminal-workspace,.terminal-workspace.is-connections-collapsed { height:calc(100dvh - 94px); min-height:520px; grid-template-rows:minmax(0,1fr); border-radius:14px; } .terminal-empty { padding:20px 14px; } .terminal-empty span { width:58px; height:58px; border-radius:16px; } .terminal-empty h2 { margin-top:14px; font-size:19px; } }
</style>
