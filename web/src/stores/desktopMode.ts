import { computed, reactive, readonly } from 'vue'
import {
  cascadePosition,
  clampToViewport,
  DEFAULT_SIDE_SPLIT_RATIO,
  normalizeGeometry,
  normalizeSideSplitRatio,
  supportsSideWindowSnap,
  type ViewportSize,
  type WindowGeometry,
  type WindowSnap,
  type WindowSnapTarget,
} from '@/lib/desktopWindowGeometry'
import { canonicalDesktopAppPath, desktopRoutePath, findDesktopApp } from '@/lib/desktopApps'
import type { DesktopIconBounds } from '@/lib/desktopIconLayout'
import {
  clampPinnedWindowGeometry,
  clampPinnedWindowResize,
  MAX_PINNED_WINDOW_LEFT,
  MAX_PINNED_WINDOW_TOP,
} from '@/lib/desktopPinnedWindowLayout'
import type { DesktopSessionPreferences } from '@/types/api'

/**
 * Desktop (Windows-style) mode state.
 *
 * The desktop shell reuses the existing lazy-loaded route views as window
 * contents. This store owns mode/open-window state; browser storage is a paint
 * cache and one-time migration input for preferencesSync. Icon layout lives in the
 * authenticated Panel workspace API.
 */

export type DesktopMode = 'classic' | 'desktop'

export interface DesktopWindowState {
  id: number
  /** Navigation route path rendered inside this window. */
  path: string
  titleKey: string
  geometry: WindowGeometry
  minimized: boolean
  maximized: boolean
  snap: WindowSnap | null
  z: number
  /** Focused window id (0 = none). */
  focusedId: number
  /** Whether the window is pinned onto the scrollable desktop surface. */
  pinned: boolean
  /** Coordinates inside the scrollable desktop work area when pinned. */
  pinnedGeometry: WindowGeometry | null
  /** One-time user launch intent; never restored from browser storage. */
  launchPending?: boolean
}

