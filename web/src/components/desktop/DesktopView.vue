<script setup lang="ts">
import { isDesktopCommandShortcut } from '@/lib/desktopCommandShortcuts'
import { browserLinksKey, browserInput, browserStartLinks, browserLaunchKey, type BrowserLaunch } from '@/lib/webBrowser'
import { useBrowserText } from '@/i18n/webBrowser'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import type { Component } from 'vue'
import {
  ArrowLeft,
  CircleArrowUp,
  RefreshCw,
  Sun,
  Moon,
  Image as ImageIcon,
  Info,
  Pencil,
  SquareTerminal,
  AppWindow,
  ExternalLink,
  ListTree,
  LogOut,
  MonitorCog,
  Plus,
  Trash2,
  EyeOff,
  File,
  FilePlus,
  FileText,
  FolderOpen,
  FolderPlus,
  ChevronDown,
  ChevronRight,
  HardDriveUpload,
  LoaderCircle,
  Check,
  Download,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  SwitchCamera,
  LayoutDashboard,
  X,
} from '@lucide/vue'
import { useSceneMotionPreference } from '@/lib/desktopScenes/motionPreference'
import {
  scenePackFromWallpaper,
  type ScenePack,
} from '@/lib/scenePacks'
import DesktopWindow from '@/components/desktop/DesktopWindow.vue'
import DesktopWallpaper from '@/components/desktop/DesktopWallpaper.vue'
import DesktopEntryIcon from '@/components/desktop/DesktopEntryIcon.vue'
import DesktopWidgetHost from '@/components/desktop/DesktopWidgetHost.vue'
import DesktopGroupCard from '@/components/desktop/DesktopGroupCard.vue'
import DesktopGroupPreviewIcon from '@/components/desktop/DesktopGroupPreviewIcon.vue'
import DesktopGroupFolder from '@/components/desktop/DesktopGroupFolder.vue'
import { desktopPagerOrder, desktopPagerPageForScroll, layoutDesktopPager } from '@/lib/desktopPagerLayout'
import { cloneDesktopGroups, normalizeDesktopGroupColumns, DESKTOP_GROUP_COLUMNS, desktopGroupItem, desktopGroupMembers, desktopGroupCells, desktopGroupCellAtPoint, desktopGroupSlots, desktopGroupRect, groupKey, MAX_DESKTOP_GROUPS, MAX_GROUP_CELLS, GROUP_DWELL_MS, moveGroupMembers, placeGroupMembers } from '@/lib/desktopGroups'
import DesktopIconManagerDialog from '@/components/desktop/DesktopIconManagerDialog.vue'
import DesktopStartMenu from '@/components/desktop/DesktopStartMenu.vue'
import DesktopShortcutDialog, {
  type DesktopShortcutDraft,
  type DesktopSiteDraft,
} from '@/components/desktop/DesktopShortcutDialog.vue'
import ModalDialog from '@/components/common/ModalDialog.vue'
import DesktopWallpaperPicker from '@/components/desktop/DesktopWallpaperPicker.vue'
import { useDesktopWallpaper, type DesktopWallpaperID } from '@/lib/desktopWallpapers'
import { appearanceReady } from '@/lib/appearanceSync'
import LogoMark from '@/components/common/LogoMark.vue'
import { useSiteBranding } from '@/stores/branding'

const siteBranding = useSiteBranding()
import { DEFAULT_WINDOW_GRADIENT, desktopApps, desktopRoutePath, findDesktopApp, removableDesktopAppKeys, type DesktopApp } from '@/lib/desktopApps'
import { desktopAppIconURL } from '@/lib/desktopAppArtwork'
import {
  getCachedDesktopEntries,
  loadDesktopEntries,
  type DesktopEntries,
  type DesktopEntry,
} from '@/lib/desktopEntries'
import { api, ApiError, type SystemResourceSnapshot } from '@/lib/api'
import { fileAPIForHost } from '@/lib/fileHostContext'
import {
  contextMenuFocusOrigin,
  focusFirstContextMenuItem,
  moveContextMenuFocus,
  placeContextMenu,
  showContextMenuKeyboardFocus,
  showContextMenuPointerFocus,
} from '@/lib/contextMenu'
import { transferCrossPanelFileBatch } from '@/lib/crossPanelFileTransfer'
import { downloadFileEntries } from '@/lib/fileDownloads'
import { archiveFormatForName } from '@/lib/archiveFormat'
import { canExecuteFile } from '@/lib/fileExecution'
import {
  addFileEntriesToDesktop,
  beginDesktopFileDrag,
  clearDesktopFileDrag,
  crossPanelFileDragEntries,
  desktopFileDragOrigin,
  desktopFileDragSourceNodeId,
  desktopFileDragEntries,
  DesktopShortcutLimitError,
  MAX_DESKTOP_SHORTCUTS,
  hasCrossPanelFileDrag,
  hasDesktopFileDrag,
  nativeArchiveDownloadName,
  peekDesktopFileDragOrigin,
  peekDesktopFileDragSourceNodeId,
} from '@/lib/desktopFileShortcuts'
import {
  collectExternalDrop,
  collectExternalFiles,
  DESKTOP_UPLOAD_DIRECTORY,
  DesktopExternalDropError,
  hasExternalFileDrop,
  uploadExternalDrop,
  type DesktopExternalTransferAPI,
  type DesktopExternalTransferProgress,
} from '@/lib/desktopExternalDrop'
import { clipboardFiles, keepsNativeClipboard } from '@/lib/systemClipboard'
import { FileConflictBatch } from '@/lib/fileConflicts'
import {
  DESKTOP_NEW_ITEM_LABELS,
  DESKTOP_NEW_ITEM_TYPES,
  desktopNewItemUsesFlyout,
  desktopNewItemManifest,
  desktopNewItemName,
  desktopNewItemType,
  type DesktopNewItemID,
  type DesktopNewItemType,
} from '@/lib/desktopNewItems'
import { shortcutFileGradient, shortcutFileIcon } from '@/lib/fileEntryPresentation'
import { kpanelUpdateSettingsPath } from '@/lib/kpanelUpdate'
import type { DesktopStartMenuItem } from '@/lib/desktopStartMenu'
import {
  DEFAULT_SIDE_SPLIT_RATIO,
  geometryForWindowSnap,
  sideSplitDividerPosition,
  sideSplitRatioBounds,
  sideSplitRatioForPosition,
  type ViewportSize,
  type WindowSnap,
} from '@/lib/desktopWindowGeometry'
import {
  DEFAULT_DESKTOP_ICON_METRICS,
  desktopIconGrid,
  desktopIconGridSlotForPosition,
  desktopIconPositionForGridSlot,
  desktopIconPixelsToPosition,
  desktopIconPositionToPixels,
  MAX_DESKTOP_ICON_POSITIONS,
  type DesktopIconBounds,
} from '@/lib/desktopIconLayout'
import {
  deriveDesktopGridLayout,
  desktopGridPlacementRect,
  dropDesktopGridItem,
  freeDesktopIconPosition,
  moveDesktopGridItemByKeyboard,
  moveDesktopGridItemGroup,
  type DesktopGridItem,
  type DesktopGridPlacement,
} from '@/lib/desktopGridLayout'
import { desktopWidgetKeys, desktopWidgets, type DesktopWidgetDefinition } from '@/lib/desktopWidgets'
import { prefetchNavigationRoute } from '@/lib/navigation'
import {
  computeDesktopScrollSurfaceHeight,
  computePinnedWindowRevealScrollTop,
  isPinnedWindowVisibleInViewport,
  MAX_PINNED_WINDOW_TOP,
  snapPinnedWindowToGrid,
} from '@/lib/desktopPinnedWindowLayout'
import {
  desktopCloseGuardCoordinator,
  desktopCloseGuardCoordinatorKey,
  desktopWindowPinControllerKey,
} from '@/lib/desktopRouteKeys'
import { useDesktopMode, type DesktopWindowState } from '@/stores/desktopMode'
import { useDesktopIcons } from '@/stores/desktopIcons'
import { useSession } from '@/stores/session'
import { useDocumentFullscreen } from '@/composables/useDocumentFullscreen'
import { useWindowGesture } from '@/composables/useWindowGesture'
import { useTheme } from '@/stores/theme'
import { useDesktopShellStyle } from '@/stores/desktopShellStyle'
import { deriveThemeTokens } from '@/theme/colors'
import { useToast } from '@/stores/toast'
import { useI18n } from '@/i18n'
import type { AgentStatus, CustomWallpaper, DesktopGroup, DesktopIconPosition, DesktopShortcut, FileEntry } from '@/types/api'

/**
 * Desktop overlay with Windows-style selection/open behavior, desktop-side
 * clock and resource widgets, and a persistent bottom taskbar.
 */

const props = defineProps<{
  agent?: AgentStatus
  kpanelUpdateAvailable?: boolean
  kpanelUpdateDescription?: string
  signingOut?: boolean
}>()

const emit = defineEmits<{
  /** The shell owns session teardown; the desktop only clears its close guards first. */
  'sign-out': []
}>()

const desktop = useDesktopMode()
const desktopIcons = useDesktopIcons()
const FileExecutionTerminal = defineAsyncComponent(() => import('@/components/files/FileExecutionTerminal.vue'))
const executionTarget = ref<FileEntry>()
let executionOpener: HTMLElement | undefined
const documentFullscreen = useDocumentFullscreen()
const theme = useTheme()
const desktopShellStyle = useDesktopShellStyle()
function syncDocumentShellStyle(style: 'modern' | 'xp' | 'win98'): void {
  if (typeof document === 'undefined') return
  if (style === 'modern') delete document.documentElement.dataset.desktopShellStyle
  else document.documentElement.dataset.desktopShellStyle = style
}
watch(() => desktopShellStyle.preference.value, syncDocumentShellStyle, { immediate: true })
// The translucent drag hint keeps the dark palette even over a light desktop.
const desktopFileDropStyle = computed(() => {
  const tokens = deriveThemeTokens(theme.colors.value, 'dark')
  return {
    '--desktop-drop-label': tokens['--desktop-label'],
    '--desktop-drop-muted': tokens['--text-soft'],
    '--desktop-drop-accent': tokens['--brand'],
    '--desktop-drop-on-accent': tokens['--on-brand'],
  }
})
const toast = useToast()
const i18n = useI18n()
const browserText = useBrowserText()
const taskbarNow = ref(new Date())
const taskbarLocalTime = computed(() => new Intl.DateTimeFormat(i18n.locale.value, {
  hour: 'numeric',
  minute: '2-digit',
}).format(taskbarNow.value))
let taskbarClockTimer: number | undefined
provide(desktopCloseGuardCoordinatorKey, desktopCloseGuardCoordinator)

const openWindows = computed(() => desktop.windows.value)
const focusedWindow = computed(() =>
  desktop.windows.value.find((windowState) => windowState.id === desktop.focusedId.value),
)
const viewportSize = ref<ViewportSize>({ width: window.innerWidth, height: window.innerHeight })

function topVisibleSnappedWindow(snap: WindowSnap): DesktopWindowState | undefined {
  let top: DesktopWindowState | undefined
  for (const windowState of desktop.windows.value) {
    if (windowState.minimized || windowState.snap !== snap) continue
    if (!top || windowState.z > top.z) top = windowState
  }
  return top
}

const sideSplitWindows = computed(() => {
  const snapped = [topVisibleSnappedWindow('left'), topVisibleSnappedWindow('right')]
    .filter((windowState): windowState is DesktopWindowState => Boolean(windowState))
  if (snapped.length === 0) return undefined
  return {
    controls: snapped.map((windowState) => `desktop-window-${windowState.id}`).join(' '),
    z: Math.max(...snapped.map((windowState) => windowState.z)),
  }
})
const sideSplitBounds = computed(() => sideSplitRatioBounds(viewportSize.value))
function ratioPercent(ratio: number): number {
  return Math.round(ratio * 1_000) / 10
}

const sideSplitPercent = computed(() => ratioPercent(desktop.sideSplitRatio.value))
const sideSplitMinPercent = computed(() => ratioPercent(sideSplitBounds.value.min))
const sideSplitMaxPercent = computed(() => ratioPercent(sideSplitBounds.value.max))
const sideSplitValueText = computed(() => i18n.t('desktop.splitResizeValue', {
  left: sideSplitPercent.value,
  right: Math.round((100 - sideSplitPercent.value) * 10) / 10,
}))
const desktopSplitStyle = computed<Record<string, string>>(() => {
  const viewport = viewportSize.value
  const ratio = desktop.sideSplitRatio.value
  const left = geometryForWindowSnap('left', viewport, ratio)
  const right = geometryForWindowSnap('right', viewport, ratio)
  return {
    '--desktop-side-split-left-width': `${left.width}px`,
    '--desktop-side-split-right-left': `${right.left}px`,
    '--desktop-side-split-right-width': `${right.width}px`,
    '--desktop-side-split-divider-left': `${sideSplitDividerPosition(viewport, ratio)}px`,
  }
})
const agentStatus = computed(() => {
  const agent = props.agent
  if (!agent?.connected) return { state: 'offline', label: i18n.t('agent.offline') }
  if (!agent.compatible) return { state: 'incompatible', label: i18n.t('agent.incompatible') }
  if (agent.readOnly) return { state: 'read-only', label: i18n.t('agent.readOnly') }
  return { state: 'online', label: i18n.t('agent.online') }
})

// Dynamic entries: installed apps and configured sites surfaced as desktop
// icons that open their external URL.
const SITE_RENAMES_KEY = 'kpanel:desktop-site-names:v1'
const DESKTOP_UPLOAD_LOCATION_KEY = 'kpanel:desktop-upload-location:v1'
const DESKTOP_WALLPAPER_SWITCH_DELAY = 500
const MAX_SITE_NAME_LENGTH = 48

function normalizedHostDirectory(value: string): string | undefined {
  const candidate = value.trim()
  if (
    !candidate.startsWith('/')
    || candidate.length > 4096
    || /[\u0000-\u001f\\]/.test(candidate)
    || (candidate !== '/' && candidate.slice(1).split('/').some((part) => !part || part === '.' || part === '..'))
  ) return undefined
  return candidate
}

function readDesktopUploadDirectory(): string {
  try {
    return normalizedHostDirectory(window.localStorage.getItem(DESKTOP_UPLOAD_LOCATION_KEY) || '')
      || DESKTOP_UPLOAD_DIRECTORY
  } catch {
    return DESKTOP_UPLOAD_DIRECTORY
  }
}

function localFileEntries(
  paths: readonly string[],
  signal: AbortSignal,
): Promise<Awaited<ReturnType<typeof api.files.entries>>> {
  return api.files.entries(paths, signal)
}

function localFileEntry(path: string) { return api.files.entry(path) }
function localFileContentURL(path: string, disposition: 'inline' | 'attachment') {
  return api.files.contentUrl(path, disposition)
}
function localFileArchiveURL(entries: readonly Pick<FileEntry, 'path' | 'resourceVersion'>[], name: string) {
  return api.files.archiveUrl(entries, name)
}
function localDesktopFileAPI(): DesktopExternalTransferAPI { return { ...api.files, resolveName: (directory,name,kind) => fileAPIForHost('').resolveName(directory,name,kind), uploadVersion: (path, file, overwrite, version, progress, signal, identity) => identity ? api.files.upload(path,file,overwrite,progress,signal,undefined,version,identity) : version === undefined ? api.files.upload(path,file,overwrite,progress,signal) : api.files.upload(path, file, overwrite, progress, signal, undefined, version) } }
function localPanelTransfer(
  input: Parameters<typeof api.files.transferFromPanel>[0],
  onEvent: Parameters<typeof api.files.transferFromPanel>[1],
  signal?: AbortSignal,
): ReturnType<typeof api.files.transferFromPanel> {
  return api.files.transferFromPanel(input, onEvent, signal)
}

function readSiteNames(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(SITE_RENAMES_KEY)
    if (!raw || raw.length > 16_000) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([id, name]) => id.length <= 128 && typeof name === 'string')
        .map(([id, name]) => [id, String(name).trim().slice(0, MAX_SITE_NAME_LENGTH)])
        .filter(([, name]) => Boolean(name)),
    )
  } catch {
    return {}
  }
}

const siteNames = ref<Record<string, string>>(readSiteNames())
const siteAppearanceNames = ref<Record<string, string>>({})

function siteDomainName(entry: DesktopEntry): string {
  return entry.site?.primaryDomain || entry.name
}

function defaultSiteName(entry: DesktopEntry): string {
  return siteAppearanceNames.value[entry.id] || siteDomainName(entry)
}

function applySiteNames(value?: DesktopEntries): DesktopEntries | undefined {
  if (!value) return undefined
  const apply = (entry: DesktopEntry): DesktopEntry => {
    if (entry.kind !== 'site') return entry
    const version = desktopIcons.workspace.value.siteIcons?.[entry.id]
    return { ...entry, name: siteNames.value[entry.id] || defaultSiteName(entry),
      iconURL: version ? api.desktop.siteIconURL(entry.id, version) : api.sites.iconURL(entry.id) }
  }
  return {
    ...value,
    sites: value.sites.map(apply),
    visible: value.visible.map(apply),
  }
}

const entries = ref<DesktopEntries | undefined>(applySiteNames(getCachedDesktopEntries()))
const browserLaunch = ref<BrowserLaunch>()
provide(browserLaunchKey, browserLaunch)
const systemResources = ref<SystemResourceSnapshot>()
const entriesLoading = ref(!entries.value)
let entriesAbort: AbortController | undefined
let entriesSequence = 0
let catalogRetryTimer: number | undefined

const workspace = computed(() => desktopIcons.workspace.value)
const hiddenEntryKeys = computed(() => new Set(workspace.value.hiddenEntryKeys))
const hiddenWidgetKeys = computed(() => new Set(workspace.value.hiddenWidgetKeys || []))
const hiddenWidgetKeyList = computed(() => [...hiddenWidgetKeys.value])
const visibleDesktopWidgets = computed(() => desktopWidgets.filter((widget) => !hiddenWidgetKeys.value.has(widget.key)))
const visibleDynamicEntries = computed(() =>
  (entries.value?.visible || []).filter((entry) => !hiddenEntryKeys.value.has(entry.key)),
)
// Fixed system pages can be hidden like installed apps and sites.
const visibleDesktopApps = computed(() =>
  desktopApps.filter((app) => !hiddenEntryKeys.value.has(`nav:${app.path}`)),
)
function appIconURL(app: DesktopApp | undefined): string | undefined {
  return desktopAppIconURL(app, desktopShellStyle.preference.value)
}
function removableNavEntry(app: DesktopApp): DesktopEntry {
  return { key: `nav:${app.path}`, kind: 'app', id: app.path, name: i18n.t(app.labelKey), launch: 'external', iconURL: appIconURL(app) }
}
const visibleRemovableNavEntries = computed(() =>
  visibleDesktopApps.value.map(removableNavEntry),
)
const hiddenEntries = computed(() => [
  ...desktopApps.filter((app) => hiddenEntryKeys.value.has(`nav:${app.path}`)).map(removableNavEntry),
  ...(entries.value?.visible || []).filter((entry) => hiddenEntryKeys.value.has(entry.key)),
])
const shortcuts = computed<DesktopShortcut[]>(() => workspace.value.shortcuts.map((shortcut) => ({
  ...shortcut,
  iconURL: shortcut.iconURL
    || (shortcut.iconVersion ? api.desktop.shortcutIconURL(shortcut.id, shortcut.iconVersion) : undefined),
})))
const shortcutEntries = computed<DesktopEntry[]>(() => shortcuts.value.map((shortcut) => ({
  key: `shortcut:${shortcut.id}`,
  kind: 'shortcut',
  id: shortcut.id,
  name: shortcut.name,
  description: shortcut.description || shortcut.path || shortcut.command,
  launch: shortcut.targetType === 'url' ? 'external' : shortcut.targetType === 'remote-command' ? 'command' : shortcut.targetType,
  url: shortcut.url,
  path: shortcut.path,
  iconURL: shortcut.iconURL,
  icon: shortcut.targetType === 'file' || shortcut.targetType === 'directory'
    ? shortcutFileIcon(shortcut.name, shortcut.targetType)
    : isDesktopCommandShortcut(shortcut) ? SquareTerminal : undefined,
  shortcut,
})))

provide(browserLinksKey, computed(() => browserStartLinks([...(entries.value?.visible || []), ...shortcutEntries.value])))

function isTransferableDesktopShortcut(entry: DesktopEntry): boolean {
  return entry.kind === 'shortcut'
    && (entry.launch === 'file' || entry.launch === 'directory')
    && Boolean(entry.path)
    && entry.path !== '/'
}

const desktopShortcutPaths = computed(() => [...new Set(
  shortcutEntries.value
    .filter(isTransferableDesktopShortcut)
    .map((entry) => entry.path!),
)])
const desktopShortcutPathSignature = computed(() => desktopShortcutPaths.value.join('\0'))

const iconsElement = ref<HTMLElement>()
const pinnedWindowsElement = ref<HTMLElement>()
const arrivingPinnedWindowId = ref(0)
const transitioningPinnedWindowIds = ref<ReadonlySet<number>>(new Set())
const settlingPinnedWindowIds = ref<ReadonlySet<number>>(new Set())
const pinnedSnapPreview = ref<{ windowId: number; geometry: { left: number; top: number; width: number; height: number } } | null>(null)
const shortLandscapeViewport = ref(window.innerHeight <= 560 && window.innerWidth > window.innerHeight)
let arrivingPinnedTimer: number | undefined
let desktopSmoothScrollFrame: number | undefined
let cancelDesktopSmoothScrollListeners: (() => void) | undefined
let pinnedDragAutoScrollFrame: number | undefined
let pinnedDragEdgeClientY: number | null = null
let pinnedDragOnScrollCallback: (() => void) | undefined
const activePinFlipCleanups = new Map<number, () => void>()
const activePinSettleTimers = new Map<number, number>()
const pinToggleSequence = new Map<number, number>()
const initialLayoutReady = ref(false)
const initialLayoutTransitionsReady = ref(false)
const viewportLayoutResizing = ref(false)
const layoutBeforeResize = ref<{
  bounds: DesktopIconBounds
  placements: DesktopGridPlacement[]
}>()
const desktopElement = ref<HTMLElement>()
const iconBounds = ref<DesktopIconBounds>({ width: 90, height: 96 })
const compactIconLayout = ref(window.innerWidth <= 760)
const widgetLayoutVisible = ref(window.innerWidth > 900)
const localPositions = ref<Record<string, DesktopIconPosition>>({})
const localWidgetPositions = ref<Record<string, DesktopIconPosition>>({})
const entryLoadAnchors = ref<Record<string, DesktopIconPosition>>({})
const dragPreviews = ref<Record<string, { left: number; top: number }>>({})
const iconDragSurfaceHeight = ref(0)
const draggingIcons = ref<Set<string>>(new Set())
const draggingWidgets = ref<Set<string>>(new Set())
const nativeDragHiddenIcons = ref<Set<string>>(new Set())
const iconAnnouncement = ref('')
const iconManagerOpen = ref(false)
const wallpaperDialogOpen = ref(false)
const wallpaperChoice = useDesktopWallpaper()
const desktopWallpaperID = computed(() => wallpaperChoice.id.value)
const activeScenePack = computed(() => scenePackFromWallpaper(desktopWallpaperID.value))
const coarseDesktopPointer = typeof window.matchMedia === 'function'
  && window.matchMedia('(hover: none) and (pointer: coarse)').matches
const desktopWallpaperCovered = computed(() => {
  const visible = desktop.windows.value.filter((windowState) => !windowState.minimized)
  if (!visible.length) return false
  // Compact and touch layouts stretch every open window over the work area (desktop.css).
  if (compactIconLayout.value || coarseDesktopPointer) return true
  return visible.some((windowState) => windowState.maximized)
    || (visible.some((windowState) => windowState.snap === 'left') && visible.some((windowState) => windowState.snap === 'right'))
})
const scenePackLayer = ref<{ nextCamera: () => void }>()
const scenePackCameras = ref<string[]>([])
const scenePackRevision = wallpaperChoice.sceneRevision
const sceneMotion = useSceneMotionPreference()
// A live scene starts over a dim poster; reduced motion keeps the full still image.
const liveScenePack = computed(() => Boolean(activeScenePack.value) && !sceneMotion.reducedMotion.value)
const shortcutDialogOpen = ref(false)
const editingShortcut = ref<DesktopShortcut>()
const deletingShortcut = ref<DesktopShortcut>()
const removingEntry = ref<DesktopEntry>()
const batchRemovingEntries = ref<DesktopEntry[]>([])
const shortcutSaving = ref(false)
const shortcutError = ref('')
const localClusterNodeId = ref('')
const desktopFileMetadata = ref<Record<string, FileEntry>>({})
const fileDropActive = ref(false)
const fileDropMode = ref<'shortcut' | 'upload' | 'panel-copy'>('shortcut')
type DesktopTransferPhase = 'preparing' | 'uploading' | 'complete' | 'partial' | 'error' | 'cancelled'
interface DesktopTransferState extends DesktopExternalTransferProgress {
  phase: DesktopTransferPhase
  operation?: 'upload' | 'panel-copy'
  roots: number
  failed: number
  detail: string
}
const desktopTransfer = ref<DesktopTransferState>()
const dropPulse = ref<{ id: number; left: number; top: number }>()
const desktopUploadDirectory = ref(readDesktopUploadDirectory())
const uploadLocationOpen = ref(false)
const uploadLocationDraft = ref('')
const uploadLocationSaving = ref(false)
const uploadLocationError = ref('')
const desktopTransferPercent = computed(() => {
  const transfer = desktopTransfer.value
  if (!transfer) return 0
  if (transfer.phase === 'complete') return 100
  if (transfer.operation === 'panel-copy' && transfer.totalFiles > 1) {
    const current = transfer.totalBytes > 0
      ? Math.min(1, transfer.loadedBytes / transfer.totalBytes)
      : transfer.phase === 'preparing' ? 0.1 : 0.5
    return Math.min(100, Math.round((transfer.completedFiles + current) / transfer.totalFiles * 100))
  }
  if (transfer.totalBytes > 0) return Math.min(100, Math.round(transfer.loadedBytes / transfer.totalBytes * 100))
  if (transfer.operation === 'panel-copy') return transfer.phase === 'preparing' ? 12 : 55
  if (transfer.totalFiles > 0) return Math.min(100, Math.round(transfer.completedFiles / transfer.totalFiles * 100))
  return transfer.phase === 'preparing' ? 8 : 0
})
const desktopTransferActive = computed(() => Boolean(
  desktopTransfer.value && ['preparing', 'uploading'].includes(desktopTransfer.value.phase),
))
const deletingFileShortcut = computed(() => deletingShortcut.value?.targetType === 'file' || deletingShortcut.value?.targetType === 'directory')
let pendingShortcutID = ''
let workspaceAbort: AbortController | undefined
let desktopFileMetadataAbort: AbortController | undefined
let desktopFileMetadataSequence = 0
let iconsResizeObserver: ResizeObserver | undefined
let desktopTransferController: AbortController | undefined
let desktopTransferClearTimer: number | undefined
let dropPulseTimer: number | undefined
let themeTogglePendingAfterContextMenu = false
let pendingPositionWrites = 0
let latestPositionWrite = 0

const allIconKeys = computed(() => [
  ...visibleDesktopApps.value.map((app) => `nav:${app.path}`),
  ...visibleDynamicEntries.value.map((entry) => entry.key),
  ...shortcutEntries.value.map((entry) => entry.key),
])

const localGroups = ref<DesktopGroup[]>([])
const groupSaving = ref(false)
const groupDropTarget = ref('')
const groupDropBefore = ref('')
const groupDropCell = ref<number>()
const autoGroupTarget = ref('')
const autoGroupReady = ref(false)
let autoGroupTimer: number | undefined
const groupError = ref('')
const groupUndo = ref<{ groups: DesktopGroup[]; positions: Record<string, DesktopIconPosition>; version: string }>()
const groupMembership = computed(() => new Map(localGroups.value.flatMap(group => group.members.map(key => [key, group.id] as const))))
const visibleKeySet = computed(() => new Set(allIconKeys.value))
watch(() => workspace.value.groups, groups => {
  if (!groupSaving.value) localGroups.value = normalizeDesktopGroupColumns(groups || [])
}, { immediate: true, deep: true })

function groupItems(groups = localGroups.value): DesktopGridItem[] {
  return groups.map(group => desktopGroupItem(group, visibleKeySet.value, iconBounds.value))
}

function groupCount(group: DesktopGroup): number {
  return group.members.filter(key => visibleKeySet.value.has(key)).length
}

function groupPreviewEntries(group: DesktopGroup, limit = 3) {
  const slots = desktopGroupSlots(group)
  return group.members.filter(key => visibleKeySet.value.has(key))
    .sort((a, b) => slots[a]! - slots[b]!).slice(0, limit).map(key => {
      const app = desktopApps.find(app => `nav:${app.path}` === key)
      const entry = [...visibleDynamicEntries.value, ...shortcutEntries.value].find(entry => entry.key === key)
      return { key, label: iconLabel(key), iconURL: appIconURL(app) || entry?.iconURL, icon: app?.icon || entry?.icon }
    })
}

function groupCollapsed(key: string): boolean {
  const id = groupMembership.value.get(key)
  return Boolean(id && localGroups.value.find(group => group.id === id)?.collapsed)
}

function updateGroupDropTarget(clientX: number, clientY: number, keys: readonly string[]): void {
  groupDropTarget.value = groupAtPoint(clientX, clientY) || ''
  groupDropBefore.value = ''
  groupDropCell.value = undefined
  updateAutoGroupTarget(clientX, clientY, keys)
  const group = localGroups.value.find(item => item.id === groupDropTarget.value)
  const bounds = iconsElement.value?.getBoundingClientRect()
  if (!group || group.collapsed || !bounds) return
  const x = clientX - bounds.left, y = clientY - bounds.top + (iconsElement.value?.scrollTop || 0)
  const placement = renderedPlacementByKey.value.get(groupKey(group.id))
  if (!placement) return
  const rect = desktopGridPlacementRect(placement, iconBounds.value)
  groupDropCell.value = desktopGroupCellAtPoint(group, placement, iconBounds.value, x - rect.left, y - rect.top)
  const slots = desktopGroupSlots(group)
  groupDropBefore.value = Object.keys(slots).find(key => !keys.includes(key) && slots[key] === groupDropCell.value) || ''
}

function clearAutoGroupPreview(): void {
  if (autoGroupTimer !== undefined) window.clearTimeout(autoGroupTimer)
  autoGroupTimer = undefined
  autoGroupTarget.value = ''
  autoGroupReady.value = false
}

function updateAutoGroupTarget(clientX: number, clientY: number, keys: readonly string[]): void {
  let candidate = ''
  if (!groupDropTarget.value && localGroups.value.length < MAX_DESKTOP_GROUPS) {
    const bounds = iconsElement.value?.getBoundingClientRect()
    if (bounds && clientX >= bounds.left && clientX <= bounds.right && clientY >= bounds.top && clientY <= bounds.bottom) {
      for (const element of iconsElement.value!.querySelectorAll<HTMLElement>('[data-icon-key]')) {
        const key = element.dataset.iconKey!
        if (keys.includes(key) || groupMembership.value.has(key) || !renderedPositionByKey.value.has(key)) continue
        const rect = element.getBoundingClientRect()
        if (Math.abs(clientX - rect.left - rect.width / 2) <= rect.width / 2 + 8 && Math.abs(clientY - rect.top - rect.height / 2) <= rect.height / 2 + 8) {
          candidate = key; break
        }
      }
    }
  }
  if (candidate === autoGroupTarget.value) return
  clearAutoGroupPreview()
  if (!candidate) return
  autoGroupTarget.value = candidate
  autoGroupTimer = window.setTimeout(() => {
    if (autoGroupTarget.value === candidate) autoGroupReady.value = true
    autoGroupTimer = undefined
  }, GROUP_DWELL_MS)
}

function groupCells(group: DesktopGroup) {
  const placement = renderedPlacementByKey.value.get(groupKey(group.id))
  return placement && !group.collapsed ? desktopGroupCells(group, placement, iconBounds.value) : []
}

async function commitGroups(groups: DesktopGroup[], positions = localPositions.value, remember = true): Promise<boolean> {
  if (groupSaving.value || !workspace.value.available) return false
  groupError.value = ''
  const settled = placementsToWorkspacePositions(renderedDesktopLayout.value.placements).positions
  const requested = { ...settled, ...positions }
  const previous = { groups: cloneDesktopGroups(localGroups.value), positions: settled }
  const members = new Set(groups.flatMap(group => group.members))
  const items: DesktopGridItem[] = [
    ...allIconKeys.value.filter(key => !members.has(key)).map(key => ({ key })),
    ...desktopWidgetItems.value, ...groupItems(groups),
  ]
  const arranged = deriveDesktopGridLayout(items, [
    ...Object.entries(requested).map(([key, position]) => ({ key, position })),
    ...Object.entries(localWidgetPositions.value).map(([key, position]) => ({ key, position })),
  ], iconBounds.value, compactIconLayout.value)
  const next = compactIconLayout.value ? { ...positions } : placementsToWorkspacePositions(arranged.placements, requested).positions
  for (const key of Object.keys(next)) {
    if (key.startsWith('group:') && !groups.some(group => groupKey(group.id) === key)) delete next[key]
  }
  groupSaving.value = true
  localGroups.value = cloneDesktopGroups(groups)
  localPositions.value = next
  try {
    const saved = await desktopIcons.mutate(draft => {
      draft.groups = cloneDesktopGroups(groups)
      // Keep concurrent shortcut creation/removal owned by the serial workspace queue.
      for (const [key, position] of Object.entries(next)) {
        if (!key.startsWith('shortcut:') || draft.shortcuts.some(item => `shortcut:${item.id}` === key)) draft.positions[key] = { ...position }
      }
      for (const key of Object.keys(draft.positions)) {
        if (key.startsWith('group:') && !groups.some(group => groupKey(group.id) === key)) delete draft.positions[key]
      }
    })
    localGroups.value = normalizeDesktopGroupColumns(saved.groups || [])
    if (remember) groupUndo.value = { ...previous, version: saved.resourceVersion }
    groupError.value = ''
    return true
  } catch (error) {
    localGroups.value = normalizeDesktopGroupColumns(workspace.value.groups || [])
    localPositions.value = { ...workspace.value.positions }
    groupError.value = workspaceErrorMessage(error)
    toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), groupError.value)
    return false
  } finally { groupSaving.value = false }
}

