import { useDesktopMode } from '@/stores/desktopMode'
import desktopCSS from '@/styles/desktopShell.css?url'
import { createLazyModuleLoader } from './lazyModuleLoader'
import { allowRouteWarmup, loadPanelShell, prefetchClassicRoute } from './navigation'

// Only bundled components. The router still waits for the session and preferences before mounting.
export function warmPanel(path: string): void {
  if (!allowRouteWarmup()) return
  void loadPanelShell().catch(() => undefined)
  void prefetchClassicRoute(path)
}

// The chunk preloader remembers failed CSS URLs. Use a fresh link per attempt
// and bound both requests, since the boot recovery timer has already stopped.
const desktop = createLazyModuleLoader({ desktop: requestDesktop })

async function requestDesktop() {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = desktopCSS
  const styles = new Promise<void>((resolve, reject) => {
    link.onload = () => resolve()
    link.onerror = () => reject(new Error('Desktop styles failed to load'))
    document.head.append(link)
  })
  let timer: number | undefined
  try {
    const [view] = await Promise.race([
      Promise.all([import('@/components/desktop/DesktopView.vue'), styles]),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('Desktop load timed out')), 12_000)
      }),
    ])
    return view
  } catch (error) {
    link.remove()
    throw error
  } finally {
    window.clearTimeout(timer)
    link.onload = link.onerror = null
  }
}

export function loadDesktopView() {
  return desktop.load('desktop')
}

export function warmRestoredDesktop(): void {
  if (useDesktopMode().mode.value !== 'desktop' || !allowRouteWarmup()) return
  void desktop.prefetch('desktop')
}
