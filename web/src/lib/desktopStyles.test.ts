// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { loadDesktopStyles } from './desktopStyles'

it('waits for the desktop stylesheet, retries a failed link and shares the successful request', async () => {
  const links = () => document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
  const first = loadDesktopStyles()
  expect(loadDesktopStyles()).toBe(first)
  expect(links()).toHaveLength(1)
  const failed = links()[0]!
  failed.dispatchEvent(new Event('error'))
  await expect(first).rejects.toThrow()
  expect(failed.isConnected).toBe(false)

  const retry = loadDesktopStyles()
  expect(links()).toHaveLength(1)
  const loaded = links()[0]!
  expect(loaded.href).toBe(failed.href)
  loaded.dispatchEvent(new Event('load'))
  await retry
  expect(loadDesktopStyles()).toBe(retry)
  expect(links()).toHaveLength(1)
  loaded.remove()
})