async function createGroup(keys: readonly string[] = []): Promise<void> {
  closeContextMenu()
  if (groupSaving.value || !workspace.value.available) return
  if (localGroups.value.length >= MAX_DESKTOP_GROUPS) {
    groupError.value = i18n.t('desktop.groupLimit', { count: MAX_DESKTOP_GROUPS }); return
  }
  const id = desktopIcons.generateShortcutID()
  let groups = cloneDesktopGroups(localGroups.value)
  groups.push({ id, name: i18n.t('desktop.groupDefaultName'), members: [], columns: DESKTOP_GROUP_COLUMNS, rows: 0, slots: {}, collapsed: false })
  groups = moveGroupMembers(groups, keys, id)
  const positions = { ...localPositions.value }
  const origin = keys[0] && renderedPositionByKey.value.get(keys[0])
  if (origin) positions[groupKey(id)] = { ...origin }
  const selection = [...selectedIcons.value]
  clearIconSelection()
  if (!await commitGroups(groups, positions)) setIconSelection(selection)
}

async function renameGroup(id: string, name: string): Promise<boolean> {
  const group = localGroups.value.find(item => item.id === id)
  if (!group || !name.trim() || groupSaving.value || !workspace.value.available) return false
  if (group.name === name.trim()) return true
  return commitGroups(localGroups.value.map(item => item.id === id ? { ...item, name: name.trim() } : item))
}

function dissolveGroup(id: string): void {
  void commitGroups(localGroups.value.filter(group => group.id !== id))
}

function toggleGroup(id: string): void {
  clearIconSelection()
  void commitGroups(localGroups.value.map(group => group.id === id ? { ...group, collapsed: !group.collapsed } : group))
}

async function undoGroupChange(): Promise<void> {
  const undo = groupUndo.value
  if (!undo || workspace.value.resourceVersion !== undo.version) return
  if (await commitGroups(undo.groups, undo.positions, false)) groupUndo.value = undefined
}

function menuGroupKeys(): string[] {
  return menuSelectionKeys.value.length ? menuSelectionKeys.value : menuEntry.value ? [menuEntry.value.key] : menuNavPath.value ? [`nav:${menuNavPath.value}`] : []
}

function moveMenuToGroup(id?: string): void {
  const keys = menuGroupKeys()
  closeContextMenu()
  void commitGroups(moveGroupMembers(localGroups.value, keys, id))
}

function groupAtPoint(clientX: number, clientY: number): string | undefined {
  const bounds = iconsElement.value?.getBoundingClientRect()
  if (!bounds || clientX < bounds.left || clientX > bounds.right || clientY < bounds.top || clientY > bounds.bottom) return
  const x = clientX - bounds.left, y = clientY - bounds.top + (iconsElement.value?.scrollTop || 0)
  for (const group of localGroups.value) {
    const placement = renderedPlacementByKey.value.get(groupKey(group.id))
    if (!placement) continue
    const rect = desktopGroupRect(group, placement, iconBounds.value)
    if (x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height) return group.id
  }
}

function handleGroupDrop(keys: string[], clientX: number, clientY: number, destination: DesktopIconPosition): boolean {
  updateGroupDropTarget(clientX, clientY, keys)
  const id = groupAtPoint(clientX, clientY)
  const cell = groupDropCell.value
  const autoTarget = autoGroupReady.value ? autoGroupTarget.value : ''
  clearAutoGroupPreview()
  groupDropTarget.value = ''
  groupDropBefore.value = ''
  groupDropCell.value = undefined
  if (!id && autoTarget) {
    const newId = desktopIcons.generateShortcutID()
    const groups = cloneDesktopGroups(localGroups.value)
    groups.push({ id: newId, name: i18n.t('desktop.groupDefaultName'), columns: DESKTOP_GROUP_COLUMNS, rows: 0, slots: {}, members: [], collapsed: false })
    const positions = { ...localPositions.value, [groupKey(newId)]: renderedPositionByKey.value.get(autoTarget)! }
    void commitGroups(placeGroupMembers(groups, [autoTarget, ...keys], newId), positions).then(saved => { if (saved) clearIconSelection() })
    return true
  }
  if (!id && !keys.some(key => groupMembership.value.has(key))) return false
  const positions = { ...localPositions.value }
  if (!id) keys.forEach((key, index) => { positions[key] = { x: destination.x, y: destination.y + index * 0.01 } })
  void commitGroups(placeGroupMembers(localGroups.value, keys, id, cell), positions)
  return true
}

function groupSlotStyle(group: DesktopGroup): Record<string, string> {
  const style = widgetSlotStyle(groupKey(group.id))
  const placement = renderedPlacementByKey.value.get(groupKey(group.id))
  if (style.display || !placement) return style
  const rect = desktopGroupRect(group, placement, iconBounds.value)
  return { ...style, left: '0px', top: '0px', transform: `translate3d(${style.left}, ${style.top}, 0)`, width: `${rect.width}px`, height: `${rect.height}px` }
}

const desktopWidgetItems = computed<DesktopGridItem[]>(() => {
  if (!widgetLayoutVisible.value) return []
  const grid = desktopIconGrid(iconBounds.value)
  return visibleDesktopWidgets.value.map((widget) => ({
    key: widget.key,
    columns: widget.columns,
    rows: widget.rows,
    defaultSlot: widget.defaultSlot(grid),
  }))
})

const allDesktopLayoutItems = computed<DesktopGridItem[]>(() => [
  ...allIconKeys.value.filter(key => !groupMembership.value.has(key)).map((key) => ({ key })),
  // Reserve saved app/site slots while their inventory is still loading.
  ...Object.keys(localPositions.value).filter(key => entriesLoading.value
    && /^(app|site):/.test(key) && !hiddenEntryKeys.value.has(key)
    && !groupMembership.value.has(key) && !allIconKeys.value.includes(key)).map(key => ({ key })),
  ...desktopWidgetItems.value,
  ...groupItems(),
])

function widgetComponentProps(key: string): Record<string, unknown> {
  if (key === 'widget:clock') {
    return {
      network: entries.value?.publicNetwork,
      systemTimezone: systemResources.value?.timezone,
    }
  }
  if (key === 'widget:services') return { onOpen: openApp }
  return { onSnapshot: (value: SystemResourceSnapshot) => { systemResources.value = value } }
}

const savedPlacements = computed<Array<Pick<DesktopGridPlacement, 'key' | 'position'>>>(() => [
  ...Object.entries(entryLoadAnchors.value).map(([key, position]) => ({ key, position })),
  ...Object.entries(localPositions.value).map(([key, position]) => ({ key, position })),
  ...Object.entries(localWidgetPositions.value).map(([key, position]) => ({ key, position })),
])

const renderedDesktopLayout = computed(() => {
  const before = layoutBeforeResize.value
  const anchors = before?.placements.map(placement => {
    const rect = desktopGridPlacementRect(placement, before.bounds)
    // Keep rows and icon columns fixed instead of scaling their gaps with the viewport.
    // Widgets on the right retain their inset from that edge as the desktop grows.
    const rightAnchored = desktopWidgetKeys.has(placement.key)
      && rect.left + rect.width / 2 > before.bounds.width / 2
    return {
      key: placement.key,
      position: desktopIconPixelsToPosition({
        left: rect.left + (rightAnchored ? iconBounds.value.width - before.bounds.width : 0),
        top: rect.top,
      }, iconBounds.value),
    }
  }) || []
  return deriveDesktopGridLayout(
    allDesktopLayoutItems.value,
    [...savedPlacements.value, ...anchors],
    iconBounds.value,
    compactIconLayout.value,
  )
})

// A user edit or a new server snapshot becomes the new layout to preserve.
watch(() => JSON.stringify([localPositions.value, localWidgetPositions.value, localGroups.value]), () => {
  layoutBeforeResize.value = undefined
  entryLoadAnchors.value = {}
}, { flush: 'sync' })

const renderedIconLayout = computed(() => {
  const iconKeys = new Set(allIconKeys.value)
  const layout = renderedDesktopLayout.value
  return {
    ...layout,
    placements: [
      ...layout.placements.filter((placement) => iconKeys.has(placement.key)),
      ...localGroups.value.flatMap(group => {
        const placement = layout.placements.find(item => item.key === groupKey(group.id))
        return placement ? desktopGroupMembers({ ...group, collapsed: false }, placement, visibleKeySet.value, iconBounds.value) : []
      }),
    ],
    overflowKeys: layout.overflowKeys.filter((key) => iconKeys.has(key)),
  }
})

const renderedPositionByKey = computed(() => new Map(
  renderedIconLayout.value.placements.map((placement) => [placement.key, placement.position]),
))
const renderedIconSizeByKey = computed(() => new Map(
  renderedIconLayout.value.placements.filter(placement => placement.pixelSize)
    .map(placement => [placement.key, placement.pixelSize!]),
))
const renderedPlacementByKey = computed(() => new Map(
  renderedDesktopLayout.value.placements.map((placement) => [placement.key, placement]),
))
const renderedOverflowIndexByKey = computed(() => new Map(
  renderedIconLayout.value.overflowKeys.map((key, index) => [key, index]),
))
const iconOverflowStartTop = computed(() => (
  renderedIconLayout.value.contentHeight
  + (renderedIconLayout.value.overflowKeys.length ? 44 : 0)
))
const canPinToDesktop = computed(() => !compactIconLayout.value && !coarseDesktopPointer && !shortLandscapeViewport.value)
const maxDesktopScrollHeight = computed(() => {
  const grid = renderedDesktopLayout.value.grid
  return Math.max(grid.bounds.height, grid.maxRow * grid.stepY + grid.metrics.height)
})
const lowestDesktopElementBottom = computed(() => {
  const layout = renderedDesktopLayout.value
  let lowest = 0
  for (const placement of layout.placements) {
    const rect = desktopGridPlacementRect(placement, iconBounds.value)
    lowest = Math.max(lowest, rect.top + rect.height)
  }
  const overflowCount = layout.overflowKeys.length
  if (overflowCount) {
    const overflowRows = Math.ceil(overflowCount / layout.grid.columns)
    lowest = Math.max(
      lowest,
      iconOverflowStartTop.value
        + Math.max(0, overflowRows - 1) * layout.grid.stepY
        + layout.grid.metrics.height,
    )
  }
  if (canPinToDesktop.value) {
    for (const windowState of openWindows.value) {
      if (windowState.pinned && !windowState.minimized && windowState.pinnedGeometry) {
        lowest = Math.max(lowest, windowState.pinnedGeometry.top + windowState.pinnedGeometry.height)
      }
    }
  }
  return Math.ceil(lowest)
})
const baseIconScrollHeight = computed(() => computeDesktopScrollSurfaceHeight({
  bounds: iconBounds.value,
  lowestElementBottom: lowestDesktopElementBottom.value,
  maxHeight: maxDesktopScrollHeight.value,
}))
const iconScrollHeight = computed(() => computeDesktopScrollSurfaceHeight({
  bounds: iconBounds.value,
  lowestElementBottom: lowestDesktopElementBottom.value,
  maxHeight: maxDesktopScrollHeight.value,
  dragSurfaceHeight: iconDragSurfaceHeight.value,
}))

function cancelDesktopSmoothScroll(): void {
  if (desktopSmoothScrollFrame !== undefined) {
    window.cancelAnimationFrame(desktopSmoothScrollFrame)
    desktopSmoothScrollFrame = undefined
  }
  cancelDesktopSmoothScrollListeners?.()
  cancelDesktopSmoothScrollListeners = undefined
}

function smoothScrollDesktopTo(targetScrollTop: number): void {
  const element = iconsElement.value
  if (!element || compactIconLayout.value) return
  cancelDesktopSmoothScroll()
  const maxScroll = Math.max(0, Math.max(element.scrollHeight, iconScrollHeight.value) - element.clientHeight)
  const target = Math.max(0, Math.min(maxScroll, Math.round(targetScrollTop)))
  const start = element.scrollTop
  const delta = target - start
  if (Math.abs(delta) < 1) return
  if (!motionDuration(1)) {
    element.scrollTop = target
    return
  }
  const onUserInterrupt = () => cancelDesktopSmoothScroll()
  element.addEventListener('wheel', onUserInterrupt, { passive: true, once: true })
  element.addEventListener('touchstart', onUserInterrupt, { passive: true, once: true })
  cancelDesktopSmoothScrollListeners = () => {
    element.removeEventListener('wheel', onUserInterrupt)
    element.removeEventListener('touchstart', onUserInterrupt)
  }
  const duration = Math.min(440, Math.max(260, Math.round(220 + Math.abs(delta) * 0.14)))
  const startTime = performance.now()
  const step = (now: number) => {
    const progress = Math.min(1, (now - startTime) / duration)
    const eased = 1 - Math.pow(1 - progress, 3)
    element.scrollTop = start + delta * eased
    if (progress < 1) {
      desktopSmoothScrollFrame = window.requestAnimationFrame(step)
    } else {
      element.scrollTop = target
      desktopSmoothScrollFrame = undefined
      cancelDesktopSmoothScrollListeners?.()
      cancelDesktopSmoothScrollListeners = undefined
    }
  }
  desktopSmoothScrollFrame = window.requestAnimationFrame(step)
}

function markPinnedWindowArriving(windowId: number): void {
  if (arrivingPinnedTimer !== undefined) {
    window.clearTimeout(arrivingPinnedTimer)
    arrivingPinnedTimer = undefined
  }
  if (!motionDuration(1)) {
    arrivingPinnedWindowId.value = 0
    return
  }
  arrivingPinnedWindowId.value = windowId
  arrivingPinnedTimer = window.setTimeout(() => {
    arrivingPinnedWindowId.value = 0
    arrivingPinnedTimer = undefined
  }, 560)
}

function captureWindowScrollState(root: HTMLElement | undefined): Array<{ element: HTMLElement; top: number; left: number }> {
  if (!root) return []
  const saved: Array<{ element: HTMLElement; top: number; left: number }> = []
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
    if (element.scrollTop !== 0 || element.scrollLeft !== 0) {
      saved.push({ element, top: element.scrollTop, left: element.scrollLeft })
    }
  }
  return saved
}

function restoreWindowScrollState(saved: Array<{ element: HTMLElement; top: number; left: number }>): void {
  for (const item of saved) {
    item.element.scrollTop = item.top
    item.element.scrollLeft = item.left
  }
}

function setPinTransitioning(windowId: number, active: boolean): void {
  const current = transitioningPinnedWindowIds.value
  if (active === current.has(windowId)) return
  const next = new Set(current)
  if (active) next.add(windowId)
  else next.delete(windowId)
  transitioningPinnedWindowIds.value = next
}

function clearPinSettling(windowId: number): void {
  const timer = activePinSettleTimers.get(windowId)
  if (timer !== undefined) {
    window.clearTimeout(timer)
    activePinSettleTimers.delete(windowId)
  }
  const current = settlingPinnedWindowIds.value
  if (!current.has(windowId)) return
  const next = new Set(current)
  next.delete(windowId)
  settlingPinnedWindowIds.value = next
}

function clearAllPinSettling(): void {
  for (const timer of activePinSettleTimers.values()) window.clearTimeout(timer)
  activePinSettleTimers.clear()
  if (settlingPinnedWindowIds.value.size) settlingPinnedWindowIds.value = new Set()
}

function settlePinnedWindow(windowId: number): void {
  clearPinSettling(windowId)
  const duration = motionDuration(180)
  if (!duration) return
  const next = new Set(settlingPinnedWindowIds.value)
  next.add(windowId)
  settlingPinnedWindowIds.value = next
  activePinSettleTimers.set(windowId, window.setTimeout(() => {
    clearPinSettling(windowId)
  }, duration))
}

function updatePinnedSnapPreview(
  windowId: number,
  geometry: { left: number; top: number; width: number; height: number } | null,
): void {
  if (!geometry) {
    if (pinnedSnapPreview.value?.windowId === windowId) pinnedSnapPreview.value = null
    return
  }
  pinnedSnapPreview.value = { windowId, geometry }
}

const pinnedSnapPreviewStyle = computed(() => {
  const preview = pinnedSnapPreview.value
  if (!preview) return undefined
  const owner = desktop.windows.value.find((item) => item.id === preview.windowId)
  return {
    left: `${preview.geometry.left}px`,
    top: `${preview.geometry.top}px`,
    width: `${preview.geometry.width}px`,
    height: `${preview.geometry.height}px`,
    zIndex: String(Math.max(1, (owner?.z ?? 100) - 1)),
  }
})

function cancelPinEffects(windowId: number): void {
  pinToggleSequence.set(windowId, (pinToggleSequence.get(windowId) ?? 0) + 1)
  cancelDesktopSmoothScroll()
  activePinFlipCleanups.get(windowId)?.()
  clearPinSettling(windowId)
  if (pinnedSnapPreview.value?.windowId === windowId) pinnedSnapPreview.value = null
  if (arrivingPinnedWindowId.value === windowId) {
    if (arrivingPinnedTimer !== undefined) {
      window.clearTimeout(arrivingPinnedTimer)
      arrivingPinnedTimer = undefined
    }
    arrivingPinnedWindowId.value = 0
  }
}

function animateWindowPinFlip(
  windowId: number,
  windowEl: HTMLElement,
  beforeRect: DOMRect,
  scrollDelta = 0,
): void {
  activePinFlipCleanups.get(windowId)?.()
  if (!motionDuration(1) || beforeRect.width <= 0 || beforeRect.height <= 0) return
  const afterRect = windowEl.getBoundingClientRect()
  if (afterRect.width <= 0 || afterRect.height <= 0) return

  const dx = beforeRect.left - afterRect.left
  const rawDy = beforeRect.top - (afterRect.top - scrollDelta)
  const dy = Math.abs(scrollDelta) > 24
    ? Math.max(-96, Math.min(96, rawDy))
    : rawDy
  const sx = Math.max(0.75, Math.min(1.25, beforeRect.width / afterRect.width))
  const sy = Math.max(0.75, Math.min(1.25, beforeRect.height / afterRect.height))
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return

  let cleanupTimer: number | undefined
  let rafHandle: number | undefined
  const cleanup = () => {
    if (rafHandle !== undefined) window.cancelAnimationFrame(rafHandle)
    if (cleanupTimer !== undefined) window.clearTimeout(cleanupTimer)
    setPinTransitioning(windowId, false)
    windowEl.style.removeProperty('transition')
    windowEl.style.removeProperty('transform')
    windowEl.style.removeProperty('transform-origin')
    windowEl.style.removeProperty('will-change')
    activePinFlipCleanups.delete(windowId)
  }
  activePinFlipCleanups.set(windowId, cleanup)

  windowEl.style.transition = 'none'
  windowEl.style.transformOrigin = 'top left'
  windowEl.style.willChange = 'transform'
  windowEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`
  void windowEl.offsetWidth

  rafHandle = window.requestAnimationFrame(() => {
    rafHandle = undefined
    setPinTransitioning(windowId, true)
    windowEl.style.removeProperty('transition')
    windowEl.style.removeProperty('transform')
    cleanupTimer = window.setTimeout(cleanup, 320)
  })
}

function revealPinnedWindow(windowId: number, focus = true): void {
  const element = iconsElement.value
  const target = desktop.windows.value.find((windowState) => windowState.id === windowId)
  if (!element || !target || !target.pinned || target.minimized || !target.pinnedGeometry || !canPinToDesktop.value) return
  const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight)
  const targetScrollTop = computePinnedWindowRevealScrollTop(
    target.pinnedGeometry,
    element.scrollTop,
    element.clientHeight,
    maxScroll,
  )
  smoothScrollDesktopTo(targetScrollTop)
  markPinnedWindowArriving(windowId)
  if (focus) {
    desktopElement.value?.querySelector<HTMLElement>(`#desktop-window-${windowId}`)?.focus({ preventScroll: true })
  }
}

function revealPinnedWindowIfNeeded(windowId: number): void {
  if (!windowId || !canPinToDesktop.value) return
  const target = desktop.windows.value.find((windowState) => windowState.id === windowId)
  if (!target?.pinned || target.minimized) return
  void nextTick(() => revealPinnedWindow(windowId))
}

function stopPinnedDragAutoScroll(): void {
  if (pinnedDragAutoScrollFrame !== undefined) {
    window.cancelAnimationFrame(pinnedDragAutoScrollFrame)
    pinnedDragAutoScrollFrame = undefined
  }
  pinnedDragEdgeClientY = null
  pinnedDragOnScrollCallback = undefined
}

function schedulePinnedDragAutoScroll(): void {
  if (pinnedDragAutoScrollFrame !== undefined || pinnedDragEdgeClientY === null) return
  if (!iconAutoScrollVelocity(pinnedDragEdgeClientY)) return
  pinnedDragAutoScrollFrame = window.requestAnimationFrame(() => {
    pinnedDragAutoScrollFrame = undefined
    const element = iconsElement.value
    if (!element || pinnedDragEdgeClientY === null) return
    const velocity = iconAutoScrollVelocity(pinnedDragEdgeClientY)
    if (!velocity) return
    const before = element.scrollTop
    const currentMaxScroll = Math.max(0, element.scrollHeight - element.clientHeight)
    const expanded = velocity > 0 && before >= currentMaxScroll - 1
      ? expandIconDragSurface()
      : false
    const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight)
    element.scrollTop = Math.max(0, Math.min(maxScroll, before + velocity))
    const scrolled = element.scrollTop !== before
    if (scrolled) pinnedDragOnScrollCallback?.()
    if (expanded || scrolled) schedulePinnedDragAutoScroll()
  })
}

function togglePinWindow(windowId: number, providedWindowEl?: HTMLElement): void {
  if (!canPinToDesktop.value) return
  const target = desktop.windows.value.find((windowState) => windowState.id === windowId)
  if (!target) return
  const seq = (pinToggleSequence.get(windowId) ?? 0) + 1
  pinToggleSequence.set(windowId, seq)
  cancelDesktopSmoothScroll()
  activePinFlipCleanups.get(windowId)?.()

  const windowEl = providedWindowEl ?? desktopElement.value?.querySelector<HTMLElement>(`#desktop-window-${windowId}`) ?? undefined
  const savedScroll = captureWindowScrollState(windowEl)
  const beforeRect = windowEl?.getBoundingClientRect()

  if (target.pinned) {
    const visibleInViewport = Boolean(
      !target.minimized
      && beforeRect
      && beforeRect.width > 0
      && beforeRect.height > 0
      && beforeRect.bottom > 40
      && beforeRect.top < window.innerHeight - 96
      && beforeRect.right > 40
      && beforeRect.left < window.innerWidth - 40,
    )
    const floatingTarget = visibleInViewport && beforeRect
      ? {
          left: Math.round(beforeRect.left),
          top: Math.round(beforeRect.top),
          width: Math.round(target.pinnedGeometry?.width ?? beforeRect.width),
          height: Math.round(target.pinnedGeometry?.height ?? beforeRect.height),
        }
      : {
          ...target.geometry,
          ...(target.pinnedGeometry
            ? { width: Math.round(target.pinnedGeometry.width), height: Math.round(target.pinnedGeometry.height) }
            : {}),
        }
    desktop.unpinWindow(windowId, floatingTarget)
    void nextTick(() => {
      if (pinToggleSequence.get(windowId) !== seq) return
      const current = desktop.windows.value.find((item) => item.id === windowId)
      if (!current || current.pinned) return
      restoreWindowScrollState(savedScroll)
      const el = desktopElement.value?.querySelector<HTMLElement>(`#desktop-window-${windowId}`)
      if (el && beforeRect && visibleInViewport) animateWindowPinFlip(windowId, el, beforeRect, 0)
      el?.focus({ preventScroll: true })
    })
    return
  }

  const element = iconsElement.value
  const startScrollTop = element?.scrollTop ?? 0
  const iconsRect = element?.getBoundingClientRect()
  const maxTop = Math.min(MAX_PINNED_WINDOW_TOP, Math.max(iconBounds.value.height, maxDesktopScrollHeight.value - 240))
  const requestedSize = target.snap && beforeRect && beforeRect.width > 0 && beforeRect.height > 0
    ? { width: beforeRect.width, height: beforeRect.height }
    : { width: target.geometry.width, height: target.geometry.height }
  const useMeasuredVisualOrigin = Boolean(
    !target.minimized
    && !target.maximized
    && beforeRect
    && beforeRect.width > 0
    && beforeRect.height > 0
    && iconsRect
    && iconsRect.width > 0,
  )
  const preferredLeft = useMeasuredVisualOrigin
    ? beforeRect!.left - iconsRect!.left
    : target.geometry.left - (iconsRect?.left ?? 12)
  const preferredTop = useMeasuredVisualOrigin
    ? beforeRect!.top - iconsRect!.top + startScrollTop
    : target.geometry.top - (iconsRect?.top ?? 16) + startScrollTop
  const placement = snapPinnedWindowToGrid(
    {
      left: preferredLeft,
      top: preferredTop,
      width: requestedSize.width,
      height: requestedSize.height,
    },
    iconBounds.value,
    maxTop,
    undefined,
    { fitViewportHeight: true },
  )
  const shouldFlipFromFloating = Boolean(!target.minimized && beforeRect && beforeRect.width > 0 && beforeRect.height > 0)
  desktop.pinWindow(windowId, placement, iconBounds.value)
  void nextTick(() => {
    if (pinToggleSequence.get(windowId) !== seq) return
    const current = desktop.windows.value.find((item) => item.id === windowId)
    if (!current || !current.pinned) return
    restoreWindowScrollState(savedScroll)
    const el = desktopElement.value?.querySelector<HTMLElement>(`#desktop-window-${windowId}`)
    if (element) {
      const maxScroll = Math.max(0, Math.max(element.scrollHeight, iconScrollHeight.value) - element.clientHeight)
      const fitsCurrentViewport = placement.top >= startScrollTop - 2
        && placement.top + placement.height <= startScrollTop + element.clientHeight + 2
      const targetScrollTop = fitsCurrentViewport
        ? startScrollTop
        : computePinnedWindowRevealScrollTop(
            placement,
            startScrollTop,
            element.clientHeight,
            maxScroll,
          )
      smoothScrollDesktopTo(targetScrollTop)
      if (el && beforeRect && shouldFlipFromFloating) {
        animateWindowPinFlip(windowId, el, beforeRect, targetScrollTop - startScrollTop)
      }
    } else if (el && beforeRect && shouldFlipFromFloating) {
      animateWindowPinFlip(windowId, el, beforeRect, 0)
    }
    markPinnedWindowArriving(windowId)
    el?.focus({ preventScroll: true })
  })
}

watch(() => desktop.revealRequest.value.seq, () => {
  const windowId = desktop.revealRequest.value.id
  if (windowId) revealPinnedWindowIfNeeded(windowId)
})

watch(canPinToDesktop, (enabled) => {
  if (!enabled) {
    cancelDesktopSmoothScroll()
    stopPinnedDragAutoScroll()
    clearAllPinSettling()
    pinnedSnapPreview.value = null
    resetIconDragSurface()
  }
})

provide(desktopWindowPinControllerKey, {
  canPinToDesktop,
  getWorkAreaBounds: () => iconBounds.value,
  getScrollTop: () => iconsElement.value?.scrollTop ?? 0,
  togglePin: togglePinWindow,
  cancelPinEffects,
  subscribeScroll: (listener) => {
    const element = iconsElement.value
    if (!element) return () => undefined
    element.addEventListener('scroll', listener, { passive: true })
    return () => element.removeEventListener('scroll', listener)
  },
  updatePinnedDragEdge: (clientY, onScroll) => {
    pinnedDragEdgeClientY = clientY
    pinnedDragOnScrollCallback = onScroll
    if (clientY === null || !iconAutoScrollVelocity(clientY)) {
      stopPinnedDragAutoScroll()
      return
    }
    schedulePinnedDragAutoScroll()
  },
  updatePinnedSnapPreview,
  settlePinnedWindow,
  finishPinnedDrag: () => {
    stopPinnedDragAutoScroll()
    resetIconDragSurface()
  },
  arrivingWindowId: arrivingPinnedWindowId,
  transitioningWindowIds: transitioningPinnedWindowIds,
  settlingWindowIds: settlingPinnedWindowIds,
})

// Compact viewports page the desktop sideways like a phone home screen. The
// order follows the saved wide layout and is never written back.
const pagerPage = ref(0)
const openFolderId = ref('')
const folderSheetElement = ref<HTMLElement>()
const pagerDotsElement = ref<HTMLElement>()
let folderReturnFocus: HTMLElement | undefined
let pagerWheelUntil = 0
const pagerFolders = computed(() => compactIconLayout.value
  ? localGroups.value.filter(group => groupCount(group) > 0 || (entriesLoading.value && group.members.length > 0))
  : [])
const pagerLayout = computed(() => {
  if (!compactIconLayout.value) return undefined
  const folders = new Set(pagerFolders.value.map(group => groupKey(group.id)))
  const keys = allDesktopLayoutItems.value.map(item => item.key)
    .filter(key => !key.startsWith('widget:') && (!key.startsWith('group:') || folders.has(key)))
  return layoutDesktopPager(desktopPagerOrder(keys, localPositions.value), iconBounds.value)
})
const pagerPlacementByKey = computed(() => new Map(
  (pagerLayout.value?.placements || []).map(placement => [placement.key, placement]),
))
// Like a phone's -1 screen, the widgets get their own page left of the first icon page.
const widgetPageOffset = computed(() => pagerLayout.value && visibleDesktopWidgets.value.length ? 1 : 0)
const pagerTotalPages = computed(() => (pagerLayout.value?.pageCount ?? 0) + widgetPageOffset.value)
const widgetPageWidgets = computed(() => {
  const byKey = new Map(visibleDesktopWidgets.value.map(widget => [widget.key, widget]))
  return desktopPagerOrder([...byKey.keys()], localWidgetPositions.value).map(key => byKey.get(key)!)
})
// Widgets poll the server, so they mount only once the page is first revealed.
const widgetPageSeen = ref(false)
const openFolder = computed(() => pagerFolders.value.find(group => group.id === openFolderId.value))
const openFolderMembers = computed(() => {
  const group = openFolder.value
  if (!group) return []
  const slots = desktopGroupSlots(group)
  const dynamic = new Map([...visibleDynamicEntries.value, ...shortcutEntries.value].map(entry => [entry.key, entry]))
  return group.members.filter(key => visibleKeySet.value.has(key))
    .sort((left, right) => (slots[left] ?? 0) - (slots[right] ?? 0))
    .flatMap(key => {
      const app = desktopApps.find(item => `nav:${item.path}` === key)
      const entry = app ? undefined : dynamic.get(key)
      return app || entry ? [{ key, app, entry }] : []
    })
})
const pagerListeners = computed(() => pagerLayout.value
  ? { scroll: onIconsScroll, wheel: onIconsWheel, focusin: onIconsFocusIn }
  : {})

function pagerSlotStyle(key: string): Record<string, string> {
  // Group members live in their folder sheet on phone screens.
  const placement = groupMembership.value.has(key) ? undefined : pagerPlacementByKey.value.get(key)
  if (!placement) return { display: 'none' }
  const left = placement.left + widgetPageOffset.value * pagerLayout.value!.grid.pageWidth
  return { left: '0px', top: '0px', transform: `translate3d(${left}px, ${placement.top}px, 0)` }
}

function widgetPageHeight(widget: DesktopWidgetDefinition): number {
  const { height, rowGap } = DEFAULT_DESKTOP_ICON_METRICS
  return (widget.rows ?? 1) * (height + rowGap) - rowGap
}

function pagerDotLabel(index: number): string {
  if (index < widgetPageOffset.value) return i18n.t('desktop.widgetPageLabel')
  return i18n.t('desktop.pagerPage', { page: index - widgetPageOffset.value + 1, count: pagerLayout.value?.pageCount ?? 1 })
}

function scrollPagerTo(page: number, smooth = true): void {
  const element = iconsElement.value
  const layout = pagerLayout.value
  if (!element || !layout) return
  const target = Math.min(pagerTotalPages.value - 1, Math.max(0, Math.round(page)))
  const left = target * layout.grid.pageWidth
  pagerPage.value = target
  if (target < widgetPageOffset.value) widgetPageSeen.value = true
  if (Math.abs(element.scrollLeft - left) < 1) return
  if (smooth && motionDuration(1) && typeof element.scrollTo === 'function') element.scrollTo({ left, behavior: 'smooth' })
  else element.scrollLeft = left
}

function onIconsScroll(): void {
  const element = iconsElement.value
  const layout = pagerLayout.value
  if (!element || !layout) return
  pagerPage.value = desktopPagerPageForScroll(element.scrollLeft, layout.grid.pageWidth, pagerTotalPages.value)
  if (widgetPageOffset.value && element.scrollLeft < layout.grid.pageWidth - 1) widgetPageSeen.value = true
}

