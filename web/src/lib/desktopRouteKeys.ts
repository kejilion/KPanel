import type { InjectionKey, Ref } from 'vue'
import type { Router, RouteLocationNormalizedLoaded } from 'vue-router'
import type { DesktopBrowserHistory } from '@/lib/desktopBrowserHistory'
import { routeLocationKey, routerKey, routerViewLocationKey } from 'vue-router'

/**
 * Typed handles to vue-router's internal injection keys.
 *
 * These keys are imported by name from the same module specifier the rest of
 * the app uses, so they are the same module instance in dev and prod. Desktop
 * windows provide overrides under these keys so a window's page resolves
 * `useRoute()` / `useRouter()` / `RouterView` against the window's own
 * in-memory router instead of the app router.
 */

export const windowRouterKey = routerKey as InjectionKey<Router>
export const windowRouteKey = routeLocationKey as InjectionKey<RouteLocationNormalizedLoaded>
export const windowRouterViewKey = routerViewLocationKey as InjectionKey<unknown>

/** Whether a desktop window is both focused and visible. */
export const desktopWindowActiveKey = Symbol('desktop-window-active') as InjectionKey<Readonly<Ref<boolean>>>

/**
 * Whether a desktop window is on screen (not minimized or closing), focused or
 * not. Live views such as terminals keep streaming in unfocused windows that
 * the user can still see, and pause only when this turns false.
 */
export const desktopWindowVisibleKey = Symbol('desktop-window-visible') as InjectionKey<Readonly<Ref<boolean>>>

/** Consume the one-time launch intent of a newly opened window, never a restored window. */
export const desktopWindowLaunchKey = Symbol('desktop-window-launch') as InjectionKey<() => boolean>

/** Stable within a restored desktop window; sessionStorage keeps tabs separate. */
export const desktopWindowIdentityKey = Symbol('desktop-window-identity') as InjectionKey<string>

/** Title supplied by the mounted page and its resolved session target. */
export const desktopWindowTitleKey = Symbol('desktop-window-title') as InjectionKey<(title?: string) => void>

/** Optional page controls integrated into the owning window's title bar. */
export const desktopWindowTitlebarTargetKey = Symbol('desktop-window-titlebar-target') as InjectionKey<Readonly<Ref<HTMLElement | undefined>>>

/** Request the owning desktop window to close through its registered guards. */
export const desktopWindowCloseKey = Symbol('desktop-window-close') as InjectionKey<() => Promise<void>>

import type { DesktopIconBounds } from '@/lib/desktopIconLayout'
import type { WindowGeometry } from '@/lib/desktopWindowGeometry'

/** Native document-history bridge shared by all independent desktop windows. */
export const desktopBrowserHistoryKey = Symbol(
  'desktop-browser-history',
) as InjectionKey<DesktopBrowserHistory>

export interface DesktopWindowPinController {
  /** Whether wide desktop pinning is available on the current viewport. */
  canPinToDesktop: Readonly<Ref<boolean>>
  /** Current scrollable work area bounds in CSS pixels. */
  getWorkAreaBounds: () => DesktopIconBounds
  /** Current vertical scroll offset of the desktop work area. */
  getScrollTop: () => number
  /** Toggle pin/unpin with collision-free placement and smooth visual focus. */
  togglePin: (windowId: number, windowElement: HTMLElement | undefined) => void
  /** Cancel any in-flight smooth scroll, FLIP transition, snap settle, or arrival emphasis for a window. */
  cancelPinEffects: (windowId: number) => void
  /** Subscribe to manual scroll changes on the desktop work area during a pinned drag. */
  subscribeScroll: (listener: () => void) => () => void
  /** Drive edge auto-scrolling while dragging a pinned window near work-area bounds. */
  updatePinnedDragEdge: (clientY: number | null, onScroll: () => void) => void
  /** Show or hide the live desktop-grid snap guide while moving or resizing a pinned window. */
  updatePinnedSnapPreview: (windowId: number, geometry: WindowGeometry | null) => void
  /** Briefly animate a pinned window settling into its snapped desktop grid slot. */
  settlePinnedWindow: (windowId: number) => void
  /** Stop edge auto-scrolling and release any temporary extra drag surface. */
  finishPinnedDrag: () => void
  /** Window id currently playing a brief arrival emphasis after smooth focus. */
  arrivingWindowId: Readonly<Ref<number>>
  /** Window ids currently running a pin/unpin FLIP transform transition. */
  transitioningWindowIds: Readonly<Ref<ReadonlySet<number>>>
  /** Window ids briefly gliding into a snapped desktop grid slot after drag/resize release. */
  settlingWindowIds: Readonly<Ref<ReadonlySet<number>>>
}

/** Coordinates pinning/unpinning desktop windows onto the scrollable desktop surface. */
export const desktopWindowPinControllerKey = Symbol(
  'desktop-window-pin-controller',
) as InjectionKey<DesktopWindowPinController>

export interface DesktopWindowCloseGuardRegistry {
  register: (guard: () => boolean | Promise<boolean>) => () => void
}

/** Register page-specific checks that must pass before a desktop window closes. */
export const desktopWindowCloseGuardKey = Symbol(
  'desktop-window-close-guard',
) as InjectionKey<DesktopWindowCloseGuardRegistry>

export interface DesktopCloseGuardCoordinator {
  register: (scope: number | string, guard: () => boolean | Promise<boolean>) => () => void
  checkAll: () => Promise<boolean>
}

const applicationCloseGuards = new Map<number | string, Set<() => boolean | Promise<boolean>>>()

/**
 * Shared close coordinator for both the classic RouterView and desktop
 * windows. Keeping it outside DesktopView lets AppShell protect unsaved work
 * before it unmounts the classic view while entering desktop mode.
 */
export const desktopCloseGuardCoordinator: DesktopCloseGuardCoordinator = {
  register(scope, guard) {
    const guards = applicationCloseGuards.get(scope) ?? new Set()
    guards.add(guard)
    applicationCloseGuards.set(scope, guards)
    return () => {
      guards.delete(guard)
      if (!guards.size) applicationCloseGuards.delete(scope)
    }
  },
  async checkAll() {
    for (const guards of applicationCloseGuards.values()) {
      for (const guard of [...guards]) {
        if (!(await guard())) return false
      }
    }
    return true
  },
}

export const desktopCloseGuardCoordinatorKey = Symbol(
  'desktop-close-guard-coordinator',
) as InjectionKey<DesktopCloseGuardCoordinator>
