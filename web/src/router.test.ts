// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'

const warm = vi.fn()
const warmRestoredDesktop = vi.fn()
const restore = vi.fn<() => Promise<boolean>>()
const state = { checked: true, authenticated: true, setupRequired: false }
const component = { render: () => null }
const shell = vi.fn(async () => ({ default: component }))
vi.mock('@/lib/navigationWarmup', () => ({ warmPanel: warm, warmRestoredDesktop }))
vi.mock('@/lib/navigation', async (original) => ({
  ...await original<typeof import('@/lib/navigation')>(),
  loadPanelShell: shell,
  loadClassicRoute: async () => ({ default: component }),
}))
vi.mock('@/stores/session', () => ({ useSession: () => ({ state, restorePreferences: restore }) }))
vi.mock('@/views/FileShareView.vue', () => ({ default: component }))
vi.mock('@/lib/navigationScroll', () => ({ resolveNavigationScroll: () => false }))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  state.authenticated = true
  state.setupRequired = false
  restore.mockResolvedValue(true)
})

it('only warms the first authenticated path and waits for preferences before entering it', async () => {
  const { router } = await import('./router')
  let ready!: (value: boolean) => void
  restore.mockReturnValueOnce(new Promise<boolean>((resolve) => { ready = resolve }))
  const start = router.push('/settings?tab=appearance#top')
  await vi.waitFor(() => expect(warm).toHaveBeenCalledWith('/settings'))
  expect(restore).toHaveBeenCalledBefore(warm)
  expect(shell).not.toHaveBeenCalled()
  expect(warmRestoredDesktop).not.toHaveBeenCalled()
  ready(true)
  await start
  expect(router.currentRoute.value.path).toBe('/settings')
  await router.push('/apps')
  expect(warm).toHaveBeenCalledTimes(1)
  expect(warmRestoredDesktop).toHaveBeenCalledTimes(1)
})

it('still redirects if the session changes during preferences sync', async () => {
  const { router } = await import('./router')
  restore.mockImplementationOnce(async () => {
    state.authenticated = false
    return false
  })
  await router.push('/apps?tab=installed')
  expect(warmRestoredDesktop).not.toHaveBeenCalled()
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.redirect).toBe('/apps?tab=installed')
  expect(shell).not.toHaveBeenCalled()
})

it.each([
  ['/files', false, false, 'login'],
  ['/settings', true, true, 'setup'],
  ['/share/file/public', true, false, 'file-share'],
] as const)('skips panel warmup on %s before access', async (path, authenticated, setupRequired, name) => {
  const { router } = await import('./router')
  Object.assign(state, { authenticated, setupRequired })
  await router.push(path)
  expect(router.currentRoute.value.name).toBe(name)
  expect(warm).not.toHaveBeenCalled()
  expect(warmRestoredDesktop).not.toHaveBeenCalled()
  expect(shell).not.toHaveBeenCalled()
  expect(restore).not.toHaveBeenCalled()
})