// A mouse wheel has no sideways axis; one vertical notch turns one page.
function onIconsWheel(event: WheelEvent): void {
  const layout = pagerLayout.value
  if (!layout || pagerTotalPages.value < 2 || event.ctrlKey) return
  if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
  // The widget page scrolls its own column first and turns the page only at its edge.
  const widgetPage = (event.target as Element | null)?.closest('.desktop__widget-page')
  if (widgetPage && (event.deltaY < 0
    ? widgetPage.scrollTop > 0
    : widgetPage.scrollTop + widgetPage.clientHeight < widgetPage.scrollHeight - 1)) return
  event.preventDefault()
  const now = Date.now()
  if (Math.abs(event.deltaY) < 4 || now < pagerWheelUntil) return
  pagerWheelUntil = now + 450
  scrollPagerTo(pagerPage.value + Math.sign(event.deltaY))
}

function onIconsFocusIn(event: FocusEvent): void {
  const target = event.target as Element | null
  if (target?.closest('.desktop__widget-page')) {
    scrollPagerTo(0, false)
    return
  }
  const slot = target?.closest<HTMLElement>('[data-icon-key], [data-pager-key]')
  const key = slot?.dataset.iconKey || slot?.dataset.pagerKey
  const page = key ? pagerPlacementByKey.value.get(key)?.page : undefined
  if (page !== undefined) scrollPagerTo(page + widgetPageOffset.value, false)
}

watch(() => pagerLayout.value
  ? `${pagerLayout.value.grid.pageWidth}:${pagerLayout.value.pageCount}:${widgetPageOffset.value}`
  : '', async (next, previous) => {
  await nextTick()
  const element = iconsElement.value
  if (!element) return
  if (!next) {
    // The wide desktop only scrolls vertically.
    pagerPage.value = 0
    element.scrollLeft = 0
    return
  }
  if (!previous) {
    // Like a phone, the desktop opens on the first icon page, not the widget page.
    element.scrollTop = 0
    pagerPage.value = widgetPageOffset.value
  } else {
    // Keep the same icon page when the widget page appears or disappears.
    pagerPage.value += widgetPageOffset.value - Number(previous.split(':')[2])
  }
  scrollPagerTo(pagerPage.value, false)
}, { flush: 'post', immediate: true })

// Many pages (or a large zoom) can overflow the dot strip; keep the current dot in view.
watch(pagerPage, async page => {
  await nextTick()
  const strip = pagerDotsElement.value
  const dot = strip?.children[page] as HTMLElement | undefined
  if (strip && dot && strip.scrollWidth > strip.clientWidth) {
    strip.scrollLeft = dot.offsetLeft - (strip.clientWidth - dot.offsetWidth) / 2
  }
})

function openPagerFolder(id: string, trigger: HTMLElement): void {
  folderReturnFocus = trigger
  openFolderId.value = id
  void nextTick(() => {
    const sheet = folderSheetElement.value
    const target = sheet?.querySelector<HTMLElement>('.desktop__icon') || sheet?.querySelector<HTMLElement>('.desktop-folder__close')
    target?.focus()
  })
}

function closePagerFolder(restoreFocus = true): void {
  if (!openFolderId.value) return
  openFolderId.value = ''
  const trigger = folderReturnFocus
  folderReturnFocus = undefined
  if (restoreFocus && trigger) void nextTick(() => { if (trigger.isConnected) trigger.focus({ preventScroll: true }) })
}

function launchFromFolder(open: () => void): void {
  closePagerFolder(false)
  open()
}

function onFolderKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    closePagerFolder()
    return
  }
  if (event.key !== 'Tab') return
  // Keep focus inside the modal sheet.
  const focusable = [...folderSheetElement.value?.querySelectorAll<HTMLElement>('button:not([disabled])') || []]
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}

watch(openFolder, group => { if (!group) closePagerFolder(false) })
watch(() => desktop.windows.value.filter(windowState => !windowState.minimized).length, (count, previous) => {
  if (count > previous) closePagerFolder(false)
})

watch(() => [workspace.value.positions, workspace.value.widgetPositions], ([positions, widgetPositions]) => {
  if (draggingIcons.value.size || draggingWidgets.value.size || pendingPositionWrites > 0) return
  localPositions.value = Object.fromEntries(
    Object.entries(positions || {}).map(([key, position]) => [key, { ...position }]),
  )
  localWidgetPositions.value = Object.fromEntries(
    Object.entries(widgetPositions || {}).map(([key, position]) => [key, { ...position }]),
  )
}, { deep: true, immediate: true })

watch([() => workspace.value.labels, () => desktopIcons.loaded.value, () => workspace.value.siteIcons], ([labels, isLoaded]) => {
  if (!isLoaded) return
  siteNames.value = Object.fromEntries(
    Object.entries(labels)
      .filter(([key]) => key.startsWith('site:'))
      .map(([key, name]) => [key.slice('site:'.length), name]),
  )
  entries.value = applySiteNames(entries.value)
}, { deep: true })

// Context menu: `targetEntry` set when the menu is for an entry icon; cleared
// for the empty-desktop menu.
const contextMenu = ref<{ x: number; y: number; open: boolean }>({ x: 0, y: 0, open: false })
const contextMenuTarget = ref<'desktop' | 'taskbar' | 'taskbar-window'>('desktop')
const contextMenuElement = ref<HTMLElement>()
const menuEntry = ref<DesktopEntry>()
const menuNavPath = ref('')
const newItemMenuOpen = ref(false)
const newItem = ref<{ type: DesktopNewItemType; name: string; origin: { x: number; y: number } }>()
const newItemBusy = ref(false)
const newItemFlyoutMode = ref(false)
const newItemFlyoutStyle = ref<Record<string, string>>({})
const newItemFlyoutElement = ref<HTMLElement>()
let menuOrigin = { x: 0, y: 0 }
const NEW_ITEM_LABELS = DESKTOP_NEW_ITEM_LABELS
const menuSelectionKeys = ref<string[]>([])
const menuRemovableCount = computed(() => {
  const selected = new Set(menuSelectionKeys.value)
  return [...visibleRemovableNavEntries.value, ...visibleDynamicEntries.value, ...shortcutEntries.value]
    .filter((entry) => selected.has(entry.key)).length
})
const menuWindowId = ref<number>()
const detailEntry = ref<DesktopEntry>()
const renameEntry = ref<DesktopEntry>()
const siteSaving = ref(false)
const siteError = ref('')
const editingSite = computed<DesktopSiteDraft | undefined>(() => {
  const entry = renameEntry.value
  if (!entry) return undefined
  return { id: entry.id, name: entry.name, defaultName: defaultSiteName(entry),
    domain: siteDomainName(entry), url: entry.url || '', iconURL: entry.iconURL || api.sites.iconURL(entry.id),
    defaultIconURL: api.sites.iconURL(entry.id), customIcon: Boolean(workspace.value.siteIcons?.[entry.id]) }
})
let contextMenuOpener: HTMLElement | undefined

interface DesktopWindowHandle {
  requestClose: () => Promise<void>
}

const desktopWindowRefs = new Map<number, DesktopWindowHandle>()

function setDesktopWindowRef(windowId: number, instance: unknown): void {
  if (!instance) {
    desktopWindowRefs.delete(windowId)
    return
  }
  const handle = instance as Partial<DesktopWindowHandle>
  if (typeof handle.requestClose === 'function') {
    desktopWindowRefs.set(windowId, handle as DesktopWindowHandle)
  }
}

/** Icons currently playing their open-bounce animation. */
const bouncingIcon = ref<string>('')
const selectedIcons = ref<Set<string>>(new Set())
const selectedIconCount = computed(() => selectedIcons.value.size)
const selectedEntries = computed(() => {
  const byKey = new Map(
    [...visibleDynamicEntries.value, ...shortcutEntries.value].map((entry) => [entry.key, entry]),
  )
  return [...selectedIcons.value]
    .map((key) => byKey.get(key))
    .filter((entry): entry is DesktopEntry => Boolean(entry))
})
const menuExecutableFile = computed(() => {
  const entry = menuEntry.value
  if (menuSelectionKeys.value.length > 1 || entry?.kind !== 'shortcut' || entry.launch !== 'file' || !entry.path) return
  const metadata = desktopFileMetadata.value[entry.path]
  if (metadata?.path === entry.path && canExecuteFile(metadata)) return metadata
})
const menuDownloadEntries = computed(() => {
  const byKey = new Map(
    [...visibleDynamicEntries.value, ...shortcutEntries.value].map((entry) => [entry.key, entry]),
  )
  const candidates = menuSelectionKeys.value.length > 1
    ? menuSelectionKeys.value.map((key) => byKey.get(key)).filter((entry): entry is DesktopEntry => Boolean(entry))
    : menuEntry.value
      ? [menuEntry.value]
      : []
  const entries: FileEntry[] = []
  for (const entry of candidates) {
    if (!isTransferableDesktopShortcut(entry) || !entry.path) return []
    const metadata = desktopFileMetadata.value[entry.path]
    if (!metadata || metadata.kind !== entry.launch) return []
    entries.push(metadata)
  }
  return entries
})

async function refreshDesktopFileMetadata(paths: readonly string[], replaceAll = false): Promise<void> {
  const requested = [...new Set(paths)].filter((path) => path && path !== '/').slice(0, 64)
  desktopFileMetadataAbort?.abort()
  desktopFileMetadataAbort = undefined
  const sequence = ++desktopFileMetadataSequence
  if (!requested.length) {
    if (replaceAll) desktopFileMetadata.value = {}
    return
  }
  const controller = new AbortController()
  desktopFileMetadataAbort = controller
  try {
    const result = await localFileEntries(requested, controller.signal)
    if (controller.signal.aborted || sequence !== desktopFileMetadataSequence) return
    const next = replaceAll ? {} : { ...desktopFileMetadata.value }
    for (const path of requested) delete next[path]
    for (const entry of result.entries) {
      if ((entry.kind === 'file' || entry.kind === 'directory') && requested.includes(entry.path)) {
        next[entry.path] = entry
      }
    }
    desktopFileMetadata.value = next
  } catch (error) {
    if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return
    if (replaceAll && sequence === desktopFileMetadataSequence) desktopFileMetadata.value = {}
  } finally {
    if (desktopFileMetadataAbort === controller) desktopFileMetadataAbort = undefined
  }
}

watch(desktopShortcutPathSignature, () => {
  void refreshDesktopFileMetadata(desktopShortcutPaths.value, true)
}, { immediate: true })

const removableSelectedCount = computed(() => selectedEntries.value.length
  + visibleRemovableNavEntries.value.filter((entry) => selectedIcons.value.has(entry.key)).length)
watch(allIconKeys, (keys) => {
  const visible = new Set(keys)
  const next = [...selectedIcons.value].filter((key) => visible.has(key))
  if (next.length !== selectedIcons.value.size) setIconSelection(next)
})
let bounceTimer: number | undefined
let resizeFrame: number | undefined
let resizePersistTimer: number | undefined
let sideSplitStartRatio = DEFAULT_SIDE_SPLIT_RATIO
let sideSplitPointerTarget: HTMLElement | undefined

function motionDuration(duration: number): number {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : duration
}

function gradientFor(path: string): string {
  const gradient = findDesktopApp(path)?.gradient ?? DEFAULT_WINDOW_GRADIENT
  return `linear-gradient(145deg, ${gradient[0]} 0%, ${gradient[1]} 100%)`
}

const SITE_GRADIENTS: Array<[string, string]> = [
  ['#22d3ee', '#0e7490'],
  ['#34d399', '#047857'],
  ['#60a5fa', '#1d4ed8'],
  ['#a78bfa', '#6d28d9'],
  ['#f472b6', '#be185d'],
  ['#fb923c', '#c2410c'],
  ['#facc15', '#a16207'],
  ['#2dd4bf', '#0f766e'],
]

function stableSiteColorIndex(entry: DesktopEntry): number {
  const key = entry.site?.primaryDomain || entry.url || entry.id
  let hash = 2_166_136_261
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index)
    hash = Math.imul(hash, 16_777_619)
  }
  return (hash >>> 0) % SITE_GRADIENTS.length
}

function entryGradient(entry: DesktopEntry): string {
  if (entry.kind === 'site') {
    const [start, end] = SITE_GRADIENTS[stableSiteColorIndex(entry)] ?? ['#22d3ee', '#0e7490']
    return `linear-gradient(145deg, ${start} 0%, ${end} 100%)`
  }
  if (entry.kind === 'shortcut') {
    if (entry.launch === 'directory' || entry.launch === 'file') {
      return shortcutFileGradient(entry.name, entry.launch)
    }
    return 'linear-gradient(145deg, #38bdf8 0%, #0369a1 100%)'
  }
  // App-market apps keep a neutral brand tile; the market icon image sits on it.
  return `linear-gradient(145deg, #5b7a72 0%, #243b36 100%)`
}

function entryFallbackBackground(entry: DesktopEntry): string | undefined {
  let colors: [string, string] | undefined
  if (entry.kind === 'site') {
    colors = SITE_GRADIENTS[stableSiteColorIndex(entry)] ?? SITE_GRADIENTS[0]
  } else if (entry.kind === 'shortcut' && (entry.launch === 'external' || entry.launch === 'command')) {
    colors = ['#38bdf8', '#0369a1']
  }
  if (!colors) return undefined
  const [start, end] = colors
  return `color-mix(in srgb, ${start} 50%, ${end})`
}

function openApp(path: string): void {
  const app = findDesktopApp(path)
  if (!app) return
  // Open immediately so the interface feels responsive, while the icon keeps
  // a short launch animation as visual acknowledgement.
  if (bounceTimer !== undefined) window.clearTimeout(bounceTimer)
  bouncingIcon.value = path
  const existingFileWindow = app.path === '/files'
    ? openWindows.value.find((windowState) => fileWindowDirectory(windowState.path) === '/')
    : undefined
  let windowId: number
  if (existingFileWindow) {
    desktop.restoreWindow(existingFileWindow.id)
    windowId = existingFileWindow.id
  } else {
    windowId = desktop.openWindow(app.path, app.labelKey, app.path === '/files' ? true : app.allowMultiple)
  }
  if (windowId === 0) {
    toast.show(i18n.t('desktop.windowLimitTitle'), {
      message: i18n.t('desktop.windowLimitMessage'),
    })
  } else {
    revealPinnedWindowIfNeeded(windowId)
  }
  bounceTimer = window.setTimeout(() => {
    bouncingIcon.value = ''
    bounceTimer = undefined
  }, motionDuration(460))
}

function openKPanelUpdate(): void {
  const app = findDesktopApp('/settings')
  if (!app) return
  const windowId = desktop.openWindow(
    kpanelUpdateSettingsPath,
    app.labelKey,
    app.allowMultiple,
    true,
  )
  if (windowId === 0) {
    toast.show(i18n.t('desktop.windowLimitTitle'), {
      message: i18n.t('desktop.windowLimitMessage'),
    })
  } else {
    revealPinnedWindowIfNeeded(windowId)
  }
}

function openEntry(entry: DesktopEntry): void {
  if (entry.launch === 'command' && entry.shortcut?.command) {
    const windowId = desktop.openWindow(
      '/command-shortcut/' + entry.id, 'desktop.shortcutTypeCommand', false, true,
    )
    if (windowId === 0) toast.show(i18n.t('desktop.windowLimitTitle'), { message: i18n.t('desktop.windowLimitMessage') })
    else revealPinnedWindowIfNeeded(windowId)
    return
  }
  if (entry.kind === 'app' && entry.launch === 'script') {
    openAppScriptEntry(entry)
    return
  }
  if ((entry.launch === 'file' || entry.launch === 'directory') && entry.path) {
    openFileShortcut(entry)
    return
  }
  if (entry.url) openBrowserEntry(entry)
}

function parentFilePath(filePath: string): string {
  const separator = filePath.lastIndexOf('/')
  return separator <= 0 ? '/' : filePath.slice(0, separator)
}

function fileShortcutRoute(entry: DesktopEntry): string | undefined {
  if (!entry.path || (entry.launch !== 'file' && entry.launch !== 'directory')) return undefined
  const query = new URLSearchParams(entry.launch === 'file'
    ? { file: entry.path }
    : { path: entry.path })
  if (entry.launch === 'file' && archiveFormatForName(entry.path)) query.set('path', parentFilePath(entry.path))
  return `/files?${query.toString()}`
}

function fileShortcutDirectoryRoute(entry: DesktopEntry): string | undefined {
  if (!entry.path || entry.launch !== 'file') return undefined
  const query = new URLSearchParams({ path: parentFilePath(entry.path), select: entry.path })
  return `/files?${query.toString()}`
}

function isDesktopFilePreviewRoute(fullPath: string): boolean {
  if (desktopRoutePath(fullPath) !== '/files') return false
  const queryIndex = fullPath.indexOf('?')
  if (queryIndex === -1) return false
  const hashIndex = fullPath.indexOf('#', queryIndex)
  const query = new URLSearchParams(fullPath.slice(queryIndex + 1, hashIndex === -1 ? undefined : hashIndex))
  return query.has('file') && !archiveFormatForName(query.get('file') || '') && !query.has('hostId')
}

function fileWindowDirectory(fullPath: string): string | undefined {
  if (desktopRoutePath(fullPath) !== '/files') return undefined
  const queryIndex = fullPath.indexOf('?')
  if (queryIndex === -1) return '/'
  const hashIndex = fullPath.indexOf('#', queryIndex)
  const query = new URLSearchParams(fullPath.slice(queryIndex + 1, hashIndex === -1 ? undefined : hashIndex))
  // Desktop shortcuts refer to this Panel; a remote window is a different identity.
  if (query.get('hostId') || (query.has('file') && !archiveFormatForName(query.get('file') || ''))) return undefined
  const pathValues = query.getAll('path')
  if (pathValues.length > 1) return undefined
  const path = pathValues[0] || (query.get('file') ? parentFilePath(query.get('file')!) : '/')
  if (
    !path.startsWith('/')
    || path.length > 4096
    || /[\u0000-\u001f\\]/.test(path)
    || (path !== '/' && path.slice(1).split('/').some((part) => !part || part === '.' || part === '..'))
  ) return undefined
  return path
}

function openDesktopFilesRoute(route: string, mode: 'file-preview' | 'directory'): void {
  const app = findDesktopApp('/files')
  if (!app) return
  const directory = fileWindowDirectory(route)
  const existing = openWindows.value.find(
    (windowState) => mode === 'file-preview'
      ? isDesktopFilePreviewRoute(windowState.path)
      : directory !== undefined && fileWindowDirectory(windowState.path) === directory,
  )
  if (existing) {
    if (existing.path !== route) {
      desktop.updateWindowRoute(existing.id, route, app.labelKey)
    }
    desktop.restoreWindow(existing.id)
    return
  }
  const windowId = desktop.openWindow(route, app.labelKey, true)
  if (windowId === 0) {
    toast.show(i18n.t('desktop.windowLimitTitle'), { message: i18n.t('desktop.windowLimitMessage') })
  }
}

function openFileShortcut(entry: DesktopEntry): void {
  const route = fileShortcutRoute(entry)
  if (route) openDesktopFilesRoute(route, entry.launch === 'file' && !archiveFormatForName(entry.path || '') ? 'file-preview' : 'directory')
}

function openFileShortcutDirectory(entry: DesktopEntry): void {
  const route = fileShortcutDirectoryRoute(entry)
  if (route) openDesktopFilesRoute(route, 'directory')
}

function openExternal(entry: DesktopEntry): void {
  const url = entry.url && browserInput(entry.url)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}

function openBrowserEntry(entry: DesktopEntry): void {
  const url = entry.url && browserInput(entry.url)
  if (!url) return
  // Launch intents stay in memory; website URLs never enter saved desktop layouts.
  const path = '/browser'
  browserLaunch.value = { url, request: crypto.randomUUID() }
  const existing = openWindows.value.find(window => desktopRoutePath(window.path) === '/browser')
  if (existing) {
    desktop.updateWindowRoute(existing.id, path, 'route.browser')
    desktop.restoreWindow(existing.id)
    revealPinnedWindowIfNeeded(existing.id)
    return
  }
  const id = desktop.openWindow(path, 'route.browser', false, true)
  if (!id) toast.show(i18n.t('desktop.windowLimitTitle'), { message: i18n.t('desktop.windowLimitMessage') })
  else revealPinnedWindowIfNeeded(id)
}

function openAppScriptEntry(entry: DesktopEntry): void {
  const path = `/app-script/${encodeURIComponent(entry.id)}`
  const app = findDesktopApp(path)
  if (!app) return
  const windowId = desktop.openWindow(path, app.labelKey, app.allowMultiple, true)
  if (windowId === 0) {
    toast.show(i18n.t('desktop.windowLimitTitle'), {
      message: i18n.t('desktop.windowLimitMessage'),
    })
  } else {
    revealPinnedWindowIfNeeded(windowId)
  }
}

function openAppMarketEntry(entry: DesktopEntry): void {
  const app = findDesktopApp('/apps')
  if (!app) return
  const query = new URLSearchParams({ app: entry.id })
  const windowId = desktop.openWindow(
    `/apps?${query.toString()}`,
    app.labelKey,
    app.allowMultiple,
    true,
  )
  if (windowId === 0) {
    toast.show(i18n.t('desktop.windowLimitTitle'), {
      message: i18n.t('desktop.windowLimitMessage'),
    })
  } else {
    revealPinnedWindowIfNeeded(windowId)
  }
}

function openNavIcon(path: string): void {
  openApp(path)
}

function setIconSelection(keys: Iterable<string>): void {
  selectedIcons.value = new Set(keys)
}

function clearIconSelection(): void {
  setIconSelection([])
}

function selectIcon(key: string, event?: MouseEvent): void {
  if (!event || (!event.ctrlKey && !event.metaKey && !event.shiftKey)) {
    setIconSelection([key])
    return
  }
  const next = new Set(selectedIcons.value)
  if ((event.ctrlKey || event.metaKey) && next.has(key)) next.delete(key)
  else next.add(key)
  setIconSelection(next)
}

function selectNavIcon(path: string, event?: MouseEvent): void {
  selectIcon(`nav:${path}`, event)
}

function selectEntry(entry: DesktopEntry, event?: MouseEvent): void {
  selectIcon(entry.key, event)
}

function warmNavIcon(path: string): void {
  void prefetchNavigationRoute(path)
}

function windowIcon(path: string): Component {
  return findDesktopApp(path)?.icon ?? AppWindow
}

