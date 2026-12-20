// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { loadDesktopView, warmRestoredDesktop } from './navigationWarmup'

vi.mock('@/components/desktop/DesktopView.vue', () => ({ default: { name: 'DesktopView' } }))
vi.mock('@/stores/desktopMode', () => ({ useDesktopMode: () => ({ mode: { value: 'desktop' } }) }))
vi.mock('./navigation', () => ({ allowRouteWarmup: () => true }))

it('shares desktop requests, bounds stalled retries and discards stale styles before a new attempt', async () => {
  vi.useFakeTimers()
  const links = () => document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
  try {
    warmRestoredDesktop()
    const first = loadDesktopView()
    expect(loadDesktopView()).toBe(first)
    expect(links()).toHaveLength(1)
    const stale = links()[0]!
    const timedOut = expect(first).rejects.toThrow('timed out')
    await vi.advanceTimersByTimeAsync(25_000)
    await timedOut
    expect(links()).toHaveLength(0)
    expect(stale.onload).toBeNull()
    expect(stale.onerror).toBeNull()

    const retry = loadDesktopView()
    const failed = links()[0]!
    failed.dispatchEvent(new Event('error'))
    await vi.advanceTimersByTimeAsync(600)
    expect(failed.isConnected).toBe(false)
    expect(links()).toHaveLength(1)
    const loaded = links()[0]!
    expect(loaded.href).toBe(stale.href)
    loaded.dispatchEvent(new Event('load'))
    await expect(retry).resolves.toMatchObject({ default: { name: 'DesktopView' } })
    expect(loadDesktopView()).toBe(retry)
    expect(vi.getTimerCount()).toBe(0)
    expect(links()).toHaveLength(1)
  } finally {
    links().forEach(link => link.remove())
    vi.useRealTimers()
  }
})
