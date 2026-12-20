import { allowRouteWarmup, loadPanelShell, prefetchClassicRoute } from './navigation'

// Only bundled components. The router still waits for the session and preferences before mounting.
export function warmPanel(path: string): void {
  if (!allowRouteWarmup()) return
  void loadPanelShell().catch(() => undefined)
  void prefetchClassicRoute(path)
}