function scriptWindowEntry(path: string): DesktopEntry | undefined {
  const match = path.match(/^\/app-script\/([A-Za-z0-9_-]{1,128})(?:[?#]|$)/)
  if (!match) return undefined
  const appID = match[1]
  return entries.value?.apps.find((entry) => entry.id === appID)
    ?? entries.value?.visible.find((entry) => entry.kind === 'app' && entry.id === appID)
}

function commandWindowShortcut(path: string): DesktopShortcut | undefined {
  const id = path.match(/^\/command-shortcut\/([a-f0-9]{32})(?:[?#]|$)/)?.[1]
  return shortcuts.value.find(shortcut => shortcut.id === id && isDesktopCommandShortcut(shortcut))
}

function windowIconURL(path: string): string | undefined {
  return commandWindowShortcut(path)?.iconURL ?? appIconURL(findDesktopApp(path)) ?? scriptWindowEntry(path)?.iconURL
}

const failedTaskbarIconURLs = ref(new Set<string>())

function taskbarIconURL(path: string): string | undefined {
  const iconURL = windowIconURL(path)
  return iconURL && !failedTaskbarIconURLs.value.has(iconURL) ? iconURL : undefined
}

function onTaskbarIconError(path: string): void {
  const iconURL = windowIconURL(path)
  if (!iconURL) return
  failedTaskbarIconURLs.value = new Set([...failedTaskbarIconURLs.value, iconURL])
}

function windowTitle(titleKey: string, path?: string): string {
  const shortcut = path ? commandWindowShortcut(path) : undefined
  if (shortcut) return i18n.t('desktop.namedCommandWindowTitle', { name: shortcut.name })
  const scriptEntry = path ? scriptWindowEntry(path) : undefined
  if (scriptEntry) return i18n.t('desktop.namedScriptWindowTitle', { name: scriptEntry.name })
  if (path?.startsWith('/files?')) {
    const query = new URLSearchParams(path.slice(path.indexOf('?') + 1))
    const target = query.get('file') || query.get('path')
    const name = target === '/'
      ? i18n.t('desktop.fileRootName')
      : target?.slice(target.lastIndexOf('/') + 1)
    if (name) return i18n.t('desktop.namedFileWindowTitle', { name })
  }
  return i18n.t(titleKey as Parameters<typeof i18n.t>[0])
}

async function showContextMenu(
  event: MouseEvent,
  entry?: DesktopEntry,
  target: 'desktop' | 'taskbar' | 'taskbar-window' = 'desktop',
  windowId?: number,
  navPath = '',
  selectionKeys: readonly string[] = [],
): Promise<void> {
  event.preventDefault()
  closeStartMenu(false)
  contextMenuOpener = event.currentTarget instanceof HTMLElement
    ? event.currentTarget
    : document.activeElement instanceof HTMLElement
      ? document.activeElement
      : undefined
  contextMenu.value = { x: event.clientX, y: event.clientY, open: true }
  menuOrigin = { x: event.clientX, y: event.clientY }
  contextMenuTarget.value = target
  menuEntry.value = entry
  menuNavPath.value = navPath
  menuSelectionKeys.value = [...selectionKeys]
  menuWindowId.value = windowId
  await nextTick()

  const menu = contextMenuElement.value
  if (!menu) return
  const placed = placeContextMenu(menu, { x: event.clientX, y: event.clientY }, contextMenuOpener, 10)
  contextMenu.value = {
    open: true,
    x: placed.x,
    y: placed.y,
  }
  focusFirstContextMenuItem(menu, contextMenuFocusOrigin(event))
}

function onContextMenu(event: MouseEvent): void {
  event.preventDefault()
  if (desktopLongPress?.opened || Date.now() < desktopTouchClickUntil) return
  if (desktopLongPress) {
    openDesktopLongPressMenu()
    return
  }
  void showContextMenu(event)
}

function onEntryContext(event: MouseEvent, entry: DesktopEntry): void {
  if (!selectedIcons.value.has(entry.key)) setIconSelection([entry.key])
  const selection = selectedIcons.value.size > 1 ? [...selectedIcons.value] : []
  void showContextMenu(event, entry, 'desktop', undefined, '', selection)
}

function onNavContext(event: MouseEvent, path: string): void {
  const key = `nav:${path}`
  if (!selectedIcons.value.has(key)) setIconSelection([key])
  const selection = selectedIcons.value.size > 1 ? [...selectedIcons.value] : []
  void showContextMenu(event, undefined, 'desktop', undefined, path, selection)
}

function onTaskbarContext(event: MouseEvent): void {
  void showContextMenu(event, undefined, 'taskbar')
}

function onTaskbarItemContext(event: MouseEvent, windowId: number): void {
  void showContextMenu(event, undefined, 'taskbar-window', windowId)
}

function onEntryOpen(_event: MouseEvent | KeyboardEvent, entry: DesktopEntry): void {
  openEntry(entry)
}

function closeContextMenu(restoreFocus = true): void {
  contextMenu.value.open = false
  newItemMenuOpen.value = false
  menuEntry.value = undefined
  menuNavPath.value = ''
  menuSelectionKeys.value = []
  menuWindowId.value = undefined
  const opener = contextMenuOpener
  contextMenuOpener = undefined
  if (restoreFocus && opener?.isConnected) {
    void nextTick(() => opener.focus({ preventScroll: true }))
  }
}

function closeContextMenuOnScroll(event: Event): void {
  cancelDesktopLongPress()
  if (contextMenuElement.value?.contains(event.target as Node)) return
  if (newItemFlyoutElement.value?.contains(event.target as Node)) return
  closeContextMenu(false)
}

function closeContextMenuOnViewportChange(): void {
  cancelDesktopLongPress()
  closeContextMenu(false)
}

function measureIconWorkArea(): void {
  viewportSize.value = { width: window.innerWidth, height: window.innerHeight }
  const compact = window.innerWidth <= 760
  const rect = iconsElement.value?.getBoundingClientRect()
  // Reserve pager space for icons without changing the widget page's viewport.
  const height = rect?.height ? rect.height - (compact ? 28 : 0) : window.innerHeight - 88
  const bounds = {
    width: Math.max(90, rect?.width || window.innerWidth - 24),
    height: Math.max(96, height),
  }
  if (bounds.width !== iconBounds.value.width || bounds.height !== iconBounds.value.height) {
    if (initialLayoutReady.value && !layoutBeforeResize.value) {
      const placements = renderedDesktopLayout.value.placements
      layoutBeforeResize.value = {
        bounds: { ...iconBounds.value },
        // Snapshot visible geometry; hidden items keep their saved anchors until shown.
        placements: placements.map(placement => ({ ...placement, position: { ...placement.position } })),
      }
    }
    iconBounds.value = bounds
  }
  const widgetsVisible = window.innerWidth > 900
  if (compact && !compactIconLayout.value) {
    if (iconDrag) cancelIconDrag()
    if (selectionFrame) cancelSelectionFrame()
  }
  if (!widgetsVisible && widgetLayoutVisible.value) cancelWidgetDrag()
  compactIconLayout.value = compact
  widgetLayoutVisible.value = widgetsVisible
  shortLandscapeViewport.value = window.innerHeight <= 560 && window.innerWidth > window.innerHeight
}

watch(() => desktopIcons.loading.value, async (workspaceBusy, _, onCleanup) => {
  if (workspaceBusy || initialLayoutReady.value) return
  let cancelled = false
  onCleanup(() => { cancelled = true })
  measureIconWorkArea()
  await nextTick()
  if (cancelled || !iconsElement.value) return
  // Commit the restored coordinates with transitions disabled before revealing them.
  void iconsElement.value.offsetWidth
  initialLayoutReady.value = true
  await nextTick()
  if (!iconsElement.value) return
  // Revealing visibility must settle too, before normal interaction transitions resume.
  void iconsElement.value.offsetWidth
  initialLayoutTransitionsReady.value = true
}, { flush: 'post' })

function expandIconDragSurface(): boolean {
  const element = iconsElement.value
  const grid = renderedIconLayout.value.grid
  const pageHeight = Math.max(grid.verticalUnit, grid.stepY)
  const currentHeight = Math.max(
    baseIconScrollHeight.value,
    iconDragSurfaceHeight.value,
    element?.scrollHeight || 0,
  )
  const maximumHeight = Math.max(
    grid.bounds.height,
    grid.maxRow * grid.stepY + grid.metrics.height,
  )
  const nextHeight = Math.min(maximumHeight, currentHeight + pageHeight)
  if (!Number.isFinite(nextHeight) || nextHeight <= currentHeight) return false
  iconDragSurfaceHeight.value = nextHeight
  return true
}

function resetIconDragSurface(): void {
  iconDragSurfaceHeight.value = 0
}

function iconSlotStyle(key: string): Record<string, string> {
  if (pagerLayout.value) return pagerSlotStyle(key)
  if (localGroups.value.length) {
    const size = renderedIconSizeByKey.value.get(key)
    const sizeStyle: Record<string, string> = size ? { width: `${size.width}px`, height: `${size.height}px` } : {}
    if (groupCollapsed(key)) {
      const placement = renderedPlacementByKey.value.get(groupKey(groupMembership.value.get(key)!))
      if (placement) {
        const rect = desktopGridPlacementRect(placement, iconBounds.value)
        // End at the rightmost header preview; retain the same box and glyph pivot in both states.
        const left = rect.left + Math.max(rect.width / 2, rect.width - 58) - (size?.width ?? 90) / 2
        return { ...sizeStyle, left: '0px', top: '0px', transform: `translate3d(${left}px, ${rect.top}px, 0) scale(.5)`, opacity: '0', visibility: 'hidden', pointerEvents: 'none' }
      }
    }
    let pixels = copyDragKey.value === key ? undefined : dragPreviews.value[key]
    const position = renderedPositionByKey.value.get(key)
    if (!pixels && position) pixels = desktopIconPositionToPixels(position, iconBounds.value)
    const id = groupMembership.value.get(key)
    const groupPreview = id && dragPreviews.value[groupKey(id)]
    const placement = id && renderedPlacementByKey.value.get(groupKey(id))
    if (pixels && groupPreview && placement) {
      const origin = desktopGridPlacementRect(placement, iconBounds.value)
      pixels = { left: pixels.left + groupPreview.left - origin.left, top: pixels.top + groupPreview.top - origin.top }
    }
    if (pixels) return {
      ...sizeStyle,
      left: '0px', top: '0px', transform: `translate3d(${pixels.left}px, ${pixels.top}px, 0)`,
      transition: draggingIcons.value.has(key) || groupPreview ? 'none' : '',
      zIndex: draggingIcons.value.has(key) || groupPreview ? '24' : '2',
    }
  }
  const preview = copyDragKey.value === key ? undefined : dragPreviews.value[key]
  if (preview) {
    return { left: '0px', top: '0px', transform: `translate3d(${preview.left}px, ${preview.top}px, 0)` }
  }
  const position = renderedPositionByKey.value.get(key)
  if (position) {
    const pixels = desktopIconPositionToPixels(position, iconBounds.value)
    return { left: '0px', top: '0px', transform: `translate3d(${pixels.left}px, ${pixels.top}px, 0)` }
  }
  const overflowIndex = renderedOverflowIndexByKey.value.get(key)
  if (overflowIndex === undefined) return { display: 'none' }
  const grid = renderedIconLayout.value.grid
  return {
    left: '0px', top: '0px',
    transform: `translate3d(${(overflowIndex % grid.columns) * grid.stepX}px, ${iconOverflowStartTop.value + Math.floor(overflowIndex / grid.columns) * grid.stepY}px, 0)`,
  }
}

function copyPreviewStyle(key: string): Record<string, string> {
  const preview = dragPreviews.value[key]
  const position = renderedPositionByKey.value.get(key)
  if (!preview || !position) return { display: 'none' }
  const origin = desktopIconPositionToPixels(position, iconBounds.value)
  return { transform: `translate3d(${preview.left - origin.left}px, ${preview.top - origin.top}px, 0)` }
}

function widgetSlotStyle(key: string): Record<string, string> {
  const preview = dragPreviews.value[key]
  const placement = renderedPlacementByKey.value.get(key)
  if (!placement) return { display: 'none' }
  const rect = desktopGridPlacementRect(placement, iconBounds.value)
  return {
    left: `${preview?.left ?? rect.left}px`,
    top: `${preview?.top ?? rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  }
}

function workspaceErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) return i18n.t('desktop.workspaceConflict')
  if (error instanceof ApiError) return error.message
  return i18n.t('desktop.workspaceSaveFailed')
}

async function persistPositions(
  next: Record<string, DesktopIconPosition>,
  nextWidgets = localWidgetPositions.value,
): Promise<void> {
  if (Object.keys(next).length + Object.keys(nextWidgets).length > MAX_DESKTOP_ICON_POSITIONS) {
    const message = i18n.t('desktop.iconLayoutLimitMessage', { count: MAX_DESKTOP_ICON_POSITIONS })
    toast.danger(i18n.t('desktop.iconLayoutLimitTitle'), message)
    throw new Error(message)
  }
  const write = ++latestPositionWrite
  pendingPositionWrites += 1
  localPositions.value = next
  localWidgetPositions.value = nextWidgets
  try {
    await desktopIcons.mutate((draft) => {
      draft.positions = Object.fromEntries(
          Object.entries(next).map(([key, position]) => [key, { ...position }]),
      )
      draft.widgetPositions = Object.fromEntries(
        Object.entries(nextWidgets).map(([key, position]) => [key, { ...position }]),
      )
    })
  } catch (error) {
    if (write === latestPositionWrite) {
      localPositions.value = Object.fromEntries(
        Object.entries(workspace.value.positions || {}).map(([key, position]) => [key, { ...position }]),
      )
      localWidgetPositions.value = Object.fromEntries(
        Object.entries(workspace.value.widgetPositions || {}).map(([key, position]) => [key, { ...position }]),
      )
    }
    toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
    throw error
  } finally {
    pendingPositionWrites -= 1
  }
}

function placementsToWorkspacePositions(
  placements: DesktopGridPlacement[],
  base = localPositions.value,
  baseWidgets = localWidgetPositions.value,
): { positions: Record<string, DesktopIconPosition>; widgetPositions: Record<string, DesktopIconPosition> } {
  const positions = Object.fromEntries(
    Object.entries(base).map(([key, position]) => [key, { ...position }]),
  )
  const widgetPositions = Object.fromEntries(
    Object.entries(baseWidgets).map(([key, position]) => [key, { ...position }]),
  )
  for (const placement of placements) {
    const target = desktopWidgetKeys.has(placement.key) ? widgetPositions : positions
    target[placement.key] = { ...placement.position }
  }
  return { positions, widgetPositions }
}

interface DesktopShortcutNativeDrag {
  anchorKey: string
  keys: string[]
  paths: string[]
  origins: Record<string, { left: number; top: number }>
  grabOffset: { left: number; top: number }
  lastX: number
  lastY: number
  localPreviewActive: boolean
  localDropHandled: boolean
  outsideDesktop: boolean
}

let desktopShortcutNativeDrag: DesktopShortcutNativeDrag | undefined

function desktopShortcutDragCandidates(anchor: DesktopEntry): DesktopEntry[] {
  const candidates = selectedIcons.value.has(anchor.key) && selectedIcons.value.size > 1
    ? selectedEntries.value
    : [anchor]
  return candidates.filter(isTransferableDesktopShortcut)
}

function desktopShortcutTransferEntries(anchor: DesktopEntry): FileEntry[] {
  return desktopShortcutDragCandidates(anchor).flatMap((entry) => {
    const metadata = entry.path ? desktopFileMetadata.value[entry.path] : undefined
    if (!metadata || metadata.kind !== entry.launch) return []
    return [metadata]
  })
}

function desktopShortcutTransferReady(entry: DesktopEntry): boolean {
  if (!isTransferableDesktopShortcut(entry) || !localClusterNodeId.value) return false
  const metadata = desktopFileMetadata.value[entry.path!]
  return Boolean(metadata && metadata.kind === entry.launch)
}

function desktopShortcutTransferHint(entry: DesktopEntry): string | undefined {
  if (!isTransferableDesktopShortcut(entry)) return undefined
  return i18n.t(
    desktopShortcutTransferReady(entry)
      ? 'desktop.crossPanelDragReady'
      : 'desktop.crossPanelDragPreparing',
  )
}

async function loadLocalClusterIdentity(): Promise<void> {
  try {
    const hosts = await api.cluster.hosts()
    localClusterNodeId.value = hosts.nodeId
  } catch {
    localClusterNodeId.value = ''
  }
}

function startDesktopShortcutDrag(event: DragEvent, entry: DesktopEntry): void {
  if (!event.dataTransfer || groupSaving.value || compactIconLayout.value || !isTransferableDesktopShortcut(entry)) {
    event.preventDefault()
    return
  }
  const candidates = desktopShortcutDragCandidates(entry)
  const transferable = desktopShortcutTransferEntries(entry)
  const anchorMetadata = desktopFileMetadata.value[entry.path!]
  if (!anchorMetadata || anchorMetadata.kind !== entry.launch || !transferable.length) {
    event.preventDefault()
    void loadLocalClusterIdentity()
    void refreshDesktopFileMetadata(candidates.map((candidate) => candidate.path!))
    toast.show(i18n.t('desktop.crossPanelDragUnavailableTitle'), {
      message: i18n.t('desktop.crossPanelDragUnavailableMessage'),
    })
    return
  }
  if (!localClusterNodeId.value) void loadLocalClusterIdentity()
  const keys = selectedIcons.value.has(entry.key) && selectedIcons.value.size > 1
    ? [...selectedIcons.value].filter((key) => renderedPositionByKey.value.has(key))
    : [entry.key]
  if (!selectedIcons.value.has(entry.key)) setIconSelection([entry.key])
  const directFile = transferable.length === 1 && transferable[0]!.kind === 'file'
  const nativeArchiveName = directFile
    ? undefined
    : nativeArchiveDownloadName(transferable, 'KPanel Desktop')
  const nativeDownloadURL = directFile
    ? localFileContentURL(transferable[0]!.path, 'attachment')
    : nativeArchiveName
      ? localFileArchiveURL(transferable, nativeArchiveName)
      : undefined
  if (!beginDesktopFileDrag(
    event,
    transferable,
    localClusterNodeId.value,
    'desktop-shortcut',
    nativeDownloadURL,
    nativeArchiveName,
  )) {
    event.preventDefault()
    return
  }
  const grid = desktopIconGrid(iconBounds.value)
  const origins = Object.fromEntries(keys.map((key) => [
    key,
    desktopIconPositionToPixels(renderedPositionByKey.value.get(key)!, iconBounds.value),
  ]))
  const anchorElement = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined
  const anchorRect = anchorElement?.getBoundingClientRect()
  const grabOffset = {
    left: Math.min(grid.metrics.width, Math.max(0, event.clientX - (anchorRect?.left ?? 0))),
    top: Math.min(grid.metrics.height, Math.max(0, event.clientY - (anchorRect?.top ?? 0))),
  }
  if (anchorElement && typeof event.dataTransfer.setDragImage === 'function') {
    try {
      event.dataTransfer.setDragImage(anchorElement, grabOffset.left, grabOffset.top)
    } catch {
      // Some embedded browsers reject a custom drag image; native dragging still works.
    }
  }
  desktopShortcutNativeDrag = {
    anchorKey: entry.key,
    keys,
    paths: transferable.map((item) => item.path),
    origins,
    grabOffset,
    lastX: event.clientX,
    lastY: event.clientY,
    localPreviewActive: false,
    localDropHandled: false,
    outsideDesktop: false,
  }
  resetIconDragSurface()
  draggingIcons.value = new Set(keys)
  nativeDragHiddenIcons.value = new Set()
  closeContextMenu(false)
  const skipped = Math.max(0, keys.length - transferable.length)
  iconAnnouncement.value = i18n.t('desktop.crossPanelDragStarted', { count: transferable.length })
  if (skipped) {
    toast.show(i18n.t('desktop.crossPanelDragSkippedTitle'), {
      message: i18n.t('desktop.crossPanelDragSkippedMessage', {
        count: transferable.length,
        skipped,
      }),
    })
  }
}

function desktopShortcutDragEndPosition(event: DragEvent): DesktopIconPosition | undefined {
  const drag = desktopShortcutNativeDrag
  if (!drag || drag.outsideDesktop || drag.localDropHandled || event.dataTransfer?.dropEffect !== 'none') return undefined
  if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return undefined
  if (event.clientX === 0 && event.clientY === 0) return undefined
  const target = document.elementFromPoint(event.clientX, event.clientY)
  const desktop = desktopElement.value
  if (!target || !desktop?.contains(target)) return undefined
  if (target.closest('.desktop-window, .desktop-widget-slot, .desktop__widgets, .desktop__taskbar, .desktop-start-menu')) return undefined
  return desktopShortcutDropPosition(event)
}

function finishDesktopShortcutDrag(event: DragEvent): void {
  const drag = desktopShortcutNativeDrag
  const fallbackPosition = desktopShortcutDragEndPosition(event)
  if (fallbackPosition) void moveDesktopShortcutDrop(fallbackPosition)
  clearDesktopShortcutNativeDragPreview()
  desktopShortcutNativeDrag = undefined
  clearAutoGroupPreview()
  groupDropTarget.value = ''
  groupDropBefore.value = ''
  draggingIcons.value = new Set()
  nativeDragHiddenIcons.value = new Set()
  resetIconDragSurface()
  clearDesktopFileDrag()
  if (drag?.paths.length) void refreshDesktopFileMetadata(drag.paths)
}

function clearDesktopShortcutNativeDragPreview(): void {
  clearAutoGroupPreview()
  groupDropTarget.value = ''
  groupDropBefore.value = ''
  groupDropCell.value = undefined
  const drag = desktopShortcutNativeDrag
  if (!drag?.localPreviewActive) return
  drag.localPreviewActive = false
  dragPreviews.value = {}
  stopIconAutoScroll()
}

function updateDesktopShortcutNativeDragPreview(clientX: number, clientY: number): void {
  updateGroupDropTarget(clientX, clientY, desktopShortcutNativeDrag?.keys || [])
  const drag = desktopShortcutNativeDrag
  const element = iconsElement.value
  const anchorOrigin = drag?.origins[drag.anchorKey]
  if (!drag || !element || !anchorOrigin) return
  const rect = element.getBoundingClientRect()
  drag.lastX = clientX
  drag.lastY = clientY
  drag.localPreviewActive = true
  const desiredLeft = clientX - rect.left - drag.grabOffset.left
  const desiredTop = clientY - rect.top + element.scrollTop - drag.grabOffset.top
  dragPreviews.value = clampedIconDragPreviews(
    drag.origins,
    desiredLeft - anchorOrigin.left,
    desiredTop - anchorOrigin.top,
  )
  scheduleIconAutoScroll()
}

function desktopShortcutDropPosition(event: DragEvent): DesktopIconPosition | undefined {
  const drag = desktopShortcutNativeDrag
  if (!drag) return undefined
  const preview = dragPreviews.value[drag.anchorKey]
  if (preview) return desktopIconPixelsToPosition(preview, iconBounds.value)
  const element = iconsElement.value
  if (!element) return undefined
  const rect = element.getBoundingClientRect()
  return desktopIconPixelsToPosition({
    left: event.clientX - rect.left - drag.grabOffset.left,
    top: event.clientY - rect.top + element.scrollTop - drag.grabOffset.top,
  }, iconBounds.value)
}

async function moveDesktopShortcutDrop(
  destination: DesktopIconPosition,
): Promise<void> {
  const drag = desktopShortcutNativeDrag
  if (!drag || drag.localDropHandled) return
  drag.localDropHandled = true
  for (const key of drag.keys) suppressActivationAfterDrag.add(key)
  if (handleGroupDrop(drag.keys, drag.lastX, drag.lastY, destination)) {
    draggingIcons.value = new Set()
    nativeDragHiddenIcons.value = new Set()
    clearDesktopShortcutNativeDragPreview()
    return
  }
  const placements = drag.keys.length > 1
    ? moveDesktopGridItemGroup(
        renderedDesktopLayout.value.placements,
        allDesktopLayoutItems.value,
        drag.keys,
        drag.anchorKey,
        destination,
        iconBounds.value,
      )
    : dropDesktopGridItem(
        renderedDesktopLayout.value.placements,
        allDesktopLayoutItems.value,
        drag.anchorKey,
        destination,
        iconBounds.value,
      )
  const next = placementsToWorkspacePositions(placements)
  iconAnnouncement.value = drag.keys.length > 1
    ? i18n.t('desktop.iconsMoved', { count: drag.keys.length })
    : i18n.t('desktop.iconMoved', { name: iconLabel(drag.anchorKey) })
  draggingIcons.value = new Set()
  nativeDragHiddenIcons.value = new Set()
  clearDesktopShortcutNativeDragPreview()
  await persistPositions(next.positions, next.widgetPositions).catch(() => undefined)
}

interface IconDragState {
  key: string
  keys: string[]
  pointerId: number
  pointerType: string
  captureTarget?: HTMLElement
  pointerCaptured: boolean
  startX: number
  startY: number
  lastX: number
  lastY: number
  startScrollTop: number
  origins: Record<string, { left: number; top: number }>
  moved: boolean
}

let iconDrag: IconDragState | undefined
const copyDragKey = ref('')

function copyModifier(event: MouseEvent | PointerEvent | KeyboardEvent): boolean {
  return /Mac|iPhone|iPad/.test(navigator.platform) ? event.altKey : event.ctrlKey
}

function copyableShortcut(key: string): DesktopShortcut | undefined {
  const shortcut = shortcuts.value.find(item => `shortcut:${item.id}` === key)
  return shortcut && (shortcut.targetType === 'url' || isDesktopCommandShortcut(shortcut)) ? shortcut : undefined
}

async function copyShortcutAt(key: string, destination: { x: number; y: number }): Promise<void> {
  const shortcut = copyableShortcut(key)
  if (!shortcut) return
  let icon: File | undefined
  let created = false
  try {
    if (shortcut.iconURL) {
      const response = await fetch(shortcut.iconURL, { credentials: 'same-origin' })
      if (!response.ok) throw new ApiError(i18n.t('desktop.shortcutCopyIconReadError'), response.status, 'shortcut_icon_read_failed')
      const blob = await response.blob()
      icon = new globalThis.File([blob], 'icon', { type: blob.type })
    }
    const id = desktopIcons.generateShortcutID()
    const suffix = i18n.t('desktop.shortcutCopySuffix')
    const name = Array.from(shortcut.name).slice(0, 48 - Array.from(suffix).length).join('') + suffix
    await desktopIcons.mutate((draft) => {
      if (draft.shortcuts.length >= MAX_DESKTOP_SHORTCUTS) throw new DesktopShortcutLimitError(0, 1)
      const source = draft.shortcuts.find(item => item.id === shortcut.id)
      if (!source) throw new ApiError(i18n.t('desktop.shortcutCopyMissing'), 0, 'shortcut_missing')
      const position = freeDesktopIconPosition(renderedDesktopLayout.value.placements, allDesktopLayoutItems.value, destination, iconBounds.value)
      if (!position) throw new ApiError(i18n.t('desktop.shortcutCopyNoSpace'), 0, 'shortcut_no_space')
      draft.shortcuts.push({ ...source, id, name })
      draft.positions[`shortcut:${id}`] = position
    })
    created = true
    if (icon) {
      await api.desktop.uploadShortcutIcon(id, icon)
      await desktopIcons.load()
    }
    setIconSelection([`shortcut:${id}`])
    toast.success(i18n.t('desktop.shortcutCreated'), name)
  } catch (error) {
    if (created) {
      await desktopIcons.load().catch(() => undefined)
      toast.danger(i18n.t('desktop.shortcutCopyPartial'), workspaceErrorMessage(error))
    } else if (error instanceof DesktopShortcutLimitError) {
      toast.danger(i18n.t('desktop.shortcutLimitTitle'), i18n.t('desktop.shortcutLimitMessage', { available: 0, requested: 1 }))
    } else {
      toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
    }
  }
}
interface WidgetDragState {
  key: string
  pointerId: number
  pointerType: string
  captureTarget?: HTMLElement
  pointerCaptured: boolean
  startX: number
  startY: number
  lastX: number
  lastY: number
  startScrollTop: number
  origin: { left: number; top: number }
  moved: boolean
}

let widgetDrag: WidgetDragState | undefined
let iconAutoScrollFrame: number | undefined
const suppressActivationAfterDrag = new Set<string>()

function removeIconDragListeners(): void {
  window.removeEventListener('pointermove', onIconDragMove)
  window.removeEventListener('pointerup', onIconDragEnd)
  window.removeEventListener('pointercancel', onIconDragCancel)
  window.removeEventListener('blur', cancelIconDrag)
  window.removeEventListener('keydown', onIconDragModifier)
  window.removeEventListener('keyup', onIconDragModifier)
  iconsElement.value?.removeEventListener('scroll', onIconDragScroll)
}

function stopIconAutoScroll(): void {
  if (iconAutoScrollFrame === undefined) return
  window.cancelAnimationFrame(iconAutoScrollFrame)
  iconAutoScrollFrame = undefined
}

function clampedIconDragPreviews(
  originsByKey: Record<string, { left: number; top: number }>,
  requestedDeltaX: number,
  requestedDeltaY: number,
): Record<string, { left: number; top: number }> {
  const grid = desktopIconGrid(iconBounds.value)
  const origins = Object.values(originsByKey)
  const minimumLeft = Math.min(...origins.map((origin) => origin.left))
  const maximumLeft = Math.max(...origins.map((origin) => origin.left))
  const minimumTop = Math.min(...origins.map((origin) => origin.top))
  const maximumTop = Math.max(...origins.map((origin) => origin.top))
  const deltaX = Math.min(
    grid.maxLeft - maximumLeft,
    Math.max(-minimumLeft, requestedDeltaX),
  )
  const deltaY = Math.min(
    grid.maxRow * grid.stepY - maximumTop,
    Math.max(-minimumTop, requestedDeltaY),
  )
  return Object.fromEntries(
    Object.entries(originsByKey).map(([key, origin]) => [key, {
      left: origin.left + deltaX,
      top: origin.top + deltaY,
    }]),
  )
}

function updateIconDragPreview(drag: IconDragState): void {
  if (copyDragKey.value) {
    clearAutoGroupPreview()
    groupDropTarget.value = ''
    groupDropBefore.value = ''
  } else updateGroupDropTarget(drag.lastX, drag.lastY, drag.keys)
  const scrollDelta = (iconsElement.value?.scrollTop || 0) - drag.startScrollTop
  dragPreviews.value = clampedIconDragPreviews(
    drag.origins,
    drag.lastX - drag.startX,
    drag.lastY - drag.startY + scrollDelta,
  )
}

function iconAutoScrollVelocity(clientY: number): number {
  const element = iconsElement.value
  const rect = element?.getBoundingClientRect()
  if (!element || !rect || rect.height <= 0) return 0
  const edge = Math.min(56, Math.max(32, rect.height * 0.12))
  if (clientY < rect.top + edge) {
    return -Math.ceil(Math.min(1, (rect.top + edge - clientY) / edge) * 18)
  }
  if (clientY > rect.bottom - edge) {
    return Math.ceil(Math.min(1, (clientY - (rect.bottom - edge)) / edge) * 18)
  }
  return 0
}

function scheduleIconAutoScroll(): void {
  if (iconAutoScrollFrame !== undefined) return
  const pointerDrag = iconDrag?.moved ? iconDrag : undefined
  const nativeDrag = desktopShortcutNativeDrag?.localPreviewActive
    ? desktopShortcutNativeDrag
    : undefined
  const activeWidget = widgetDrag?.moved ? widgetDrag : undefined
  const clientY = pointerDrag?.lastY ?? nativeDrag?.lastY ?? activeWidget?.lastY
  if (clientY === undefined || !iconAutoScrollVelocity(clientY)) return
  iconAutoScrollFrame = window.requestAnimationFrame(() => {
    iconAutoScrollFrame = undefined
    const activePointer = iconDrag?.moved ? iconDrag : undefined
    const activeNative = desktopShortcutNativeDrag?.localPreviewActive
      ? desktopShortcutNativeDrag
      : undefined
    const activeWidget = widgetDrag?.moved ? widgetDrag : undefined
    const element = iconsElement.value
    const activeClientY = activePointer?.lastY ?? activeNative?.lastY ?? activeWidget?.lastY
    if (activeClientY === undefined || !element) return
    const velocity = iconAutoScrollVelocity(activeClientY)
    if (!velocity) return
    const before = element.scrollTop
    const currentMaxScroll = Math.max(0, element.scrollHeight - element.clientHeight)
    const expanded = velocity > 0
      && before >= currentMaxScroll - 1
      ? expandIconDragSurface()
      : false
    const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight)
    element.scrollTop = Math.max(
      0,
      Math.min(maxScroll, before + velocity),
    )
    const scrolled = element.scrollTop !== before
    if (scrolled) {
      if (activePointer) updateIconDragPreview(activePointer)
      else if (activeNative) updateDesktopShortcutNativeDragPreview(activeNative.lastX, activeNative.lastY)
      else if (activeWidget) updateWidgetDragPreview(activeWidget)
    }
    if (expanded || scrolled) scheduleIconAutoScroll()
  })
}

function onIconDragScroll(): void {
  const drag = iconDrag
  if (drag?.moved) updateIconDragPreview(drag)
}

function updateWidgetDragPreview(drag: WidgetDragState): void {
  const placement = renderedPlacementByKey.value.get(drag.key)
  if (!placement) return
  const rect = desktopGridPlacementRect(placement, iconBounds.value)
  const grid = renderedDesktopLayout.value.grid
  const scrollDelta = (iconsElement.value?.scrollTop || 0) - drag.startScrollTop
  const preview = {
    left: Math.min(
      Math.max(0, drag.origin.left + drag.lastX - drag.startX),
      Math.max(0, iconBounds.value.width - rect.width),
    ),
    top: Math.min(
      Math.max(0, drag.origin.top + drag.lastY - drag.startY + scrollDelta),
      Math.max(0, grid.maxRow * grid.stepY),
    ),
  }
  // Follow the pointer continuously; snapping/collision belongs only to pointerup.
  dragPreviews.value = { [drag.key]: preview }
}

function onWidgetDragScroll(): void {
  if (widgetDrag?.moved) updateWidgetDragPreview(widgetDrag)
}

function removeWidgetDragListeners(): void {
  window.removeEventListener('pointermove', onWidgetDragMove)
  window.removeEventListener('pointerup', onWidgetDragEnd)
  window.removeEventListener('pointercancel', onWidgetDragCancel)
  window.removeEventListener('blur', cancelWidgetDrag)
  iconsElement.value?.removeEventListener('scroll', onWidgetDragScroll)
}

function releaseWidgetDragPointer(drag: WidgetDragState): void {
  const target = drag.captureTarget
  if (!target || !drag.pointerCaptured) return
  target.removeEventListener('lostpointercapture', onWidgetDragLostPointerCapture)
  try {
    if (
      typeof target.releasePointerCapture === 'function'
      && (typeof target.hasPointerCapture !== 'function' || target.hasPointerCapture(drag.pointerId))
    ) target.releasePointerCapture(drag.pointerId)
  } catch {
    // Pointer capture may already have been released by the browser.
  }
  drag.pointerCaptured = false
}

function captureWidgetDragPointer(drag: WidgetDragState): void {
  const target = drag.captureTarget
  if (drag.pointerCaptured || !target || typeof target.setPointerCapture !== 'function') return
  target.addEventListener('lostpointercapture', onWidgetDragLostPointerCapture)
  try {
    target.setPointerCapture(drag.pointerId)
    drag.pointerCaptured = true
  } catch {
    target.removeEventListener('lostpointercapture', onWidgetDragLostPointerCapture)
  }
}

function beginWidgetDrag(event: PointerEvent, key: string): void {
  if (groupSaving.value) return
  if (
    (!widgetLayoutVisible.value && !key.startsWith('group:'))
    || compactIconLayout.value
    || event.button !== 0
    || event.isPrimary === false
    || widgetDrag
    || iconDrag
  ) return
  const placement = renderedPlacementByKey.value.get(key)
  if (!placement) return
  const target = event.target instanceof Element
    ? event.target.closest<HTMLElement>('.desktop-widget-slot, .desktop-group') || undefined
    : undefined
  const rect = desktopGridPlacementRect(placement, iconBounds.value)
  widgetDrag = {
    key,
    pointerId: event.pointerId,
    pointerType: event.pointerType || 'mouse',
    captureTarget: target,
    pointerCaptured: false,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    lastY: event.clientY,
    startScrollTop: iconsElement.value?.scrollTop || 0,
    origin: { left: rect.left, top: rect.top },
    moved: false,
  }
  event.preventDefault()
  window.addEventListener('pointermove', onWidgetDragMove, { passive: false })
  window.addEventListener('pointerup', onWidgetDragEnd)
  window.addEventListener('pointercancel', onWidgetDragCancel)
  window.addEventListener('blur', cancelWidgetDrag)
  iconsElement.value?.addEventListener('scroll', onWidgetDragScroll, { passive: true })
}

function onWidgetDragMove(event: PointerEvent): void {
  const drag = widgetDrag
  if (!drag || event.pointerId !== drag.pointerId) return
  drag.lastX = event.clientX
  drag.lastY = event.clientY
  const threshold = drag.pointerType === 'mouse' ? 6 : 12
  if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < threshold) return
  if (!drag.moved) {
    captureWidgetDragPointer(drag)
    drag.moved = true
    draggingWidgets.value = new Set([drag.key])
    closeContextMenu(false)
    document.body.classList.add('desktop-widget-dragging')
  }
  event.preventDefault()
  updateWidgetDragPreview(drag)
  scheduleIconAutoScroll()
}

function finishWidgetDrag(): WidgetDragState | undefined {
  const drag = widgetDrag
  widgetDrag = undefined
  stopIconAutoScroll()
  removeWidgetDragListeners()
  if (drag) releaseWidgetDragPointer(drag)
  document.body.classList.remove('desktop-widget-dragging')
  draggingWidgets.value = new Set()
  return drag
}

function onWidgetDragEnd(event: PointerEvent): void {
  const drag = widgetDrag
  if (!drag || event.pointerId !== drag.pointerId) return
  const preview = dragPreviews.value[drag.key]
  finishWidgetDrag()
  dragPreviews.value = {}
  if (!drag.moved || !preview) return
  const placements = dropDesktopGridItem(
    renderedDesktopLayout.value.placements,
    allDesktopLayoutItems.value,
    drag.key,
    desktopIconPixelsToPosition(preview, iconBounds.value),
    iconBounds.value,
  )
  const next = placementsToWorkspacePositions(placements)
  iconAnnouncement.value = `${drag.key} moved`
  void persistPositions(next.positions, next.widgetPositions).catch(() => undefined)
}

function cancelWidgetDrag(): void {
  finishWidgetDrag()
  dragPreviews.value = {}
}

function onWidgetDragCancel(event: PointerEvent): void {
  if (widgetDrag && event.pointerId === widgetDrag.pointerId) cancelWidgetDrag()
}

function onWidgetDragLostPointerCapture(event: PointerEvent): void {
  if (widgetDrag && event.pointerId === widgetDrag.pointerId) cancelWidgetDrag()
}

function nudgeWidget(key: string, direction: 'left' | 'right' | 'up' | 'down'): void {
  if (compactIconLayout.value || !renderedPlacementByKey.value.has(key)) return
  const placements = moveDesktopGridItemByKeyboard(
    renderedDesktopLayout.value.placements,
    allDesktopLayoutItems.value,
    key,
    direction,
    iconBounds.value,
  )
  const next = placementsToWorkspacePositions(placements)
  iconAnnouncement.value = `${key} moved`
  void persistPositions(next.positions, next.widgetPositions).catch(() => undefined)
}

function releaseIconDragPointer(drag: IconDragState): void {
  const target = drag.captureTarget
  if (!target || !drag.pointerCaptured) return
  target.removeEventListener('lostpointercapture', onIconDragLostPointerCapture)
  try {
    if (
      typeof target.releasePointerCapture === 'function'
      && (typeof target.hasPointerCapture !== 'function' || target.hasPointerCapture(drag.pointerId))
    ) {
      target.releasePointerCapture(drag.pointerId)
    }
  } catch {
    // Pointer capture may already have been released by the browser.
  }
  drag.pointerCaptured = false
}

function captureIconDragPointer(drag: IconDragState): void {
  const target = drag.captureTarget
  if (drag.pointerCaptured || !target || typeof target.setPointerCapture !== 'function') return
  target.addEventListener('lostpointercapture', onIconDragLostPointerCapture)
  try {
    target.setPointerCapture(drag.pointerId)
    drag.pointerCaptured = true
  } catch {
    target.removeEventListener('lostpointercapture', onIconDragLostPointerCapture)
    // Window listeners keep dragging functional when capture is unavailable.
  }
}

function beginIconDrag(event: PointerEvent, key: string): void {
  if (groupSaving.value) return
  if (event.button === 0 && event.isPrimary !== false) suppressActivationAfterDrag.delete(key)
  if (compactIconLayout.value || event.button !== 0 || event.isPrimary === false || iconDrag) return
  const pointerType = event.pointerType || 'mouse'
  if (
    pointerType === 'mouse'
    && shortcutEntries.value.some((entry) => entry.key === key && isTransferableDesktopShortcut(entry))
  ) return
  const position = renderedPositionByKey.value.get(key)
  if (!position) return
  const keys = selectedIcons.value.has(key) && selectedIcons.value.size > 1
    ? [...selectedIcons.value].filter((selectedKey) => renderedPositionByKey.value.has(selectedKey))
    : [key]
  const origins = Object.fromEntries(keys.map((selectedKey) => [
    selectedKey,
    desktopIconPositionToPixels(renderedPositionByKey.value.get(selectedKey)!, iconBounds.value),
  ]))
  iconDrag = {
    key,
    keys,
    pointerId: event.pointerId,
    pointerType,
    captureTarget: event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined,
    pointerCaptured: false,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    lastY: event.clientY,
    startScrollTop: iconsElement.value?.scrollTop || 0,
    origins,
    moved: false,
  }
  window.addEventListener('pointermove', onIconDragMove, { passive: false })
  window.addEventListener('pointerup', onIconDragEnd)
  window.addEventListener('pointercancel', onIconDragCancel)
  window.addEventListener('blur', cancelIconDrag)
  window.addEventListener('keydown', onIconDragModifier)
  window.addEventListener('keyup', onIconDragModifier)
  iconsElement.value?.addEventListener('scroll', onIconDragScroll, { passive: true })
}

function onIconDragModifier(event: KeyboardEvent | PointerEvent): void {
  const drag = iconDrag
  if (!drag) return
  copyDragKey.value = drag.moved && drag.pointerType === 'mouse' && drag.keys.length === 1 && copyableShortcut(drag.key) && copyModifier(event) ? drag.key : ''
  if (drag.moved && event instanceof KeyboardEvent) updateIconDragPreview(drag)
}

function onIconDragMove(event: PointerEvent): void {
  const drag = iconDrag
  if (!drag || event.pointerId !== drag.pointerId) return
  const deltaX = event.clientX - drag.startX
  const deltaY = event.clientY - drag.startY
  drag.lastX = event.clientX
  drag.lastY = event.clientY
  const threshold = drag.pointerType === 'mouse' ? 6 : 12
  if (!drag.moved && Math.hypot(deltaX, deltaY) < threshold) return
  if (!drag.moved) {
    captureIconDragPointer(drag)
    drag.moved = true
    resetIconDragSurface()
    draggingIcons.value = new Set(drag.keys)
    if (!selectedIcons.value.has(drag.key)) setIconSelection([drag.key])
    closeContextMenu(false)
    document.body.classList.add('desktop-icon-dragging')
  }
  onIconDragModifier(event)
  event.preventDefault()
  updateIconDragPreview(drag)
  scheduleIconAutoScroll()
}

function finishIconDrag(): IconDragState | undefined {
  const drag = iconDrag
  iconDrag = undefined
  stopIconAutoScroll()
  removeIconDragListeners()
  if (drag) releaseIconDragPointer(drag)
  document.body.classList.remove('desktop-icon-dragging')
  draggingIcons.value = new Set()
  copyDragKey.value = ''
  resetIconDragSurface()
  return drag
}

function onIconDragEnd(event: PointerEvent): void {
  const drag = iconDrag
  if (!drag || event.pointerId !== drag.pointerId) return
  const previews = dragPreviews.value
  finishIconDrag()
  dragPreviews.value = {}
  const anchorPreview = previews[drag.key]
  if (!drag.moved || !anchorPreview) return
  for (const key of drag.keys) suppressActivationAfterDrag.add(key)
  const destination = desktopIconPixelsToPosition(anchorPreview, iconBounds.value)
  if (drag.pointerType === 'mouse' && drag.keys.length === 1 && copyableShortcut(drag.key) && copyModifier(event)) {
    clearAutoGroupPreview()
    groupDropTarget.value = ''
    groupDropBefore.value = ''
    void copyShortcutAt(drag.key, destination)
    return
  }
  if (handleGroupDrop(drag.keys, event.clientX, event.clientY, destination)) return
  const placements = drag.keys.length > 1
    ? moveDesktopGridItemGroup(
        renderedDesktopLayout.value.placements,
        allDesktopLayoutItems.value,
        drag.keys,
        drag.key,
        destination,
        iconBounds.value,
      )
    : dropDesktopGridItem(
        renderedDesktopLayout.value.placements,
        allDesktopLayoutItems.value,
        drag.key,
        destination,
        iconBounds.value,
      )
  const next = placementsToWorkspacePositions(placements)
  iconAnnouncement.value = drag.keys.length > 1
    ? i18n.t('desktop.iconsMoved', { count: drag.keys.length })
    : i18n.t('desktop.iconMoved', { name: iconLabel(drag.key) })
  void persistPositions(next.positions, next.widgetPositions).catch(() => undefined)
}

function cancelIconDrag(): void {
  clearAutoGroupPreview()
  groupDropTarget.value = ''
  groupDropBefore.value = ''
  const drag = finishIconDrag()
  dragPreviews.value = {}
  if (drag?.moved) for (const key of drag.keys) suppressActivationAfterDrag.add(key)
}

function onIconDragCancel(event: PointerEvent): void {
  if (iconDrag && event.pointerId === iconDrag.pointerId) cancelIconDrag()
}

function onIconDragLostPointerCapture(event: PointerEvent): void {
  if (iconDrag && event.pointerId === iconDrag.pointerId) cancelIconDrag()
}

function suppressDraggedActivation(event: Event, key: string): void {
  if (!suppressActivationAfterDrag.has(key)) return
  event.preventDefault()
  event.stopImmediatePropagation()
}

function clearDraggedActivationSuppression(key: string): void {
  suppressActivationAfterDrag.delete(key)
}

function iconLabel(key: string): string {
  if (key.startsWith('nav:')) {
    const app = desktopApps.find((candidate) => `nav:${candidate.path}` === key)
    return app ? i18n.t(app.labelKey) : key
  }
  return [...visibleDynamicEntries.value, ...shortcutEntries.value]
    .find((entry) => entry.key === key)?.name || key
}

function nudgeIcon(key: string, deltaX: number, deltaY: number): void {
  if (compactIconLayout.value) return
  const groupId = groupMembership.value.get(key)
  const group = localGroups.value.find(item => item.id === groupId)
  if (group) {
    const index = desktopGroupSlots(group)[key]!
    const next = Math.max(0, Math.min(MAX_GROUP_CELLS - 1, index + (deltaX || deltaY * group.columns)))
    void commitGroups(placeGroupMembers(localGroups.value, [key], groupId, next))
    return
  }
  if (!renderedPositionByKey.value.has(key)) {
    const message = i18n.t('desktop.iconLayoutLimitMessage', { count: MAX_DESKTOP_ICON_POSITIONS })
    iconAnnouncement.value = message
    toast.danger(i18n.t('desktop.iconLayoutLimitTitle'), message)
    return
  }
  const direction = deltaX < 0 ? 'left' : deltaX > 0 ? 'right' : deltaY < 0 ? 'up' : 'down'
  const movingKeys = selectedIcons.value.has(key) && selectedIcons.value.size > 1
    ? [...selectedIcons.value].filter((selectedKey) => renderedPositionByKey.value.has(selectedKey))
    : [key]
  const current = renderedPositionByKey.value.get(key)!
  const destination = desktopIconPositionForGridSlot((() => {
    const slot = desktopIconGridSlotForPosition(current, iconBounds.value)
    if (direction === 'left') slot.column -= 1
    else if (direction === 'right') slot.column += 1
    else if (direction === 'up') slot.row -= 1
    else slot.row += 1
    return slot
  })(), iconBounds.value)
  const placements = movingKeys.length > 1
    ? moveDesktopGridItemGroup(
        renderedDesktopLayout.value.placements,
        allDesktopLayoutItems.value,
        movingKeys,
        key,
        destination,
        iconBounds.value,
      )
    : moveDesktopGridItemByKeyboard(
        renderedDesktopLayout.value.placements,
        allDesktopLayoutItems.value,
        key,
        direction,
        iconBounds.value,
      )
  setIconSelection(movingKeys)
  iconAnnouncement.value = movingKeys.length > 1
    ? i18n.t('desktop.iconsMoved', { count: movingKeys.length })
    : i18n.t('desktop.iconMoved', { name: iconLabel(key) })
  const next = placementsToWorkspacePositions(placements)
  void persistPositions(next.positions, next.widgetPositions).catch(() => undefined)
}

async function autoArrangeIcons(): Promise<void> {
  if (compactIconLayout.value) return
  closeContextMenu()
  const arranged = deriveDesktopGridLayout(
    allDesktopLayoutItems.value,
    Object.entries(localWidgetPositions.value).map(([key, position]) => ({ key, position })),
    iconBounds.value,
    false,
  )
  if (arranged.overflowKeys.length) {
    const message = i18n.t('desktop.iconLayoutLimitMessage', { count: MAX_DESKTOP_ICON_POSITIONS })
    iconAnnouncement.value = message
    toast.danger(i18n.t('desktop.iconLayoutLimitTitle'), message)
    return
  }
  try {
    const next = placementsToWorkspacePositions(arranged.placements)
    await persistPositions(next.positions, next.widgetPositions)
    iconAnnouncement.value = i18n.t('desktop.iconsArranged')
    toast.success(i18n.t('desktop.iconsArranged'))
  } catch {
    // persistPositions already surfaced a specific failure.
  }
}

interface DesktopSelectionFrame {
  pointerId: number
  captureTarget?: HTMLElement
  pointerCaptured: boolean
  startX: number
  startY: number
  currentX: number
  currentY: number
  moved: boolean
  additive: boolean
  previousSelection: Set<string>
}

const selectionBox = ref<{ left: number; top: number; width: number; height: number }>()
let selectionFrame: DesktopSelectionFrame | undefined

function removeSelectionFrameListeners(): void {
  window.removeEventListener('pointermove', onSelectionFrameMove)
  window.removeEventListener('pointerup', onSelectionFrameEnd)
  window.removeEventListener('pointercancel', onSelectionFrameCancel)
  window.removeEventListener('blur', cancelSelectionFrame)
}

function releaseSelectionFramePointer(frame: DesktopSelectionFrame): void {
  const target = frame.captureTarget
  if (!target || !frame.pointerCaptured) return
  target.removeEventListener('lostpointercapture', onSelectionFrameLostPointerCapture)
  try {
    if (
      typeof target.releasePointerCapture === 'function'
      && (typeof target.hasPointerCapture !== 'function' || target.hasPointerCapture(frame.pointerId))
    ) {
      target.releasePointerCapture(frame.pointerId)
    }
  } catch {
    // Pointer capture may already have been released by the browser.
  }
  frame.pointerCaptured = false
}

function captureSelectionFramePointer(frame: DesktopSelectionFrame): void {
  const target = frame.captureTarget
  if (frame.pointerCaptured || !target || typeof target.setPointerCapture !== 'function') return
  target.addEventListener('lostpointercapture', onSelectionFrameLostPointerCapture)
  try {
    target.setPointerCapture(frame.pointerId)
    frame.pointerCaptured = true
  } catch {
    target.removeEventListener('lostpointercapture', onSelectionFrameLostPointerCapture)
  }
}

function updateSelectionFromFrame(frame: DesktopSelectionFrame): void {
  const left = Math.min(frame.startX, frame.currentX)
  const top = Math.min(frame.startY, frame.currentY)
  const right = Math.max(frame.startX, frame.currentX)
  const bottom = Math.max(frame.startY, frame.currentY)
  selectionBox.value = { left, top, width: right - left, height: bottom - top }
  const next = frame.additive ? new Set(frame.previousSelection) : new Set<string>()
  for (const slot of iconsElement.value?.querySelectorAll<HTMLElement>('[data-icon-key]') || []) {
    if (slot.dataset.iconKey && groupCollapsed(slot.dataset.iconKey)) continue
    const rect = slot.getBoundingClientRect()
    if (rect.right <= left || rect.left >= right || rect.bottom <= top || rect.top >= bottom) continue
    const key = slot.dataset.iconKey
    if (key) next.add(key)
  }
  setIconSelection(next)
}

function finishSelectionFrame(cancelled: boolean): DesktopSelectionFrame | undefined {
  const frame = selectionFrame
  selectionFrame = undefined
  removeSelectionFrameListeners()
  if (frame) releaseSelectionFramePointer(frame)
  document.body.classList.remove('desktop-selection-active')
  selectionBox.value = undefined
  if (cancelled && frame) setIconSelection(frame.previousSelection)
  return frame
}

function onSelectionFrameMove(event: PointerEvent): void {
  const frame = selectionFrame
  if (!frame || event.pointerId !== frame.pointerId) return
  frame.currentX = event.clientX
  frame.currentY = event.clientY
  if (!frame.moved && Math.hypot(event.clientX - frame.startX, event.clientY - frame.startY) < 4) return
  if (!frame.moved) {
    frame.moved = true
    captureSelectionFramePointer(frame)
    document.body.classList.add('desktop-selection-active')
  }
  event.preventDefault()
  updateSelectionFromFrame(frame)
}

function onSelectionFrameEnd(event: PointerEvent): void {
  const frame = selectionFrame
  if (!frame || event.pointerId !== frame.pointerId) return
  finishSelectionFrame(false)
  if (frame.moved) {
    iconAnnouncement.value = i18n.t('desktop.selectedCount', { count: selectedIconCount.value })
  }
}

function cancelSelectionFrame(): void {
  finishSelectionFrame(true)
}

function onSelectionFrameCancel(event: PointerEvent): void {
  if (selectionFrame && event.pointerId === selectionFrame.pointerId) cancelSelectionFrame()
}

function onSelectionFrameLostPointerCapture(event: PointerEvent): void {
  if (selectionFrame && event.pointerId === selectionFrame.pointerId) cancelSelectionFrame()
}

function onGlobalPointerDown(event: PointerEvent): void {
  if (startMenuOpen.value) {
    const target = event.target instanceof Node ? event.target : undefined
    const menu = desktopElement.value?.querySelector('#desktop-start-menu')
    if (!target || (!menu?.contains(target) && !startButtonElement.value?.contains(target))) closeStartMenu(false)
  }
  if (desktopLongPress && event.pointerId !== desktopLongPress.pointerId) cancelDesktopLongPress()
  if (iconDrag && event.pointerId !== iconDrag.pointerId) cancelIconDrag()
  if (selectionFrame && event.pointerId !== selectionFrame.pointerId) cancelSelectionFrame()
  if (!contextMenu.value.open) return
  // A right-button press may be followed by one or more contextmenu events
  // while the button is held. Keep the existing menu mounted and let the
  // contextmenu handler reposition it, instead of starting close/open
  // transitions in the same pointer cycle.
  if (event.button === 2) return
  const target = event.target
  if (target instanceof Node && contextMenuElement.value?.contains(target)) return
  if (target instanceof Node && newItemFlyoutElement.value?.contains(target)) return
  closeContextMenu(false)
}

let desktopWindowSnapshot: number[] = []

function toggleDesktopWindows(): boolean {
  const available = desktop.windows.value.filter((item) =>
    !(item.pinned && canPinToDesktop.value) && desktopElement.value?.querySelector(`#desktop-window-${item.id}:not(.desktop-window--closing)`))
  const visible = available.filter((item) => !item.minimized).sort((a, b) => a.z - b.z)
  if (!visible.length && desktopWindowSnapshot.length) {
    // Restore bottom to top; closed windows stay closed and windows minimized
    // before showing the desktop are never part of this snapshot.
    for (const id of desktopWindowSnapshot) {
      if (available.some((item) => item.id === id)) desktop.restoreWindow(id)
    }
    desktopWindowSnapshot = []
    void nextTick(() => {
      desktopElement.value?.querySelector<HTMLElement>(`#desktop-window-${desktop.focusedId.value}`)?.focus({ preventScroll: true })
    })
    return true
  }
  // Opening/restoring a window manually starts a new show-desktop cycle.
  desktopWindowSnapshot = visible.map((item) => item.id)
  if (!desktopWindowSnapshot.length) return false
  for (const id of desktopWindowSnapshot) desktop.minimizeWindow(id)
  desktopElement.value?.focus({ preventScroll: true })
  return true
}

function onGlobalKeyDown(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
    if (event.defaultPrevented || event.isComposing || document.body.classList.contains('has-modal')) return
    if (!startMenuOpen.value && keepsNativeShortcut(event.target)) return
    event.preventDefault()
    toggleStartMenu()
    return
  }
  const showDesktop = event.key.toLowerCase() === 'd'
  if (event.key === 'Tab' || showDesktop) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey
      || contextMenu.value.open || document.body.classList.contains('has-modal')) return
    const target = event.target
    // Only the desktop/window shell owns this shortcut. Every descendant keeps
    // native keyboard input, including forms, editors, terminals and widgets.
    if (!(target instanceof HTMLElement) || target !== document.activeElement
      || !(target === desktopElement.value || target === document.body
        || (target.matches('.desktop-window') && desktopElement.value?.contains(target)))) return
    if (showDesktop) {
      if (!event.repeat && !event.shiftKey && toggleDesktopWindows()) event.preventDefault()
      return
    }
    // Store order is stable; z-order changes on each activation and would make
    // three or more windows alternate between only the last two.
    const windows = desktop.windows.value.filter((item) =>
      desktopElement.value?.querySelector(`#desktop-window-${item.id}:not(.desktop-window--closing)`))
    if (!windows.length || (windows.length === 1 && !windows[0]!.minimized)) return
    const current = windows.findIndex((item) => item.id === desktop.focusedId.value)
    const index = current < 0 ? (event.shiftKey ? windows.length - 1 : 0)
      : (current + (event.shiftKey ? -1 : 1) + windows.length) % windows.length
    const next = windows[index]!
    event.preventDefault()
    if (next.minimized) desktop.restoreWindow(next.id)
    else desktop.focusWindow(next.id)
    // Restored windows must lose inert before they can receive keyboard focus.
    void nextTick(() => {
      if (desktop.focusedId.value !== next.id || next.minimized) return
      if (next.pinned && canPinToDesktop.value) {
        revealPinnedWindow(next.id, true)
        return
      }
      desktopElement.value?.querySelector<HTMLElement>(`#desktop-window-${next.id}`)?.focus({ preventScroll: true })
    })
    return
  }
  const target = event.target
  const editing = target instanceof HTMLElement
    && (target.matches('input, textarea, select') || target.isContentEditable)
  const desktopFocused = target instanceof Node && Boolean(desktopElement.value?.contains(target))
  if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'a' && desktopFocused && !editing) {
    event.preventDefault()
    setIconSelection(allIconKeys.value.filter(key => !groupCollapsed(key)))
    iconAnnouncement.value = i18n.t('desktop.selectedCount', { count: selectedIconCount.value })
    return
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && desktopFocused && !editing && selectedIconCount.value) {
    event.preventDefault()
    requestBatchRemoveSelected()
    return
  }
  if (event.key !== 'Escape') return
  if (startMenuOpen.value) {
    // A handled Escape (for example one that closed the menu's language list) keeps the menu open.
    if (!event.defaultPrevented) closeStartMenu()
    return
  }
  cancelDesktopLongPress()
  if (selectionFrame) cancelSelectionFrame()
  else if (iconDrag) cancelIconDrag()
  else if (widgetDrag) cancelWidgetDrag()
  else if (contextMenu.value.open) closeContextMenu()
  else if (openFolderId.value) closePagerFolder()
  else clearIconSelection()
}

async function openNewItemMenu(event: Event, options: { hover?: boolean; keyboard?: boolean } = {}): Promise<void> {
  const flyout = desktopNewItemUsesFlyout()
  if (options.hover && !flyout) return
  newItemFlyoutMode.value = flyout
  newItemMenuOpen.value = options.hover || options.keyboard ? true : !newItemMenuOpen.value
  if (!flyout || !newItemMenuOpen.value) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  newItemFlyoutStyle.value = { left: `${rect.right + 4}px`, top: `${rect.top - 6}px` }
  await nextTick()
  const flyoutElement = newItemFlyoutElement.value
  if (!flyoutElement) return
  const width = flyoutElement.offsetWidth
  const height = flyoutElement.offsetHeight
  const left = rect.right + 4 + width + 10 > window.innerWidth ? Math.max(10, rect.left - width - 4) : rect.right + 4
  const top = Math.max(10, Math.min(rect.top - 6, window.innerHeight - height - 10))
  newItemFlyoutStyle.value = { left: `${left}px`, top: `${top}px` }
  if (options.keyboard) focusFirstContextMenuItem(flyoutElement, 'keyboard')
}

function onContextMenuPointerOver(event: PointerEvent): void {
  if (!newItemMenuOpen.value || !newItemFlyoutMode.value) return
  const item = (event.target as HTMLElement | null)?.closest('[role="menuitem"]')
  if (item && item.getAttribute('data-context-action') !== 'new-item') newItemMenuOpen.value = false
}

function onNewItemFlyoutKeyDown(event: KeyboardEvent): void {
  const flyout = newItemFlyoutElement.value
  if (!flyout) return
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    newItemMenuOpen.value = false
    contextMenuElement.value?.querySelector<HTMLElement>('[data-context-action="new-item"]')?.focus()
    return
  }
  showContextMenuKeyboardFocus(flyout)
  moveContextMenuFocus(flyout, event)
}

function onContextMenuKeyDown(event: KeyboardEvent): void {
  const menu = contextMenuElement.value
  if (!menu) return
  if (event.key === 'ArrowRight' && (event.target as HTMLElement | null)?.dataset?.contextAction === 'new-item') {
    event.preventDefault()
    void openNewItemMenu({ currentTarget: event.target } as unknown as Event, { keyboard: true })
    return
  }
  showContextMenuKeyboardFocus(menu)
  moveContextMenuFocus(menu, event)
}

// Blank desktop space needs its own gesture: iOS does not always emit contextmenu.
let desktopLongPress: { pointerId: number; x: number; y: number; timer?: number; opened: boolean } | undefined
let desktopTouchClickUntil = 0

function cancelDesktopLongPress(): void {
  if (desktopLongPress?.timer !== undefined) window.clearTimeout(desktopLongPress.timer)
  desktopLongPress = undefined
  window.removeEventListener('pointermove', onDesktopLongPressMove)
  window.removeEventListener('pointerup', onDesktopLongPressEnd)
  window.removeEventListener('pointercancel', onDesktopLongPressEnd)
  window.removeEventListener('blur', cancelDesktopLongPress)
}

function openDesktopLongPressMenu(): void {
  const press = desktopLongPress
  if (!press || press.opened) return
  if (press.timer !== undefined) window.clearTimeout(press.timer)
  press.timer = undefined
  press.opened = true
  desktopTouchClickUntil = Date.now() + 800
  void showContextMenu(new MouseEvent('contextmenu', { clientX: press.x, clientY: press.y, button: 2 }))
}

function onDesktopLongPressMove(event: PointerEvent): void {
  const press = desktopLongPress
  if (press && event.pointerId === press.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) {
    cancelDesktopLongPress()
  }
}

function onDesktopLongPressEnd(event: PointerEvent): void {
  if (!desktopLongPress || event.pointerId !== desktopLongPress.pointerId) return
  if (desktopLongPress.opened) desktopTouchClickUntil = Date.now() + 800
  cancelDesktopLongPress()
}

function onDesktopPointerDownCapture(): void {
  // A fresh press is intentional; only consume the click synthesized after a hold.
  desktopTouchClickUntil = 0
}

function onDesktopClickCapture(event: MouseEvent): void {
  if (Date.now() >= desktopTouchClickUntil || event.detail === 0) return
  event.preventDefault()
  event.stopPropagation()
}

function onDesktopPointerDown(event: PointerEvent): void {
  const target = event.target instanceof Element ? event.target : undefined
  if (target?.closest('.desktop-window, .desktop-widget-slot, .desktop-group, .desktop-folder, .desktop__widgets, .desktop__taskbar, .desktop-start-menu, .desktop__icon, .desktop__selection-actions, .desktop__context-menu, input, textarea, select, button, a, [contenteditable="true"]')) return
  const currentTarget = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined
  currentTarget?.focus({ preventScroll: true })
  if ((event.pointerType === 'touch' || event.pointerType === 'pen') && event.button === 0 && event.isPrimary !== false) {
    cancelDesktopLongPress()
    desktopLongPress = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, opened: false }
    desktopLongPress.timer = window.setTimeout(openDesktopLongPressMenu, 520)
    window.addEventListener('pointermove', onDesktopLongPressMove, { passive: true })
    window.addEventListener('pointerup', onDesktopLongPressEnd, { passive: true })
    window.addEventListener('pointercancel', onDesktopLongPressEnd, { passive: true })
    window.addEventListener('blur', cancelDesktopLongPress)
    return
  }
  if (
    compactIconLayout.value
    || (event.button !== undefined && event.button !== 0)
    || event.isPrimary === false
    || (event.pointerType && event.pointerType !== 'mouse')
    || selectionFrame
  ) return
  const previousSelection = new Set(selectedIcons.value)
  const additive = event.ctrlKey || event.metaKey || event.shiftKey
  if (!additive) clearIconSelection()
  if (contextMenu.value.open) closeContextMenu(false)
  selectionFrame = {
    pointerId: event.pointerId,
    captureTarget: currentTarget,
    pointerCaptured: false,
    startX: event.clientX,
    startY: event.clientY,
    currentX: event.clientX,
    currentY: event.clientY,
    moved: false,
    additive,
    previousSelection,
  }
  window.addEventListener('pointermove', onSelectionFrameMove, { passive: false })
  window.addEventListener('pointerup', onSelectionFrameEnd)
  window.addEventListener('pointercancel', onSelectionFrameCancel)
  window.addEventListener('blur', cancelSelectionFrame)
}

function desktopFileDropAllowed(event: DragEvent): boolean {
  if (!hasDesktopFileDrag(event) && !hasCrossPanelFileDrag(event) && !hasExternalFileDrop(event)) return false
  const target = event.target as HTMLElement | null
  return !target?.closest('.desktop-window, .desktop-widget-slot, .desktop__widgets, .desktop__taskbar, .desktop-start-menu')
}

function isRemoteFileManagerDrag(event: DragEvent, protectedData = false): boolean {
  if (!hasDesktopFileDrag(event)) return false
  const origin = protectedData ? peekDesktopFileDragOrigin(event) : desktopFileDragOrigin(event)
  if (origin !== 'file-manager') return false
  const sourceNodeId = protectedData
    ? peekDesktopFileDragSourceNodeId(event)
    : desktopFileDragSourceNodeId(event)
  return Boolean(sourceNodeId && sourceNodeId !== localClusterNodeId.value)
}

function onDesktopFileDragOver(event: DragEvent): void {
  if (!desktopFileDropAllowed(event)) {
    fileDropActive.value = false
    clearDesktopShortcutNativeDragPreview()
    return
  }
  event.preventDefault()
  const internal = hasDesktopFileDrag(event)
  const remoteFileManager = isRemoteFileManagerDrag(event, true)
  const localShortcutMove = internal
    && !remoteFileManager
    && desktopShortcutNativeDrag
    && peekDesktopFileDragOrigin(event) === 'desktop-shortcut'
  if (localShortcutMove) {
    desktopShortcutNativeDrag!.outsideDesktop = false
    nativeDragHiddenIcons.value = new Set()
    fileDropActive.value = false
    updateDesktopShortcutNativeDragPreview(event.clientX, event.clientY)
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    return
  }
  const crossPanel = remoteFileManager || (!internal && hasCrossPanelFileDrag(event))
  const external = !internal && !crossPanel && hasExternalFileDrop(event)
  if ((external || crossPanel) && desktopTransfer.value && ['preparing', 'uploading'].includes(desktopTransfer.value.phase)) {
    fileDropActive.value = false
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'
    return
  }
  fileDropMode.value = external ? 'upload' : crossPanel ? 'panel-copy' : 'shortcut'
  if (event.dataTransfer) event.dataTransfer.dropEffect = external || crossPanel ? 'copy' : 'link'
  fileDropActive.value = true
}

function onDesktopFileDragLeave(event: DragEvent): void {
  const related = event.relatedTarget as Node | null
  if (!related || !(event.currentTarget as HTMLElement).contains(related)) {
    if (desktopShortcutNativeDrag) {
      desktopShortcutNativeDrag.outsideDesktop = true
      nativeDragHiddenIcons.value = new Set(desktopShortcutNativeDrag.keys)
    }
    fileDropActive.value = false
    clearDesktopShortcutNativeDragPreview()
  }
}

function desktopPositionAt(clientX: number, clientY: number): DesktopIconPosition | undefined {
  const element = iconsElement.value
  if (!element) return undefined
  const rect = element.getBoundingClientRect()
  return desktopIconPixelsToPosition({
    left: clientX - rect.left,
    top: clientY - rect.top + element.scrollTop,
  }, iconBounds.value)
}

function desktopDropPosition(event: DragEvent): DesktopIconPosition | undefined {
  return desktopPositionAt(event.clientX, event.clientY)
}

async function addDesktopFileEntries(
  sourceEntries: Parameters<typeof addFileEntriesToDesktop>[0],
  destination?: DesktopIconPosition,
): Promise<Awaited<ReturnType<typeof addFileEntriesToDesktop>>> {
  return addFileEntriesToDesktop(sourceEntries, (draft, added) => {
    if (!added.length || (!destination && compactIconLayout.value)) return
    const addedKeys = added.map((shortcut) => `shortcut:${shortcut.id}`)
    const layout = deriveDesktopGridLayout(
      [
        ...allDesktopLayoutItems.value,
        ...addedKeys.map((key) => ({ key, append: !destination })),
      ],
      [
        ...Object.entries(draft.positions).map(([key, position]) => ({ key, position })),
        ...Object.entries(draft.widgetPositions).map(([key, position]) => ({ key, position })),
      ],
      iconBounds.value,
      false,
    )
    const placeableKeys = addedKeys.filter((key) => layout.placements.some((placement) => placement.key === key))
    if (!placeableKeys.length) return
    const placeableKeySet = new Set(placeableKeys)
    if (!destination) {
      for (const { key, position } of layout.placements) {
        if (placeableKeySet.has(key)) draft.positions[key] = position
      }
      return
    }
    const initial = new Map(layout.placements.map((placement) => [placement.key, placement.position]))
    const start = desktopIconGridSlotForPosition(destination, iconBounds.value)
    let placements = layout.placements
    placeableKeys.forEach((key, index) => {
      const slot = {
        column: start.column,
        row: start.row + index,
      }
      placements = dropDesktopGridItem(
        placements,
        [
          ...allDesktopLayoutItems.value,
          ...addedKeys.map((addedKey) => ({ key: addedKey })),
        ],
        key,
        desktopIconPositionForGridSlot(slot, iconBounds.value),
        iconBounds.value,
      )
    })
    for (const placement of placements) {
      const previous = initial.get(placement.key)
      if (placeableKeySet.has(placement.key) || !previous || previous.x !== placement.position.x || previous.y !== placement.position.y) {
        if (desktopWidgetKeys.has(placement.key)) draft.widgetPositions[placement.key] = placement.position
        else draft.positions[placement.key] = placement.position
      }
    }
  })
}

function showDropPulse(event: DragEvent): void {
  if (dropPulseTimer !== undefined) window.clearTimeout(dropPulseTimer)
  dropPulse.value = { id: Date.now(), left: event.clientX, top: event.clientY }
  dropPulseTimer = window.setTimeout(() => {
    dropPulse.value = undefined
    dropPulseTimer = undefined
  }, motionDuration(720))
}

function scheduleDesktopTransferClear(delay = 5200): void {
  if (desktopTransferClearTimer !== undefined) window.clearTimeout(desktopTransferClearTimer)
  desktopTransferClearTimer = window.setTimeout(() => {
    desktopTransfer.value = undefined
    desktopTransferClearTimer = undefined
  }, delay)
}

function cancelDesktopTransfer(): void {
  desktopTransferController?.abort()
}

function dismissDesktopTransfer(): void {
  if (desktopTransfer.value && ['preparing', 'uploading'].includes(desktopTransfer.value.phase)) return
  desktopTransfer.value = undefined
  if (desktopTransferClearTimer !== undefined) {
    window.clearTimeout(desktopTransferClearTimer)
    desktopTransferClearTimer = undefined
  }
}

function openUploadLocationDialog(): void {
  if (desktopTransferActive.value) return
  uploadLocationDraft.value = desktopUploadDirectory.value
  uploadLocationError.value = ''
  uploadLocationOpen.value = true
}

function closeUploadLocationDialog(): void {
  if (uploadLocationSaving.value) return
  uploadLocationOpen.value = false
  uploadLocationError.value = ''
}

async function saveUploadLocation(): Promise<void> {
  const path = normalizedHostDirectory(uploadLocationDraft.value)
  if (!path) {
    uploadLocationError.value = i18n.t('desktop.transferLocationInvalid')
    return
  }
  uploadLocationSaving.value = true
  uploadLocationError.value = ''
  try {
    if (path !== DESKTOP_UPLOAD_DIRECTORY) {
      const target = await localFileEntry(path)
      if (target.kind !== 'directory') {
        uploadLocationError.value = i18n.t('desktop.transferLocationNotDirectory')
        return
      }
    }
    desktopUploadDirectory.value = path
    try {
      window.localStorage.setItem(DESKTOP_UPLOAD_LOCATION_KEY, path)
    } catch {
      // The selected location still applies to this session when storage is unavailable.
    }
    uploadLocationOpen.value = false
    toast.success(i18n.t('desktop.transferLocationSaved'), path)
  } catch (error) {
    uploadLocationError.value = error instanceof Error ? error.message : i18n.t('desktop.transferLocationUnavailable')
  } finally {
    uploadLocationSaving.value = false
  }
}

function openDesktopTransferDirectory(): void {
  const app = findDesktopApp('/files')
  if (!app) return
  const route = `/files?${new URLSearchParams({ path: desktopUploadDirectory.value }).toString()}`
  const existing = openWindows.value.find(
    (windowState) => fileWindowDirectory(windowState.path) === desktopUploadDirectory.value,
  )
  if (existing) {
    desktop.restoreWindow(existing.id)
    return
  }
  const windowId = desktop.openWindow(route, app.labelKey, true)
  if (windowId === 0) {
    toast.show(i18n.t('desktop.windowLimitTitle'), { message: i18n.t('desktop.windowLimitMessage') })
  }
}

function externalDropErrorMessage(error: DesktopExternalDropError): string {
  switch (error.code) {
    case 'too_many': return i18n.t('desktop.externalDropErrorTooMany')
    case 'too_large': return i18n.t('desktop.externalDropErrorTooLarge')
    case 'too_deep': return i18n.t('desktop.externalDropErrorTooDeep')
    case 'invalid': return i18n.t('desktop.externalDropErrorInvalid')
    default: return i18n.t('desktop.externalDropErrorUnsupported')
  }
}

async function addInternalFileDrop(event: DragEvent, destination: DesktopIconPosition): Promise<void> {
  const sourceEntries = desktopFileDragEntries(event)
  clearDesktopFileDrag()
  if (!sourceEntries.length) return
  try {
    const result = await addDesktopFileEntries(sourceEntries, destination)
    if (result.added.length) {
      toast.success(
        result.added.length === 1 ? i18n.t('desktop.fileShortcutAdded') : i18n.t('desktop.fileShortcutsAdded', { count: result.added.length }),
        result.added.length === 1 ? result.added[0]!.name : i18n.t('desktop.fileShortcutsDropHint'),
      )
    } else if (result.duplicates.length) {
      toast.show(i18n.t('desktop.fileShortcutDuplicate'), { message: result.duplicates[0]!.name })
    }
  } catch (error) {
    if (error instanceof DesktopShortcutLimitError) {
      toast.danger(i18n.t('desktop.shortcutLimitTitle'), i18n.t('desktop.shortcutLimitMessage', {
        available: error.available,
        requested: error.requested,
      }))
    } else {
      toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
    }
  }
}

async function addExternalFileDrop(event: DragEvent, destination: DesktopIconPosition): Promise<void> {
  const dataTransfer = event.dataTransfer
  if (!dataTransfer) return
  await addExternalFiles((signal) => collectExternalDrop(dataTransfer, signal), destination, event)
}

function onDesktopPaste(event: ClipboardEvent): void {
  if (event.defaultPrevented || document.body.classList.contains('has-modal') || keepsNativeClipboard(event.target)) return
  const target = event.target instanceof Element ? event.target : undefined
  if (target?.closest('.desktop-window, .desktop-widget-slot, .desktop__taskbar, .desktop-start-menu, .desktop__context-menu')) return
  const files = clipboardFiles(event)
  if (!files.length) return
  event.preventDefault()
  event.stopPropagation()
  void addExternalFiles(async () => collectExternalFiles(files))
}

async function addExternalFiles(
  collect: (signal: AbortSignal) => Promise<ReturnType<typeof collectExternalFiles>>,
  destination?: DesktopIconPosition,
  dropEvent?: DragEvent,
): Promise<void> {
  if (desktopTransfer.value && ['preparing', 'uploading'].includes(desktopTransfer.value.phase)) {
    toast.show(i18n.t('desktop.transferBusyTitle'), { message: i18n.t('desktop.transferBusyMessage') })
    return
  }
  if (desktopTransferClearTimer !== undefined) window.clearTimeout(desktopTransferClearTimer)
  const controller = new AbortController()
  desktopTransferController = controller
  const batch = new FileConflictBatch('上传到桌面', '本机', controller.signal)
  desktopTransfer.value = {
    phase: 'preparing', roots: 0, failed: 0, detail: '', currentName: '',
    completedFiles: 0, totalFiles: 0, loadedBytes: 0, totalBytes: 0,
  }
  if (dropEvent) showDropPulse(dropEvent)
  try {
    const manifest = await collect(controller.signal)
    controller.signal.throwIfAborted()
    desktopTransfer.value = {
      phase: 'uploading', roots: manifest.roots.length, failed: 0, detail: '',
      currentName: manifest.roots[0]?.name || '', completedFiles: 0,
      totalFiles: manifest.files.length, loadedBytes: 0, totalBytes: manifest.totalBytes,
    }
    const result = await uploadExternalDrop(manifest, localDesktopFileAPI(), controller.signal, (progress) => {
      if (desktopTransferController !== controller || controller.signal.aborted) return
      desktopTransfer.value = {
        ...progress,
        phase: 'uploading', roots: manifest.roots.length, failed: 0, detail: '',
      }
    }, desktopUploadDirectory.value, undefined, batch)
    if (controller.signal.aborted) return
    let addedCount = 0
    let shortcutDetail = ''
    let shortcutSaveFailed = false
    try {
      const shortcutResult = await addDesktopFileEntries(result.entries, destination)
      addedCount = shortcutResult.added.length
      if (shortcutResult.duplicates.length) shortcutDetail = i18n.t('desktop.fileShortcutDuplicate')
    } catch (error) {
      shortcutSaveFailed = true
      shortcutDetail = error instanceof DesktopShortcutLimitError
        ? i18n.t('desktop.transferShortcutLimit')
        : workspaceErrorMessage(error)
    }
    const shortcutFailed = shortcutSaveFailed && addedCount < result.entries.length
    const phase = result.cancelled ? 'cancelled' : result.failed.length || shortcutFailed || result.skipped?.length ? 'partial' : 'complete'
    desktopTransfer.value = {
      phase,
      roots: manifest.roots.length,
      failed: result.failed.length + (shortcutFailed ? result.entries.length - addedCount : 0),
      detail: result.skipped?.length ? `${result.skipped.length} 项跳过；${result.failed.length} 项失败。` : shortcutDetail || (result.failed[0]?.detail ?? ''),
      currentName: result.entries.at(-1)?.name || manifest.roots.at(-1)?.name || '',
      completedFiles: result.completedFiles ?? desktopTransfer.value?.completedFiles ?? 0,
      totalFiles: manifest.files.length,
      loadedBytes: result.loadedBytes ?? desktopTransfer.value?.loadedBytes ?? 0,
      totalBytes: manifest.totalBytes,
    }
    if (phase === 'complete') {
      toast.success(i18n.t('desktop.transferCompleteTitle'), i18n.t('desktop.transferCompleteMessage', {
        count: addedCount,
      }))
      scheduleDesktopTransferClear()
    } else {
      if (!result.failed.length && !shortcutFailed) toast.show(`${result.skipped?.length || 0} 项跳过`)
      else toast.danger(i18n.t('desktop.transferPartialTitle'), shortcutDetail || result.failed[0]?.detail || '')
    }
  } catch (error) {
    if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      desktopTransfer.value = {
        ...(desktopTransfer.value || {
          roots: 0, failed: 0, detail: '', currentName: '', completedFiles: 0,
          totalFiles: 0, loadedBytes: 0, totalBytes: 0,
        }),
        phase: 'cancelled', detail: i18n.t('desktop.transferCancelledMessage'),
      }
      scheduleDesktopTransferClear(2600)
      return
    }
    const detail = error instanceof DesktopExternalDropError
      ? externalDropErrorMessage(error)
      : error instanceof Error
        ? error.message
        : i18n.t('desktop.transferFailedMessage')
    desktopTransfer.value = {
      ...(desktopTransfer.value || {
        roots: 0, failed: 1, currentName: '', completedFiles: 0,
        totalFiles: 0, loadedBytes: 0, totalBytes: 0,
      }),
      phase: 'error', failed: Math.max(1, desktopTransfer.value?.failed || 0), detail,
    }
    toast.danger(i18n.t('desktop.transferFailedTitle'), detail)
  } finally {
    batch.close()
    if (desktopTransferController === controller) desktopTransferController = undefined
  }
}