interface DesktopState {
  mode: DesktopMode
  windows: DesktopWindowState[]
  focusedId: number
  sideSplitRatio: number
  revealRequest: { id: number; seq: number }
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const MODE_KEY = 'kejilion-panel-desktop-mode'
const WINDOWS_KEY = 'kejilion-panel-desktop-windows'
const WINDOW_PREFERENCES_KEY = 'kpanel:desktop-window-sizes:v1'
const SIDE_SPLIT_RATIO_KEY = 'kpanel:desktop-side-split:v1'
const MAX_WINDOWS = 8
const MAX_WINDOW_PREFERENCES = 32
const MAX_WINDOW_PREFERENCES_BYTES = 8_192
const MAX_WINDOW_PREFERENCE_DIMENSION = 16_384
const BASE_WINDOW_Z = 100
const MAX_WINDOW_Z = 900

interface WindowSizePreference {
  path: string
  width: number
  height: number
}

const state = reactive<DesktopState>({
  mode: 'classic',
  windows: [],
  focusedId: 0,
  sideSplitRatio: DEFAULT_SIDE_SPLIT_RATIO,
  revealRequest: { id: 0, seq: 0 },
})

function requestWindowReveal(id: number): void {
  state.revealRequest = { id, seq: state.revealRequest.seq + 1 }
}

let nextWindowId = 1
let nextZ = BASE_WINDOW_Z
let windowPreferencesLoaded = false
let windowPreferencesStorage: StorageLike | undefined
const windowPreferences = new Map<string, WindowSizePreference>()
const sizeDirtyWindowIds = new Set<number>()
let applyingPreferences = false
// Shared layout is independent from the clamped presentation on this screen.
const sharedLayouts = new Map<number, {
  geometry: WindowGeometry
  snap: WindowSnap | null
  pinned: boolean
  pinnedGeometry: WindowGeometry | null
}>()
let sharedSideSplitRatio = DEFAULT_SIDE_SPLIT_RATIO
const desktopFallbackViewport = { width: 1440, height: 1000 }
const compactViewport = (viewport = defaultViewport()): boolean => viewport.width <= 760

function parsePinnedGeometry(raw: unknown): WindowGeometry | null {
  if (!isWindowRecord(raw)) return null
  const left = raw.left
  const top = raw.top
  const width = raw.width
  const height = raw.height
  if (
    typeof left !== 'number' || !Number.isFinite(left) || left < 0 || left > MAX_PINNED_WINDOW_LEFT
    || typeof top !== 'number' || !Number.isFinite(top) || top < 0 || top > MAX_PINNED_WINDOW_TOP
    || typeof width !== 'number' || !Number.isFinite(width) || width <= 0 || width > MAX_WINDOW_PREFERENCE_DIMENSION
    || typeof height !== 'number' || !Number.isFinite(height) || height <= 0 || height > MAX_WINDOW_PREFERENCE_DIMENSION
  ) return null
  return { left, top, width, height }
}

function sharedGeometry(raw: unknown): WindowGeometry {
  if (isWindowRecord(raw) && ['left', 'top', 'width', 'height'].every((key) => typeof raw[key] === 'number'
    && Number.isFinite(raw[key]) && Math.abs(Number(raw[key])) <= MAX_WINDOW_PREFERENCE_DIMENSION)
    && Number(raw.width) > 0 && Number(raw.height) > 0) {
    return { left: Number(raw.left), top: Number(raw.top), width: Number(raw.width), height: Number(raw.height) }
  }
  return normalizeGeometry(isWindowRecord(raw) ? raw : undefined, desktopFallbackViewport)
}

/** Recover only the wire DTO, never trust UI-only fields from tab storage. */
export function parseDesktopSessionPreferences(value: unknown): DesktopSessionPreferences | undefined {
  if (!isWindowRecord(value) || !isDesktopMode(value.mode) || !Array.isArray(value.windows)
    || value.windows.length > MAX_WINDOWS || !Array.isArray(value.windowSizes) || value.windowSizes.length > MAX_WINDOW_PREFERENCES
    || typeof value.sideSplitRatio !== 'number' || !Number.isFinite(value.sideSplitRatio) || value.sideSplitRatio <= 0 || value.sideSplitRatio >= 1
    || !Number.isSafeInteger(value.focusedId)) return undefined
  const ids = new Set<number>()
  const windows: DesktopSessionPreferences['windows'] = []
  const dimension = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= MAX_WINDOW_PREFERENCE_DIMENSION
  for (const item of value.windows) {
    if (!isWindowRecord(item) || !Number.isSafeInteger(item.id) || Number(item.id) <= 0 || ids.has(Number(item.id))
      || typeof item.path !== 'string' || !isSafeWindowFullPath(item.path) || !isWindowRecord(item.geometry)
      || typeof item.minimized !== 'boolean' || typeof item.maximized !== 'boolean'
      || (item.snap !== '' && !isWindowSnap(item.snap)) || !Number.isInteger(item.z) || Number(item.z) < 0 || Number(item.z) > 1000) return undefined
    const g = item.geometry
    if (!dimension(g.width) || !dimension(g.height) || typeof g.left !== 'number' || typeof g.top !== 'number'
      || !Number.isFinite(g.left) || !Number.isFinite(g.top) || Math.abs(g.left) > MAX_WINDOW_PREFERENCE_DIMENSION
      || Math.abs(g.top) > MAX_WINDOW_PREFERENCE_DIMENSION) return undefined
    const pinnedRaw = item.pinned === undefined ? false : item.pinned
    if (typeof pinnedRaw !== 'boolean') return undefined
    let pinnedGeometry: WindowGeometry | undefined
    if (pinnedRaw) {
      if (item.maximized || item.snap !== '') return undefined
      const parsedPinned = parsePinnedGeometry(item.pinnedGeometry)
      if (!parsedPinned) return undefined
      pinnedGeometry = parsedPinned
    } else if (item.pinnedGeometry !== undefined) {
      return undefined
    }
    const id = Number(item.id)
    ids.add(id)
    windows.push({
      id,
      path: item.path,
      minimized: item.minimized,
      maximized: item.maximized,
      snap: item.snap,
      z: Number(item.z),
      geometry: { left: g.left, top: g.top, width: g.width, height: g.height },
      ...(pinnedRaw && pinnedGeometry ? { pinned: true, pinnedGeometry } : {}),
    })
  }
  if (value.focusedId !== 0 && !ids.has(Number(value.focusedId))) return undefined
  const paths = new Set<string>()
  const windowSizes: DesktopSessionPreferences['windowSizes'] = []
  for (const item of value.windowSizes) {
    if (!isWindowRecord(item) || typeof item.path !== 'string' || windowPreferencePath(item.path) !== item.path
      || paths.has(item.path) || !dimension(item.width) || !dimension(item.height)) return undefined
    paths.add(item.path)
    windowSizes.push({ path: item.path, width: item.width, height: item.height })
  }
  return { mode: value.mode, windows, windowSizes, sideSplitRatio: value.sideSplitRatio, focusedId: Number(value.focusedId) }
}

export function desktopPreferencesSnapshot(): DesktopSessionPreferences {
  ensureWindowPreferences()
  const windows = state.windows.filter((item) => isSafeWindowFullPath(item.path)).slice(0, MAX_WINDOWS).map((item) => {
    const layout = sharedLayouts.get(item.id)
    const pinned = Boolean(layout ? layout.pinned : item.pinned)
    const pinnedGeometry = pinned ? (layout?.pinnedGeometry ?? item.pinnedGeometry) : null
    return {
      id: item.id,
      path: item.path,
      geometry: { ...(layout?.geometry ?? item.geometry) },
      minimized: item.minimized,
      maximized: pinned ? false : item.maximized,
      snap: pinned ? '' as const : (layout?.snap ?? '' as const),
      z: item.z,
      ...(pinned && pinnedGeometry ? { pinned: true, pinnedGeometry: { ...pinnedGeometry } } : {}),
    }
  })
  return {
    mode: state.mode, windows, windowSizes: [...windowPreferences.values()].map((item) => ({ ...item })),
    sideSplitRatio: sharedSideSplitRatio, focusedId: windows.some((item) => item.id === state.focusedId) ? state.focusedId : 0,
  }
}

function preferencesChanged(): void {
  if (!applyingPreferences) window.dispatchEvent(new CustomEvent('kpanel:preferences-changed', {
    detail: { desktop: desktopPreferencesSnapshot() },
  }))
}

/** Restore through the existing route/geometry validator; never restore launch intent. */
export function applyDesktopPreferences(value: DesktopSessionPreferences): void {
  applyingPreferences = true
  try {
    const values: Record<string, string> = {
      [MODE_KEY]: value.mode, [WINDOWS_KEY]: JSON.stringify(value.windows),
      [WINDOW_PREFERENCES_KEY]: JSON.stringify(value.windowSizes), [SIDE_SPLIT_RATIO_KEY]: String(value.sideSplitRatio),
    }
    initializeDesktopMode({ getItem: (key) => values[key] ?? null, setItem: () => {} })
    for (const item of state.windows) item.z = value.windows.find((saved) => saved.id === item.id)?.z ?? BASE_WINDOW_Z
    normalizeWindowStack()
    if (value.focusedId === 0 || state.windows.some((item) => item.id === value.focusedId && !item.minimized)) {
      state.focusedId = value.focusedId
    }
    sizeDirtyWindowIds.clear()
    windowPreferencesStorage = defaultStorage()
    persistMode(defaultStorage())
    persistWindows(defaultStorage())
    persistWindowPreferences()
    persistSideSplitRatio(defaultStorage())
  } finally { applyingPreferences = false }
}

function isDesktopMode(value: unknown): value is DesktopMode {
  return value === 'classic' || value === 'desktop'
}

function isWindowRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isWindowSnap(value: unknown): value is WindowSnap {
  return value === 'left' || value === 'right'
}

function titleKeyForWindowPath(path: string): string | undefined {
  path = desktopRoutePath(path)
  if (path === '/monitoring') return 'route.monitoring'
  if (path === '/processes') return 'route.processes'
  if (path === '/system') return 'route.systemCenter'
  if (path === '/sites/environment') return 'route.environment'
  if (path === '/sites/monitor') return 'route.siteMonitoring'
  if (path.startsWith('/ai/s/') && !/^\/ai\/s\/[A-Za-z0-9_-]{1,128}$/.test(path)) return undefined
  return findDesktopApp(path)?.labelKey
}

function isSafeWindowFullPath(fullPath: string): boolean {
  return (
    fullPath.startsWith('/')
    && !fullPath.startsWith('//')
    && new TextEncoder().encode(fullPath).byteLength <= 768
    && !/[\u0000-\u001f\u007f\\]/.test(fullPath)
    && Boolean(titleKeyForWindowPath(fullPath))
  )
}

function windowPreferencePath(path: string): string | undefined {
  const routePath = desktopRoutePath(path)
  if (routePath === '/processes' || routePath === '/system' || routePath === '/app-script' || routePath === '/command-shortcut') return routePath
  return findDesktopApp(path)?.path
}

function loadWindowPreferences(storage: StorageLike | undefined): void {
  windowPreferences.clear()
  windowPreferencesLoaded = true
  windowPreferencesStorage = storage
  try {
    const raw = storage?.getItem(WINDOW_PREFERENCES_KEY) ?? null
    if (!raw || raw.length > MAX_WINDOW_PREFERENCES_BYTES) return
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return
    for (const value of parsed.filter(isWindowRecord).slice(-MAX_WINDOW_PREFERENCES)) {
      const path = typeof value.path === 'string' ? windowPreferencePath(value.path) : undefined
      if (
        !path
        || path !== value.path
        || !Number.isFinite(value.width)
        || !Number.isFinite(value.height)
        || Number(value.width) <= 0
        || Number(value.height) <= 0
        || Number(value.width) > MAX_WINDOW_PREFERENCE_DIMENSION
        || Number(value.height) > MAX_WINDOW_PREFERENCE_DIMENSION
      ) continue
      windowPreferences.delete(path)
      windowPreferences.set(path, {
        path,
        width: Math.round(Number(value.width)),
        height: Math.round(Number(value.height)),
      })
    }
  } catch {
    // Corrupt or unavailable browser storage falls back to application defaults.
  }
}

function ensureWindowPreferences(): void {
  if (!windowPreferencesLoaded) loadWindowPreferences(defaultStorage())
}

function persistWindowPreferences(): void {
  preferencesChanged()
  try {
    windowPreferencesStorage?.setItem(WINDOW_PREFERENCES_KEY, JSON.stringify([...windowPreferences.values()]))
  } catch {
    // Preference persistence is optional; window behaviour remains available.
  }
}

function rememberWindowPreference(path: string, geometry: WindowGeometry): void {
  ensureWindowPreferences()
  const preferencePath = windowPreferencePath(path)
  if (!preferencePath) return
  const normalized = geometry
  const next = {
    path: preferencePath,
    width: Math.round(normalized.width),
    height: Math.round(normalized.height),
  }
  const previous = windowPreferences.get(preferencePath)
  if (previous?.width === next.width && previous.height === next.height) return
  windowPreferences.delete(preferencePath)
  windowPreferences.set(preferencePath, next)
  while (windowPreferences.size > MAX_WINDOW_PREFERENCES) {
    const oldest = windowPreferences.keys().next().value as string | undefined
    if (!oldest) break
    windowPreferences.delete(oldest)
  }
  persistWindowPreferences()
}

function commitWindowPreference(windowState: DesktopWindowState): void {
  if (windowState.maximized || !sizeDirtyWindowIds.delete(windowState.id)) return
  if (!compactViewport()) {
    const layout = sharedLayouts.get(windowState.id)
    const sourceGeometry = windowState.pinned && windowState.pinnedGeometry
      ? (layout?.pinnedGeometry ?? windowState.pinnedGeometry)
      : (layout?.geometry ?? windowState.geometry)
    rememberWindowPreference(windowState.path, sourceGeometry)
  }
}

function readPersistedMode(storage: StorageLike | undefined): DesktopMode {
  try {
    const raw = storage?.getItem(MODE_KEY) ?? null
    return isDesktopMode(raw) ? raw : 'classic'
  } catch {
    return 'classic'
  }
}

function readPersistedWindows(
  storage: StorageLike | undefined,
  viewport: ViewportSize,
): DesktopWindowState[] {
  try {
    const raw = storage?.getItem(WINDOWS_KEY) ?? null
    if (!raw) return []
    if (raw.length > 64_000) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const restored: DesktopWindowState[] = []
    const usedIds = new Set<number>()
    const allocateId = (): number => {
      while (usedIds.has(nextWindowId)) nextWindowId += 1
      const id = nextWindowId
      nextWindowId += 1
      return id
    }
    for (const value of parsed.filter(isWindowRecord).slice(0, MAX_WINDOWS)) {
      const path = typeof value.path === 'string' ? value.path : ''
      const titleKey = titleKeyForWindowPath(path)
      if (!titleKey || !isSafeWindowFullPath(path)) continue

      const persistedId = value.id
      const canReuseId = Number.isSafeInteger(persistedId) && Number(persistedId) > 0 && !usedIds.has(Number(persistedId))
      const id = canReuseId ? Number(persistedId) : allocateId()
      usedIds.add(id)
      const parsedPinned = value.pinned === true ? parsePinnedGeometry(value.pinnedGeometry) : null
      const pinned = Boolean(parsedPinned)
      const maximized = pinned ? false : Boolean(value.maximized)
      const snap = !pinned && !maximized && isWindowSnap(value.snap) ? value.snap : null
      const geometry = sharedGeometry(value.geometry)
      sharedLayouts.set(id, {
        geometry,
        snap,
        pinned,
        pinnedGeometry: parsedPinned ? { ...parsedPinned } : null,
      })
      const workAreaBounds = { width: Math.max(240, viewport.width - 24), height: Math.max(240, viewport.height - 88) }
      restored.push({
        id,
        path,
        titleKey,
        geometry: clampToViewport(geometry, viewport),
        minimized: Boolean(value.minimized),
        maximized,
        snap: snap && supportsSideWindowSnap(viewport) ? snap : null,
        z: BASE_WINDOW_Z,
        focusedId: id,
        pinned,
        pinnedGeometry: parsedPinned ? clampPinnedWindowGeometry(parsedPinned, workAreaBounds) : null,
      })
    }
    return restored
  } catch {
    return []
  }
}

function persistWindows(storage: StorageLike | undefined): void {
  preferencesChanged()
  try {
    const snapshot = state.windows
      .slice(0, MAX_WINDOWS)
      .map((windowState) => {
        const layout = sharedLayouts.get(windowState.id)
        const pinned = Boolean(layout ? layout.pinned : windowState.pinned)
        const pinnedGeometry = pinned ? (layout?.pinnedGeometry ?? windowState.pinnedGeometry) : null
        return {
          id: windowState.id,
          path: windowState.path,
          titleKey: windowState.titleKey,
          geometry: layout?.geometry ?? windowState.geometry,
          minimized: windowState.minimized,
          maximized: pinned ? false : windowState.maximized,
          snap: pinned ? null : (layout?.snap ?? null),
          ...(pinned && pinnedGeometry ? { pinned: true, pinnedGeometry } : {}),
        }
      })
    storage?.setItem(WINDOWS_KEY, JSON.stringify(snapshot))
  } catch {
    // Storage full/unavailable: desktop keeps working for the session.
  }
}

function persistMode(storage: StorageLike | undefined): void {
  preferencesChanged()
  try {
    storage?.setItem(MODE_KEY, state.mode)
  } catch {
    // Same as above: non-fatal.
  }
}

function readPersistedSideSplitRatio(
  storage: StorageLike | undefined,
  viewport: ViewportSize,
  fit = true,
): number {
  try {
    const raw = storage?.getItem(SIDE_SPLIT_RATIO_KEY) ?? null
    if (!raw || raw.length > 32) return DEFAULT_SIDE_SPLIT_RATIO
    const ratio = Number(raw)
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio >= 1) return DEFAULT_SIDE_SPLIT_RATIO
    return fit ? normalizeSideSplitRatio(ratio, viewport) : ratio
  } catch {
    return DEFAULT_SIDE_SPLIT_RATIO
  }
}

