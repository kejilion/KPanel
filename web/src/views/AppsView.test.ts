import { readFileSync } from 'node:fs'
import { createSSRApp, effectScope, ref, ssrContextKey, type ComputedRef, type Ref } from 'vue'
import { renderToString, type SSRContext } from 'vue/server-renderer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppsView from './AppsView.vue'
import { ApiError } from '@/lib/api'
import { useDockerImageUpdates } from '@/lib/dockerImageUpdate'
import { desktopWindowActiveKey } from '@/lib/desktopRouteKeys'
import type { AppInstallJob, AppMarketInventory, KPanelReleaseInfo, Site } from '@/types/api'

const mocks = vi.hoisted(() => ({
  createSite: vi.fn(),
  listSites: vi.fn(),
  removeSite: vi.fn(),
  inventory: vi.fn(),
  install: vi.fn(),
  installPort: vi.fn(),
  action: vi.fn(),
  checkUpdate: vi.fn(),
  getKPanelRelease: vi.fn(),
  job: vi.fn(),
  cancelJob: vi.fn(),
  publicNetwork: vi.fn(),
  toastSuccess: vi.fn(),
  toastDanger: vi.fn(),
  routerReplace: vi.fn(),
  routerPush: vi.fn(),
  reloadPanelInterface: vi.fn(),
  route: {
    name: 'apps',
    fullPath: '/apps',
    query: {} as Record<string, string>,
  },
}))

vi.mock('vue-router', async () => {
  const actual = await vi.importActual<typeof import('vue-router')>('vue-router')
  return {
    ...actual,
    useRoute: () => mocks.route,
    useRouter: () => ({ replace: mocks.routerReplace, push: mocks.routerPush }),
  }
})

vi.mock('@/lib/pageLifecycle', () => ({
  reloadPanelInterface: mocks.reloadPanelInterface,
}))

vi.mock('@/lib/api', () => ({
  ApiError: class MockApiError extends Error {
    readonly status: number
    readonly code: string

    constructor(message: string, status = 0, code = 'request_failed') {
      super(message)
      this.status = status
      this.code = code
    }
  },
  api: {
    apps: {
      inventory: mocks.inventory,
      install: mocks.install,
      installPort: mocks.installPort,
      action: mocks.action,
      checkUpdate: mocks.checkUpdate,
      job: mocks.job,
      cancelJob: mocks.cancelJob,
      jobs: vi.fn(),
    },
    sites: {
      create: mocks.createSite,
      list: mocks.listSites,
      remove: mocks.removeSite,
    },
    system: {
      publicNetwork: mocks.publicNetwork,
    },
    settings: {
      kpanelRelease: {
        get: mocks.getKPanelRelease,
      },
    },
  },
}))

vi.mock('@/stores/toast', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    danger: mocks.toastDanger,
    show: vi.fn(),
  }),
}))

interface AppsBindings {
  inventory: Ref<AppMarketInventory | undefined>
  publicNetwork: Ref<{ ipv4?: string } | undefined>
  appSearchCatalog: ComputedRef<Array<{
    item: AppMarketInventory['items'][number]
    searchText: string
  }>>
  filteredApps: ComputedRef<AppMarketInventory['items']>
  selected: ComputedRef<AppMarketInventory['items'][number] | undefined>
  sites: Ref<Site[]>
  search: Ref<string>
  category: Ref<string>
  source: Ref<'all' | 'builtin' | 'thirdparty'>
  status: Ref<'all' | 'installed' | 'running' | 'adapted'>
  appGrid: Ref<HTMLElement | undefined>
  recentInstalledID: Ref<string>
  selectedID: Ref<string>
  installOpen: Ref<boolean>
  installPort: Ref<number>
  domain: Ref<string>
  domainError: Ref<string>
  domainWarning: Ref<string>
  sitesWarning: Ref<string>
  deletingDomainSite: Ref<Site | undefined>
  imageUpdateEntries: ReturnType<typeof useDockerImageUpdates>['entries']
  documentVisible: Ref<boolean>
  hasImageUpdate: (item: AppMarketInventory['items'][number]) => boolean
  applicationJobs: Ref<AppInstallJob[]>
  runningJobs: ComputedRef<AppInstallJob[]>
  applicationTaskActive: ComputedRef<boolean>
  resumableTerminalJob: ComputedRef<AppInstallJob | undefined>
  selectApplicationJob: (job: AppInstallJob) => void
  restoreBackgroundJob: () => Promise<void>
  activeJob: Ref<AppInstallJob | undefined>
  jobDetailsOpen: Ref<boolean>
  confirmAction: Ref<'update' | 'uninstall' | undefined>
  kpanelUpdateConfirmOpen: ComputedRef<boolean>
  kpanelRelease: Ref<KPanelReleaseInfo | undefined>
  cancelJobPending: Ref<boolean>
  load: (silent?: boolean) => Promise<void>
  openDetails: (item: AppMarketInventory['items'][number]) => void
  openInstall: (item: AppMarketInventory['items'][number]) => void
  install: () => Promise<void>
  lifecycle: (action: 'start' | 'stop' | 'restart') => Promise<void>
  checkUpdate: () => Promise<void>
  confirmMutation: () => Promise<void>
  jobPolling: ReturnType<typeof import('@/composables/useJobPolling').useJobPolling>
  startJobPolling: (job: AppInstallJob) => void
  syncJobPollingForWindow: (active: boolean) => void
  revealInstalledApp: (appID: string) => Promise<void>
  addDomain: () => Promise<void>
  openDomainDelete: (site: Site) => void
  removeDomain: () => Promise<void>
  toggleAccess: () => Promise<void>
  openScriptManage: () => Promise<void>
  requestCancelJob: () => void
  closeJobDetails: () => void
  runJobInBackground: () => void
  confirmCancelJob: () => Promise<void>
  dismissJob: () => void
  consumeRouteIntent: () => Promise<void>
  refreshAfterSelfUpdate: (job: AppInstallJob) => boolean
}