async function addCrossPanelFileDrop(event: DragEvent, destination: DesktopIconPosition): Promise<void> {
  const payload = crossPanelFileDragEntries(event)
  if (!payload) {
    toast.danger(i18n.t('desktop.transferFailedTitle'), i18n.t('desktop.panelCopyInvalid'))
    return
  }
  if (payload.sourceNodeId === localClusterNodeId.value) {
    toast.show(i18n.t('desktop.panelCopySameNode'))
    return
  }
  if (desktopTransferActive.value) {
    toast.show(i18n.t('desktop.transferBusyTitle'), { message: i18n.t('desktop.transferBusyMessage') })
    return
  }
  if (desktopTransferClearTimer !== undefined) window.clearTimeout(desktopTransferClearTimer)
  const controller = new AbortController()
  desktopTransferController = controller
  const total = payload.entries.length
  desktopTransfer.value = {
    phase: 'preparing', operation: 'panel-copy', roots: total, failed: 0, detail: i18n.t('desktop.panelCopyConnecting'),
    currentName: payload.entries[0]?.name || '', completedFiles: 0, totalFiles: total, loadedBytes: 0, totalBytes: 0,
  }
  showDropPulse(event)
  try {
    const result = await transferCrossPanelFileBatch(
      payload,
      desktopUploadDirectory.value,
      localPanelTransfer,
      ({ source, event: progress, completed }) => {
        if (desktopTransferController !== controller || controller.signal.aborted) return
        const loadedBytes = progress.loadedBytes || 0
        const totalBytes = progress.totalBytes || 0
        desktopTransfer.value = {
          phase: progress.state === 'connecting' ? 'preparing' : 'uploading', operation: 'panel-copy',
          roots: total, failed: 0,
          detail: progress.state === 'committing'
            ? i18n.t('desktop.panelCopyCommitting')
            : progress.state === 'connecting'
              ? i18n.t('desktop.panelCopyConnecting')
              : i18n.t('desktop.panelCopyTransferring'),
          currentName: source.name, completedFiles: completed, totalFiles: total, loadedBytes, totalBytes,
        }
      }, controller.signal)
    const copiedEntries = result.succeeded.map(({ entry }) => entry)
    let shortcutCount = 0
    let shortcutDetail = ''
    if (copiedEntries.length) {
      try {
        const shortcuts = await addDesktopFileEntries(copiedEntries, destination)
        shortcutCount = shortcuts.added.length + shortcuts.duplicates.length
        if (shortcuts.duplicates.length) shortcutDetail = i18n.t('desktop.fileShortcutDuplicate')
      } catch (error) {
        shortcutDetail = error instanceof DesktopShortcutLimitError
          ? i18n.t('desktop.transferShortcutLimit')
          : workspaceErrorMessage(error)
      }
    }
    const shortcutFailures = Math.max(0, copiedEntries.length - shortcutCount)
    const failures = result.failed.length + shortcutFailures
    const attempted = result.succeeded.length + result.failed.length
    const failureDetail = result.failed[0]?.detail || shortcutDetail
    const phase: DesktopTransferPhase = result.cancelled
      ? copiedEntries.length ? 'partial' : 'cancelled'
      : copiedEntries.length === 0 ? result.skipped?.length ? 'partial' : 'error'
        : failures > 0 || result.skipped?.length ? 'partial' : 'complete'
    const detail = result.cancelled
      ? i18n.t('desktop.panelCopyCancelledPartial', { count: copiedEntries.length })
      : failures > 0
        ? `${i18n.t('desktop.panelCopyBatchPartial', { success: shortcutCount, failed: failures })}${failureDetail ? ` ${failureDetail}` : ''}`
        : total > 1
          ? i18n.t('desktop.panelCopyBatchCompleteMessage', { count: total })
          : shortcutDetail
    desktopTransfer.value = {
      phase, operation: 'panel-copy', roots: total, failed: failures, detail,
      currentName: copiedEntries.at(-1)?.name || payload.entries[Math.min(attempted, total - 1)]?.name || '',
      completedFiles: attempted, totalFiles: total, loadedBytes: 0, totalBytes: 0,
    }
    if (result.cancelled) {
      toast.show(i18n.t('desktop.transferCancelledTitle'), { message: detail })
      scheduleDesktopTransferClear(2600)
    } else if (phase === 'complete') {
      toast.success(
        i18n.t('desktop.panelCopyCompleteTitle'),
        total === 1
          ? i18n.t('desktop.panelCopyCompleteMessage', { name: copiedEntries[0]!.name })
          : i18n.t('desktop.panelCopyBatchCompleteMessage', { count: total }),
      )
      scheduleDesktopTransferClear()
    } else {
      toast.danger(
        phase === 'error' ? i18n.t('desktop.transferFailedTitle') : i18n.t('desktop.transferPartialTitle'),
        detail || result.failed[0]?.detail || i18n.t('desktop.transferFailedMessage'),
      )
    }
  } catch (error) {
    if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      desktopTransfer.value = {
        ...(desktopTransfer.value || {
          roots: total, failed: 0, detail: '', currentName: payload.entries[0]?.name || '',
          completedFiles: 0, totalFiles: total, loadedBytes: 0, totalBytes: 0,
        }),
        phase: 'cancelled', detail: i18n.t('desktop.transferCancelledMessage'),
      }
      scheduleDesktopTransferClear(2600)
      return
    }
    const detail = error instanceof Error ? error.message : i18n.t('desktop.transferFailedMessage')
    desktopTransfer.value = {
      ...(desktopTransfer.value || {
        roots: total, failed: 1, currentName: payload.entries[0]?.name || '',
        completedFiles: 0, totalFiles: total, loadedBytes: 0, totalBytes: 0,
      }),
      phase: 'error', failed: 1, detail,
    }
    toast.danger(i18n.t('desktop.transferFailedTitle'), detail)
  } finally {
    if (desktopTransferController === controller) desktopTransferController = undefined
  }
}

