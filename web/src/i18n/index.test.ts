import { afterEach, describe, expect, it, vi } from 'vitest'
import { enUSMessages } from './messages/en-US'
import { zhCNMessages } from './messages/zh-CN'
import { zhTWMessages } from './messages/zh-TW'
import {
  resetLocaleForTest,
  initializeI18n,
  resolveInitialLocale,
  setLocale,
  t,
} from './index'
import { localizeError, localizeImageUpdateError } from './errors'

afterEach(() => {
  resetLocaleForTest()
  vi.unstubAllGlobals()
})

it('shares image-update recovery messages without leaking raw registry errors', async () => {
  vi.stubGlobal('document', { documentElement: { lang: '', dir: '' } })
  vi.stubGlobal('window', { localStorage: { setItem: vi.fn() } })
  await setLocale('en-US')
  expect(localizeImageUpdateError({ code: 'docker_update_registry_auth', message: 'token=secret' })).toContain('Registry access denied')
  expect(localizeImageUpdateError({ code: 'unexpected', message: 'token=secret' })).not.toContain('secret')
  expect(localizeImageUpdateError({ code: 'docker_update_timeout' })).toContain('timed out')
})

it('localizes certificate renewal failures in every supported language', async () => {
  vi.stubGlobal('document', { documentElement: { lang: '', dir: '' } })
  vi.stubGlobal('window', { localStorage: { setItem: vi.fn() } })
  for (const locale of ['zh-CN', 'zh-TW', 'en-US'] as const) {
    await setLocale(locale)
    const message = localizeError({ code: 'site_certificate_renewal_unavailable', message: 'private-key=SECRET' })
    expect(message).toBe(t('error.certificateRenewalUnavailable'))
    expect(message).not.toContain('SECRET')
  }
})

describe('locale selection', () => {
  it('uses a persisted user choice before the browser language', () => {
    expect(resolveInitialLocale('zh-CN', ['en-US'])).toBe('zh-CN')
    expect(resolveInitialLocale('zh-TW', ['en-US'])).toBe('zh-TW')
    expect(resolveInitialLocale('en-US', ['zh-Hans-CN'])).toBe('en-US')
  })

  it('distinguishes Traditional Chinese browser languages from Simplified Chinese', () => {
    expect(resolveInitialLocale(undefined, ['zh-TW', 'en-US'])).toBe('zh-TW')
    expect(resolveInitialLocale(undefined, ['zh-HK', 'en-US'])).toBe('zh-TW')
    expect(resolveInitialLocale(undefined, ['zh-Hant-TW', 'en-US'])).toBe('zh-TW')
    expect(resolveInitialLocale(undefined, ['zh-CN', 'en-US'])).toBe('zh-CN')
    expect(resolveInitialLocale(undefined, ['ja-JP'])).toBe('en-US')
    expect(resolveInitialLocale(undefined, [])).toBe('en-US')
  })

  it('initializes from the browser only when no user choice is stored', async () => {
    const documentElement = { lang: '', dir: '' }
    const addEventListener = vi.fn()
    vi.stubGlobal('document', { documentElement })
    vi.stubGlobal('navigator', { languages: ['de-DE'], language: 'de-DE' })
    vi.stubGlobal('window', {
      addEventListener,
      localStorage: { getItem: vi.fn().mockReturnValue(null), setItem: vi.fn() },
    })

    await initializeI18n()

    expect(t('route.overview')).toBe('Overview')
    expect(t('route.systemCenter')).toBe('System center')
    expect(documentElement.lang).toBe('en-US')
    expect(addEventListener).toHaveBeenCalledWith('storage', expect.any(Function))
  })

  it('keeps all locale resources structurally identical', () => {
    expect(Object.keys(enUSMessages).sort()).toEqual(Object.keys(zhCNMessages).sort())
    expect(Object.keys(enUSMessages).sort()).toEqual(Object.keys(zhTWMessages).sort())
  })
})