function persistSideSplitRatio(storage: StorageLike | undefined): void {
  preferencesChanged()
  try {
    storage?.setItem(SIDE_SPLIT_RATIO_KEY, String(sharedSideSplitRatio))
  } catch {
    // The divider remains adjustable when browser storage is unavailable.
  }
}

function bringToFront(id: number): void {
  const target = state.windows.find((windowState) => windowState.id === id)
  if (!target) return
  if (nextZ >= MAX_WINDOW_Z) normalizeWindowStack()
  nextZ += 1
  target.z = nextZ
  state.focusedId = id
}

function normalizeWindowStack(): void {
  const ordered = [...state.windows].sort((a, b) => a.z - b.z)
  let z = BASE_WINDOW_Z
  for (const windowState of ordered) {
    windowState.z = z
    z += 1
  }
  nextZ = z
}

function resizeForViewport(viewport: ViewportSize, persist = true): void {
  state.sideSplitRatio = normalizeSideSplitRatio(sharedSideSplitRatio, viewport)
  const workAreaBounds = { width: Math.max(240, viewport.width - 24), height: Math.max(240, viewport.height - 88) }
  for (const windowState of state.windows) {
    const layout = sharedLayouts.get(windowState.id)
    windowState.geometry = clampToViewport(layout?.geometry ?? windowState.geometry, viewport)
    windowState.snap = !windowState.pinned && !windowState.maximized && supportsSideWindowSnap(viewport) ? layout?.snap ?? null : null
    if (windowState.pinned) {
      const sourcePinned = layout?.pinnedGeometry ?? windowState.pinnedGeometry
      if (sourcePinned) {
        windowState.pinnedGeometry = clampPinnedWindowGeometry(sourcePinned, workAreaBounds)
      }
    }
  }
  if (persist) {
    // Viewport fitting is local presentation, not an explicit shared layout edit.
    const previous = applyingPreferences
    applyingPreferences = true
    try {
      persistWindows(defaultStorage())
      persistSideSplitRatio(defaultStorage())
    } finally { applyingPreferences = previous }
  }
}