async function onDesktopFileDrop(event: DragEvent): Promise<void> {
  if (!desktopFileDropAllowed(event)) return
  event.preventDefault()
  fileDropActive.value = false
  const localShortcutMove = Boolean(
    desktopShortcutNativeDrag
    && hasDesktopFileDrag(event)
    && desktopFileDragOrigin(event) === 'desktop-shortcut',
  )
  const destination = localShortcutMove
    ? desktopShortcutDropPosition(event)
    : desktopDropPosition(event)
  if (!destination) return
  if (localShortcutMove) await moveDesktopShortcutDrop(destination)
  else if (isRemoteFileManagerDrag(event)) await addCrossPanelFileDrop(event, destination)
  else if (hasDesktopFileDrag(event)) await addInternalFileDrop(event, destination)
  else if (hasCrossPanelFileDrag(event)) await addCrossPanelFileDrop(event, destination)
  else if (hasExternalFileDrop(event)) await addExternalFileDrop(event, destination)
}

function onContextMenuAction(
  action: 'refresh' | 'theme' | 'classic' | 'about' | 'processes' | 'add-shortcut'
    | 'manage-icons' | 'wallpaper' | 'fullscreen' | 'scene-camera',
): void {
  closeContextMenu()
  switch (action) {
    case 'scene-camera':
      scenePackLayer.value?.nextCamera()
      break
    case 'refresh':
      void refreshDesktop()
      break
    case 'theme':
      themeTogglePendingAfterContextMenu = true
      break
    case 'wallpaper':
      wallpaperDialogOpen.value = true
      break
    case 'fullscreen':
      void toggleDocumentFullscreen()
      break
    case 'classic':
      void enterClassicSafely()
      break
    case 'about':
      toast.success(i18n.t('desktop.aboutTitle'), i18n.t('desktop.aboutMessage'))
      break
    case 'add-shortcut':
      openShortcutDialog()
      break
    case 'manage-icons':
      iconManagerOpen.value = true
      break
    case 'processes': {
      const windowId = desktop.openWindow('/processes', 'route.processes', false)
      if (windowId === 0) {
        toast.show(i18n.t('desktop.windowLimitTitle'), {
          message: i18n.t('desktop.windowLimitMessage'),
        })
      }
      break
    }
  }
}

function openNewItemDialog(id: DesktopNewItemID): void {
  const origin = menuOrigin
  closeContextMenu()
  newItem.value = {
    type: desktopNewItemType(id),
    name: i18n.t(NEW_ITEM_LABELS[id].fallback as Parameters<typeof i18n.t>[0]),
    origin,
  }
}

function closeNewItemDialog(): void {
  if (newItemBusy.value) return
  newItem.value = undefined
}

async function createNewItem(): Promise<void> {
  const pending = newItem.value
  if (!pending || newItemBusy.value) return
  const name = desktopNewItemName(pending.type, pending.name)
  if (!name) {
    toast.danger(i18n.t('desktop.newItemInvalid'), '')
    return
  }
  newItemBusy.value = true
  const batch = new FileConflictBatch('新建', '本机')
  try {
    const result = await uploadExternalDrop(
      desktopNewItemManifest(pending.type, name),
      localDesktopFileAPI(),
      batch.signal,
      () => {},
      desktopUploadDirectory.value,
      undefined, batch,
    )
    if (result.cancelled || result.skipped?.length) { toast.show(i18n.t('files.conflict.skip')); newItem.value = undefined; return }
    if (result.failed.length) throw new Error(result.failed[0]!.detail)
    const destination = desktopPositionAt(pending.origin.x, pending.origin.y) ?? { x: 0, y: 0 }
    const created = await addDesktopFileEntries(result.entries, destination)
    newItem.value = undefined
    if (created.added[0]) setIconSelection([`shortcut:${created.added[0].id}`])
    toast.success(i18n.t('desktop.newItemCreated'), result.entries[0]?.name ?? name)
  } catch (error) {
    if (error instanceof DesktopShortcutLimitError) {
      toast.danger(i18n.t('desktop.shortcutLimitTitle'), i18n.t('desktop.shortcutLimitMessage', {
        available: error.available,
        requested: error.requested,
      }))
    } else {
      toast.danger(
        i18n.t('desktop.workspaceSaveErrorTitle'),
        error instanceof Error ? error.message : workspaceErrorMessage(error),
      )
    }
  } finally {
    batch.close()
    newItemBusy.value = false
  }
}

function onContextMenuAfterLeave(): void {
  if (!themeTogglePendingAfterContextMenu) return
  themeTogglePendingAfterContextMenu = false
  toggleDesktopTheme()
}

function toggleDesktopTheme(): void {
  theme.setTheme(theme.resolved.value === 'dark' ? 'light' : 'dark')
}

// Start menu ----------------------------------------------------------------
// The K button opens a search-first launcher over the same entry sources as the
// desktop, including apps and sites hidden from it, plus existing desktop commands.

type StartMenuAction = 'wallpaper' | 'manage-icons' | 'add-shortcut' | 'theme' | 'fullscreen'
  | 'refresh' | 'update' | 'classic' | 'sign-out'

const START_MENU_ENTRY_ORDER: Record<DesktopEntry['kind'], number> = { app: 0, site: 1, shortcut: 2 }
const session = useSession()
const startMenuOpen = ref(false)
const startButtonElement = ref<HTMLButtonElement>()
const startMenuShortcut = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl+K'
let startMenuThemePending = false

const startMenuUserName = computed(() =>
  session.state.user?.displayName || session.state.user?.username || i18n.t('common.admin'))
const startMenuEntriesState = computed<'loading' | 'ready' | 'unavailable'>(() =>
  entries.value ? 'ready' : entriesLoading.value ? 'loading' : 'unavailable')
const startMenuEntries = computed(() => [...(entries.value?.visible || []), ...shortcutEntries.value]
  .sort((left, right) => START_MENU_ENTRY_ORDER[left.kind] - START_MENU_ENTRY_ORDER[right.kind]
    || left.name.localeCompare(right.name, i18n.locale.value)))

function startMenuEntryDetail(entry: DesktopEntry): string {
  if (entry.kind === 'app') return i18n.t('desktop.detailApp')
  if (entry.kind === 'site') return i18n.t('desktop.detailSite')
  if (entry.launch === 'file') return i18n.t('desktop.detailFileShortcut')
  if (entry.launch === 'directory') return i18n.t('desktop.detailDirectoryShortcut')
  return i18n.t('desktop.detailShortcut')
}

const startMenuActions = computed<DesktopStartMenuItem[]>(() => {
  const dark = theme.resolved.value === 'dark'
  const fullscreen = documentFullscreen.active.value
  const version = props.agent?.version
  const actions: Array<{ id: StartMenuAction; label: string; icon: Component; keywords: string[]; detail?: string }> = [
    { id: 'wallpaper', label: i18n.t('desktop.changeWallpaper'), icon: ImageIcon, keywords: ['wallpaper', 'background', 'appearance'] },
    ...(workspace.value.available ? [
      { id: 'manage-icons' as const, label: i18n.t('desktop.iconManagerTitle'), icon: MonitorCog, keywords: ['icons', 'widgets', 'layout'] },
      { id: 'add-shortcut' as const, label: i18n.t('desktop.shortcutAdd'), icon: Plus, keywords: ['shortcut', 'link', 'url'] },
    ] : []),
    { id: 'theme', label: dark ? i18n.t('desktop.menuLight') : i18n.t('desktop.menuDark'), icon: dark ? Sun : Moon, keywords: ['theme', 'dark', 'light'] },
    {
      id: 'fullscreen',
      label: fullscreen ? i18n.t('desktop.exitFullscreen') : i18n.t('desktop.enterFullscreen'),
      icon: fullscreen ? Minimize2 : Maximize2,
      keywords: ['fullscreen'],
    },
    { id: 'refresh', label: i18n.t('desktop.menuRefresh'), icon: RefreshCw, keywords: ['refresh', 'reload'] },
    {
      id: 'update',
      label: i18n.t('desktop.startMenuUpdate'),
      icon: CircleArrowUp,
      keywords: ['update', 'upgrade', 'version'],
      detail: props.kpanelUpdateAvailable
        ? i18n.t('nav.updateAvailable')
        : version ? i18n.t('desktop.startMenuCurrentVersion', { version }) : undefined,
    },
    { id: 'classic', label: i18n.t('desktop.switchClassic'), icon: ArrowLeft, keywords: ['classic'] },
    { id: 'sign-out', label: i18n.t('nav.signOut'), icon: LogOut, keywords: ['logout', 'sign out'] },
  ]
  return actions.map(({ id, ...action }) => ({ key: `action:${id}`, section: 'actions', ...action }))
})

const startMenuItems = computed<DesktopStartMenuItem[]>(() => [
  ...desktopApps.map((app) => ({
    hidden: removableDesktopAppKeys.has(`nav:${app.path}`) && hiddenEntryKeys.value.has(`nav:${app.path}`),
    key: `nav:${app.path}`,
    section: 'system' as const,
    label: i18n.t(app.labelKey),
    keywords: [app.path.slice(1)],
    iconURL: appIconURL(app),
    icon: app.icon,
    gradient: gradientFor(app.path),
  })),
  ...startMenuEntries.value.map((entry) => ({
    key: entry.key,
    section: 'entries' as const,
    label: entry.name,
    detail: startMenuEntryDetail(entry),
    keywords: [entry.url, entry.path, entry.description, entry.site?.primaryDomain, entry.kind === 'app' ? entry.id : undefined]
      .filter((value): value is string => Boolean(value)),
    iconURL: entry.iconURL,
    icon: entry.icon,
    gradient: entryFallbackBackground(entry) ?? entryGradient(entry),
    hidden: hiddenEntryKeys.value.has(entry.key),
  })),
  ...startMenuActions.value,
])

function openStartMenu(): void {
  if (contextMenu.value.open) closeContextMenu(false)
  startMenuOpen.value = true
}

function closeStartMenu(restoreFocus = true): void {
  if (!startMenuOpen.value) return
  startMenuOpen.value = false
  if (restoreFocus) void nextTick(() => startButtonElement.value?.focus({ preventScroll: true }))
}

function toggleStartMenu(): void {
  if (startMenuOpen.value) closeStartMenu()
  else openStartMenu()
}

function onStartMenuSelect(item: DesktopStartMenuItem): void {
  closeStartMenu(false)
  if (item.section === 'system') {
    openApp(item.key.slice('nav:'.length))
    return
  }
  if (item.section === 'entries') {
    const entry = startMenuEntries.value.find((candidate) => candidate.key === item.key)
    if (entry) openEntry(entry)
    return
  }
  const action = item.key.slice('action:'.length) as StartMenuAction
  if (action === 'theme') startMenuThemePending = true
  else if (action === 'update') openKPanelUpdate()
  else if (action === 'sign-out') void signOutFromDesktop()
  else onContextMenuAction(action)
}

function onStartMenuAfterLeave(): void {
  // Like the context menu, switch themes only after the menu has faded out.
  if (!startMenuThemePending) return
  startMenuThemePending = false
  toggleDesktopTheme()
}

async function signOutFromDesktop(): Promise<void> {
  closeStartMenu(false)
  if (props.signingOut) return
  if (await desktopCloseGuardCoordinator.checkAll()) emit('sign-out')
}

/** Text fields, terminals and editors keep Ctrl/Command+K for themselves. */
function keepsNativeShortcut(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || Boolean(target.closest(
    'input, textarea, select, [contenteditable="true"], [role="combobox"], .xterm, .cm-editor, .monaco-editor',
  ))
}

function waitForWallpaperSwitchDelay(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, DESKTOP_WALLPAPER_SWITCH_DELAY)
  })
}

async function selectDesktopWallpaper(wallpaperID: DesktopWallpaperID, source?: ScenePack | CustomWallpaper): Promise<void> {
  wallpaperDialogOpen.value = false
  await nextTick()
  await waitForWallpaperSwitchDelay()
  wallpaperChoice.select(wallpaperID, source)
}

async function onScenePackFailed(): Promise<void> {
  scenePackCameras.value = []
  // Only a pack that is really gone resets the choice; a transient failure keeps its poster.
  const id = activeScenePack.value
  const revision = scenePackRevision.value
  if (!id) return
  try {
    const { packs } = await api.desktop.scenePacks()
    if (activeScenePack.value !== id || scenePackRevision.value !== revision) return
    if (!packs.some((pack) => pack.id === id && pack.installed)) wallpaperChoice.resetToClassic()
  } catch {
    // Keep the saved choice when the pack list cannot be checked.
  }
}

// A different wallpaper (chosen here, in Settings or by removing its pack) drops the old cameras.
watch([desktopWallpaperID, scenePackRevision], () => {
  scenePackCameras.value = []
})

// Keep the root flag appearance-init.js set at boot in step with the chosen wallpaper, so every
// wallpaper surface (boot layer, loading placeholder, desktop) agrees on the dim scene poster.
function syncLiveSceneFlag(live: boolean): void {
  if (live) document.documentElement.dataset.desktopWallpaperScene = 'live'
  else delete document.documentElement.dataset.desktopWallpaperScene
}
watch(liveScenePack, syncLiveSceneFlag, { immediate: true })

function onNavMenuOpen(): void {
  const path = menuNavPath.value
  closeContextMenu()
  if (path) openNavIcon(path)
}

function openBrowserSettings(): void {
  closeContextMenu()
  const path = `/browser?settings=1&request=${crypto.randomUUID()}`
  const existing = openWindows.value.find(window => desktopRoutePath(window.path) === '/browser')
  if (existing) { desktop.updateWindowRoute(existing.id, path, 'route.browser'); desktop.restoreWindow(existing.id); return }
  const id = desktop.openWindow(path, 'route.browser', false, true)
  if (!id) toast.show(i18n.t('desktop.windowLimitTitle'), { message: i18n.t('desktop.windowLimitMessage') })
}

async function toggleDocumentFullscreen(): Promise<void> {
  if (await documentFullscreen.toggle()) return
  toast.show(i18n.t('desktop.fullscreenUnavailableTitle'), {
    message: i18n.t('desktop.fullscreenUnavailableMessage'),
  })
}

async function enterClassicSafely(): Promise<void> {
  if (await desktopCloseGuardCoordinator.checkAll()) desktop.enterClassic()
}

function onEntryMenuOpen(): void {
  const entry = menuEntry.value
  closeContextMenu()
  if (entry) openEntry(entry)
}

function onEntryMenuOpenContainingDirectory(): void {
  const entry = menuEntry.value
  closeContextMenu()
  if (entry?.kind === 'shortcut' && entry.launch === 'file') {
    openFileShortcutDirectory(entry)
  }
}

function onEntryMenuExecute(): void {
  const entry = menuExecutableFile.value
  if (!entry || executionTarget.value) return
  executionTarget.value = { ...entry }
  executionOpener = contextMenuOpener
  closeContextMenu(false)
}

function closeFileExecution(): void {
  executionTarget.value = undefined
  const opener = executionOpener
  executionOpener = undefined
  if (opener?.isConnected) void nextTick(() => opener.focus({ preventScroll: true }))
}

async function onFileMenuDownload(): Promise<void> {
  const entries = [...menuDownloadEntries.value]
  closeContextMenu()
  if (!entries.length) return
  try {
    await downloadFileEntries(entries, 'KPanel Desktop', null)
  } catch (error) {
    toast.danger(
      i18n.t('desktop.fileDownloadErrorTitle'),
      error instanceof Error ? error.message : i18n.t('desktop.fileDownloadErrorMessage'),
    )
  }
}

function onEntryMenuDetails(): void {
  const entry = menuEntry.value
  closeContextMenu()
  if (!entry) return
  if (entry.kind === 'app') {
    openAppMarketEntry(entry)
    return
  }
  detailEntry.value = entry
}

function onDetailEntryOpen(): void {
  const entry = detailEntry.value
  detailEntry.value = undefined
  if (entry) openEntry(entry)
}

function onEntryMenuRename(): void {
  const entry = menuEntry.value
  closeContextMenu()
  if (entry?.kind !== 'site') return
  siteError.value = ''
  renameEntry.value = entry
}

function closeRename(): void {
  if (siteSaving.value) return
  renameEntry.value = undefined
  siteError.value = ''
}

async function saveSite(draft: DesktopShortcutDraft, icon: File | undefined, removeIcon: boolean): Promise<void> {
  const entry = renameEntry.value
  const requestedName = draft.name.trim()
  const defaultName = entry ? defaultSiteName(entry) : ''
  const name = requestedName === defaultName ? defaultName : requestedName.slice(0, MAX_SITE_NAME_LENGTH)
  if (entry?.kind !== 'site' || !name || siteSaving.value) return
  siteSaving.value = true
  siteError.value = ''
  let nameSaved = false
  try {
    await desktopIcons.mutate((workspaceDraft) => {
      if (requestedName === defaultName) delete workspaceDraft.labels[entry.key]
      else workspaceDraft.labels[entry.key] = name
    })
    nameSaved = true
    window.localStorage.removeItem(SITE_RENAMES_KEY)
    if (icon) await api.desktop.uploadSiteIcon(entry.id, icon)
    else if (removeIcon) await api.desktop.removeSiteIcon(entry.id)
    if (icon || removeIcon) await desktopIcons.load()
    entries.value = applySiteNames(entries.value)
    renameEntry.value = undefined
    toast.success(i18n.t('desktop.siteUpdated'), name)
  } catch (error) {
    siteError.value = (nameSaved ? i18n.t('desktop.sitePartialSave') + ' ' : '') + workspaceErrorMessage(error)
  } finally {
    siteSaving.value = false
  }
}

function removeEntryMessage(entry: DesktopEntry): string {
  if (entry.key.startsWith('nav:')) return i18n.t('desktop.removeNavFromDesktopMessage')
  return i18n.t(entry.kind === 'app' ? 'desktop.removeAppFromDesktopMessage' : 'desktop.removeSiteFromDesktopMessage')
}

function requestRemoveNavApp(): void {
  const app = desktopApps.find((candidate) => removableDesktopAppKeys.has(`nav:${candidate.path}`) && candidate.path === menuNavPath.value)
  closeContextMenu()
  if (app) removingEntry.value = removableNavEntry(app)
}

function requestRemoveEntry(): void {
  const entry = menuEntry.value
  closeContextMenu()
  if (entry?.kind === 'app' || entry?.kind === 'site') removingEntry.value = entry
}

async function confirmRemoveEntry(): Promise<void> {
  const entry = removingEntry.value
  if (!entry || (entry.kind !== 'app' && entry.kind !== 'site')) return
  try {
    await desktopIcons.mutate((draft) => {
      if (!draft.hiddenEntryKeys.includes(entry.key)) draft.hiddenEntryKeys.push(entry.key)
    })
    clearIconSelection()
    removingEntry.value = undefined
    toast.success(i18n.t('desktop.removedFromDesktopTitle'), entry.name)
  } catch (error) {
    toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
  }
}

function requestBatchRemoveSelected(keys: readonly string[] = [...selectedIcons.value]): void {
  const selected = new Set(keys)
  const removable = [...visibleRemovableNavEntries.value, ...visibleDynamicEntries.value, ...shortcutEntries.value]
    .filter((entry) => selected.has(entry.key))
  closeContextMenu()
  if (removable.length) {
    batchRemovingEntries.value = removable
    return
  }
  iconAnnouncement.value = i18n.t('desktop.fixedEntriesCannotRemove')
  toast.show(i18n.t('desktop.fixedEntriesCannotRemove'))
}

async function confirmBatchRemoveSelected(): Promise<void> {
  const targets = batchRemovingEntries.value
  if (!targets.length) return
  const hiddenKeys = new Set(
    targets
      .filter((entry) => entry.kind === 'app' || entry.kind === 'site')
      .map((entry) => entry.key),
  )
  const shortcutIDs = new Set(
    targets
      .filter((entry) => entry.kind === 'shortcut' && entry.shortcut)
      .map((entry) => entry.shortcut!.id),
  )
  try {
    await desktopIcons.mutate((draft) => {
      draft.hiddenEntryKeys = [...new Set([...draft.hiddenEntryKeys, ...hiddenKeys])]
      draft.shortcuts = draft.shortcuts.filter((shortcut) => !shortcutIDs.has(shortcut.id))
      for (const id of shortcutIDs) delete draft.positions[`shortcut:${id}`]
    })
    batchRemovingEntries.value = []
    clearIconSelection()
    toast.success(i18n.t('desktop.removedSelectedTitle', { count: targets.length }))
  } catch (error) {
    toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
  }
}

async function restoreEntry(entry: DesktopEntry): Promise<void> {
  try {
    await desktopIcons.mutate((draft) => {
      draft.hiddenEntryKeys = draft.hiddenEntryKeys.filter((key) => key !== entry.key)
    })
    toast.success(i18n.t('desktop.restoredToDesktopTitle'), entry.name)
  } catch (error) {
    toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
  }
}

async function toggleWidgetVisibility(key: string, visible: boolean): Promise<void> {
  if (!desktopWidgetKeys.has(key) || !workspace.value.available) return
  try {
    await desktopIcons.mutate((draft) => {
      const hidden = new Set(draft.hiddenWidgetKeys || [])
      if (visible) hidden.delete(key)
      else hidden.add(key)
      draft.hiddenWidgetKeys = [...hidden].sort()
    })
  } catch (error) {
    toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
  }
}

function openShortcutDialog(shortcut?: DesktopShortcut): void {
  if (shortcut && shortcut.targetType !== 'url' && !isDesktopCommandShortcut(shortcut)) return
  pendingShortcutID = ''
  editingShortcut.value = shortcut
  shortcutError.value = ''
  shortcutDialogOpen.value = true
  closeContextMenu(false)
}

function closeShortcutDialog(): void {
  if (shortcutSaving.value) return
  shortcutDialogOpen.value = false
  editingShortcut.value = undefined
  shortcutError.value = ''
  pendingShortcutID = ''
}

async function saveShortcut(
  draft: DesktopShortcutDraft,
  icon: File | undefined,
  removeIcon: boolean,
): Promise<void> {
  shortcutSaving.value = true
  shortcutError.value = ''
  const id = draft.id || pendingShortcutID || desktopIcons.generateShortcutID()
  try {
    await desktopIcons.mutate((workspaceDraft) => {
      const next = {
        id,
        name: draft.name,
        description: draft.description,
        targetType: draft.targetType,
        url: draft.url,
        command: draft.command,
        hostId: draft.hostId,
      }
      const index = workspaceDraft.shortcuts.findIndex((shortcut) => shortcut.id === id)
      if (index >= 0) workspaceDraft.shortcuts.splice(index, 1, next)
      else workspaceDraft.shortcuts.push(next)
    })
    if (!draft.id) pendingShortcutID = id
    if (removeIcon) await api.desktop.removeShortcutIcon(id)
    if (icon) await api.desktop.uploadShortcutIcon(id, icon)
    if (removeIcon || icon) await desktopIcons.load()
    shortcutDialogOpen.value = false
    editingShortcut.value = undefined
    pendingShortcutID = ''
    toast.success(i18n.t(draft.id ? 'desktop.shortcutUpdated' : 'desktop.shortcutCreated'), draft.name)
  } catch (error) {
    shortcutError.value = workspaceErrorMessage(error)
  } finally {
    shortcutSaving.value = false
  }
}

function requestDeleteShortcut(shortcut?: DesktopShortcut): void {
  const target = shortcut || menuEntry.value?.shortcut
  closeContextMenu()
  if (target) deletingShortcut.value = target
}

