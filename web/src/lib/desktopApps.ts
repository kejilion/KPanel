import type { Component } from 'vue'
import {
  Activity,
  Globe2,
  BookOpen,
  Boxes,
  Bot,
  ClipboardList,
  Clapperboard,
  Container,
  Folder,
  HeartPulse,
  Images,
  Music2,
  LayoutDashboard,
  ListTree,
  Megaphone,
  Network,
  Monitor,
  Settings,
  SquareTerminal,
  Store,
} from '@lucide/vue'
import type { MessageKey } from '@/i18n/messages/zh-CN'
import SystemCenterIcon from '@/components/icons/SystemCenterIcon.vue'

/**
 * Desktop application catalogue. Includes the primary navigation pages and
 * desktop-first system utilities. The terminal is a single-instance app
 * (opening it twice focuses the existing window).
 */

export interface DesktopApp {
  path: string
  labelKey: MessageKey
  icon: Component
  /** Native artwork used by desktop tiles, windows, and the taskbar. */
  desktopIconURL?: string
  allowMultiple: boolean
  /** App-tile gradient so each icon reads like a distinct application. */
  gradient: [string, string]
  /** First-open window size for content-heavy pages; a remembered size still wins. */
  windowSize?: { width: number; height: number }
}

function artworkName(path: string): string {
  return path.slice(1).replaceAll('-', '')
}

function launcher<Path extends string>(
  path: Path,
  labelKey: MessageKey,
  icon: Component,
  gradient: DesktopApp['gradient'],
  { artwork = 1, allowMultiple = false, ...options }: {
    artwork?: number
    allowMultiple?: boolean
    windowSize?: DesktopApp['windowSize']
  } = {},
): DesktopApp & { path: Path } {
  return {
    path, labelKey, icon, gradient, allowMultiple, ...options,
    desktopIconURL: `/desktop-icons/${artworkName(path)}-kpanel-flat-v${artwork}.webp`,
  }
}

// Order is significant for the default desktop grid.
const launchers = [
  launcher('/overview', 'route.overview', LayoutDashboard, ['#2dd4bf', '#0f766e']),
  launcher('/monitoring', 'route.monitoring', Activity, ['#38bdf8', '#0369a1'], {
    artwork: 3,
  }),
  launcher('/processes', 'route.processes', ListTree, ['#fb923c', '#c2410c'], {
    artwork: 3,
  }),
  launcher('/ai', 'route.ai', Bot, ['#a78bfa', '#6d28d9'], {
    allowMultiple: true,
  }),
  launcher('/sites', 'route.sites', Boxes, ['#60a5fa', '#1d4ed8']),
  launcher('/apps', 'route.apps', Store, ['#fbbf24', '#d97706']),
  launcher('/docker', 'route.docker', Container, ['#22d3ee', '#0369a1']),
  launcher('/files', 'route.files', Folder, ['#facc15', '#ca8a04']),
  launcher('/music', 'route.music', Music2, ['#fb7185', '#7c3aed'], {
    artwork: 2,
    windowSize: { width: 1050, height: 740 },
  }),
  launcher('/gallery', 'route.gallery', Images, ['#f472b6', '#be185d'], {
    artwork: 2,
  }),
  launcher('/cinema', 'route.cinema', Clapperboard, ['#5eead4', '#164e63'], {
    artwork: 3,
    windowSize: { width: 1120, height: 780 },
  }),
  launcher('/terminal', 'route.terminal', SquareTerminal, ['#94a3b8', '#1e293b']),
  launcher('/diagnostics', 'route.diagnostics', HeartPulse, ['#fb7185', '#be123c']),
  launcher('/cluster', 'route.cluster', Network, ['#818cf8', '#4338ca']),
  launcher('/system', 'route.systemCenter', SystemCenterIcon, ['#8b5cf6', '#4338ca']),
  launcher('/activity', 'route.activity', ClipboardList, ['#34d399', '#047857']),
  launcher('/settings', 'route.settings', Settings, ['#cbd5e1', '#64748b']),
  launcher('/guides', 'route.guides', BookOpen, ['#60a5fa', '#2563eb']),
  launcher('/offers', 'route.offers', Megaphone, ['#fdba74', '#c2410c'], {
    windowSize: { width: 1200, height: 820 },
  }),
  launcher('/virtual-machines', 'route.virtualMachines', Monitor, ['#6765d9', '#35316f'], {
    artwork: 2,
    windowSize: { width: 1080, height: 760 },
  }),
  launcher('/browser', 'route.browser', Globe2, ['#38bdf8', '#2563eb'], {
    artwork: 2,
    windowSize: { width: 1100, height: 760 },
  }),
]

export const desktopApps: DesktopApp[] = launchers
type LauncherPath = typeof launchers[number]['path']
const byPath = new Map<string, DesktopApp>(desktopApps.map(app => [app.path, app]))

export function launcherFor(path: LauncherPath): DesktopApp {
  return byPath.get(path)!
}

export function desktopArtworkName(path: string): string | undefined {
  return byPath.has(path) ? artworkName(path) : undefined
}

const sidebarOrder: LauncherPath[] = [
  '/overview', '/ai', '/sites', '/apps', '/docker', '/virtual-machines',
  '/files', '/terminal', '/diagnostics', '/cluster', '/activity', '/settings',
]

export const classicNavigation = sidebarOrder.map(to => {
  const { icon, labelKey } = launcherFor(to)
  return { to, icon, labelKey }
})

/** Workspace keys of fixed desktop entries; every system icon can be hidden. */
export const removableDesktopAppKeys: ReadonlySet<string> = new Set(
  desktopApps.map((app) => `nav:${app.path}`),
)

/** Taskbar metadata for dynamic per-application script terminal windows. */
export const desktopScriptApp: DesktopApp = {
  path: '/app-script',
  labelKey: 'desktop.scriptWindowTitle',
  icon: SquareTerminal,
  allowMultiple: false,
  gradient: ['#64748b', '#0f172a'],
}

/** Command shortcuts use the same desktop window chrome as script management. */
export const desktopCommandApp: DesktopApp = {
  path: '/command-shortcut',
  labelKey: 'desktop.shortcutTypeCommand',
  icon: SquareTerminal,
  allowMultiple: false,
  gradient: ['#64748b', '#0f172a'],
}

/** Neutral gradient for windows whose app is not in the catalogue. */
export const DEFAULT_WINDOW_GRADIENT: [string, string] = ['#a78bfa', '#6d28d9']

export function desktopRoutePath(fullPath: string): string {
  const queryIndex = fullPath.indexOf('?')
  const hashIndex = fullPath.indexOf('#')
  const end = [queryIndex, hashIndex]
    .filter((index) => index >= 0)
    .reduce((minimum, index) => Math.min(minimum, index), fullPath.length)
  return fullPath.slice(0, end)
}

export function canonicalDesktopAppPath(path: string): string {
  path = desktopRoutePath(path)
  if (path === '/settings/guides') return '/guides'
  if (path === '/sites/environment' || path === '/sites/monitor') return '/sites'
  if (path.startsWith('/ai/s/')) return '/ai'
  if (path === '/jobs' || path === '/audit') return '/activity'
  return path
}

export function findDesktopApp(path: string): DesktopApp | undefined {
  const appPath = canonicalDesktopAppPath(path)
  if (/^\/app-script\/[A-Za-z0-9_-]{1,128}$/.test(appPath)) return desktopScriptApp
  if (/^\/command-shortcut\/[a-f0-9]{32}$/.test(appPath)) return desktopCommandApp
  return byPath.get(appPath)
}