describe('AppsView catalog filtering performance', () => {
  it('defers offscreen icon decoding and card rendering', () => {
    const source = readFileSync(new URL('./AppsView.vue', import.meta.url), 'utf8')

    expect(source).toContain('loading="lazy"')
    expect(source).toContain('decoding="async"')
    expect(source).toMatch(/\.app-card\s*\{[^}]*content-visibility:\s*auto;/)
    expect(source).toMatch(/\.app-card__body\s*\{[^}]*flex:\s*1 1 0;/)
    expect(source).toMatch(/\.app-card__title strong\s*\{[^}]*min-width:\s*0;[^}]*flex:\s*1 1 auto;/)
    expect(source).toMatch(/\.app-card__title \.status-badge\s*\{[^}]*flex:\s*0 0 auto;/)
    expect(source).toContain('v-if="isNewApp(item)" class="is-new">新品</em>')
  })

  it('keeps the compact inventory summary visually distinct', () => {
    const source = readFileSync(new URL('./AppsView.vue', import.meta.url), 'utf8')

    expect(source).toMatch(/\.app-market\s*\{[^}]*--success:\s*var\(--brand\);/)
    expect(source).toMatch(/\.app-card\.is-installed\s*\{[^}]*border-color:\s*color-mix\(in srgb, var\(--success\) 72%, var\(--border\)\);/)
    expect(source).toMatch(/\.market-hero\s*\{[^}]*overflow:\s*hidden;[^}]*radial-gradient\([^}]*var\(--market-accent\)/)
    // Wrapping flex row instead of a two-track grid, so the actions drop to
    // their own row in a narrow desktop window rather than overflowing.
    expect(source).toMatch(/\.market-hero\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;/)
    expect(source).toMatch(/\.market-stats\s*\{[^}]*grid-template-columns:\s*repeat\(4, minmax\(96px, 132px\)\);/)
    expect(source).toMatch(/\.market-hero::before\s*\{[^}]*border:\s*30px solid color-mix\(in srgb, var\(--market-accent\) 7%, transparent\);/)
  })

  it('keeps the interactive terminal mounted in unfocused windows; it pauses itself when hidden', () => {
    const source = readFileSync(new URL('./AppsView.vue', import.meta.url), 'utf8')
    expect(source).toContain('v-if="activeJob.interactive"')
    expect(source).not.toContain('activeJob.interactive && windowActive')
  })

  it('uses the active locale for the app name in the detail modal', () => {
    const source = readFileSync(new URL('./AppsView.vue', import.meta.url), 'utf8')
    expect(source).toContain('<strong>{{ appName(selected) }}</strong>')
    expect(source).not.toContain('<strong>{{ selected.name_en }}</strong>')
  })

  it('reuses the sorted search catalog while filters and queries change', () => {
    const view = setupView()
    const current = inventory('catalog-version')
    const first = current.items[0]
    if (!first) throw new Error('test inventory is incomplete')
    current.items.push({
      ...first,
      id: 'builtin-99',
      num: 99,
      token: 'notes',
      name_zh: 'Notes',
      name_en: 'Notes',
      desc_zh: '笔记服务',
      cat: 'productivity',
      runtime: { ...first.runtime, installed: false, state: 'unknown' },
    })
    view.inventory.value = current
    view.status.value = 'all'

    view.search.value = 'cloud'
    const catalog = view.appSearchCatalog.value
    expect(view.filteredApps.value.map((item) => item.id)).toEqual(['builtin-13'])
    expect(view.appSearchCatalog.value).toBe(catalog)

    view.search.value = ''
    view.category.value = 'productivity'
    expect(view.filteredApps.value.map((item) => item.id)).toEqual(['builtin-99'])
    expect(view.appSearchCatalog.value).toBe(catalog)
  })

  it('keeps installed apps first, then prioritizes valid additions for 60 UTC calendar days', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-16T12:00:00Z'))
    try {
      const view = setupView()
      const current = inventory('catalog-version')
      const installed = current.items[0]
      if (!installed) throw new Error('test inventory is incomplete')
      const uninstalled = { ...installed.runtime, installed: false, state: 'not_installed' }
      current.items.push(
        {
          ...installed,
          id: 'builtin-99',
          num: 99,
          token: 'newest',
          name_zh: 'Newest',
          name_en: 'Newest',
          addedAt: '2026-08-16',
          runtime: uninstalled,
        },
        {
          ...installed,
          id: 'builtin-98',
          num: 98,
          token: 'day-60',
          name_zh: 'Day 60',
          name_en: 'Day 60',
          addedAt: '2026-06-18',
          runtime: uninstalled,
        },
        {
          ...installed,
          id: 'builtin-1',
          num: 1,
          token: 'expired',
          name_zh: 'Expired',
          name_en: 'Expired',
          addedAt: '2026-06-17',
          runtime: uninstalled,
        },
        {
          ...installed,
          id: 'builtin-2',
          num: 2,
          token: 'future',
          name_zh: 'Future',
          name_en: 'Future',
          addedAt: '2026-08-17',
          runtime: uninstalled,
        },
        {
          ...installed,
          id: 'builtin-3',
          num: 3,
          token: 'invalid-date',
          name_zh: 'Invalid date',
          name_en: 'Invalid date',
          addedAt: '2026-02-29',
          runtime: uninstalled,
        },
      )
      view.inventory.value = current
      view.status.value = 'all'

      expect(view.filteredApps.value.map((item) => item.id)).toEqual([
        'builtin-13',
        'builtin-99',
        'builtin-98',
        'builtin-1',
        'builtin-2',
        'builtin-3',
      ])
    } finally {
      vi.useRealTimers()
    }
  })

})

const viewScopes: ReturnType<typeof effectScope>[] = []
function setupView(windowActive?: Ref<boolean>): AppsBindings {
  const component = AppsView as unknown as {
    setup: (props: Record<string, never>, context: { expose: () => void }) => AppsBindings
  }
  const app = createSSRApp({ render: () => null })
  app.provide(ssrContextKey, { modules: new Set<string>() })
  if (windowActive) app.provide(desktopWindowActiveKey, windowActive)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  try {
    const scope = effectScope()
    viewScopes.push(scope)
    return scope.run(() => app.runWithContext(() => component.setup({}, { expose: () => undefined })))!
  } finally {
    warn.mockRestore()
  }
}

async function renderView(
  currentInventory: AppMarketInventory,
  selectedID: string,
): Promise<string> {
  const component = AppsView as unknown as {
    setup: (
      props: Record<string, never>,
      context: { expose: () => void },
    ) => AppsBindings
  }
  const renderable = {
    ...AppsView,
    setup(props: Record<string, never>, context: { expose: () => void }) {
      const bindings = component.setup(props, context)
      bindings.inventory.value = currentInventory
      bindings.selectedID.value = selectedID
      return bindings
    },
  }
  const context: SSRContext = {}
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  try {
    const html = await renderToString(
      createSSRApp(renderable as unknown as typeof AppsView),
      context,
    )
    return [html, ...Object.values(context.teleports || {})].join('')
  } finally {
    warn.mockRestore()
  }
}

function inventory(resourceVersion: string): AppMarketInventory {
  return {
    schemaVersion: 1,
    source: 'test',
    scriptSha256: 'a'.repeat(64),
    catalogMode: 'embedded',
    categories: [],
    installed: 1,
    running: 1,
    updateAvailable: 0,
    collectedAt: '2026-07-28T00:00:00Z',
    items: [
      {
        id: 'builtin-13',
        num: 13,
        source: 'builtin',
        token: 'cloudreve',
        name_zh: 'Cloudreve',
        name_en: 'Cloudreve',
        desc_zh: '云盘',
        desc_en: 'Cloud storage',
        cat: 'storage',
        icon: '',
        iconSha256: 'b'.repeat(64),
        slug: 'cloudreve',
        defaultPort: 5212,
        installPortConfigurable: true,
        installer: 'kejilion',
        runtime: {
          installed: true,
          state: 'running',
          ports: [{ privatePort: 5212, publicPort: 5212, ip: '0.0.0.0', type: 'tcp' }],
          accessMode: 'direct',
          updateStatus: 'check_required',
          resourceVersion,
          containerId: 'a'.repeat(64),
          image: 'cloudreve/cloudreve:latest',
          detectedBy: ['container'],
        },
        capabilities: {
          add_domain: { enabled: true },
          check_update: { enabled: true },
          direct_access: { enabled: true },
          start: { enabled: false, reason: '当前状态不允许启动' },
          stop: { enabled: true },
          restart: { enabled: true },
          update: { enabled: true },
          uninstall: { enabled: true },
          manage: { enabled: false, reason: '该应用使用 KPanel 常规管理入口' },
        },
      },
    ],
  }
}

