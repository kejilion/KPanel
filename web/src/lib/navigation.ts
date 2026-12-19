import type { Component } from 'vue'
import { reactive } from 'vue'
import type { MessageKey } from '@/i18n/messages/zh-CN'
import { createLazyModuleLoader } from './lazyModuleLoader'

interface RouteViewModule {
  default: Component
}

function page(titleKey: MessageKey, load: () => Promise<RouteViewModule>) {
  return Object.assign(load, { titleKey })
}

// Only these entries become authenticated shell routes. Public routes keep explicit guards.
const panelViews = {
  '/browser': page('route.browser', () => import('@/views/WebBrowserView.vue')),
  '/virtual-machines': page('route.virtualMachines', () => import('@/views/VirtualMachinesView.vue')),
  '/overview': page('route.overview', () => import('@/views/OverviewView.vue')),
  '/system': page('route.systemCenter', () => import('@/views/SystemCenterView.vue')),
  '/monitoring': page('route.monitoring', () => import('@/views/MonitoringView.vue')),
  '/processes': page('route.processes', () => import('@/views/ProcessManagerView.vue')),
  '/cluster': page('route.cluster', () => import('@/views/ClusterView.vue')),
  '/sites/monitor': page('route.siteMonitoring', () => import('@/views/SiteMonitoringView.vue')),
  '/sites': page('route.sites', () => import('@/views/SitesView.vue')),
  '/sites/environment': page('route.environment', () => import('@/views/EnvironmentView.vue')),
  '/apps': page('route.apps', () => import('@/views/AppsView.vue')),
  '/files': page('route.files', () => import('@/views/FilesView.vue')),
  '/music': page('route.music', () => import('@/views/MusicView.vue')),
  '/cinema': page('route.cinema', () => import('@/views/CinemaView.vue')),
  '/gallery': page('route.gallery', () => import('@/views/GalleryView.vue')),
  '/offers': page('route.offers', () => import('@/views/OffersView.vue')),
  '/terminal': page('route.terminal', () => import('@/views/TerminalView.vue')),
  '/diagnostics': page('route.diagnostics', () => import('@/views/DiagnosticsView.vue')),
  '/docker': page('route.docker', () => import('@/views/DockerView.vue')),
  '/activity': page('route.activity', () => import('@/views/ActivityView.vue')),
  '/settings': page('route.settings', () => import('@/views/SettingsView.vue')),
  '/guides': page('route.guides', () => import('@/views/SettingsGuidesView.vue')),
}

const panelPaths = Object.keys(panelViews) as (keyof typeof panelViews)[]
export const panelPages = panelPaths.map((path) => ({
  path,
  name: path.slice(1).replaceAll('/', '-'),
  titleKey: panelViews[path].titleKey,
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