function defaultViewport(): ViewportSize {
  return { width: window.innerWidth, height: window.innerHeight }
}

function defaultStorage(): StorageLike | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

/** Initialize from persistence. Called once on app boot. */
export function initializeDesktopMode(
  storage: StorageLike | undefined = defaultStorage(),
  viewport: ViewportSize = defaultViewport(),
): void {
  nextWindowId = 1
  nextZ = BASE_WINDOW_Z
  sizeDirtyWindowIds.clear()
  sharedLayouts.clear()
  state.windows.splice(0, state.windows.length)
  state.focusedId = 0
  state.mode = readPersistedMode(storage)
  state.sideSplitRatio = readPersistedSideSplitRatio(storage, viewport)
  sharedSideSplitRatio = readPersistedSideSplitRatio(storage, viewport, false)
  loadWindowPreferences(storage)
  const restored = readPersistedWindows(storage, viewport)
  if (restored.length) {
    state.windows.splice(0, state.windows.length, ...restored)
    // Reassign z values in insertion order so the last restored window is on top.
    let z = BASE_WINDOW_Z
    for (const windowState of state.windows) {
      windowState.z = z
      windowState.focusedId = windowState.id
      z += 1
    }
    nextZ = z
    // Restored IDs may be large; allocate a free small ID rather than overflowing
    // Number.MAX_SAFE_INTEGER or colliding with another restored window.
    nextWindowId = 1
    while (restored.some((item) => item.id === nextWindowId)) nextWindowId += 1
    state.focusedId = [...state.windows]
      .filter((windowState) => !windowState.minimized)
      .sort((a, b) => b.z - a.z)[0]?.id ?? 0
  }
}