function markerOnlyInventory(resourceVersion: string): AppMarketInventory {
  const result = inventory(resourceVersion)
  const current = result.items[0]
  if (!current) throw new Error('test inventory is incomplete')
  result.running = 0
  result.items[0] = {
    ...current,
    id: 'builtin-114',
    num: 114,
    token: 'openclaw',
    name_zh: 'OpenClaw',
    name_en: 'OpenClaw',
    runtime: {
      installed: true,
      state: 'unknown',
      ports: [],
      accessMode: 'not_applicable',
      updateStatus: 'unknown',
      resourceVersion,
      detectedBy: ['appno'],
      warning: 'kejilion.sh 安装标记存在，但 Docker Engine 中未发现运行产物',
    },
    capabilities: {
      add_domain: { enabled: false, reason: 'Docker Engine 中没有可执行生命周期操作的容器' },
      direct_access: { enabled: false, reason: 'Docker Engine 中没有可执行生命周期操作的容器' },
      manage: { enabled: true },
    },
  }
  return result
}

function dedicatedInventory(resourceVersion: string): AppMarketInventory {
  const result = inventory(resourceVersion)
  const current = result.items[0]
  if (!current) throw new Error('test inventory is incomplete')
  result.items[0] = {
    ...current,
    id: 'builtin-55',
    num: 55,
    token: 'frps',
    name_zh: 'FRP 服务端',
    name_en: 'FRP Server',
    slug: 'frps',
    runtime: {
      ...current.runtime,
      containerId: 'f'.repeat(64),
      containerName: 'frps',
    },
    capabilities: {
      ...current.capabilities,
      manage: { enabled: true },
    },
  }
  return result
}

function kpanelInventory(resourceVersion: string): AppMarketInventory {
  const result = inventory(resourceVersion)
  const current = result.items[0]
  if (!current) throw new Error('test inventory is incomplete')
  result.items[0] = {
    ...current,
    id: 'thirdparty-kpanel',
    num: undefined,
    source: 'thirdparty',
    token: 'kpanel',
    name_zh: 'KPanel',
    name_en: 'KPanel',
    slug: 'kpanel',
  }
  return result
}

function proxySite(): Site {
  return {
    id: 'site-cloud',
    primaryDomain: 'cloud.example.com',
    domains: ['cloud.example.com'],
    type: 'proxy',
    enabled: true,
    health: 'healthy',
    consistency: 'synced',
    access: 'managed',
    source: 'panel',
    upstream: 'http://127.0.0.1:5212',
    resourceVersion: 'site-version',
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.route.name = 'apps'
  mocks.route.fullPath = '/apps'
  mocks.route.query = {}
  mocks.routerReplace.mockResolvedValue(undefined)
  mocks.getKPanelRelease.mockResolvedValue({
    channel: 'stable',
    version: '1.18.0',
    imageDigest: `sha256:${'c'.repeat(64)}`,
    releaseUrl: 'https://github.com/kejilion/KPanel/releases/tag/v1.18.0',
    publishedAt: '2026-09-14T00:00:00Z',
    notes: [{ kind: 'changed', text: '统一 KPanel 更新入口。' }],
    upgradeNotes: [],
    cached: true,
    stale: false,
  } satisfies KPanelReleaseInfo)
  const storage = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    },
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    setTimeout: vi.fn(() => 1),
    clearTimeout: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    location: { hostname: 'localhost' },
  })
})