async function confirmDeleteShortcut(): Promise<void> {
  const shortcut = deletingShortcut.value
  if (!shortcut) return
  try {
    await desktopIcons.mutate((draft) => {
      draft.shortcuts = draft.shortcuts.filter((item) => item.id !== shortcut.id)
      delete draft.positions[`shortcut:${shortcut.id}`]
    })
    deletingShortcut.value = undefined
    clearIconSelection()
    toast.success(
      i18n.t(shortcut.targetType === 'url' ? 'desktop.shortcutDeleted' : 'desktop.removedFromDesktopTitle'),
      shortcut.name,
    )
  } catch (error) {
    toast.danger(i18n.t('desktop.workspaceSaveErrorTitle'), workspaceErrorMessage(error))
  }
}

function editMenuShortcut(): void {
  const shortcut = menuEntry.value?.shortcut
  closeContextMenu()
  if (shortcut?.targetType === 'url' || isDesktopCommandShortcut(shortcut)) openShortcutDialog(shortcut)
}

const menuWindow = computed(() => (
  menuWindowId.value === undefined
    ? undefined
    : desktop.windows.value.find((windowState) => windowState.id === menuWindowId.value)
))

function onTaskbarClick(windowId: number): void {
  const target = desktop.windows.value.find((windowState) => windowState.id === windowId)
  if (!target) return
  if (target.pinned && canPinToDesktop.value && target.pinnedGeometry) {
    const element = iconsElement.value
    if (target.minimized) {
      desktop.restoreWindow(windowId)
      void nextTick(() => revealPinnedWindow(windowId))
      return
    }
    if (desktop.focusedId.value !== windowId) {
      desktop.focusWindow(windowId)
      void nextTick(() => revealPinnedWindow(windowId))
      return
    }
    if (element) {
      const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight)
      const targetScroll = computePinnedWindowRevealScrollTop(
        target.pinnedGeometry,
        element.scrollTop,
        element.clientHeight,
        maxScroll,
      )
      if (!isPinnedWindowVisibleInViewport(target.pinnedGeometry, element.scrollTop, element.clientHeight)
        && Math.abs(targetScroll - element.scrollTop) > 2) {
        revealPinnedWindow(windowId)
        return
      }
    }
    desktop.minimizeWindow(windowId)
    return
  }
  if (target.minimized || desktop.focusedId.value !== windowId) {
    desktop.restoreWindow(windowId)
  } else {
    desktop.minimizeWindow(windowId)
  }
}

function toggleTaskbarWindowPin(): void {
  const windowId = menuWindowId.value
  closeContextMenu(false)
  if (windowId !== undefined) togglePinWindow(windowId)
}

async function closeTaskbarWindow(): Promise<void> {
  const windowId = menuWindowId.value
  if (windowId === undefined) return
  const windowHandle = desktopWindowRefs.get(windowId)
  closeContextMenu()
  await windowHandle?.requestClose()
}

function preserveVisibleEntryLayout(): void {
  if (!initialLayoutReady.value) return
  entryLoadAnchors.value = Object.fromEntries(renderedDesktopLayout.value.placements
    .map(({ key, position }) => [key, { ...position }]))
}

async function loadEntries(force = false, catalogRetry = 0): Promise<void> {
  window.clearTimeout(catalogRetryTimer)
  entriesAbort?.abort()
  entriesAbort = new AbortController()
  const sequence = ++entriesSequence
  entriesLoading.value = true
  try {
    const nextEntries = await loadDesktopEntries(entriesAbort.signal, undefined, force)
    if (sequence === entriesSequence) {
      preserveVisibleEntryLayout()
      entries.value = applySiteNames(nextEntries)
      void loadSiteAppearanceNames(nextEntries, entriesAbort.signal, sequence)
      // Cold Agent startup returns the embedded catalog before remote script
      // apps arrive. Bypass the five-minute desktop cache while it warms up.
      if (nextEntries.catalogPending && catalogRetry < 10) {
        catalogRetryTimer = window.setTimeout(() => { void loadEntries(true, catalogRetry + 1) }, 2_000)
      }
    }
  } catch {
    if (sequence === entriesSequence) {
      preserveVisibleEntryLayout()
      entries.value = undefined
    }
  } finally {
    if (sequence === entriesSequence) entriesLoading.value = false
  }
}

async function loadWorkspace(): Promise<void> {
  workspaceAbort?.abort()
  workspaceAbort = new AbortController()
  const legacyNames = readSiteNames()
  try {
    const value = await desktopIcons.load(workspaceAbort.signal)
    const persistedNames = Object.fromEntries(
      Object.entries(value.labels)
        .filter(([key]) => key.startsWith('site:'))
        .map(([key, name]) => [key.slice('site:'.length), name]),
    )
    siteNames.value = { ...legacyNames, ...persistedNames }
    entries.value = applySiteNames(entries.value)
    if (!value.available) {
      toast.danger(
        i18n.t('desktop.workspaceUnavailableTitle'),
        i18n.t('desktop.workspaceUnavailableMessage'),
      )
      return
    }

    const legacyEntries = Object.entries(legacyNames)
      .filter(([id]) => !Object.hasOwn(value.labels, `site:${id}`))
    if (legacyEntries.length) {
      await desktopIcons.mutate((draft) => {
        for (const [id, name] of legacyEntries) draft.labels[`site:${id}`] = name
      })
      window.localStorage.removeItem(SITE_RENAMES_KEY)
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    toast.danger(i18n.t('desktop.workspaceLoadErrorTitle'), workspaceErrorMessage(error))
  }
}

async function refreshDesktop(): Promise<void> {
  await Promise.allSettled([loadEntries(true), loadWorkspace()])
}

function appearanceEntries(value: DesktopEntries): DesktopEntry[] {
  const unique = new Map<string, DesktopEntry>()
  for (const entry of [...value.sites, ...value.visible]) {
    if (entry.kind === 'site') unique.set(entry.id, entry)
  }
  return [...unique.values()]
}

async function loadSiteAppearanceNames(
  value: DesktopEntries,
  signal: AbortSignal,
  sequence: number,
): Promise<void> {
  const queue = appearanceEntries(value)
  const names: Record<string, string> = {}
  let cursor = 0

  async function worker(): Promise<void> {
    while (!signal.aborted && cursor < queue.length) {
      const entry = queue[cursor]
      cursor += 1
      if (!entry) return
      try {
        const appearance = await api.sites.appearance(entry.id, signal)
        const name = appearance.name?.trim().slice(0, MAX_SITE_NAME_LENGTH)
        if (name) names[entry.id] = name
      } catch {
        // Appearance is optional. The primary domain remains the safe fallback.
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, () => worker()))
  if (signal.aborted || sequence !== entriesSequence) return
  siteAppearanceNames.value = names
  entries.value = applySiteNames(entries.value)
}

function currentViewport(): ViewportSize {
  return { width: window.innerWidth, height: window.innerHeight }
}

const sideSplitGesture = useWindowGesture(
  () => ({
    left: sideSplitDividerPosition(currentViewport(), desktop.sideSplitRatio.value),
    top: 0,
    width: 1,
    height: 1,
  }),
  (geometry) => {
    const viewport = currentViewport()
    viewportSize.value = viewport
    desktop.setSideSplitRatio(sideSplitRatioForPosition(geometry.left, viewport), false, viewport)
  },
  {
    onStart: (_kind, event) => {
      sideSplitStartRatio = desktop.sideSplitRatio.value
      const target = event.currentTarget as HTMLElement | null
      sideSplitPointerTarget = target ?? undefined
      target?.focus({ preventScroll: true })
    },
    onEnd: ({ moved, cancelled }) => {
      if (cancelled) {
        desktop.setSideSplitRatio(sideSplitStartRatio, false, currentViewport())
      } else if (moved) {
        desktop.commitSideSplitRatio()
      }
      sideSplitPointerTarget?.blur()
      sideSplitPointerTarget = undefined
    },
  },
)
const sideSplitResizeActive = sideSplitGesture.active

function onSideSplitPointerDown(event: PointerEvent): void {
  if (event.isPrimary === false) return
  sideSplitGesture.onPointerDown(event, null)
}

function onSideSplitKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && sideSplitResizeActive.value) {
    sideSplitGesture.cancel()
    event.preventDefault()
    return
  }

  const viewport = currentViewport()
  const currentPosition = sideSplitDividerPosition(viewport, desktop.sideSplitRatio.value)
  const step = event.shiftKey ? 48 : 16
  let ratio: number | undefined
  if (event.key === 'ArrowLeft') ratio = sideSplitRatioForPosition(currentPosition - step, viewport)
  else if (event.key === 'ArrowRight') ratio = sideSplitRatioForPosition(currentPosition + step, viewport)
  else if (event.key === 'Home') ratio = sideSplitRatioBounds(viewport).min
  else if (event.key === 'End') ratio = sideSplitRatioBounds(viewport).max
  else if (event.key === 'Enter') ratio = DEFAULT_SIDE_SPLIT_RATIO
  if (ratio === undefined) return

  viewportSize.value = viewport
  desktop.setSideSplitRatio(ratio, true, viewport)
  event.preventDefault()
}

onMounted(() => {
  document.documentElement.classList.add('desktop-mode-open')
  document.body.classList.add('desktop-mode-open')
  desktopShellStyle.setDesktopModeActive(true)
  taskbarClockTimer = window.setInterval(() => { taskbarNow.value = new Date() }, 30_000)
  window.addEventListener('pointerdown', onGlobalPointerDown)
  window.addEventListener('keydown', onGlobalKeyDown)
  window.addEventListener('resize', onViewportResize)
  document.addEventListener('scroll', closeContextMenuOnScroll, true)
  window.visualViewport?.addEventListener?.('resize', closeContextMenuOnViewportChange)
  window.visualViewport?.addEventListener?.('scroll', closeContextMenuOnViewportChange)
  void loadEntries()
  void loadWorkspace()
  void loadLocalClusterIdentity()
  void nextTick(() => {
    measureIconWorkArea()
    if (typeof ResizeObserver !== 'undefined' && iconsElement.value) {
      iconsResizeObserver = new ResizeObserver(onViewportResize)
      iconsResizeObserver.observe(iconsElement.value)
    }
  })
})

onBeforeUnmount(() => {
  window.clearTimeout(catalogRetryTimer)
  cancelDesktopLongPress()
  if (taskbarClockTimer !== undefined) window.clearInterval(taskbarClockTimer)
  entriesSequence += 1
  syncLiveSceneFlag(false)
  desktopShellStyle.setDesktopModeActive(false)
  document.documentElement.classList.remove('desktop-mode-open')
  document.body.classList.remove('desktop-mode-open')
  window.removeEventListener('pointerdown', onGlobalPointerDown)
  window.removeEventListener('keydown', onGlobalKeyDown)
  window.removeEventListener('resize', onViewportResize)
  document.removeEventListener('scroll', closeContextMenuOnScroll, true)
  window.visualViewport?.removeEventListener?.('resize', closeContextMenuOnViewportChange)
  window.visualViewport?.removeEventListener?.('scroll', closeContextMenuOnViewportChange)
  entriesAbort?.abort()
  workspaceAbort?.abort()
  desktopFileMetadataAbort?.abort()
  desktopTransferController?.abort()
  iconsResizeObserver?.disconnect()
  cancelIconDrag()
  cancelWidgetDrag()
  cancelSelectionFrame()
  cancelDesktopSmoothScroll()
  stopPinnedDragAutoScroll()
  clearAllPinSettling()
  pinnedSnapPreview.value = null
  for (const cleanup of [...activePinFlipCleanups.values()]) cleanup()
  activePinFlipCleanups.clear()
  if (arrivingPinnedTimer !== undefined) window.clearTimeout(arrivingPinnedTimer)
  desktopShortcutNativeDrag = undefined
  resetIconDragSurface()
  clearDesktopFileDrag()
  fileDropActive.value = false
  suppressActivationAfterDrag.clear()
  if (bounceTimer !== undefined) window.clearTimeout(bounceTimer)
  if (desktopTransferClearTimer !== undefined) window.clearTimeout(desktopTransferClearTimer)
  if (dropPulseTimer !== undefined) window.clearTimeout(dropPulseTimer)
  themeTogglePendingAfterContextMenu = false
  if (resizeFrame !== undefined) window.cancelAnimationFrame(resizeFrame)
  if (resizePersistTimer !== undefined) {
    window.clearTimeout(resizePersistTimer)
    desktop.resizeForViewport({ width: window.innerWidth, height: window.innerHeight })
  }
})

function onViewportResize(): void {
  cancelDesktopLongPress()
  closeContextMenu(false)
  if (initialLayoutReady.value) {
    viewportLayoutResizing.value = true
    cancelIconDrag()
    cancelWidgetDrag()
    cancelSelectionFrame()
    cancelDesktopSmoothScroll()
    stopPinnedDragAutoScroll()
    clearAllPinSettling()
    pinnedSnapPreview.value = null
    resetIconDragSurface()
  }
  if (resizeFrame !== undefined) window.cancelAnimationFrame(resizeFrame)
  resizeFrame = window.requestAnimationFrame(() => {
    resizeFrame = undefined
    measureIconWorkArea()
    desktop.resizeForViewport({ width: window.innerWidth, height: window.innerHeight }, false)
  })
  if (resizePersistTimer !== undefined) window.clearTimeout(resizePersistTimer)
  resizePersistTimer = window.setTimeout(async () => {
    resizePersistTimer = undefined
    desktop.resizeForViewport({ width: window.innerWidth, height: window.innerHeight })
    await nextTick()
    // Finish the final coordinates without transitions before restoring interaction motion.
    if (iconsElement.value) void iconsElement.value.offsetWidth
    viewportLayoutResizing.value = false
  }, 180)
}
</script>