describe('translations', () => {
  it('loads English on demand and updates the document language', async () => {
    const documentElement = { lang: '', dir: '' }
    const setItem = vi.fn()
    vi.stubGlobal('document', { documentElement })
    vi.stubGlobal('window', { localStorage: { setItem } })

    await expect(setLocale('en-US')).resolves.toBe(true)

    expect(t('route.overview')).toBe('Overview')
    expect(documentElement).toMatchObject({ lang: 'en-US', dir: 'ltr' })
    expect(setItem).toHaveBeenCalledWith('kejilion-panel-locale', 'en-US')
  })

  it('loads Traditional Chinese and persists the selected locale', async () => {
    const documentElement = { lang: '', dir: '' }
    const setItem = vi.fn()
    vi.stubGlobal('document', { documentElement })
    vi.stubGlobal('window', { localStorage: { setItem } })

    await expect(setLocale('zh-TW')).resolves.toBe(true)

    expect(t('route.overview')).toBe('概覽')
    expect(t('common.language')).toBe('介面語言')
    expect(documentElement).toMatchObject({ lang: 'zh-TW', dir: 'ltr' })
    expect(setItem).toHaveBeenCalledWith('kejilion-panel-locale', 'zh-TW')
  })

  it('localizes runtime prompts and third-level fallback messages', async () => {
    const documentElement = { lang: '', dir: '' }
    vi.stubGlobal('document', { documentElement })
    vi.stubGlobal('window', { localStorage: { setItem: vi.fn() } })

    await setLocale('en-US', false)
    expect(t('ai.sessionName')).toBe('Session name')
    expect(t('ai.sessionDeleteConfirm', { title: 'Running' }))
      .toBe('Delete session “Running”? This cannot be undone.')
    expect(t('appScript.activeJob', { name: 'OpenClaw' }))
      .toBe('An app task is already running: OpenClaw')
    expect(t('appScript.closeConfirm')).toContain('release the app-management lock')
    expect(t('apps.installTitle', { name: 'Cloudreve' })).toBe('Install Cloudreve')
    expect(t('terminal.task.title', { kind: 'App' })).toBe('App terminal')
    expect(t('terminal.closeSessionsConfirm', { count: 2 }))
      .toBe('Closing this window will terminate 2 terminal session(s). Continue?')
    expect(t('cluster.confirm.revokeController', { name: 'node-1' }))
      .toBe('Revoke access for node-1?')

    await setLocale('zh-TW', false)
    expect(t('ai.sessionName')).toBe('工作階段名稱')
    expect(t('ai.sessionDeleteConfirm', { title: '執行中' }))
      .toBe('刪除工作階段「執行中」？此操作無法復原。')
    expect(t('apps.installTitle', { name: 'Cloudreve' })).toBe('安裝 Cloudreve')
    expect(t('terminal.task.title', { kind: '應用程式' })).toBe('應用程式終端')
    expect(t('cluster.confirm.revokeController', { name: 'node-1' }))
      .toBe('撤銷 node-1 的存取授權？')
  })

  it.each(['en-US', 'zh-TW'] as const)('does not persist %s if its shared phrases fail to load', async (locale) => {
    const documentElement = { lang: 'zh-CN', dir: 'ltr' }
    const setItem = vi.fn()
    vi.stubGlobal('document', { documentElement })
    vi.stubGlobal('window', { localStorage: { setItem } })
    const catalog = `./pages/shared/phrases.json?locale=${locale}`
    vi.doMock(catalog, () => { throw new Error('Shared catalog unavailable') })
    try {
      vi.resetModules()
      const isolated = await import('./index')
      await expect(isolated.setLocale(locale)).resolves.toBe(false)
      expect(documentElement.lang).toBe('zh-CN')
      expect(isolated.t('route.overview')).toBe('概览')
      expect(setItem).not.toHaveBeenCalled()
    } finally {
      vi.doUnmock(catalog)
    }
  })

  it('keeps the most recent choice during rapid language switching', async () => {
    const documentElement = { lang: '', dir: '' }
    vi.stubGlobal('document', { documentElement })
    vi.stubGlobal('window', { localStorage: { setItem: vi.fn() } })

    await Promise.all([setLocale('en-US'), setLocale('zh-CN')])

    expect(t('route.overview')).toBe('概览')
    expect(t('route.systemCenter')).toBe('系统中心')
    expect(documentElement.lang).toBe('zh-CN')
  })

  it('localizes stable API codes and preserves an unknown server detail', async () => {
    const documentElement = { lang: '', dir: '' }
    vi.stubGlobal('document', { documentElement })
    vi.stubGlobal('window', { localStorage: { setItem: vi.fn() } })
    await setLocale('en-US')

    expect(localizeError({ code: 'resource_version_changed', message: 'raw detail' }))
      .toBe('The resource changed. Refresh and try again.')
    expect(localizeError({ code: 'http_502', status: 502, message: '请求失败（HTTP 502）' }))
      .toBe('Request failed (HTTP 502).')
    expect(localizeError({ code: 'custom_error', message: 'operator detail' }))
      .toBe('operator detail')
    expect(localizeError({ code: 'invalid_bootstrap_token', message: 'raw detail' }))
      .toBe('The bootstrap credential is invalid. Copy it again and retry.')
    expect(localizeError({ code: 'second_factor_unavailable', message: 'raw detail' }))
      .toBe('The authenticator is temporarily unavailable. Use a recovery code or check the TOTP encryption key.')
  })
})