afterEach(() => {
  for (const scope of viewScopes.splice(0)) scope.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('AppsView install port preflight', () => {
  it('returns to the installed application list and highlights the completed install', async () => {
    const view = setupView()
    const scrollIntoView = vi.fn()
    view.search.value = 'cloud'
    view.category.value = 'storage'
    view.source.value = 'thirdparty'
    view.status.value = 'all'
    view.appGrid.value = { scrollIntoView } as unknown as HTMLElement

    await view.revealInstalledApp('builtin-13')

    expect(view.search.value).toBe('')
    expect(view.category.value).toBe('all')
    expect(view.source.value).toBe('all')
    expect(view.status.value).toBe('installed')
    expect(view.recentInstalledID.value).toBe('builtin-13')
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
  })

  it('passes an available script application port from the panel to the install job', async () => {
    const result = inventory('install-version')
    const item = result.items[0]
    if (!item) throw new Error('test inventory is incomplete')
    item.runtime = {
      installed: false,
      state: 'not_installed',
      ports: [],
      accessMode: 'not_applicable',
      updateStatus: 'not_installed',
      detectedBy: [],
    }
    item.capabilities.install = { enabled: true }
    const job: AppInstallJob = {
      id: 'a'.repeat(32),
      appId: item.id,
      appName: item.name_zh,
      action: 'install',
      interactive: true,
      status: 'queued',
      stage: 'queued',
      progress: 0,
      logs: [],
      createdAt: '2026-07-29T00:00:00Z',
    }
    mocks.installPort.mockResolvedValueOnce({
      port: 15212,
      available: true,
      conflicts: [],
      checkedAt: '2026-07-29T00:00:00Z',
    })
    mocks.install.mockResolvedValueOnce(job)
    mocks.job.mockResolvedValue(job)
    const view = setupView()
    view.inventory.value = result
    view.openInstall(item)
    view.installPort.value = 15212

    await view.install()

    expect(mocks.installPort).toHaveBeenCalledWith(item.id, 15212, expect.anything())
    expect(mocks.install).toHaveBeenCalledWith(item.id, {
      hostPort: 15212,
      accessMode: undefined,
    })
  })

  it('does not start installation when the host port is occupied', async () => {
    const result = inventory('install-version')
    const item = result.items[0]
    if (!item) throw new Error('test inventory is incomplete')
    item.runtime.installed = false
    item.runtime.state = 'not_installed'
    item.capabilities.install = { enabled: true }
    mocks.installPort.mockResolvedValueOnce({
      port: 5212,
      available: false,
      conflicts: [{ source: 'docker', protocol: 'tcp', container: 'existing-cloud' }],
      checkedAt: '2026-07-29T00:00:00Z',
    })
    const view = setupView()
    view.inventory.value = result
    view.openInstall(item)

    await view.install()

    expect(mocks.install).not.toHaveBeenCalled()
  })
})

describe('AppsView domain binding', () => {
  it('sends KPanel itself to the settings switch flow instead of blocking IP access first', async () => {
    const created = { ...proxySite(), primaryDomain: 'panel.example.com' }
    mocks.createSite.mockResolvedValueOnce(created)
    const result = inventory('kpanel-version')
    const item = result.items[0]
    if (!item) throw new Error('test inventory is incomplete')
    item.id = 'thirdparty-kpanel'
    const view = setupView()
    view.inventory.value = result
    view.selectedID.value = 'thirdparty-kpanel'
    view.domain.value = 'panel.example.com'

    await view.addDomain()

    expect(mocks.createSite).toHaveBeenCalledWith(expect.objectContaining({ primaryDomain: 'panel.example.com', type: 'proxy' }), expect.any(Function))
    expect(mocks.action).not.toHaveBeenCalled()
    expect(mocks.routerPush).toHaveBeenCalledWith('/settings?section=panel-access&domain=panel.example.com')
  })

  it('keeps a successful domain visible and uses the refreshed app version for access policy', async () => {
    const created = proxySite()
    mocks.createSite.mockResolvedValueOnce(created)
    mocks.inventory.mockResolvedValueOnce(inventory('fresh-version'))
    mocks.action.mockRejectedValueOnce(new Error('active task'))
    const view = setupView()
    view.inventory.value = inventory('stale-version')
    view.selectedID.value = 'builtin-13'
    view.domain.value = created.primaryDomain

    await view.addDomain()

    expect(mocks.action).toHaveBeenCalledWith('builtin-13', 'direct_access', {
      resourceVersion: 'fresh-version',
      accessMode: 'domain_only',
    })
    expect(view.sites.value).toEqual([created])
    expect(view.domain.value).toBe('')
    expect(view.domainError.value).toBe('')
    expect(view.domainWarning.value).toContain('域名已绑定，但 IP + 端口访问策略未调整')
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      '域名已绑定',
      'cloud.example.com 已生效；直接访问策略可稍后单独调整。',
    )
  })

  it('ignores a superseded site read even when the inventory also aborts', async () => {
    mocks.inventory.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
      .mockResolvedValueOnce(inventory('new'))
    mocks.listSites.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
      .mockResolvedValueOnce({ items: [] })
    mocks.publicNetwork.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
    const view = setupView()
    await Promise.all([view.load(), view.load()])
    expect(mocks.inventory.mock.invocationCallOrder[0]).toBeLessThan(mocks.listSites.mock.invocationCallOrder[0]!)
    expect(mocks.listSites).toHaveBeenCalledTimes(2)
    expect(view.inventory.value).toEqual(inventory('new'))
    expect(view.sitesWarning.value).toBe('')
  })

  it('never replaces a refreshed public address with a late result', async () => {
    let finish!: (value: unknown) => void
    mocks.inventory.mockResolvedValueOnce(inventory('current')).mockResolvedValueOnce(inventory('current'))
    mocks.listSites.mockResolvedValueOnce({ items: [] }).mockResolvedValueOnce({ items: [] })
    mocks.publicNetwork.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce({ ipv4: '192.0.2.2' })
    const view = setupView()
    const previous = view.load()
    await vi.waitFor(() => expect(view.inventory.value).toBeDefined())
    await view.load()
    finish({ ipv4: '192.0.2.1' })
    await previous
    expect(view.publicNetwork.value?.ipv4).toBe('192.0.2.2')
  })

  it('retries a transient site-list failure without hiding the bound domain', async () => {
    const created = proxySite()
    mocks.inventory.mockResolvedValueOnce(inventory('current-version'))
    mocks.listSites
      .mockRejectedValueOnce(new Error('temporary site read failure'))
      .mockResolvedValueOnce({ items: [created], total: 1 })
    mocks.publicNetwork.mockResolvedValueOnce(undefined)
    const view = setupView()

    await view.load(true)

    expect(mocks.listSites).toHaveBeenCalledTimes(2)
    expect(view.sites.value).toEqual([created])
    expect(view.sitesWarning.value).toBe('')
  })

  it('keeps the last successful domain snapshot when both site reads fail', async () => {
    const created = proxySite()
    mocks.inventory.mockResolvedValueOnce(inventory('current-version'))
    mocks.listSites.mockRejectedValue(new Error('site service unavailable'))
    mocks.publicNetwork.mockResolvedValueOnce(undefined)
    const view = setupView()
    view.sites.value = [created]

    await view.load(true)

    expect(mocks.listSites).toHaveBeenCalledTimes(2)
    expect(view.sites.value).toEqual([created])
    expect(view.sitesWarning.value).toContain('当前显示上次成功读取的结果')
  })

  it('requires confirmation before deleting an application domain through k web del', async () => {
    const bound = proxySite()
    mocks.removeSite.mockResolvedValueOnce({ primaryDomain: bound.primaryDomain, warnings: [] })
    mocks.listSites.mockResolvedValueOnce({ items: [], total: 0 })
    mocks.inventory.mockResolvedValueOnce(inventory('current-version'))
    mocks.publicNetwork.mockResolvedValueOnce(undefined)
    const view = setupView()
    view.inventory.value = inventory('current-version')
    view.selectedID.value = 'builtin-13'
    view.sites.value = [bound]

    view.openDomainDelete(bound)

    expect(mocks.removeSite).not.toHaveBeenCalled()
    expect(view.deletingDomainSite.value).toEqual(bound)

    await view.removeDomain()

    expect(mocks.removeSite).toHaveBeenCalledOnce()
    expect(mocks.removeSite).toHaveBeenCalledWith(bound.id, bound.primaryDomain)
    expect(view.deletingDomainSite.value).toBeUndefined()
    expect(view.domainError.value).toBe('')
  })

  it('refreshes a stale application version before changing direct access', async () => {
    const job: AppInstallJob = {
      id: 'access-job',
      appId: 'builtin-13',
      appName: 'Cloudreve',
      action: 'direct_access',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    mocks.action
      .mockRejectedValueOnce(new ApiError('container resourceVersion changed', 409, 'resource_conflict'))
      .mockResolvedValueOnce(job)
    mocks.inventory.mockResolvedValueOnce(inventory('fresh-version'))
    mocks.job.mockResolvedValue(job)
    const view = setupView()
    view.inventory.value = inventory('stale-version')
    view.selectedID.value = 'builtin-13'

    await view.toggleAccess()

    expect(mocks.action).toHaveBeenNthCalledWith(1, 'builtin-13', 'direct_access', {
      resourceVersion: 'stale-version',
      accessMode: 'domain_only',
    })
    expect(mocks.action).toHaveBeenNthCalledWith(2, 'builtin-13', 'direct_access', {
      resourceVersion: 'fresh-version',
      accessMode: 'domain_only',
    })
    expect(view.activeJob.value?.id).toBe('access-job')
  })

  it('never blocks KPanel itself from an IP page and hands off to the settings switch flow', async () => {
    const result = inventory('kpanel-version')
    const item = result.items[0]
    if (!item) throw new Error('test inventory is incomplete')
    item.id = 'thirdparty-kpanel'
    const view = setupView()
    view.inventory.value = result
    view.selectedID.value = 'thirdparty-kpanel'

    await view.toggleAccess()

    expect(mocks.action).not.toHaveBeenCalled()
    expect(mocks.routerPush).toHaveBeenCalledWith('/settings?section=panel-access')
  })
})

describe('AppsView update checks', () => {
  it('cancels an automatic app request when hidden and ignores its late result', async () => {
    vi.useFakeTimers()
    let resolve!: (result: unknown) => void
    mocks.checkUpdate.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const view = setupView()
    view.inventory.value = inventory('v1')
    await vi.advanceTimersByTimeAsync(1_000)
    const signal = mocks.checkUpdate.mock.calls[0]![2] as AbortSignal
    expect(signal.aborted).toBe(false)
    view.documentVisible.value = false
    expect(signal.aborted).toBe(true)
    resolve({ containerId: 'a'.repeat(64), image: 'cloudreve/cloudreve:latest', resourceVersion: 'v1',
      status: 'available', updateAvailable: true, checkedAt: new Date().toISOString() })
    await vi.advanceTimersByTimeAsync(1_000)
    expect(view.imageUpdateEntries.value).toEqual({})
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
  })
  it('accepts the shared checker fresh snapshot without a second inventory scan', async () => {
    mocks.checkUpdate
      .mockResolvedValueOnce({
        containerId: 'a'.repeat(64),
        image: 'cloudreve/cloudreve:latest',
        status: 'current',
        updateAvailable: false,
        resourceVersion: 'fresh-version',
        checkedAt: '2026-07-28T00:00:00Z',
      })
    const view = setupView()
    view.inventory.value = inventory('stale-version')
    view.selectedID.value = 'builtin-13'

    await view.checkUpdate()

    expect(mocks.checkUpdate).toHaveBeenNthCalledWith(1, 'builtin-13', 'stale-version', expect.any(AbortSignal))
    expect(mocks.checkUpdate).toHaveBeenCalledTimes(1)
    expect(mocks.inventory).not.toHaveBeenCalled()
    expect(view.imageUpdateEntries.value['a'.repeat(64)]?.status).toBe('current')
    expect(mocks.toastDanger).not.toHaveBeenCalled()
  })
  it('does not multiply backend retry budgets or retain success after failure', async () => {
    mocks.checkUpdate.mockRejectedValueOnce(new ApiError('raw registry detail', 409, 'resource_conflict'))
    const view = setupView()
    view.inventory.value = inventory('stale-version')
    view.selectedID.value = 'builtin-13'
    view.imageUpdateEntries.value['a'.repeat(64)] = { status: 'available', resourceVersion: 'stale-version', image: 'cloudreve/cloudreve:latest' }
    await view.checkUpdate()
    expect(mocks.checkUpdate).toHaveBeenCalledTimes(1)
    expect(mocks.inventory).not.toHaveBeenCalled()
    expect(view.imageUpdateEntries.value['a'.repeat(64)]?.status).toBe('unavailable')
    expect(view.hasImageUpdate(view.selected.value!)).toBe(false)
    expect(mocks.toastDanger).toHaveBeenCalledWith('检查更新失败', '资源状态已变化，请刷新后重试。')
  })
  it.each(['available', 'current', 'fixed', 'unavailable'])('silently auto-checks installed eligible containers and displays only available (%s)', async status => {
    vi.useFakeTimers()
    const active = ref(false), view = setupView(active)
    const data = inventory('v1'), item = data.items[0]!
    const alias = { ...item, id: 'alias' }
    const uninstalled = { ...item, id: 'uninstalled', runtime: { ...item.runtime, installed: false, containerId: 'b'.repeat(64) } }
    const unsupported = { ...item, id: 'unsupported', runtime: { ...item.runtime, containerId: 'c'.repeat(64) }, capabilities: { check_update: { enabled: false } } }
    const unidentified = { ...item, id: 'unidentified', runtime: { ...item.runtime, containerId: undefined } }
    data.items.push(alias, uninstalled, unsupported, unidentified)
    view.inventory.value = data
    view.search.value = 'uninstalled' // Filtering must not discard eligible installed containers.
    if (status === 'unavailable') mocks.checkUpdate.mockRejectedValueOnce({ code: 'docker_update_registry_auth' })
    else mocks.checkUpdate.mockResolvedValueOnce({ containerId: item.runtime.containerId, image: item.runtime.image,
      resourceVersion: 'fresh', status, updateAvailable: status === 'available', checkedAt: new Date().toISOString() })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(mocks.checkUpdate).not.toHaveBeenCalled()
    active.value = true
    await vi.advanceTimersByTimeAsync(1_000)
    expect(mocks.checkUpdate).toHaveBeenCalledTimes(1)
    expect(view.hasImageUpdate(item)).toBe(status === 'available')
    expect(view.hasImageUpdate(alias)).toBe(status === 'available')
    expect(view.hasImageUpdate(unsupported)).toBe(false)
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
    expect(mocks.toastDanger).not.toHaveBeenCalled()
    view.documentVisible.value = false
    await vi.advanceTimersByTimeAsync(60_000)
    view.documentVisible.value = true
    view.inventory.value = { ...data }
    await vi.advanceTimersByTimeAsync(2_000)
    expect(mocks.checkUpdate).toHaveBeenCalledTimes(1)
    view.inventory.value = inventory('v2')
    expect(view.hasImageUpdate(item)).toBe(false)
  })
})

describe('AppsView stopped applications', () => {
  it.each([
    ['exited', '已停止'],
    ['restarting', '重启中'],
    ['paused', '已暂停'],
  ])('renders %s application details when a legacy inventory returns null ports', async (state, label) => {
    const stopped = inventory('stopped-version')
    const item = stopped.items[0]
    if (!item) throw new Error('test inventory is incomplete')
    stopped.running = 0
    item.runtime.state = state
    item.runtime.status = state
    item.runtime.ports = null as unknown as AppMarketInventory['items'][number]['runtime']['ports']
    item.capabilities.start = { enabled: true }
    item.capabilities.stop = { enabled: false, reason: '当前状态不允许停止' }

    const html = await renderView(stopped, item.id)

    expect(html).toContain('role="dialog"')
    const labelledBy = html.match(/aria-labelledby="([^"]+)"/)?.[1]
    expect(labelledBy).toBeTruthy()
    expect(html).toContain(`<h2 id="${labelledBy}">Cloudreve</h2>`)
    expect(html).toContain(label)
    expect(html).toContain('没有可用 HTTP 端口')
  })

  it('keeps a stopped application discoverable by leaving the running-only filter', async () => {
    const stopped = inventory('stopped-version')
    const item = stopped.items[0]
    if (!item) throw new Error('test inventory is incomplete')
    stopped.running = 0
    item.runtime.state = 'exited'
    item.runtime.status = 'exited'
    item.capabilities.start = { enabled: true }
    item.capabilities.stop = { enabled: false, reason: '当前状态不允许停止' }
    mocks.action.mockResolvedValueOnce({
      containerId: item.runtime.containerId,
      action: 'stop',
      status: 'completed',
      resourceVersion: 'stopped-version',
    })
    mocks.inventory.mockResolvedValueOnce(stopped)
    mocks.publicNetwork.mockResolvedValueOnce(undefined)
    const view = setupView()
    view.inventory.value = inventory('running-version')
    view.selectedID.value = 'builtin-13'
    view.status.value = 'running'

    await view.lifecycle('stop')

    expect(view.status.value).toBe('installed')
    expect(view.selectedID.value).toBe('builtin-13')
    expect(view.inventory.value?.items[0]?.runtime.state).toBe('exited')
    expect(view.inventory.value?.items[0]?.capabilities.update?.enabled).toBe(true)
    expect(view.inventory.value?.items[0]?.capabilities.uninstall?.enabled).toBe(true)

    view.selectedID.value = ''
    const stoppedItem = view.filteredApps.value[0]
    if (!stoppedItem) throw new Error('stopped application disappeared from the installed filter')
    view.openDetails(stoppedItem)

    expect(view.selected.value?.id).toBe('builtin-13')
    expect(view.selected.value?.runtime.state).toBe('exited')
    expect(view.selected.value?.capabilities.start?.enabled).toBe(true)
  })
})

describe('AppsView script management', () => {
  it('hides script management for docker apps and keeps it for dedicated flows', async () => {
    const standard = inventory('standard-version')
    const dedicated = dedicatedInventory('dedicated-version')

    expect(await renderView(standard, standard.items[0]!.id)).not.toContain('脚本管理')
    expect(await renderView(dedicated, dedicated.items[0]!.id)).toContain('脚本管理')
  })

  it('consumes a desktop manage intent and opens the interactive shell job', async () => {
    const job: AppInstallJob = {
      id: '0123456789abcdef0123456789abcdef',
      appId: 'builtin-114',
      appName: 'OpenClaw',
      action: 'manage',
      interactive: true,
      inputOpen: true,
      status: 'running',
      stage: 'interactive',
      progress: 5,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    mocks.action.mockResolvedValueOnce(job)
    mocks.job.mockResolvedValue(job)
    const view = setupView()
    view.inventory.value = markerOnlyInventory('marker:sha256:fresh-version')
    mocks.route.query = { app: 'builtin-114', action: 'manage' }
    mocks.route.fullPath = '/apps?app=builtin-114&action=manage'

    await view.consumeRouteIntent()

    expect(view.selected.value?.id).toBe('builtin-114')
    expect(mocks.action).toHaveBeenCalledWith('builtin-114', 'manage', {
      resourceVersion: 'marker:sha256:fresh-version',
    })
    expect(view.activeJob.value).toEqual(job)
    expect(view.jobDetailsOpen.value).toBe(true)
    expect(mocks.routerReplace).toHaveBeenCalledWith({ query: {} })
  })

  it('opens the fixed-selector interactive management job with the current resource version', async () => {
    const job: AppInstallJob = {
      id: '0123456789abcdef0123456789abcdef',
      appId: 'builtin-114',
      appName: 'OpenClaw',
      action: 'manage',
      interactive: true,
      inputOpen: true,
      status: 'running',
      stage: 'interactive',
      progress: 5,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    mocks.action.mockResolvedValueOnce(job)
    mocks.job.mockResolvedValue(job)
    const view = setupView()
    view.inventory.value = markerOnlyInventory('marker:sha256:fresh-version')
    view.selectedID.value = 'builtin-114'

    await view.openScriptManage()

    expect(mocks.action).toHaveBeenCalledWith('builtin-114', 'manage', {
      resourceVersion: 'marker:sha256:fresh-version',
    })
    expect(view.activeJob.value).toEqual(job)
    expect(view.jobDetailsOpen.value).toBe(true)
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      '脚本管理终端已打开',
      'OpenClaw 正在使用固定应用编号进入 kejilion.sh 原生菜单。',
    )
  })

  it('opens native script management for an installed dedicated application with a container', async () => {
    const job: AppInstallJob = {
      id: '0123456789abcdef0123456789abcdef', appId: 'builtin-55', appName: 'FRP 服务端',
      action: 'manage', status: 'running', stage: 'interactive', progress: 5,
      logs: [], createdAt: '2026-07-28T00:00:00Z', interactive: true, inputOpen: true,
    }
    mocks.action.mockResolvedValueOnce(job)
    mocks.job.mockResolvedValue(job)
    const view = setupView()
    view.inventory.value = dedicatedInventory('fresh-version')
    view.selectedID.value = 'builtin-55'

    await view.openScriptManage()

    expect(mocks.action).toHaveBeenCalledWith('builtin-55', 'manage', { resourceVersion: 'fresh-version' })
    expect(view.activeJob.value).toEqual(job)
    expect(view.jobDetailsOpen.value).toBe(true)
  })

  it('does not open script management when the host protocol is unavailable', async () => {
    const view = setupView()
    view.inventory.value = inventory('fresh-version')
    view.inventory.value.items[0]!.capabilities.manage = { enabled: false, reason: '请更新本机 kejilion.sh' }
    view.selectedID.value = 'builtin-13'

    await view.openScriptManage()

    expect(mocks.action).not.toHaveBeenCalled()
  })

  it('keeps the active update job across a transient Panel restart', async () => {
    const job: AppInstallJob = {
      id: 'fedcba9876543210fedcba9876543210',
      appId: 'builtin-13',
      appName: 'KPanel',
      action: 'update',
      status: 'running',
      stage: 'executing',
      progress: 25,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    const view = setupView()
    view.activeJob.value = job
    window.localStorage.setItem('kpanel:active-app-job', job.id)
    mocks.job.mockRejectedValueOnce(new ApiError('Panel restarting', 503, 'request_failed'))

    await view.jobPolling.refresh(job.id)

    expect(view.activeJob.value).toEqual(job)
    expect(window.localStorage.getItem('kpanel:active-app-job')).toBe(job.id)
  })

  it('throttles background job polling and refreshes immediately when the window is focused', async () => {
    const job: AppInstallJob = {
      id: 'b'.repeat(32),
      appId: 'builtin-13',
      appName: 'Cloudreve',
      action: 'update',
      status: 'running',
      stage: 'executing',
      progress: 25,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    const windowActive = ref(false)
    mocks.job.mockResolvedValue(job)
    const view = setupView(windowActive)

    view.startJobPolling(job)

    expect(mocks.job).not.toHaveBeenCalled()
    expect(window.setTimeout).toHaveBeenLastCalledWith(expect.any(Function), 15_000)

    view.syncJobPollingForWindow(true)
    await Promise.resolve()

    expect(mocks.job).toHaveBeenCalledOnce()
  })

  it('clears an update job only when the persisted job no longer exists', async () => {
    const job: AppInstallJob = {
      id: '0123456789abcdef0123456789abcdef',
      appId: 'builtin-13',
      appName: 'KPanel',
      action: 'update',
      status: 'running',
      stage: 'executing',
      progress: 25,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    const view = setupView()
    view.activeJob.value = job
    window.localStorage.setItem('kpanel:active-app-job', job.id)
    mocks.job.mockRejectedValueOnce(new ApiError('job not found', 404, 'not_found'))

    await view.jobPolling.refresh(job.id)

    expect(view.activeJob.value).toBeUndefined()
    expect(window.localStorage.getItem('kpanel:active-app-job')).toBeNull()
  })

  it('ends only an active interactive job and keeps polling until systemd releases it', async () => {
    const job: AppInstallJob = {
      id: '0123456789abcdef0123456789abcdef',
      appId: 'builtin-114',
      appName: 'OpenClaw',
      action: 'manage',
      interactive: true,
      inputOpen: true,
      status: 'running',
      stage: 'interactive',
      progress: 5,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    const cancelling: AppInstallJob = {
      ...job,
      inputOpen: false,
      stage: 'cancelling',
      message: '正在终止 kejilion.sh 交互任务：先发送终止信号，超时后强制结束；中途终止可能留下未完成的变更，请结束后检查应用状态',
    }
    mocks.cancelJob.mockResolvedValueOnce(cancelling)
    mocks.job.mockResolvedValue(cancelling)
    const view = setupView()
    view.activeJob.value = job

    view.requestCancelJob()
    expect(view.cancelJobPending.value).toBe(true)
    await view.confirmCancelJob()

    expect(mocks.cancelJob).toHaveBeenCalledWith(job.id)
    expect(view.cancelJobPending.value).toBe(false)
    expect(view.activeJob.value?.stage).toBe('cancelling')
    expect(window.localStorage.getItem('kpanel:active-app-job')).toBe(job.id)
  })

  const runningTerminalJob: AppInstallJob = {
    id: '0123456789abcdef0123456789abcdef',
    appId: 'builtin-114',
    appName: 'OpenClaw',
    action: 'manage',
    interactive: true,
    inputOpen: true,
    status: 'running',
    stage: 'interactive',
    progress: 5,
    logs: [],
    createdAt: '2026-07-28T00:00:00Z',
  }

  it('closes the window and drops the record once an ended task is released', async () => {
    const cancelled: AppInstallJob = { ...runningTerminalJob, status: 'cancelled', stage: 'cancelled', progress: 100 }
    mocks.cancelJob.mockResolvedValueOnce(cancelled)
    const view = setupView()
    view.activeJob.value = runningTerminalJob
    view.applicationJobs.value = [runningTerminalJob]
    view.jobDetailsOpen.value = true
    window.localStorage.setItem('kpanel:active-app-job', runningTerminalJob.id)

    await view.confirmCancelJob()

    expect(view.activeJob.value).toBeUndefined()
    expect(view.jobDetailsOpen.value).toBe(false)
    expect(view.applicationJobs.value).toEqual([])
    expect(window.localStorage.getItem('kpanel:active-app-job')).toBeNull()
  })

  it('keeps the window open when the released task ended in failure', async () => {
    const failed: AppInstallJob = { ...runningTerminalJob, status: 'failed', stage: 'failed', progress: 100 }
    mocks.cancelJob.mockResolvedValueOnce(failed)
    const view = setupView()
    view.activeJob.value = runningTerminalJob
    view.jobDetailsOpen.value = true

    await view.confirmCancelJob()

    expect(view.activeJob.value?.status).toBe('failed')
    expect(view.jobDetailsOpen.value).toBe(true)
  })

  it('closes the window when a slower cancellation finishes while polling', async () => {
    const cancelling: AppInstallJob = { ...runningTerminalJob, inputOpen: false, stage: 'cancelling' }
    const cancelled: AppInstallJob = { ...runningTerminalJob, status: 'cancelled', stage: 'cancelled', progress: 100 }
    mocks.cancelJob.mockResolvedValueOnce(cancelling)
    mocks.job.mockResolvedValue(cancelled)
    const view = setupView()
    view.activeJob.value = runningTerminalJob
    view.applicationJobs.value = [runningTerminalJob]
    view.jobDetailsOpen.value = true

    await view.confirmCancelJob()
    await vi.waitFor(() => expect(view.activeJob.value).toBeUndefined())

    expect(view.jobDetailsOpen.value).toBe(false)
    expect(view.applicationJobs.value).toEqual([])
  })

  it('keeps a task that finished on its own open so its result can be read', async () => {
    const failed: AppInstallJob = { ...runningTerminalJob, status: 'failed', stage: 'failed', progress: 100 }
    mocks.job.mockResolvedValue(failed)
    const view = setupView()
    view.activeJob.value = runningTerminalJob
    view.jobDetailsOpen.value = true

    await view.jobPolling.refresh(runningTerminalJob.id)

    expect(view.activeJob.value?.status).toBe('failed')
    expect(view.jobDetailsOpen.value).toBe(true)
  })

  it('reopens the terminal still running in the background instead of locking script management', async () => {
    const other: AppInstallJob = { ...runningTerminalJob, id: 'fedcba9876543210fedcba9876543210', appId: 'builtin-55', appName: 'FRP' }
    mocks.job.mockResolvedValue(runningTerminalJob)
    const view = setupView()
    view.inventory.value = markerOnlyInventory('marker:sha256:fresh-version')
    view.selectedID.value = 'builtin-114'
    view.applicationJobs.value = [other, runningTerminalJob]
    view.activeJob.value = other
    view.jobDetailsOpen.value = false

    expect(view.applicationTaskActive.value).toBe(true)
    expect(view.resumableTerminalJob.value?.id).toBe(runningTerminalJob.id)
    await view.openScriptManage()

    expect(mocks.action).not.toHaveBeenCalled()
    expect(view.activeJob.value?.id).toBe(runningTerminalJob.id)
    expect(view.jobDetailsOpen.value).toBe(true)
  })

  it('only enables the script button for another running task when it is this app\'s terminal', () => {
    const install: AppInstallJob = { ...runningTerminalJob, action: 'install', interactive: false, stage: 'executing' }
    const view = setupView()
    view.selectedID.value = 'builtin-114'
    view.applicationJobs.value = [install]
    view.activeJob.value = install

    expect(view.applicationTaskActive.value).toBe(true)
    expect(view.resumableTerminalJob.value).toBeUndefined()

    const source = readFileSync(new URL('./AppsView.vue', import.meta.url), 'utf8')
    expect(source).toContain(':disabled="Boolean(operation) || (applicationTaskActive && !resumableTerminalJob)"')
    expect(source).toContain("phrase(resumableTerminalJob ? '继续脚本管理' : '脚本管理')")
  })

  it('routes the job dialog close action through the interactive task cancellation flow', () => {
    const job: AppInstallJob = {
      id: '0123456789abcdef0123456789abcdef',
      appId: 'builtin-114',
      appName: 'OpenClaw',
      action: 'manage',
      interactive: true,
      inputOpen: true,
      status: 'running',
      stage: 'interactive',
      progress: 5,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    const source = readFileSync(new URL('./AppsView.vue', import.meta.url), 'utf8')
    const view = setupView()
    view.activeJob.value = job
    view.jobDetailsOpen.value = true

    view.closeJobDetails()

    expect(source).toContain('@close="closeJobDetails"')
    expect(view.cancelJobPending.value).toBe(true)
    expect(view.jobDetailsOpen.value).toBe(true)
  })

  it('gives the task window one title-bar minimize action and no footer', () => {
    const source = readFileSync(new URL('./AppsView.vue', import.meta.url), 'utf8')
    const dialog = source.match(/<ModalDialog\s+:open="jobDetailsOpen[\s\S]*?<\/ModalDialog>/)?.[0] || ''

    expect(dialog).toContain('variant="workspace"')
    // Minimize (run in the background) lives in the title bar while the task runs.
    expect(dialog).toMatch(/v-if="isActiveJob\(activeJob\)" #actions[\s\S]*@click="jobDetailsOpen = false"/)
    // The footer and its buttons are gone: ending goes through the close prompt.
    expect(dialog).not.toContain('#footer')
    expect(dialog).not.toContain('requestCancelJob')
    expect(dialog).not.toContain('dismissJob')
  })

  it('lets the close prompt send a running terminal to the background instead of ending it', () => {
    const view = setupView()
    view.activeJob.value = runningTerminalJob
    view.jobDetailsOpen.value = true

    view.closeJobDetails()
    expect(view.cancelJobPending.value).toBe(true)
    view.runJobInBackground()

    expect(view.cancelJobPending.value).toBe(false)
    expect(view.jobDetailsOpen.value).toBe(false)
    expect(view.activeJob.value?.id).toBe(runningTerminalJob.id)
    expect(mocks.cancelJob).not.toHaveBeenCalled()
    expect(view.resumableTerminalJob.value).toBeUndefined()
  })

  it('closes the job dialog normally when no interactive task can be cancelled', () => {
    const view = setupView()
    view.jobDetailsOpen.value = true

    view.closeJobDetails()

    expect(view.cancelJobPending.value).toBe(false)
    expect(view.jobDetailsOpen.value).toBe(false)
  })

  it('dismisses a finished task record without changing a running task', () => {
    const view = setupView()
    const finished: AppInstallJob = {
      id: '0123456789abcdef0123456789abcdef',
      appId: 'builtin-114',
      appName: 'OpenClaw',
      action: 'manage',
      interactive: true,
      status: 'cancelled',
      stage: 'cancelled',
      progress: 100,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    view.activeJob.value = finished
    window.localStorage.setItem('kpanel:active-app-job', finished.id)
    view.dismissJob()
    expect(view.activeJob.value).toBeUndefined()
    expect(window.localStorage.getItem('kpanel:active-app-job')).toBeNull()

    view.activeJob.value = { ...finished, status: 'running', stage: 'interactive' }
    view.dismissJob()
    expect(view.activeJob.value?.status).toBe('running')
  })
})

describe('AppsView application mutations', () => {
  it('opens the requested application detail from a desktop route intent', async () => {
    const view = setupView()
    view.inventory.value = inventory('detail-version')
    mocks.route.query = { app: 'builtin-13' }
    mocks.route.fullPath = '/apps?app=builtin-13'

    await view.consumeRouteIntent()

    expect(view.selected.value?.id).toBe('builtin-13')
    expect(view.confirmAction.value).toBeUndefined()
    expect(mocks.routerReplace).toHaveBeenCalledWith({ query: {} })
  })

  it('opens the dedicated KPanel update confirmation from the sidebar intent', async () => {
    const view = setupView()
    view.inventory.value = kpanelInventory('kpanel-version')
    mocks.route.query = { app: 'kpanel', action: 'update' }
    mocks.route.fullPath = '/apps?app=kpanel&action=update'

    await view.consumeRouteIntent()
    await vi.waitFor(() => expect(mocks.getKPanelRelease).toHaveBeenCalled())

    expect(view.selected.value?.id).toBe('thirdparty-kpanel')
    expect(view.confirmAction.value).toBe('update')
    expect(view.kpanelUpdateConfirmOpen.value).toBe(true)
    expect(mocks.getKPanelRelease).toHaveBeenCalledWith('stable', expect.any(AbortSignal))
    expect(view.kpanelRelease.value?.notes).toEqual([
      { kind: 'changed', text: '统一 KPanel 更新入口。' },
    ])
    expect(mocks.routerReplace).toHaveBeenCalledWith({ query: {} })
  })

  it('schedules an interface reload only after a successful KPanel self update', () => {
    const view = setupView()
    const job: AppInstallJob = {
      id: '89abcdef0123456789abcdef01234567',
      appId: 'thirdparty-kpanel',
      appName: 'KPanel',
      action: 'update',
      status: 'succeeded',
      stage: 'completed',
      progress: 100,
      logs: [],
      createdAt: '2026-07-31T00:00:00Z',
    }

    expect(view.refreshAfterSelfUpdate(job)).toBe(true)
    expect(window.setTimeout).toHaveBeenCalledWith(mocks.reloadPanelInterface, 600)
    expect(view.refreshAfterSelfUpdate({ ...job, appId: 'builtin-13' })).toBe(false)
  })

  it('refreshes inventory and retries an update once when the container version changed', async () => {
    const job: AppInstallJob = {
      id: '89abcdef0123456789abcdef01234567',
      appId: 'builtin-13',
      appName: 'Cloudreve',
      action: 'update',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      logs: [],
      createdAt: '2026-07-28T00:00:00Z',
    }
    mocks.action
      .mockRejectedValueOnce(new ApiError('application state changed', 409, 'resource_conflict'))
      .mockResolvedValueOnce(job)
    mocks.inventory.mockResolvedValueOnce(inventory('fresh-version'))
    mocks.job.mockResolvedValue(job)
    const view = setupView()
    view.inventory.value = inventory('stale-version')
    view.selectedID.value = 'builtin-13'
    view.confirmAction.value = 'update'

    await view.confirmMutation()

    expect(mocks.action).toHaveBeenNthCalledWith(1, 'builtin-13', 'update', {
      resourceVersion: 'stale-version',
    })
    expect(mocks.action).toHaveBeenNthCalledWith(2, 'builtin-13', 'update', {
      resourceVersion: 'fresh-version',
    })
    expect(view.activeJob.value).toEqual(job)
    expect(view.confirmAction.value).toBeUndefined()
    expect(mocks.toastDanger).not.toHaveBeenCalled()
  })
})


describe('AppsView parallel shells', () => {
  const job = (index: number): AppInstallJob => ({ id: String(index).repeat(32), appId: 'builtin-' + index, appName: 'App ' + index,
    action: 'manage', interactive: true, inputOpen: true, status: 'running', stage: 'interactive', progress: 5, logs: [], createdAt: '' })

  it('refreshes the catalog once when the selected and background shells finish together', async () => {
    const view = setupView(ref(false))
    const a = job(1), b = job(2)
    view.startJobPolling(a)
    view.startJobPolling(b)
    mocks.job.mockImplementation(async id => ({ ...(id === a.id ? a : b), status: 'succeeded' }))
    await view.jobPolling.refresh(b.id)
    expect(view.runningJobs.value).toHaveLength(0)
    expect(view.jobPolling.id).toBe('')
    expect(mocks.inventory).toHaveBeenCalledOnce()
  })

  it('keeps all tabs stable while polling and refreshes background completion', async () => {
    const view = setupView(ref(false))
    const a = job(1), b = job(2)
    view.startJobPolling(a)
    view.startJobPolling(b)
    mocks.job.mockImplementation(async id => id === a.id ? { ...a, status: 'failed' } : b)
    await view.jobPolling.refresh(b.id)
    expect(view.applicationJobs.value.map(item => item.id)).toEqual([a.id, b.id])
    expect(view.runningJobs.value.map(item => item.id)).toEqual([b.id])
    expect(view.applicationJobs.value[0]?.status).toBe('failed')
    expect(view.activeJob.value?.id).toBe(b.id)
    expect(mocks.job).toHaveBeenCalledTimes(2)
    view.selectedID.value = a.appId
    expect(view.applicationTaskActive.value).toBe(false)
    view.selectedID.value = b.appId
    expect(view.applicationTaskActive.value).toBe(true)
  })

  it('retains other shells when one is cancelled and pins cancellation to the selected tab', async () => {
    const view = setupView(ref(false))
    const a = job(1), b = job(2)
    view.startJobPolling(a)
    view.startJobPolling(b)
    view.requestCancelJob()
    view.selectApplicationJob(a)
    expect(view.activeJob.value?.id).toBe(b.id)
    mocks.cancelJob.mockResolvedValue({ ...b, status: 'cancelled', inputOpen: false })
    await view.confirmCancelJob()
    expect(mocks.cancelJob).toHaveBeenCalledWith(b.id)
    expect(view.runningJobs.value.map(item => item.id)).toEqual([a.id])
    view.dismissJob()
    expect(view.activeJob.value?.id).toBe(a.id)
  })

  it('removes an expired background job without stopping another shell', async () => {
    const view = setupView(ref(false))
    const a = job(1), b = job(2)
    view.startJobPolling(a)
    view.startJobPolling(b)
    mocks.job.mockImplementation(async id => { if (id === a.id) throw new ApiError('gone', 404); return b })
    await view.jobPolling.refresh(b.id)
    expect(view.runningJobs.value.map(item => item.id)).toEqual([b.id])
    expect(view.activeJob.value?.id).toBe(b.id)
  })
})
