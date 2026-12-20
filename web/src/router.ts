import { createRouter, createWebHistory, START_LOCATION } from 'vue-router'
import { warmPanel, warmRestoredDesktop } from '@/lib/navigationWarmup'
import {
  beginRouteNavigation,
  failRouteNavigation,
  finishRouteNavigation,
  loadClassicRoute,
  loadPanelShell,
  panelPages,
} from '@/lib/navigation'
import { resolveNavigationScroll } from '@/lib/navigationScroll'
import { useSession } from '@/stores/session'
import type { MessageKey } from '@/i18n/messages/zh-CN'

declare module 'vue-router' {
  interface RouteMeta {
    titleKey?: MessageKey
    public?: boolean
    guestOnly?: boolean
    skipSessionCheck?: boolean
  }
}

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, from, savedPosition) => resolveNavigationScroll(to.path, from.path, savedPosition),
  routes: [
    {
      path: '/setup',
      name: 'setup',
      component: () => loadClassicRoute('/setup'),
      meta: { titleKey: 'route.setup', public: true, guestOnly: true },
    },
    {
      path: '/login',
      name: 'login',
      component: () => loadClassicRoute('/login'),
      meta: { titleKey: 'route.login', public: true, guestOnly: true },
    },
    {
      path: '/share/file/:token',
      name: 'file-share',
      component: () => import('@/views/FileShareView.vue'),
      meta: { titleKey: 'route.fileShare', public: true, skipSessionCheck: true },
    },
    {
      path: '/share/:token',
      name: 'cluster-share',
      component: () => import('@/views/ClusterShareView.vue'),
      meta: { titleKey: 'route.clusterShare', public: true, skipSessionCheck: true },
    },
    {
      path: '/',
      component: loadPanelShell,
      children: [
        { path: '', redirect: '/overview' },
        ...panelPages.map(({ path, name, titleKey }) => ({
          path: path.slice(1),
          name,
          component: () => loadClassicRoute(path),
          meta: { titleKey },
        })),
        {
          path: 'ai',
          name: 'ai',
          component: () => import('@/views/AiView.vue'),
          meta: { titleKey: 'route.ai' },
        },
        {
          path: 'ai/s/:sessionId',
          name: 'ai-session',
          component: () => import('@/views/AiView.vue'),
          meta: { titleKey: 'route.ai' },
        },
        {
          path: 'jobs',
          redirect: { path: '/activity', query: { tab: 'jobs' } },
        },
        {
          path: 'audit',
          redirect: { path: '/activity', query: { tab: 'audit' } },
        },
        {
          path: 'settings/guides',
          redirect: '/guides',
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/overview' },
  ],
})

router.beforeEach(async (to, from) => {
  beginRouteNavigation(to.path)
  if (to.meta.skipSessionCheck) return true
  const session = useSession()
  if (!session.state.checked) await session.refresh()

  if (session.state.setupRequired) {
    return to.name === 'setup' ? true : { name: 'setup' }
  }

  if (to.name === 'setup') {
    return session.state.authenticated ? { name: 'overview' } : { name: 'login' }
  }

  if (!to.meta.public && !session.state.authenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (session.state.authenticated && (!to.meta.public || to.meta.guestOnly)) {
    const restored = session.restorePreferences()
    const initialPanel = from === START_LOCATION && !to.meta.public
    if (initialPanel) warmPanel(to.path)
    if (!(await restored)) return { name: 'login', query: { redirect: to.fullPath } }
    if (initialPanel) warmRestoredDesktop()
  }

  if (to.meta.guestOnly && session.state.authenticated) {
    return { name: 'overview' }
  }

  return true
})

router.afterEach((to) => {
  finishRouteNavigation(to.path)
})

router.onError((_error, to) => {
  failRouteNavigation(to.path)
})