function createDesktopMode() {
  const windows = computed(() => state.windows)

  function enterDesktop(): void {
    if (state.mode === 'desktop') return
    state.mode = 'desktop'
    resizeForViewport(defaultViewport())
    persistMode(defaultStorage())
  }

  function enterClassic(): void {
    if (state.mode === 'classic') return
    state.mode = 'classic'
    persistMode(defaultStorage())
  }

  function toggleMode(): void {
    if (state.mode === 'desktop') enterClassic()
    else enterDesktop()
  }

  /**
   * Open a window for a route path. `allowMultiple` governs whether the same
   * path may spawn more than one window; single-instance paths (terminal) focus
   * the existing window instead. Returns 0 when the bounded window limit is
   * reached; callers surface that state rather than silently closing user work.
   */
  function openWindow(path: string, titleKey: string, allowMultiple: boolean, navigateExisting = false): number {
    if (!allowMultiple) {
      const appPath = canonicalDesktopAppPath(path)
      const existing = state.windows.find(
        (windowState) => canonicalDesktopAppPath(windowState.path) === appPath,
      )
      if (existing) {
        const safeTitleKey = titleKeyForWindowPath(path)
        if (navigateExisting && safeTitleKey && isSafeWindowFullPath(path)) {
          existing.path = path
          existing.titleKey = safeTitleKey
        }
        existing.minimized = false
        bringToFront(existing.id)
        requestWindowReveal(existing.id)
        persistWindows(defaultStorage())
        return existing.id
      }
    }
    if (state.windows.length >= MAX_WINDOWS) return 0
    while (state.windows.some((item) => item.id === nextWindowId)) nextWindowId += 1
    const id = nextWindowId++
    nextZ += 1
    const geometry = cascadeGeometry(id, path)
    sharedLayouts.set(id, { geometry, snap: null, pinned: false, pinnedGeometry: null })
    state.windows.push({
      id,
      path,
      titleKey,
      geometry: clampToViewport(geometry, defaultViewport()),
      minimized: false,
      maximized: false,
      snap: null,
      z: nextZ,
      focusedId: id,
      pinned: false,
      pinnedGeometry: null,
      launchPending: true,
    })
    state.focusedId = id
    persistWindows(defaultStorage())
    return id
  }

  function cascadeGeometry(id: number, path: string): WindowGeometry {
    const index = state.windows.filter((windowState) => windowState.id !== id).length
    const viewport = compactViewport() ? desktopFallbackViewport : defaultViewport()
    ensureWindowPreferences()
    const preferencePath = windowPreferencePath(path)
    const preference = preferencePath ? windowPreferences.get(preferencePath) : undefined
    const defaults = findDesktopApp(path)?.windowSize
    return cascadePosition(index, viewport, preference?.width ?? defaults?.width, preference?.height ?? defaults?.height)
  }

  function closeWindow(id: number): void {
    const index = state.windows.findIndex((windowState) => windowState.id === id)
    if (index === -1) return
    commitWindowPreference(state.windows[index]!)
    sizeDirtyWindowIds.delete(id)
    state.windows.splice(index, 1)
    sharedLayouts.delete(id)
    if (state.focusedId === id) {
      const top = [...state.windows]
        .filter((windowState) => !windowState.minimized)
        .sort((a, b) => b.z - a.z)[0]
      state.focusedId = top?.id ?? 0
    }
    persistWindows(defaultStorage())
  }

  function consumeWindowLaunch(id: number): boolean {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target?.launchPending) return false
    target.launchPending = false
    return true
  }

  function minimizeWindow(id: number): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return
    target.minimized = true
    if (state.focusedId === id) {
      const top = [...state.windows]
        .filter((windowState) => windowState.id !== id && !windowState.minimized)
        .sort((a, b) => b.z - a.z)[0]
      state.focusedId = top?.id ?? 0
    }
    persistWindows(defaultStorage())
  }

  function restoreWindow(id: number): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return
    target.minimized = false
    bringToFront(id)
    requestWindowReveal(id)
    persistWindows(defaultStorage())
  }

  function toggleMinimized(id: number): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return
    if (target.minimized) restoreWindow(id)
    else minimizeWindow(id)
  }

  function toggleMaximize(id: number): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return
    if (target.pinned) {
      target.pinned = false
      target.pinnedGeometry = null
      target.maximized = true
      target.snap = null
      const layout = sharedLayouts.get(id)
      if (layout) {
        layout.pinned = false
        layout.pinnedGeometry = null
        layout.snap = null
      }
      bringToFront(id)
      persistWindows(defaultStorage())
      return
    }
    target.maximized = !target.maximized
    target.snap = null
    if (!compactViewport()) {
      const layout = sharedLayouts.get(id)
      if (layout) layout.snap = null
    }
    bringToFront(id)
    persistWindows(defaultStorage())
  }

  function pinWindow(
    id: number,
    pinnedGeometry: WindowGeometry,
    bounds: DesktopIconBounds = { width: Math.max(240, defaultViewport().width - 24), height: Math.max(240, defaultViewport().height - 88) },
  ): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target || compactViewport()) return
    const clamped = clampPinnedWindowGeometry(pinnedGeometry, bounds)
    target.pinned = true
    target.pinnedGeometry = clamped
    target.maximized = false
    target.snap = null
    target.minimized = false
    const layout = sharedLayouts.get(id)
    if (layout) {
      layout.pinned = true
      layout.pinnedGeometry = { ...clamped }
      layout.snap = null
    } else {
      sharedLayouts.set(id, {
        geometry: { ...target.geometry },
        snap: null,
        pinned: true,
        pinnedGeometry: { ...clamped },
      })
    }
    bringToFront(id)
    persistWindows(defaultStorage())
  }

  function unpinWindow(id: number, floatingGeometry?: WindowGeometry): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target || !target.pinned) return
    target.pinned = false
    target.pinnedGeometry = null
    target.minimized = false
    if (floatingGeometry) {
      target.geometry = clampToViewport(floatingGeometry, defaultViewport())
    }
    const layout = sharedLayouts.get(id)
    if (layout) {
      layout.pinned = false
      layout.pinnedGeometry = null
      if (floatingGeometry && !compactViewport()) {
        layout.geometry = { ...target.geometry }
      }
    }
    bringToFront(id)
    persistWindows(defaultStorage())
  }

  function updatePinnedGeometry(
    id: number,
    geometry: WindowGeometry,
    bounds: DesktopIconBounds,
    persist = true,
    resize?: { edge: 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'; startGeometry: WindowGeometry },
  ): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target || !target.pinned) return
    const previousWidth = target.pinnedGeometry?.width ?? target.geometry.width
    const previousHeight = target.pinnedGeometry?.height ?? target.geometry.height
    const clamped = resize
      ? clampPinnedWindowResize(resize.startGeometry, geometry, resize.edge, bounds)
      : clampPinnedWindowGeometry(geometry, bounds)
    target.pinnedGeometry = clamped
    const layout = sharedLayouts.get(id)
    if (layout && !compactViewport()) {
      const previousShared = layout.pinnedGeometry
      layout.pinned = true
      layout.pinnedGeometry = {
        ...clamped,
        width: clamped.width !== previousWidth ? clamped.width : (previousShared?.width ?? clamped.width),
        height: clamped.height !== previousHeight ? clamped.height : (previousShared?.height ?? clamped.height),
      }
    }
    if (clamped.width !== previousWidth || clamped.height !== previousHeight) {
      sizeDirtyWindowIds.add(id)
    }
    if (persist) {
      commitWindowPreference(target)
      persistWindows(defaultStorage())
    }
  }

  function commitPinnedGeometry(id: number): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target || !target.pinned) return
    commitWindowPreference(target)
    persistWindows(defaultStorage())
  }

  function focusWindow(id: number): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target || target.minimized) return
    if (state.focusedId === id) return
    bringToFront(id)
    persistWindows(defaultStorage())
  }

  function updateGeometry(id: number, geometry: WindowGeometry, persist = true): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return
    const previousWidth = target.geometry.width
    const previousHeight = target.geometry.height
    target.geometry = clampToViewport(geometry, defaultViewport())
    const layout = sharedLayouts.get(id)
    if (layout && !compactViewport()) {
      layout.geometry = {
        ...target.geometry,
        width: target.geometry.width !== previousWidth ? target.geometry.width : layout.geometry.width,
        height: target.geometry.height !== previousHeight ? target.geometry.height : layout.geometry.height,
      }
      layout.snap = target.snap
    }
    if (target.geometry.width !== previousWidth || target.geometry.height !== previousHeight) {
      sizeDirtyWindowIds.add(id)
    }
    if (persist) {
      commitWindowPreference(target)
      persistWindows(defaultStorage())
    }
  }

  function commitGeometry(id: number): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return
    commitWindowPreference(target)
    persistWindows(defaultStorage())
  }

  function setSideSplitRatio(
    ratio: number,
    persist = true,
    viewport: ViewportSize = defaultViewport(),
  ): void {
    state.sideSplitRatio = normalizeSideSplitRatio(ratio, viewport)
    if (persist && !compactViewport(viewport)) sharedSideSplitRatio = state.sideSplitRatio
    if (persist) persistSideSplitRatio(defaultStorage())
  }

  function commitSideSplitRatio(): void {
    if (!compactViewport()) sharedSideSplitRatio = state.sideSplitRatio
    persistSideSplitRatio(defaultStorage())
  }

  function snapWindow(id: number, snap: WindowSnapTarget): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return
    if (target.pinned) {
      target.pinned = false
      target.pinnedGeometry = null
      const layout = sharedLayouts.get(id)
      if (layout) {
        layout.pinned = false
        layout.pinnedGeometry = null
      }
    }
    if (snap === 'maximize') {
      target.maximized = true
      target.snap = null
    } else {
      if (!supportsSideWindowSnap(defaultViewport())) return
      target.maximized = false
      target.snap = snap
    }
    bringToFront(id)
    if (!compactViewport()) {
      const layout = sharedLayouts.get(id)
      if (layout) layout.snap = target.snap
    }
    persistWindows(defaultStorage())
  }

  function restoreWindowForDrag(id: number, geometry: WindowGeometry): WindowGeometry | undefined {
    const target = state.windows.find((windowState) => windowState.id === id)
    if (!target) return undefined
    target.maximized = false
    target.snap = null
    target.geometry = clampToViewport(geometry, defaultViewport())
    const layout = sharedLayouts.get(id)
    if (layout && !compactViewport()) {
      layout.geometry = { ...target.geometry, width: layout.geometry.width, height: layout.geometry.height }
      layout.snap = null
    }
    bringToFront(id)
    return target.geometry
  }

  function updateWindowRoute(id: number, path: string, titleKey: string): void {
    const target = state.windows.find((windowState) => windowState.id === id)
    const safeTitleKey = titleKeyForWindowPath(path)
    if (!target || !isSafeWindowFullPath(path) || !safeTitleKey || safeTitleKey !== titleKey) return
    if (target.path === path && target.titleKey === safeTitleKey) return
    target.path = path
    target.titleKey = safeTitleKey
    persistWindows(defaultStorage())
  }

  return {
    state: readonly(state),
    windows,
    focusedId: computed(() => state.focusedId),
    revealRequest: computed(() => state.revealRequest),
    sideSplitRatio: computed(() => state.sideSplitRatio),
    mode: computed(() => state.mode),
    enterDesktop,
    enterClassic,
    toggleMode,
    openWindow,
    closeWindow,
    consumeWindowLaunch,
    minimizeWindow,
    restoreWindow,
    toggleMinimized,
    toggleMaximize,
    pinWindow,
    unpinWindow,
    updatePinnedGeometry,
    commitPinnedGeometry,
    focusWindow,
    updateGeometry,
    commitGeometry,
    setSideSplitRatio,
    commitSideSplitRatio,
    snapWindow,
    restoreWindowForDrag,
    updateWindowRoute,
    resizeForViewport,
  }
}

// The window list and its controls belong to the desktop, not to each window.
const desktopMode = createDesktopMode()

export function useDesktopMode() {
  return desktopMode
}

export function resetDesktopModeForTest(): void {
  sharedLayouts.clear()
  sharedSideSplitRatio = DEFAULT_SIDE_SPLIT_RATIO
  state.mode = 'classic'
  state.windows.splice(0, state.windows.length)
  state.focusedId = 0
  state.sideSplitRatio = DEFAULT_SIDE_SPLIT_RATIO
  state.revealRequest = { id: 0, seq: 0 }
  nextWindowId = 1
  nextZ = BASE_WINDOW_Z
  windowPreferences.clear()
  sizeDirtyWindowIds.clear()
  windowPreferencesLoaded = false
  windowPreferencesStorage = undefined
}
