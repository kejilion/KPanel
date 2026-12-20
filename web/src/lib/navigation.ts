import type { Component } from 'vue'
import { reactive } from 'vue'
import type { MessageKey } from '@/i18n/messages/zh-CN'
import { createLazyModuleLoader } from './lazyModuleLoader'
import { launcherFor } from './desktopApps'

interface RouteViewModule {
  default: Component
}

// Only these entries become authenticated shell routes. Public routes keep explicit guards.
const panelViews = {
  '/browser': () => import('@/views/WebBrowserView.vue'),
  '/virtual-machines': () => import('@/views/VirtualMachinesView.vue'),
  '/overview': () => import('@/views/OverviewView.vue'),
  '/system': () => import('@/views/SystemCenterView.vue'),
  '/monitoring': () => import('@/views/MonitoringView.vue'),
  '/processes': () => import('@/views/ProcessManagerView.vue'),
  '/cluster': () => import('@/views/ClusterView.vue'),
  '/sites/monitor': () => import('@/views/SiteMonitoringView.vue'),
  '/sites': () => import('@/views/SitesView.vue'),
  '/sites/environment': () => import('@/views/EnvironmentView.vue'),
  '/apps': () => import('@/views/AppsView.vue'),
  '/files': () => import('@/views/FilesView.vue'),
  '/music': () => import('@/views/MusicView.vue'),
  '/cinema': () => import('@/views/CinemaView.vue'),
  '/gallery': () => import('@/views/GalleryView.vue'),
  '/offers': () => import('@/views/OffersView.vue'),
  '/terminal': () => import('@/views/TerminalView.vue'),
  '/diagnostics': () => import('@/views/DiagnosticsView.vue'),
  '/docker': () => import('@/views/DockerView.vue'),
  '/activity': () => import('@/views/ActivityView.vue'),
  '/settings': () => import('@/views/SettingsView.vue'),
  '/guides': () => import('@/views/SettingsGuidesView.vue'),
}

function panelTitle(path: keyof typeof panelViews): MessageKey {
  if (path === '/sites/monitor') return 'route.siteMonitoring'
  if (path === '/sites/environment') return 'route.environment'
  return launcherFor(path).labelKey
}

const panelPaths = Object.keys(panelViews) as (keyof typeof panelViews)[]
export const panelPages = panelPaths.map((path) => ({
  path,
  name: path.slice(1).replaceAll('/', '-'),
  titleKey: panelTitle(path),
}))

const routeViewLoaders = {
  ...panelViews,
  '/setup': () => import('@/views/SetupView.vue'),
  '/login': () => import('@/views/LoginView.vue'),
}

export type NavigationRoutePath = keyof typeof routeViewLoaders

export const loadPanelShell = () => import('@/components/layout/AppShell.vue')

export function allowRouteWarmup(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType ?? '')
}

const routeViews = createLazyModuleLoader<NavigationRoutePath, RouteViewModule>(routeViewLoaders)
// The classic split workspace imports FilesView itself. Load its graph once, in parallel.
// Desktop windows continue to use the standalone FilesView.
const splitFiles = createLazyModuleLoader({ files: () => import('@/components/files/FilesSplitWorkspace.vue') })

export const routeNavigationState = reactive({
  pending: false,
  targetPath: '',
  failureSequence: 0,
})

export function loadNavigationRoute(path: NavigationRoutePath): Promise<RouteViewModule> {
  return routeViews.load(path)
}

export function prefetchNavigationRoute(path: string): Promise<boolean> {
  if (!Object.hasOwn(routeViewLoaders, path)) return Promise.resolve(false)
  return routeViews.prefetch(path as NavigationRoutePath)
}

export function loadClassicRoute(path: NavigationRoutePath): Promise<RouteViewModule> {
  return path === '/files' ? splitFiles.load('files') : loadNavigationRoute(path)
}

export function prefetchClassicRoute(path: string): Promise<boolean> {
  return path === '/files' ? splitFiles.prefetch('files') : prefetchNavigationRoute(path)
}

export function beginRouteNavigation(path: string): void {
  routeNavigationState.pending = true
  routeNavigationState.targetPath = path
}

export function finishRouteNavigation(path: string): void {
  if (routeNavigationState.targetPath !== path) return
  routeNavigationState.pending = false
  routeNavigationState.targetPath = ''
}

export function failRouteNavigation(path: string): void {
  if (routeNavigationState.targetPath !== path) return
  routeNavigationState.pending = false
  routeNavigationState.targetPath = ''
  routeNavigationState.failureSequence += 1
}
