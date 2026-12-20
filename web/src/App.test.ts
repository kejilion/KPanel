// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from './App.vue'
import { resetLocaleForTest, setLocale, t } from '@/i18n'
import { initializeDesktopMode, resetDesktopModeForTest, useDesktopMode } from '@/stores/desktopMode'
import { useSession } from '@/stores/session'
import { applySiteBranding } from '@/stores/branding'
import { useMusicPlayer } from '@/stores/musicPlayer'
import type { Track } from '@/lib/music'

vi.mock('@/i18n/phrase', () => ({
  usePhraseCatalog: vi.fn(),
  installPhraseLocalization: () => () => {},
}))
vi.mock('@/components/feedback/ToastHost.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/components/music/MusicMiniPlayer.vue', () => ({ default: { template: '<div data-player />' } }))

let wrapper: VueWrapper | undefined

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/overview', component: { template: '<div />' }, meta: { titleKey: 'route.overview' } },
      { path: '/settings', component: { template: '<div />' }, meta: { titleKey: 'route.settings' } },
      { path: '/login', component: { template: '<div />' }, meta: { titleKey: 'route.login', public: true } },
    ],
  })
  await router.push(path)
  await router.isReady()
  wrapper = mount(App, { global: { plugins: [router] } })
  await nextTick()
  return router
}

describe('browser tab title', () => {
  beforeEach(() => {
    resetDesktopModeForTest()
    resetLocaleForTest()
    window.localStorage.clear()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    document.title = ''
    useSession().state.authenticated = false
    useSession().state.user = undefined
  })

  it('follows the active mode, while public pages keep their route title', async () => {
    const router = await mountAt('/overview')
    expect(document.title).toBe('概览 · KPanel')

    const desktop = useDesktopMode()
    desktop.enterDesktop()
    await nextTick()
    expect(document.title).toBe('桌面模式 · KPanel')

    await router.push('/settings')
    expect(document.title).toBe('桌面模式 · KPanel')

    await setLocale('en-US', false)
    await nextTick()
    expect(document.title).toBe('Desktop mode · KPanel')

    await router.push('/login')
    expect(document.title).toBe(`${t('route.login')} · KPanel`)

    await router.push('/overview')
    desktop.enterClassic()
    await nextTick()
    expect(document.title).toBe(`${t('route.overview')} · KPanel`)
  })

  it('updates and restores the site icon without reassigning it on navigation', async () => {
    const link = document.createElement('link')
    link.rel = 'icon'
    link.href = '/panel.svg'
    link.type = 'image/svg+xml'
    link.setAttribute('sizes', '64x64')
    document.head.append(link)
    const changed = vi.fn()
    const changes = new MutationObserver(changed)
    try {
      const router = await mountAt('/overview')
      const icon = 'data:image/png;base64,AAAA'
      applySiteBranding({ name: 'Local', icon })
      await nextTick()
      expect(link.href).toBe(icon)
      expect(link.hasAttribute('sizes')).toBe(false)
      changes.observe(link, { attributes: true })
      await router.push('/settings')
      expect(changed).not.toHaveBeenCalled()
      changes.disconnect()
      applySiteBranding()
      await nextTick()
      expect(link.getAttribute('sizes')).toBe('64x64')
      expect(link.type).toBe('image/svg+xml')
      expect(link.href).toMatch(/\/panel\.svg$/)
    } finally {
      changes.disconnect()
      link.remove()
      applySiteBranding()
    }
  })

  it('uses the desktop title after restoring the saved mode', async () => {
    useDesktopMode().enterDesktop()
    resetDesktopModeForTest()
    initializeDesktopMode()
    await mountAt('/settings')
    expect(document.title).toBe('桌面模式 · KPanel')
  })
  it('scans local storage once per login or reconnect for all pending cleanup queues', async () => {
    const session = useSession()
    session.state.user = { id: 'one', username: 'one' }
    window.localStorage.setItem('kpanel:pending-terminal-closes:other:' + 'a'.repeat(64), '1')
    window.localStorage.setItem('kpanel:pending-app-job-stops:other:job', '1')
    window.localStorage.setItem('unrelated', 'data')
    await mountAt('/overview')
    const count = window.localStorage.length
    const key = vi.spyOn(Storage.prototype, 'key')
    try {
      session.state.authenticated = true
      expect(key).toHaveBeenCalledTimes(count)
      key.mockClear()
      window.dispatchEvent(new Event('online'))
      expect(key).toHaveBeenCalledTimes(count)
      key.mockClear()
      session.state.authenticated = false
      window.dispatchEvent(new Event('online'))
      expect(key).not.toHaveBeenCalled()
    } finally { key.mockRestore() }
  })

  it('retains the listening session across navigation and releases it when authentication ends', async () => {
    const session = useSession(), music = useMusicPlayer()
    session.state.user = { id: 'listener', username: 'listener' }; session.state.authenticated = true
    const router = await mountAt('/overview')
    expect(wrapper!.find('[data-player]').exists()).toBe(false)
    music.state.current = { title: 'Listening', hostId: '' } as Track
    await router.push('/settings')
    expect(wrapper!.find('[data-player]').exists()).toBe(true)
    expect(music.state.current?.title).toBe('Listening')
    session.state.authenticated = false
    expect(music.state.current).toBeUndefined()
  })
  it('releases the listening session before another user takes over', async () => {
    const session = useSession(), music = useMusicPlayer()
    session.state.user = { id: 'one', username: 'one' }; session.state.authenticated = true
    await mountAt('/overview')
    music.state.current = { title: 'Private listening', hostId: '' } as Track
    session.state.user = { id: 'two', username: 'two' }
    expect(music.state.current).toBeUndefined()
  })
})