<template>
  <div
    ref="desktopElement"
    class="desktop"
    :data-shell-style="desktopShellStyle.preference.value"
    :class="{ 'desktop--split-resizing': sideSplitResizeActive }"
    :style="desktopSplitStyle"
    tabindex="-1"
    @pointerdown.capture="onDesktopPointerDownCapture"
    @pointerdown="onDesktopPointerDown"
    @click.capture="onDesktopClickCapture"
    @contextmenu="onContextMenu"
    @dragover="onDesktopFileDragOver"
    @dragleave="onDesktopFileDragLeave"
    @drop="onDesktopFileDrop"
    @paste="onDesktopPaste"
  >
    <div v-if="appearanceReady" class="desktop__wallpaper" :class="{ 'desktop__wallpaper--scene': liveScenePack }" aria-hidden="true">
      <DesktopWallpaper
        ref="scenePackLayer"
        :wallpaper-id="desktopWallpaperID"
        :revision="scenePackRevision"
        :covered="desktopWallpaperCovered"
        @cameras="scenePackCameras = $event"
        @failed="onScenePackFailed"
      />
      <div class="desktop__wallpaper-veil" aria-hidden="true" />
      <div class="desktop__aurora desktop__aurora--one" />
      <div class="desktop__aurora desktop__aurora--two" />
      <div class="desktop__aurora desktop__aurora--three" />
    </div>

    <div
      v-if="selectionBox"
      class="desktop__selection-box"
      :style="{
        left: `${selectionBox.left}px`,
        top: `${selectionBox.top}px`,
        width: `${selectionBox.width}px`,
        height: `${selectionBox.height}px`,
      }"
      aria-hidden="true"
    />

    <div
      v-if="fileDropActive"
      class="desktop__file-drop"
      :class="{ 'desktop__file-drop--upload': fileDropMode !== 'shortcut' }"
      :style="desktopFileDropStyle"
      role="status"
      aria-live="polite"
    >
      <div class="desktop__file-drop-content">
        <span class="desktop__file-drop-glyph">
          <HardDriveUpload v-if="fileDropMode !== 'shortcut'" :size="19" aria-hidden="true" />
          <Plus v-else :size="19" aria-hidden="true" />
        </span>
        <strong>{{ i18n.t(fileDropMode === 'upload'
          ? 'desktop.externalDropTitle'
          : fileDropMode === 'panel-copy'
            ? 'desktop.panelCopyDropTitle'
            : 'desktop.fileDropTitle') }}</strong>
        <small>{{ i18n.t(fileDropMode === 'upload'
          ? 'desktop.externalDropHint'
          : fileDropMode === 'panel-copy'
            ? 'desktop.panelCopyDropHint'
            : 'desktop.fileDropHint') }}</small>
        <code v-if="fileDropMode !== 'shortcut'">{{ desktopUploadDirectory }}</code>
      </div>
    </div>

    <span
      v-if="dropPulse"
      :key="dropPulse.id"
      class="desktop__drop-pulse"
      :style="{ left: `${dropPulse.left}px`, top: `${dropPulse.top}px` }"
      aria-hidden="true"
    />

    <section
      v-if="desktopTransfer"
      class="desktop-transfer"
      :class="`desktop-transfer--${desktopTransfer.phase}`"
      role="status"
      aria-live="polite"
      :aria-label="i18n.t('desktop.transferTitle')"
    >
      <div class="desktop-transfer__glyph" aria-hidden="true">
        <LoaderCircle v-if="desktopTransferActive" :size="19" />
        <Check v-else-if="desktopTransfer.phase === 'complete'" :size="19" />
        <HardDriveUpload v-else :size="19" />
      </div>
      <div class="desktop-transfer__content">
        <header>
          <strong>
            {{ desktopTransfer.phase === 'preparing'
              ? i18n.t(desktopTransfer.operation === 'panel-copy' ? 'desktop.panelCopyConnecting' : 'desktop.transferPreparing')
              : desktopTransfer.phase === 'uploading'
                ? i18n.t(desktopTransfer.operation === 'panel-copy' ? 'desktop.panelCopyTransferring' : 'desktop.transferUploading', { count: desktopTransfer.roots })
                : desktopTransfer.phase === 'complete'
                  ? i18n.t(desktopTransfer.operation === 'panel-copy' ? 'desktop.panelCopyCompleteTitle' : 'desktop.transferCompleteTitle')
                  : desktopTransfer.phase === 'partial'
                    ? i18n.t('desktop.transferPartialTitle')
                    : desktopTransfer.phase === 'cancelled'
                      ? i18n.t('desktop.transferCancelledTitle')
                      : i18n.t('desktop.transferFailedTitle') }}
          </strong>
          <span v-if="desktopTransferActive">{{ desktopTransferPercent }}%</span>
        </header>
        <div class="desktop-transfer__destination-row">
          <button
            class="desktop-transfer__destination"
            type="button"
            :title="desktopUploadDirectory"
            @click="openDesktopTransferDirectory"
          >
            {{ desktopUploadDirectory }}
          </button>
          <button
            v-if="!desktopTransferActive"
            class="desktop-transfer__change"
            type="button"
            @click="openUploadLocationDialog"
          >
            {{ i18n.t('desktop.transferLocationChange') }}
          </button>
        </div>
        <div class="desktop-transfer__track" aria-hidden="true">
          <span :style="{ width: `${desktopTransferPercent}%` }" />
        </div>
        <small>
          {{ desktopTransfer.detail || (desktopTransfer.currentName
            ? desktopTransfer.currentName
            : i18n.t('desktop.transferReading')) }}
        </small>
      </div>
      <button
        class="desktop-transfer__action"
        type="button"
        :aria-label="i18n.t(desktopTransferActive ? 'desktop.transferCancel' : 'desktop.transferDismiss')"
        @click="desktopTransferActive ? cancelDesktopTransfer() : dismissDesktopTransfer()"
      >
        <X :size="16" aria-hidden="true" />
      </button>
    </section>

    <span v-if="!initialLayoutReady" class="desktop__sr-only" role="status">{{ i18n.t('desktop.entriesLoading') }}</span>
    <nav
      ref="iconsElement"
      class="desktop__icons"
      :class="{ 'desktop__icons--paged': Boolean(pagerLayout), 'desktop__icons--grouped': localGroups.length > 0, 'desktop__icons--initializing': !initialLayoutReady, 'desktop__icons--restoring': !initialLayoutTransitionsReady, 'desktop__icons--resizing': viewportLayoutResizing }"
      :inert="!initialLayoutReady || undefined"
      :aria-label="i18n.t('desktop.gridLabel')"
      :aria-busy="!initialLayoutReady || entriesLoading"
      v-on="pagerListeners"
    >
      <div
        class="desktop__icons-scroll-space"
        :style="{ height: pagerLayout ? '0px' : `${iconScrollHeight}px` }"
        aria-hidden="true"
      />
      <template v-if="pagerLayout">
        <span
          v-for="page in pagerTotalPages"
          :key="`page-${page}`"
          class="desktop__pager-page"
          :style="{ left: `${(page - 1) * pagerLayout.grid.pageWidth}px`, width: `${pagerLayout.grid.pageWidth}px` }"
          aria-hidden="true"
        />
      </template>
      <DesktopWidgetHost
        v-for="widget in visibleDesktopWidgets"
        v-if="widgetLayoutVisible"
        :key="widget.key"
        :widget="widget"
        :component-props="widgetComponentProps(widget.key)"
        :class="{ 'desktop-widget-slot--dragging': draggingWidgets.has(widget.key) }"
        :style="widgetSlotStyle(widget.key)"
        @drag-start="beginWidgetDrag($event, widget.key)"
        @nudge="nudgeWidget(widget.key, $event)"
      />
      <TransitionGroup v-if="!pagerLayout" :css="initialLayoutTransitionsReady" name="desktop-group-surface" move-class="desktop-group-surface-no-move"
        @before-leave="(element: Element) => { (element as HTMLElement).inert = true; element.setAttribute('aria-hidden', 'true') }"
        @leave-cancelled="(element: Element) => { (element as HTMLElement).inert = false; element.removeAttribute('aria-hidden') }">
      <DesktopGroupCard v-for="group in localGroups" :key="group.id" :group="group" :count="groupCount(group)"
        :cells="groupCells(group)" :drop-cell="groupDropTarget === group.id ? groupDropCell : undefined"
        :busy="groupSaving || !workspace.available" :rename="name => renameGroup(group.id, name)" :error="groupError"
        :dropping="groupDropTarget === group.id" :style="groupSlotStyle(group)"
        :class="{ 'desktop-group--dragging': draggingWidgets.has(groupKey(group.id)) }"
        @toggle="toggleGroup(group.id)" @dissolve="dissolveGroup(group.id)"
        @drag="beginWidgetDrag($event, groupKey(group.id))" @nudge="nudgeWidget(groupKey(group.id), $event)">
        <template #preview>
          <DesktopGroupPreviewIcon v-for="entry in groupPreviewEntries(group)" :key="entry.key"
            :label="entry.label" :icon-u-r-l="entry.iconURL" :icon="entry.icon" />
        </template>
      </DesktopGroupCard>
      </TransitionGroup>
      <DesktopGroupFolder
        v-for="group in pagerFolders"
        :key="`folder-${group.id}`"
        :name="group.name"
        :count="groupCount(group)"
        :expanded="openFolderId === group.id"
        :previews="groupPreviewEntries(group, 4)"
        :data-pager-key="groupKey(group.id)"
        :style="pagerSlotStyle(groupKey(group.id))"
        @open="(trigger) => openPagerFolder(group.id, trigger)"
      />
      <p
        v-if="!pagerLayout && renderedIconLayout.overflowKeys.length"
        class="desktop__icons-overflow-note"
        :style="{ top: `${renderedIconLayout.contentHeight + 8}px` }"
        role="status"
      >
        {{ i18n.t('desktop.iconOverflowNotice', {
          count: renderedIconLayout.overflowKeys.length,
          limit: MAX_DESKTOP_ICON_POSITIONS,
        }) }}
      </p>
      <!-- Static navigation apps -->
      <div
        v-for="(app, index) in visibleDesktopApps"
        :key="app.path"
        class="desktop__icon-slot"
        :class="{ 'desktop__icon-slot--dragging': draggingIcons.has(`nav:${app.path}`), 'desktop__icon-slot--group-candidate': autoGroupTarget === `nav:${app.path}`, 'desktop__icon-slot--group-ready': autoGroupReady && autoGroupTarget === `nav:${app.path}` }"
        :data-group-hint="autoGroupTarget === `nav:${app.path}` ? i18n.t(autoGroupReady ? 'desktop.groupDropCreate' : 'desktop.groupHoldCreate') : undefined"
        :style="iconSlotStyle(`nav:${app.path}`)"
        :data-icon-key="`nav:${app.path}`"
        :data-group-member="groupMembership.get(`nav:${app.path}`)"
        :data-group-before="groupDropBefore === `nav:${app.path}` || undefined"
        :inert="groupCollapsed(`nav:${app.path}`)"
        :aria-hidden="groupCollapsed(`nav:${app.path}`) || undefined"
        @pointerdown="beginIconDrag($event, `nav:${app.path}`)"
        @keydown.capture="clearDraggedActivationSuppression(`nav:${app.path}`)"
        @click.capture="suppressDraggedActivation($event, `nav:${app.path}`)"
        @dblclick.capture="suppressDraggedActivation($event, `nav:${app.path}`)"
      >
        <DesktopEntryIcon
          :label="i18n.t(app.labelKey)"
          :nav-icon="app.icon"
          :nav-icon-u-r-l="appIconURL(app)"
          :gradient="gradientFor(app.path)"
          :active="bouncingIcon === app.path"
          :selected="selectedIcons.has(`nav:${app.path}`)"
          :order="index"
          :dragging="draggingIcons.has(`nav:${app.path}`)"
          @select="(event) => selectNavIcon(app.path, event)"
          @open="openNavIcon(app.path)"
          @context="(event) => onNavContext(event, app.path)"
          @warm="warmNavIcon(app.path)"
          @nudge="(x, y) => nudgeIcon(`nav:${app.path}`, x, y)"
        />
      </div>

      <!-- Dynamic entries: installed apps and sites -->
      <template v-if="entries">
        <div
          v-for="(entry, index) in visibleDynamicEntries"
          :key="entry.key"
          class="desktop__icon-slot"
          :class="{ 'desktop__icon-slot--dragging': draggingIcons.has(entry.key), 'desktop__icon-slot--group-candidate': autoGroupTarget === entry.key, 'desktop__icon-slot--group-ready': autoGroupReady && autoGroupTarget === entry.key }"
          :data-group-hint="autoGroupTarget === entry.key ? i18n.t(autoGroupReady ? 'desktop.groupDropCreate' : 'desktop.groupHoldCreate') : undefined"
          :style="iconSlotStyle(entry.key)"
          :data-icon-key="entry.key"
          :data-group-member="groupMembership.get(entry.key)"
          :data-group-before="groupDropBefore === entry.key || undefined"
          :inert="groupCollapsed(entry.key)"
          :aria-hidden="groupCollapsed(entry.key) || undefined"
          @pointerdown="beginIconDrag($event, entry.key)"
          @keydown.capture="clearDraggedActivationSuppression(entry.key)"
          @click.capture="suppressDraggedActivation($event, entry.key)"
          @dblclick.capture="suppressDraggedActivation($event, entry.key)"
        >
          <DesktopEntryIcon
            :label="entry.name"
            :entry="entry"
            :gradient="entryGradient(entry)"
            :fallback-background="entryFallbackBackground(entry)"
            :selected="selectedIcons.has(entry.key)"
            :order="visibleDesktopApps.length + index"
            :dragging="draggingIcons.has(entry.key)"
            @select="(event) => selectEntry(entry, event)"
            @open="(event) => onEntryOpen(event, entry)"
            @context="(event) => onEntryContext(event, entry)"
            @nudge="(x, y) => nudgeIcon(entry.key, x, y)"
          />
        </div>
      </template>
      <div
        v-for="(entry, index) in shortcutEntries"
        :key="entry.key"
        class="desktop__icon-slot"
        :class="{
          'desktop__icon-slot--dragging': draggingIcons.has(entry.key),
          'desktop__icon-slot--copying': copyDragKey === entry.key,
          'desktop__icon-slot--native-drag-hidden': nativeDragHiddenIcons.has(entry.key),
          'desktop__icon-slot--group-candidate': autoGroupTarget === entry.key,
          'desktop__icon-slot--group-ready': autoGroupReady && autoGroupTarget === entry.key,
          'desktop__icon-slot--transferable': isTransferableDesktopShortcut(entry),
          'desktop__icon-slot--transfer-ready': desktopShortcutTransferReady(entry),
        }"
        :data-group-hint="autoGroupTarget === entry.key ? i18n.t(autoGroupReady ? 'desktop.groupDropCreate' : 'desktop.groupHoldCreate') : undefined"
        :style="iconSlotStyle(entry.key)"
        :data-icon-key="entry.key"
        :data-group-member="groupMembership.get(entry.key)"
        :data-group-before="groupDropBefore === entry.key || undefined"
        :inert="groupCollapsed(entry.key)"
        :aria-hidden="groupCollapsed(entry.key) || undefined"
        :draggable="!compactIconLayout && isTransferableDesktopShortcut(entry)"
        @pointerdown="beginIconDrag($event, entry.key)"
        @dragstart.stop="startDesktopShortcutDrag($event, entry)"
        @dragend.stop="finishDesktopShortcutDrag($event)"
        @keydown.capture="clearDraggedActivationSuppression(entry.key)"
        @click.capture="suppressDraggedActivation($event, entry.key)"
        @dblclick.capture="suppressDraggedActivation($event, entry.key)"
      >
        <DesktopEntryIcon
          :label="entry.name"
          :entry="entry"
          :gradient="entryGradient(entry)"
          :fallback-background="entryFallbackBackground(entry)"
          :selected="selectedIcons.has(entry.key)"
          :order="visibleDesktopApps.length + visibleDynamicEntries.length + index"
          :dragging="draggingIcons.has(entry.key) && copyDragKey !== entry.key"
          :transfer-hint="desktopShortcutTransferHint(entry)"
          :transfer-ready="desktopShortcutTransferReady(entry)"
          @select="(event) => selectEntry(entry, event)"
          @open="(event) => onEntryOpen(event, entry)"
          @context="(event) => onEntryContext(event, entry)"
          @nudge="(x, y) => nudgeIcon(entry.key, x, y)"
        />
        <div v-if="copyDragKey === entry.key" class="desktop__copy-drag-preview" :style="copyPreviewStyle(entry.key)" aria-hidden="true" inert>
          <DesktopEntryIcon
            :label="entry.name"
            :entry="entry"
            :gradient="entryGradient(entry)"
            :fallback-background="entryFallbackBackground(entry)"
            :dragging="true"
          />
          <span class="desktop__copy-drag-badge">{{ i18n.t('desktop.shortcutCopyDrag') }}</span>
        </div>
      </div>
      <!-- Positioned left of the first icon page, but after the icons in Tab order. -->
      <section
        v-if="pagerLayout && widgetPageOffset"
        class="desktop__widget-page"
        :style="{ width: `${pagerLayout.grid.pageWidth}px` }"
        :aria-label="i18n.t('desktop.widgetPageLabel')"
      >
        <template v-if="widgetPageSeen">
          <DesktopWidgetHost
            v-for="widget in widgetPageWidgets"
            :key="`page-${widget.key}`"
            :widget="widget"
            :component-props="widgetComponentProps(widget.key)"
            :style="{ minHeight: `${widgetPageHeight(widget)}px` }"
          />
        </template>
        <button type="button" class="desktop__widget-page-edit" @click="iconManagerOpen = true">
          {{ i18n.t('desktop.widgetPageEdit') }}
        </button>
      </section>
      <div
        ref="pinnedWindowsElement"
        class="desktop__pinned-windows"
        :style="{ height: pagerLayout ? '0px' : `${iconScrollHeight}px` }"
      >
        <div
          v-if="pinnedSnapPreview"
          class="desktop__pinned-snap-guide"
          :style="pinnedSnapPreviewStyle"
          aria-hidden="true"
        />
      </div>
      <span v-if="entriesLoading" class="desktop__sr-only" aria-live="polite">
        {{ i18n.t('desktop.entriesLoading') }}
      </span>
      <span class="desktop__sr-only" aria-live="polite">{{ iconAnnouncement }}</span>
    </nav>

    <nav
      v-if="pagerLayout && pagerTotalPages > 1 && initialLayoutReady"
      v-show="pagerPage >= widgetPageOffset"
      ref="pagerDotsElement"
      class="desktop__pager"
      :aria-label="i18n.t('desktop.pagerLabel')"
    >
      <button
        v-for="page in pagerTotalPages"
        :key="page"
        type="button"
        class="desktop__pager-dot"
        :class="{ 'desktop__pager-dot--active': page - 1 === pagerPage }"
        :aria-label="pagerDotLabel(page - 1)"
        :aria-current="page - 1 === pagerPage ? 'page' : undefined"
        @click="scrollPagerTo(page - 1)"
      >
        <LayoutDashboard v-if="page <= widgetPageOffset" :size="12" aria-hidden="true" />
        <span v-else aria-hidden="true" />
      </button>
    </nav>

    <Transition name="desktop-folder">
      <!-- The sheet is not blank desktop: no desktop long-press or desktop menu from it. -->
      <div v-if="openFolder" class="desktop-folder modal-scrim" @pointerdown.self="closePagerFolder()" @contextmenu.prevent.stop>
        <section
          ref="folderSheetElement"
          class="desktop-folder__sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="desktop-folder-title"
          @keydown="onFolderKeydown"
        >
          <header class="desktop-folder__header">
            <h2 id="desktop-folder-title" class="desktop-folder__title">{{ openFolder.name }}</h2>
            <span class="desktop-folder__count">{{ i18n.t('desktop.groupFolderCount', { count: openFolderMembers.length }) }}</span>
            <button type="button" class="desktop-folder__close" :aria-label="i18n.t('desktop.groupFolderClose')" @click="closePagerFolder()">
              <X :size="18" aria-hidden="true" />
            </button>
          </header>
          <div class="desktop-folder__grid">
            <template v-for="(member, index) in openFolderMembers" :key="member.key">
              <DesktopEntryIcon
                v-if="member.app"
                :label="i18n.t(member.app.labelKey)"
                :nav-icon="member.app.icon"
                :nav-icon-u-r-l="appIconURL(member.app)"
                :gradient="gradientFor(member.app.path)"
                :selected="selectedIcons.has(member.key)"
                :order="index"
                @select="(event) => selectNavIcon(member.app!.path, event)"
                @open="launchFromFolder(() => openNavIcon(member.app!.path))"
                @context="(event) => onNavContext(event, member.app!.path)"
                @warm="warmNavIcon(member.app.path)"
              />
              <DesktopEntryIcon
                v-else-if="member.entry"
                :label="member.entry.name"
                :entry="member.entry"
                :gradient="entryGradient(member.entry)"
                :fallback-background="entryFallbackBackground(member.entry)"
                :selected="selectedIcons.has(member.key)"
                :order="index"
                @select="(event) => selectEntry(member.entry!, event)"
                @open="(event) => launchFromFolder(() => onEntryOpen(event, member.entry!))"
                @context="(event) => onEntryContext(event, member.entry!)"
              />
            </template>
          </div>
        </section>
      </div>
    </Transition>

    <template v-for="windowState in openWindows" :key="windowState.id">
      <Teleport
        :to="pinnedWindowsElement || 'body'"
        :disabled="!(windowState.pinned && windowState.pinnedGeometry && canPinToDesktop && pinnedWindowsElement)"
      >
        <DesktopWindow
          :ref="(instance) => setDesktopWindowRef(windowState.id, instance)"
          :window-state="windowState"
          :icon="windowIcon(windowState.path)"
          :icon-url="windowIconURL(windowState.path)"
          :title="windowTitle(windowState.titleKey, windowState.path)"
        />
      </Teleport>
    </template>

    <div
      v-if="sideSplitWindows"
      class="desktop-window-split-resizer"
      :class="{ 'desktop-window-split-resizer--active': sideSplitResizeActive }"
      :style="{ zIndex: sideSplitWindows.z }"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      :aria-label="i18n.t('desktop.splitResizeLabel')"
      :aria-controls="sideSplitWindows.controls"
      :aria-valuemin="sideSplitMinPercent"
      :aria-valuemax="sideSplitMaxPercent"
      :aria-valuenow="sideSplitPercent"
      :aria-valuetext="sideSplitValueText"
      :title="i18n.t('desktop.splitResizeHint')"
      @pointerdown.stop="onSideSplitPointerDown"
      @keydown.stop="onSideSplitKeyDown"
      @contextmenu.prevent.stop
    />

    <Transition name="desktop-menu" @after-leave="onContextMenuAfterLeave">
      <div
        v-if="contextMenu.open"
        ref="contextMenuElement"
        class="desktop__context-menu k-context-menu"
        :class="{ 'desktop__context-menu--entry': menuEntry || menuNavPath || menuSelectionKeys.length > 1 }"
        :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
        role="menu"
        @contextmenu.prevent.stop
        @pointerdown.stop
        @pointermove="showContextMenuPointerFocus"
        @pointerover="onContextMenuPointerOver"
        @keydown="onContextMenuKeyDown"
      >
        <template v-if="menuSelectionKeys.length > 1">
          <button
            v-if="menuDownloadEntries.length"
            type="button"
            role="menuitem"
            @click="onFileMenuDownload"
          >
            <Download :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.fileDownloadZip') }}
          </button>
          <button
            type="button"
            role="menuitem"
            class="desktop__context-danger k-context-menu__item--danger"
            :disabled="!menuRemovableCount || !workspace.available || desktopIcons.saving.value"
            @click="requestBatchRemoveSelected(menuSelectionKeys)"
          >
            <EyeOff :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.removeFromDesktop') }}
          </button>
          <button type="button" role="menuitem" @click="closeContextMenu(); clearIconSelection()">
            <X :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.clearSelection') }}
          </button>
        </template>
        <template v-else-if="menuEntry">
          <button type="button" role="menuitem" @click="onEntryMenuOpen">
            <SquareTerminal v-if="menuEntry.launch === 'script'" :size="15" aria-hidden="true" />
            <FolderOpen v-else-if="menuEntry.launch === 'directory'" :size="15" aria-hidden="true" />
            <File v-else-if="menuEntry.launch === 'file'" :size="15" aria-hidden="true" />
            <AppWindow v-else-if="menuEntry.url" :size="15" aria-hidden="true" />
            <SquareTerminal v-else-if="menuEntry.launch === 'command'" :size="15" aria-hidden="true" />
            <ExternalLink v-else :size="15" aria-hidden="true" />
            {{ menuEntry.launch === 'script'
              ? i18n.t('desktop.entryScriptManage')
              : menuEntry.url
                ? i18n.t('desktop.internalBrowserOpen')
                : i18n.t('desktop.entryOpen') }}
          </button>
          <button v-if="menuEntry.url" type="button" role="menuitem" @click="openExternal(menuEntry); closeContextMenu()"><ExternalLink :size="15" aria-hidden="true" />{{ i18n.t('desktop.systemBrowserOpen') }}</button>
          <button
            v-if="menuEntry.kind === 'shortcut' && menuEntry.launch === 'file'"
            type="button"
            role="menuitem"
            @click="onEntryMenuOpenContainingDirectory"
          >
            <FolderOpen :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.fileOpenContainingDirectory') }}
          </button>
          <button v-if="menuExecutableFile" type="button" role="menuitem" @click="onEntryMenuExecute">
            <SquareTerminal :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.fileRunInTerminal') }}
          </button>
          <button
            v-if="menuDownloadEntries.length"
            type="button"
            role="menuitem"
            @click="onFileMenuDownload"
          >
            <Download :size="15" aria-hidden="true" />
            {{ i18n.t(menuDownloadEntries.length === 1 && menuDownloadEntries[0]?.kind === 'file'
              ? 'desktop.fileDownload'
              : 'desktop.fileDownloadZip') }}
          </button>
          <button type="button" role="menuitem" @click="onEntryMenuDetails">
            <Info :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.entryDetails') }}
          </button>
          <button
            v-if="menuEntry.kind === 'site'"
            type="button"
            role="menuitem"
            @click="onEntryMenuRename"
          >
            <Pencil :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.siteEdit') }}
          </button>
          <button
            v-if="menuEntry.kind === 'shortcut' && (menuEntry.shortcut?.targetType === 'url' || isDesktopCommandShortcut(menuEntry.shortcut))"
            type="button"
            role="menuitem"
            @click="editMenuShortcut"
          >
            <Pencil :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.shortcutEdit') }}
          </button>
          <div class="desktop__context-separator" role="separator" />
          <button
            v-if="menuEntry.kind === 'app' || menuEntry.kind === 'site'"
            type="button"
            role="menuitem"
            class="desktop__context-danger k-context-menu__item--danger"
            :disabled="!workspace.available || desktopIcons.saving.value"
            @click="requestRemoveEntry"
          >
            <EyeOff :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.removeFromDesktop') }}
          </button>
          <button
            v-else
            type="button"
            role="menuitem"
            class="desktop__context-danger k-context-menu__item--danger"
            :disabled="!workspace.available || desktopIcons.saving.value"
            @click="requestDeleteShortcut()"
          >
            <Trash2 :size="15" aria-hidden="true" />
            {{ menuEntry.shortcut?.targetType === 'file' || menuEntry.shortcut?.targetType === 'directory'
              ? i18n.t('desktop.removeFromDesktop')
              : i18n.t('desktop.shortcutDelete') }}
          </button>
        </template>
        <template v-else-if="menuNavPath">
          <button v-if="menuNavPath === '/browser'" type="button" role="menuitem" @click="openBrowserSettings"><Pencil :size="15" aria-hidden="true" />{{ browserText('settings') }}</button>
          <button type="button" role="menuitem" @click="onNavMenuOpen">
            <AppWindow :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.entryOpen') }}
          </button>
          <template v-if="removableDesktopAppKeys.has(`nav:${menuNavPath}`)">
            <div class="desktop__context-separator" role="separator" />
            <button
              type="button"
              role="menuitem"
              class="desktop__context-danger k-context-menu__item--danger"
              :disabled="!workspace.available || desktopIcons.saving.value"
              @click="requestRemoveNavApp"
            >
              <EyeOff :size="15" aria-hidden="true" />
              {{ i18n.t('desktop.removeFromDesktop') }}
            </button>
          </template>
        </template>
        <template v-else-if="contextMenuTarget === 'taskbar'">
          <button
            type="button"
            role="menuitem"
            data-context-action="processes"
            @click="onContextMenuAction('processes')"
          >
            <ListTree :size="15" aria-hidden="true" />
            {{ i18n.t('route.processes') }}
          </button>
        </template>
        <template v-else-if="contextMenuTarget === 'taskbar-window'">
          <button
            v-if="canPinToDesktop"
            type="button"
            role="menuitem"
            data-context-action="toggle-pin-window"
            @click="toggleTaskbarWindowPin"
          >
            <PinOff v-if="menuWindow?.pinned" :size="15" aria-hidden="true" />
            <Pin v-else :size="15" aria-hidden="true" />
            {{ i18n.t(menuWindow?.pinned ? 'desktop.unpinFromDesktop' : 'desktop.pinToDesktop') }}
          </button>
          <button
            type="button"
            role="menuitem"
            data-context-action="close-window"
            @click="closeTaskbarWindow"
          >
            <X :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.closeWindow') }}
          </button>
        </template>
        <template v-else>
          <button type="button" role="menuitem" @click="onContextMenuAction('refresh')">
            <RefreshCw :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.menuRefresh') }}
          </button>
          <button
            type="button"
            role="menuitem"
            :disabled="!workspace.available || desktopIcons.saving.value"
            @click="onContextMenuAction('add-shortcut')"
          >
            <Plus :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.shortcutAdd') }}
          </button>
          <button type="button" role="menuitem" :disabled="groupSaving || !workspace.available" @click="createGroup()">
            <Plus :size="15" />{{ i18n.t('desktop.groupCreate') }}
          </button>
          <button
            type="button"
            role="menuitem"
            data-context-action="new-item"
            :aria-expanded="newItemMenuOpen"
            :disabled="!workspace.available"
            aria-haspopup="menu"
            @pointerenter="openNewItemMenu($event, { hover: true })"
            @click.stop="openNewItemMenu($event, { keyboard: $event.detail === 0 && desktopNewItemUsesFlyout() })"
          >
            <FilePlus :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.newItem') }}
            <ChevronDown v-if="newItemMenuOpen && !newItemFlyoutMode" class="desktop__context-chevron" :size="14" aria-hidden="true" />
            <ChevronRight v-else class="desktop__context-chevron" :size="14" aria-hidden="true" />
          </button>
          <template v-if="newItemMenuOpen && !newItemFlyoutMode">
            <button
              v-for="type in DESKTOP_NEW_ITEM_TYPES"
              :key="type.id"
              type="button"
              role="menuitem"
              class="desktop__context-sub"
              :data-new-item="type.id"
              @click="openNewItemDialog(type.id)"
            >
              <FolderPlus v-if="type.kind === 'directory'" :size="15" aria-hidden="true" />
              <FileText v-else :size="15" aria-hidden="true" />
              {{ i18n.t(NEW_ITEM_LABELS[type.id].label as Parameters<typeof i18n.t>[0]) }}
            </button>
          </template>
          <div class="desktop__context-separator" role="separator" />
          <button type="button" role="menuitem" data-context-action="theme" @click="onContextMenuAction('theme')">
            <Sun v-if="theme.resolved.value === 'dark'" :size="15" aria-hidden="true" />
            <Moon v-else :size="15" aria-hidden="true" />
            {{ theme.resolved.value === 'dark' ? i18n.t('desktop.menuLight') : i18n.t('desktop.menuDark') }}
          </button>
          <button
            type="button"
            role="menuitem"
            data-context-action="wallpaper"
            @click="onContextMenuAction('wallpaper')"
          >
            <ImageIcon :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.changeWallpaper') }}
          </button>
          <button
            type="button"
            role="menuitem"
            :disabled="!workspace.available"
            @click="onContextMenuAction('manage-icons')"
          >
            <MonitorCog :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.iconManagerTitle') }}
          </button>
          <button
            type="button"
            role="menuitem"
            data-context-action="fullscreen"
            @click="onContextMenuAction('fullscreen')"
          >
            <Minimize2 v-if="documentFullscreen.active.value" :size="15" aria-hidden="true" />
            <Maximize2 v-else :size="15" aria-hidden="true" />
            {{ documentFullscreen.active.value
              ? i18n.t('desktop.exitFullscreen')
              : i18n.t('desktop.enterFullscreen') }}
          </button>
          <button
            v-if="activeScenePack && scenePackCameras.length > 1"
            type="button"
            role="menuitem"
            data-context-action="scene-camera"
            @click="onContextMenuAction('scene-camera')"
          >
            <SwitchCamera :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.scenePackNextCamera') }}
          </button>
          <button type="button" role="menuitem" @click="onContextMenuAction('about')">
            <Info :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.menuAbout') }}
          </button>
          <div class="desktop__context-separator" role="separator" />
          <button type="button" role="menuitem" @click="onContextMenuAction('classic')">
            <ArrowLeft :size="15" aria-hidden="true" />
            {{ i18n.t('desktop.switchClassic') }}
          </button>
        </template>
        <template v-if="contextMenuTarget === 'desktop' && menuGroupKeys().length">
          <div class="desktop__context-separator" role="separator" />
          <button type="button" role="menuitem" :disabled="groupSaving || !workspace.available" @click="createGroup(menuGroupKeys())">
            <Plus :size="15" />{{ i18n.t('desktop.groupSelection') }}
          </button>
          <button v-for="group in localGroups" :key="group.id" type="button" role="menuitem" :disabled="groupSaving" @click="moveMenuToGroup(group.id)">
            <FolderOpen :size="15" />{{ i18n.t('desktop.groupMoveTo', { name: group.name }) }}
          </button>
          <button v-if="menuGroupKeys().some(key => groupMembership.has(key))" type="button" role="menuitem" :disabled="groupSaving" @click="moveMenuToGroup()">
            <ArrowLeft :size="15" />{{ i18n.t('desktop.groupMoveOut') }}
          </button>
        </template>
      </div>
    </Transition>
    <div
      v-if="contextMenu.open && newItemMenuOpen && newItemFlyoutMode"
      ref="newItemFlyoutElement"
      class="desktop__context-menu desktop__context-flyout k-context-menu"
      :style="newItemFlyoutStyle"
      role="menu"
      :aria-label="i18n.t('desktop.newItem')"
      @contextmenu.prevent.stop
      @pointerdown.stop
      @pointermove="showContextMenuPointerFocus"
      @keydown="onNewItemFlyoutKeyDown"
    >
      <button
        v-for="type in DESKTOP_NEW_ITEM_TYPES"
        :key="type.id"
        type="button"
        role="menuitem"
        :data-new-item="type.id"
        @click="openNewItemDialog(type.id)"
      >
        <FolderPlus v-if="type.kind === 'directory'" :size="15" aria-hidden="true" />
        <FileText v-else :size="15" aria-hidden="true" />
        {{ i18n.t(NEW_ITEM_LABELS[type.id].label as Parameters<typeof i18n.t>[0]) }}
      </button>
    </div>

    <Transition name="desktop-menu">
      <div
        v-if="selectedIconCount > 1"
        class="desktop__selection-actions"
        role="toolbar"
        :aria-label="i18n.t('desktop.selectionActionsLabel')"
        @pointerdown.stop
        @contextmenu.prevent.stop
      >
        <strong>{{ i18n.t('desktop.selectedCount', { count: selectedIconCount }) }}</strong>
        <button type="button" :disabled="groupSaving || !workspace.available" @click="createGroup([...selectedIcons])">
          <Plus :size="15" />{{ i18n.t('desktop.groupSelection') }}
        </button>
        <button
          type="button"
          :disabled="!removableSelectedCount || !workspace.available || desktopIcons.saving.value"
          @click="requestBatchRemoveSelected()"
        >
          <EyeOff :size="15" aria-hidden="true" />
          {{ i18n.t('desktop.removeFromDesktop') }}
        </button>
        <button type="button" @click="clearIconSelection">
          <X :size="15" aria-hidden="true" />
          {{ i18n.t('desktop.clearSelection') }}
        </button>
      </div>
    </Transition>

    <div v-if="groupError || groupUndo && groupUndo.version === workspace.resourceVersion" class="desktop-group-undo" :role="groupError ? 'alert' : 'status'" @pointerdown.stop>
      <span>{{ groupError || i18n.t('desktop.groupSaved') }}</span><button v-if="!groupError" type="button" :disabled="groupSaving" @click="undoGroupChange">{{ i18n.t('desktop.groupUndo') }}</button>
      <button type="button" :aria-label="i18n.t('common.closeNotification')" @click="groupError = ''; groupUndo = undefined"><X :size="16" /></button>
    </div>

    <DesktopStartMenu
      :open="startMenuOpen"
      :items="startMenuItems"
      :entries-state="startMenuEntriesState"
      :user-name="startMenuUserName"
      :xp="desktopShellStyle.preference.value === 'xp'"
      :win98="desktopShellStyle.preference.value === 'win98'"
      :user-avatar="session.state.user?.avatar"
      :signing-out="signingOut"
      :dark="theme.resolved.value === 'dark'"
      :opener="startButtonElement"
      @close="closeStartMenu"
      @select="onStartMenuSelect"
      @retry="loadEntries(true)"
      @theme="toggleDesktopTheme"
      @classic="closeStartMenu(false); enterClassicSafely()"
      @sign-out="signOutFromDesktop"
      @after-leave="onStartMenuAfterLeave"
    />

    <footer
      class="desktop__taskbar"
      role="toolbar"
      :aria-label="i18n.t('desktop.taskbarLabel')"
      @contextmenu.prevent.stop="onTaskbarContext"
    >
      <div class="desktop__taskbar-brand" :aria-label="siteBranding.name.value">
        <button
          ref="startButtonElement"
          class="desktop__start-button"
          type="button"
          aria-haspopup="dialog"
          :aria-expanded="startMenuOpen"
          aria-controls="desktop-start-menu"
          :aria-label="i18n.t('desktop.startMenuButton')"
          :title="i18n.t('desktop.startMenuButtonTitle', { shortcut: startMenuShortcut })"
          aria-keyshortcuts="Control+K Meta+K"
          @click="toggleStartMenu"
        >
          <template v-if="desktopShellStyle.preference.value === 'xp'">
            <svg class="desktop__xp-start-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M1.8 4.9c2.8-1 5.8-1.5 9-1.5v7.9c-3.1 0-6.1.5-9 1.5V4.9Z" fill="#ed5148" />
              <path d="M13.1 3.4c3.1.1 6.1.6 9.1 1.6v7.9c-2.9-1-5.9-1.5-9.1-1.6V3.4Z" fill="#70b940" />
              <path d="M1.8 14.1c2.8-1 5.8-1.5 9-1.5v7.9c-3.2 0-6.2.5-9 1.5v-7.9Z" fill="#438ee2" />
              <path d="M13.1 12.6c3.1.1 6.1.6 9.1 1.6v7.9c-3-1-6-1.5-9.1-1.6v-7.9Z" fill="#f0c53b" />
            </svg>
            <span class="desktop__xp-start-label">{{ i18n.t('desktop.startMenuButton') }}</span>
          </template>
          <template v-else-if="desktopShellStyle.preference.value === 'win98'">
            <svg class="desktop__win98-start-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M2 4h8v7H2z" fill="#ed5148" />
              <path d="M13 3h9v8h-9z" fill="#70b940" />
              <path d="M2 13h8v8H2z" fill="#438ee2" />
              <path d="M13 13h9v8h-9z" fill="#f0c53b" />
            </svg>
            <span class="desktop__win98-start-label">{{ i18n.t('desktop.startMenuButton') }}</span>
          </template>
          <LogoMark v-else compact site />
        </button>
        <span class="desktop__site-name">{{ siteBranding.name.value }}</span>
        <div v-if="props.agent" class="desktop__taskbar-agent">
          <span class="desktop__taskbar-agent-status" :class="`desktop__taskbar-agent-status--${agentStatus.state}`">
            <i aria-hidden="true" />
            <span>{{ agentStatus.label }}</span>
          </span>
          <button
            v-if="props.agent.version"
            class="desktop__taskbar-agent-update"
            :class="{ 'desktop__taskbar-agent-update--available': props.kpanelUpdateAvailable }"
            type="button"
            :aria-label="props.kpanelUpdateDescription"
            :title="props.kpanelUpdateDescription"
            @click="openKPanelUpdate"
          >
            <template v-if="props.kpanelUpdateAvailable">
              <CircleArrowUp :size="13" aria-hidden="true" />
              <span>{{ i18n.t('nav.updateAvailable') }}</span>
            </template>
            <span v-else>v{{ props.agent.version }}</span>
          </button>
        </div>
      </div>
      <div class="desktop__taskbar-apps">
        <button
          v-for="windowState in openWindows"
          :key="windowState.id"
          class="desktop__taskbar-item"
          :class="{
            'desktop__taskbar-item--active': windowState.id === focusedWindow?.id,
            'desktop__taskbar-item--minimized': windowState.minimized,
            'desktop__taskbar-item--pinned': windowState.pinned && canPinToDesktop,
          }"
          type="button"
          :data-window-id="windowState.id"
          :aria-label="windowTitle(windowState.titleKey, windowState.path)"
          :title="windowTitle(windowState.titleKey, windowState.path)"
          :aria-pressed="windowState.id === focusedWindow?.id"
          @click="onTaskbarClick(windowState.id)"
          @contextmenu.stop="onTaskbarItemContext($event, windowState.id)"
        >
          <span
            class="desktop__taskbar-glyph"
            :class="{ 'desktop__taskbar-glyph--image': Boolean(taskbarIconURL(windowState.path)) }"
            :style="taskbarIconURL(windowState.path)
              ? undefined
              : { background: gradientFor(windowState.path) }"
          >
            <img
              v-if="taskbarIconURL(windowState.path)"
              :src="taskbarIconURL(windowState.path)"
              alt=""
              draggable="false"
              @error="onTaskbarIconError(windowState.path)"
            >
            <component
              v-else
              :is="findDesktopApp(windowState.path)?.icon || AppWindow"
              :size="19"
              :stroke-width="1.9"
              aria-hidden="true"
            />
          </span>
          <span class="desktop__taskbar-label">{{ windowTitle(windowState.titleKey, windowState.path) }}</span>
          <i aria-hidden="true" />
        </button>
      </div>
      <div class="desktop__system-tray">
        <button
          class="desktop__tray-button"
          type="button"
          :title="theme.resolved.value === 'dark' ? i18n.t('desktop.menuLight') : i18n.t('desktop.menuDark')"
          :aria-label="theme.resolved.value === 'dark' ? i18n.t('desktop.menuLight') : i18n.t('desktop.menuDark')"
          @click="toggleDesktopTheme"
        >
          <Sun v-if="theme.resolved.value === 'dark'" :size="16" aria-hidden="true" />
          <Moon v-else :size="16" aria-hidden="true" />
        </button>
        <button
          class="desktop__classic-button"
          type="button"
          :title="i18n.t('desktop.switchClassic')"
          :aria-label="i18n.t('desktop.switchClassic')"
          @click="enterClassicSafely"
        >
          <ArrowLeft :size="15" aria-hidden="true" />
          <span>{{ i18n.t('desktop.switchClassic') }}</span>
        </button>
        <time
          v-if="desktopShellStyle.preference.value !== 'modern'"
          class="desktop__taskbar-clock"
          :datetime="taskbarNow.toISOString()"
          :aria-label="i18n.t('desktop.taskbarClock')"
        >{{ taskbarLocalTime }}</time>
      </div>
    </footer>

    <ModalDialog
      :open="wallpaperDialogOpen"
      :title="i18n.t('desktop.wallpaperTitle')"
      :description="i18n.t('desktop.wallpaperDescription')"
      size="wide"
      @close="wallpaperDialogOpen = false"
    >
      <DesktopWallpaperPicker
        :visible="wallpaperDialogOpen"
        @select="selectDesktopWallpaper"
      />
    </ModalDialog>

    <ModalDialog
      :open="Boolean(detailEntry)"
      :title="detailEntry?.name || ''"
      size="small"
      @close="detailEntry = undefined"
    >
      <dl v-if="detailEntry" class="desktop__detail">
        <template v-if="detailEntry.kind === 'app'">
          <dt>{{ i18n.t('desktop.detailType') }}</dt>
          <dd>{{ i18n.t('desktop.detailApp') }}</dd>
          <dt>{{ i18n.t('desktop.detailStatus') }}</dt>
          <dd>{{ detailEntry.app?.runtime.state || i18n.t('desktop.detailUnknown') }}</dd>
          <dt>{{ i18n.t('desktop.detailURL') }}</dt>
          <dd class="desktop__detail-url">{{ detailEntry.url }}</dd>
        </template>
        <template v-else-if="detailEntry.kind === 'site'">
          <dt>{{ i18n.t('desktop.detailType') }}</dt>
          <dd>{{ i18n.t('desktop.detailSite') }}</dd>
          <dt>{{ i18n.t('desktop.detailDomain') }}</dt>
          <dd>{{ detailEntry.site?.primaryDomain }}</dd>
          <dt>{{ i18n.t('desktop.detailType2') }}</dt>
          <dd>{{ detailEntry.site?.type }}</dd>
          <dt>{{ i18n.t('desktop.detailURL') }}</dt>
          <dd class="desktop__detail-url">{{ detailEntry.url }}</dd>
        </template>
        <template v-else>
          <dt>{{ i18n.t('desktop.detailType') }}</dt>
          <dd>{{ detailEntry.launch === 'directory'
            ? i18n.t('desktop.detailDirectoryShortcut')
            : detailEntry.launch === 'file'
              ? i18n.t('desktop.detailFileShortcut')
              : i18n.t('desktop.detailShortcut') }}</dd>
          <dt>{{ i18n.t('desktop.detailDescription') }}</dt>
          <dd>{{ detailEntry.description || i18n.t('desktop.detailNoDescription') }}</dd>
          <dt>{{ detailEntry.launch === 'command' ? i18n.t('desktop.shortcutTypeCommand') : detailEntry.path ? i18n.t('desktop.detailPath') : i18n.t('desktop.detailURL') }}</dt>
          <dd class="desktop__detail-url">{{ detailEntry.path || detailEntry.url || detailEntry.shortcut?.command }}</dd>
        </template>
      </dl>
      <template #footer>
        <button class="button button--primary" type="button" @click="onDetailEntryOpen">
          <FolderOpen v-if="detailEntry?.launch === 'directory'" :size="15" aria-hidden="true" />
          <File v-else-if="detailEntry?.launch === 'file'" :size="15" aria-hidden="true" />
          <SquareTerminal v-else-if="detailEntry?.launch === 'command'" :size="15" aria-hidden="true" />
          <ExternalLink v-else :size="15" aria-hidden="true" />
          {{ i18n.t('desktop.entryOpen') }}
        </button>
        <button class="button button--ghost" type="button" @click="detailEntry = undefined">
          {{ i18n.t('common.closeDialog') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="Boolean(newItem)"
      :title="i18n.t('desktop.newItemTitle')"
      size="small"
      @close="closeNewItemDialog"
    >
      <form class="desktop__new-item-form" @submit.prevent="createNewItem">
        <label>
          <span>{{ i18n.t('desktop.newItemLabel') }}</span>
          <span class="desktop__new-item-field">
            <input
              v-if="newItem"
              v-model="newItem.name"
              maxlength="200"
              autocomplete="off"
              spellcheck="false"
              data-new-item-name
              :class="{ 'desktop__new-item-input--ext': newItem.type.extension }"
            />
            <em v-if="newItem?.type.extension" aria-hidden="true">{{ newItem.type.extension }}</em>
          </span>
        </label>
      </form>
      <template #footer>
        <button class="button button--ghost" type="button" :disabled="newItemBusy" @click="closeNewItemDialog">
          {{ i18n.t('common.cancel') }}
        </button>
        <button
          class="button button--primary"
          type="button"
          :disabled="newItemBusy || !newItem?.name.trim()"
          @click="createNewItem"
        >
          {{ i18n.t('desktop.newItemCreate') }}
        </button>
      </template>
    </ModalDialog>

    <DesktopShortcutDialog
      v-if="renameEntry"
      :open="Boolean(renameEntry)"
      :site="editingSite"
      :saving="siteSaving"
      :error-message="siteError"
      @close="closeRename"
      @save="saveSite"
    />

    <DesktopIconManagerDialog
      :open="iconManagerOpen"
      :hidden-entries="hiddenEntries"
      :shortcuts="shortcuts"
      :widgets="desktopWidgets"
      :hidden-widget-keys="hiddenWidgetKeyList"
      :busy="desktopIcons.saving.value"
      :can-auto-arrange="!compactIconLayout && workspace.available"
      @close="iconManagerOpen = false"
      @add="openShortcutDialog()"
      @auto-arrange="autoArrangeIcons"
      @edit="openShortcutDialog"
      @remove="requestDeleteShortcut"
      @restore="restoreEntry"
      @toggle-widget="toggleWidgetVisibility"
    />

    <DesktopShortcutDialog
      :open="shortcutDialogOpen"
      :shortcut="editingShortcut"
      :saving="shortcutSaving"
      :error-message="shortcutError"
      @close="closeShortcutDialog"
      @save="saveShortcut"
    />

    <ModalDialog
      :open="uploadLocationOpen"
      :title="i18n.t('desktop.transferLocationTitle')"
      size="small"
      @close="closeUploadLocationDialog"
    >
      <form class="desktop__upload-location-form" @submit.prevent="saveUploadLocation">
        <label>
          <span>{{ i18n.t('desktop.transferLocationLabel') }}</span>
          <input
            v-model="uploadLocationDraft"
            type="text"
            maxlength="4096"
            autocomplete="off"
            spellcheck="false"
            :placeholder="DESKTOP_UPLOAD_DIRECTORY"
            :aria-invalid="Boolean(uploadLocationError)"
          />
        </label>
        <p>{{ i18n.t('desktop.transferLocationHint') }}</p>
        <small v-if="uploadLocationError" role="alert">{{ uploadLocationError }}</small>
      </form>
      <template #footer>
        <button class="button button--ghost" type="button" :disabled="uploadLocationSaving" @click="closeUploadLocationDialog">
          {{ i18n.t('common.cancel') }}
        </button>
        <button class="button button--primary" type="button" :disabled="uploadLocationSaving" @click="saveUploadLocation">
          {{ uploadLocationSaving ? i18n.t('common.saving') : i18n.t('desktop.transferLocationSave') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="Boolean(removingEntry)"
      :title="i18n.t('desktop.removeFromDesktopTitle')"
      size="compact"
      @close="removingEntry = undefined"
    >
      <div v-if="removingEntry" class="desktop__confirm-copy">
        <strong>{{ removingEntry.name }}</strong>
        <p>{{ removeEntryMessage(removingEntry) }}</p>
      </div>
      <template #footer>
        <button class="button button--ghost" type="button" @click="removingEntry = undefined">
          {{ i18n.t('common.cancel') }}
        </button>
        <button
          class="button button--primary"
          type="button"
          :disabled="desktopIcons.saving.value"
          @click="confirmRemoveEntry"
        >
          {{ i18n.t('desktop.removeFromDesktop') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="Boolean(deletingShortcut)"
      :title="i18n.t(deletingFileShortcut ? 'desktop.fileShortcutRemoveTitle' : 'desktop.shortcutDeleteTitle')"
      size="compact"
      @close="deletingShortcut = undefined"
    >
      <div v-if="deletingShortcut" class="desktop__confirm-copy">
        <strong>{{ deletingShortcut.name }}</strong>
        <p>{{ i18n.t(deletingFileShortcut ? 'desktop.fileShortcutRemoveMessage' : 'desktop.shortcutDeleteMessage') }}</p>
      </div>
      <template #footer>
        <button class="button button--ghost" type="button" @click="deletingShortcut = undefined">
          {{ i18n.t('common.cancel') }}
        </button>
        <button
          :class="deletingFileShortcut ? 'button button--primary' : 'button button--danger'"
          type="button"
          :disabled="desktopIcons.saving.value"
          @click="confirmDeleteShortcut"
        >
          {{ i18n.t(deletingFileShortcut ? 'desktop.removeFromDesktop' : 'desktop.shortcutDelete') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="batchRemovingEntries.length > 0"
      :title="i18n.t('desktop.removeSelectedTitle', { count: batchRemovingEntries.length })"
      size="compact"
      @close="batchRemovingEntries = []"
    >
      <div class="desktop__confirm-copy">
        <strong>{{ i18n.t('desktop.selectedCount', { count: batchRemovingEntries.length }) }}</strong>
        <p>{{ i18n.t('desktop.removeSelectedMessage') }}</p>
      </div>
      <template #footer>
        <button class="button button--ghost" type="button" @click="batchRemovingEntries = []">
          {{ i18n.t('common.cancel') }}
        </button>
        <button
          class="button button--primary"
          type="button"
          :disabled="desktopIcons.saving.value"
          @click="confirmBatchRemoveSelected"
        >
          {{ i18n.t('desktop.removeSelected', { count: batchRemovingEntries.length }) }}
        </button>
      </template>
    </ModalDialog>
    <FileExecutionTerminal
      v-if="executionTarget"
      :entry="executionTarget"
      host-id=""
      :host-name="i18n.t('terminal.hostKind.local')"
      @close="closeFileExecution"
    />
  </div>
</template>
