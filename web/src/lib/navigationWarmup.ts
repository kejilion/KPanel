import { useDesktopMode } from '@/stores/desktopMode'
import { loadDesktopStyles } from './desktopStyles'
import { allowRouteWarmup, loadPanelShell, prefetchClassicRoute } from './navigation'

// Only bundled components. The router still waits for the session and preferences before mounting.
export function warmPanel(path: string): void {
  if (!allowRouteWarmup()) return
  void loadPanelShell().catch(() => undefined)
  void prefetchClassicRoute(path)
}

export async function loadDesktopView() {
  const [view] = await Promise.all([import('@/components/desktop/DesktopView.vue'), loadDesktopStyles()])
  return view
}

export function warmRestoredDesktop(): void {
  if (useDesktopMode().mode.value !== 'desktop' || !allowRouteWarmup()) return
  void loadDesktopView().catch(() => undefined)
}
