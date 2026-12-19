import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createKPanelUpdateCheck,
  findKPanelApp,
  isKPanelSelfUpdate,
  isKPanelUpdateSettingsIntent,
  kpanelAppUpdatePath,
  kpanelReleasesURL,
  kpanelUpdateHint,
  kpanelUpdateSettingsPath,
  kpanelUpdateSettingsSection,
  officialKPanelReleaseURL,
  releaseFromAutomaticUpdate,
  releaseMatchesTarget,
} from './kpanelUpdate'
import type { AppMarketInventory, KPanelReleaseInfo } from '@/types/api'

const mocks = vi.hoisted(() => ({
  inventory: vi.fn(),
  checkUpdate: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  api: {
    apps: {
      inventory: mocks.inventory,
      checkUpdate: mocks.checkUpdate,
    },
  },
}))

function inventory(installed = true, canCheck = true): AppMarketInventory {
  return {
    schemaVersion: 1,
    source: 'test',
    scriptSha256: 'a'.repeat(64),
    catalogMode: 'embedded',
    categories: [],
    installed: installed ? 1 : 0,
    running: installed ? 1 : 0,
    updateAvailable: 0,
    collectedAt: '2026-07-31T00:00:00Z',
    items: [
      {
        id: 'thirdparty-kpanel',
        source: 'thirdparty',
        token: 'kpanel',
        name_zh: 'KPanel',
        name_en: 'KPanel',
        desc_zh: 'KPanel',
        desc_en: 'KPanel',
        cat: 'ops',
        icon: '/app-icons/kpanel.webp',
        iconSha256: 'b'.repeat(64),
        slug: 'kpanel',
        installer: 'kejilion',
        runtime: {
          installed,
          state: installed ? 'running' : 'not_installed',
          ports: [],
          accessMode: installed ? 'direct' : 'not_applicable',
          updateStatus: installed ? 'check_required' : 'not_installed',
          resourceVersion: installed ? 'resource-version' : undefined,
          detectedBy: installed ? ['docker'] : [],
        },
        capabilities: {
          check_update: canCheck ? { enabled: true } : { enabled: false, reason: 'unavailable' },
        },
      },
    ],
  }
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('KPanel update detection', () => {
  const { detectKPanelUpdate } = createKPanelUpdateCheck(new AbortController().signal)

  it('keeps the settings target and app-market fallback as canonical shared paths', () => {
    expect(kpanelUpdateSettingsSection).toBe('version-updates')
    expect(kpanelUpdateSettingsPath).toBe('/settings?section=version-updates')
    expect(kpanelAppUpdatePath).toBe('/apps?app=kpanel&action=update')
    expect(isKPanelUpdateSettingsIntent('version-updates')).toBe(true)
    expect(isKPanelUpdateSettingsIntent(['version-updates'])).toBe(false)
  })

  it('does not report fixed image references as current or available', async () => {
    mocks.inventory.mockResolvedValue(inventory())
    mocks.checkUpdate.mockResolvedValue({ status: 'fixed', updateAvailable: false })
    await expect(detectKPanelUpdate()).resolves.toBe('unavailable')
  })
  it('checks only the installed KPanel application through the existing image API', async () => {
    const current = inventory()
    mocks.inventory.mockResolvedValue(current)
    mocks.checkUpdate.mockResolvedValue({ status: 'available', updateAvailable: true })

    await expect(detectKPanelUpdate()).resolves.toBe('available')
    expect(findKPanelApp(current)?.token).toBe('kpanel')
    expect(mocks.checkUpdate).toHaveBeenCalledWith('thirdparty-kpanel', 'resource-version', expect.any(AbortSignal))
  })

  it('shares only a pending page read with its own shell, never a completed snapshot', async () => {
    const shell = createKPanelUpdateCheck(new AbortController().signal)
    const page = new AbortController()
    mocks.inventory.mockResolvedValueOnce(inventory()).mockResolvedValue(inventory(false))
    mocks.checkUpdate.mockResolvedValue({ status: 'available' })
    const read = shell.readInventory(page.signal)
    const indicator = shell.detectKPanelUpdate()
    await expect(read).resolves.toEqual(inventory())
    await expect(indicator).resolves.toBe('available')
    expect(mocks.inventory.mock.calls).toEqual([[page.signal]])
    await expect(shell.detectKPanelUpdate()).resolves.toBe('unavailable')
    expect(mocks.inventory).toHaveBeenCalledTimes(2)
  })

  it.each([true, false])('observes a fast page during Agent health without caching it (installed=%s)', async installed => {
    const shell = createKPanelUpdateCheck(new AbortController().signal)
    mocks.inventory.mockResolvedValue(inventory(installed))
    mocks.checkUpdate.mockResolvedValue({ status: 'current' })
    const page = shell.readInventory()
    const target = shell.pendingTarget()
    await page
    expect(shell.pendingTarget()).toBeUndefined()
    expect(mocks.checkUpdate).not.toHaveBeenCalled()
    await expect(shell.detectKPanelUpdate(target)).resolves.toBe(installed ? 'current' : 'unavailable')
    expect(mocks.inventory).toHaveBeenCalledOnce()
    expect(mocks.checkUpdate).toHaveBeenCalledTimes(installed ? 1 : 0)
    await shell.readInventory()
    expect(mocks.inventory).toHaveBeenCalledTimes(2)
  })

  it('discards an update target superseded by a manual refresh during Agent health', async () => {
    const shell = createKPanelUpdateCheck(new AbortController().signal)
    mocks.inventory.mockResolvedValueOnce(inventory()).mockResolvedValue(inventory(false))
    const page = shell.readInventory()
    const target = shell.pendingTarget()
    await page
    const next = shell.readInventory()
    await expect(shell.detectKPanelUpdate(target)).resolves.toBe('unavailable')
    await next
    expect(mocks.inventory).toHaveBeenCalledTimes(2)
    expect(mocks.checkUpdate).not.toHaveBeenCalled()
  })

  it('isolates windows and sessions when one page leaves during a read', async () => {
    const shell = createKPanelUpdateCheck(new AbortController().signal)
    mocks.inventory.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
      .mockResolvedValueOnce(inventory()).mockResolvedValueOnce(inventory(false))
    mocks.checkUpdate.mockResolvedValue({ status: 'current' })
    const first = shell.readInventory()
    const second = shell.readInventory()
    const own = shell.detectKPanelUpdate()
    const other = detectKPanelUpdate()
    await expect(first).rejects.toMatchObject({ name: 'AbortError' })
    await expect(second).resolves.toEqual(inventory())
    await expect(own).resolves.toBe('current')
    await expect(other).resolves.toBe('unavailable')
    expect(mocks.inventory).toHaveBeenCalledTimes(3)
  })

  it('joins a replacement read when navigating away aborts its predecessor', async () => {
    const shell = createKPanelUpdateCheck(new AbortController().signal)
    let finish!: (value: AppMarketInventory) => void
    mocks.inventory.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    mocks.checkUpdate.mockResolvedValue({ status: 'current' })
    const previous = shell.readInventory()
    const check = shell.detectKPanelUpdate()
    const next = shell.readInventory()
    await expect(previous).rejects.toMatchObject({ name: 'AbortError' })
    finish(inventory())
    await expect(next).resolves.toEqual(inventory())
    await expect(check).resolves.toBe('current')
    expect(mocks.inventory).toHaveBeenCalledTimes(2)
  })

  it.each([true, false])('only falls back after a failed page read if the shell is active (closed=%s)', async (closed) => {
    const controller = new AbortController()
    const shell = createKPanelUpdateCheck(controller.signal)
    mocks.inventory.mockRejectedValueOnce(new Error('closed')).mockResolvedValueOnce(inventory())
    mocks.checkUpdate.mockResolvedValue({ status: 'available' })
    const page = shell.readInventory()
    const check = shell.detectKPanelUpdate()
    if (closed) controller.abort()
    await expect(page).rejects.toThrow('closed')
    await expect(check).resolves.toBe(closed ? 'unavailable' : 'available')
    expect(mocks.inventory).toHaveBeenCalledTimes(closed ? 1 : 2)
    expect(mocks.checkUpdate).toHaveBeenCalledTimes(closed ? 0 : 1)
  })

  it('does not query the registry when KPanel is not manageable', async () => {
    mocks.inventory.mockResolvedValue(inventory(false, false))

    await expect(detectKPanelUpdate()).resolves.toBe('unavailable')
    expect(mocks.checkUpdate).not.toHaveBeenCalled()
  })

  it('recognizes only the KPanel update job as a self update', () => {
    expect(isKPanelSelfUpdate({ appId: 'thirdparty-kpanel', action: 'update' })).toBe(true)
    expect(isKPanelSelfUpdate({ appId: 'thirdparty-kpanel', action: 'uninstall' })).toBe(false)
    expect(isKPanelSelfUpdate({ appId: 'builtin-13', action: 'update' })).toBe(false)
  })

  it('describes the installed version without presenting it as the update target', () => {
    expect(kpanelUpdateHint('0.34.1')).toBe(
      '当前版本 v0.34.1，发现可用更新，点击更新到最新版本',
    )
    expect(kpanelUpdateHint('v0.34.1')).toBe(
      '当前版本 v0.34.1，发现可用更新，点击更新到最新版本',
    )
    expect(kpanelUpdateHint()).toBe('发现 KPanel 新版本，点击更新到最新版本')
  })

  it('builds only canonical official release links and pins notes to the target identity', () => {
    const digest = `sha256:${'a'.repeat(64)}`
    const release: KPanelReleaseInfo = {
      channel: 'stable', version: '1.18.0', imageDigest: digest,
      notes: [{ kind: 'added', text: '显示更新内容' }], cached: true, stale: false,
    }

    expect(officialKPanelReleaseURL('V1.18.0')).toBe(`${kpanelReleasesURL}/tag/v1.18.0`)
    expect(officialKPanelReleaseURL('1.18')).toBe(kpanelReleasesURL)
    expect(releaseMatchesTarget(release, 'v1.18.0', digest)).toBe(true)
    expect(releaseMatchesTarget(release, '1.18.1', digest)).toBe(false)
    expect(releaseMatchesTarget(release, '1.18.0', `sha256:${'b'.repeat(64)}`)).toBe(false)

    expect(releaseFromAutomaticUpdate({
      available: true,
      enabled: false,
      state: 'waiting',
      channel: 'stable',
      canInstall: true,
      installRequested: false,
      schedule: 'daily-04:00-local',
      observationHours: 24,
      candidateVersion: '1.18.0',
      candidateImageDigest: digest,
      candidateNotes: release.notes,
      resourceVersion: 'sha256:state',
    })).toMatchObject(release)
  })
})
