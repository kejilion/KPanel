// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DesktopView from './DesktopView.vue'
import { api } from '@/lib/api'
import { desktopApps } from '@/lib/desktopApps'
import { resetDesktopIconsForTest } from '@/stores/desktopIcons'
import { resetDesktopModeForTest, useDesktopMode } from '@/stores/desktopMode'
import type { DesktopEntries, DesktopEntry } from '@/lib/desktopEntries'
import type { DesktopWorkspace, DesktopWorkspaceUpdate } from '@/types/api'

vi.mock('@/lib/desktopEntries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/desktopEntries')>()
  return { ...actual, loadDesktopEntries: vi.fn() }
})

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    api: {
      ...actual.api,
      desktop: {
        ...actual.api.desktop,
        workspace: vi.fn(),
        updateWorkspace: vi.fn(),
      },
    },
  }
})

const loadEntries = vi.mocked((await import('@/lib/desktopEntries')).loadDesktopEntries)
const loadWorkspace = vi.mocked(api.desktop.workspace)
const updateWorkspace = vi.mocked(api.desktop.updateWorkspace)

function pointer(
  type: string,
  x: number,
  y: number,
  { id = 1, pointerType = 'mouse', isPrimary = true, ctrlKey = false } = {},
): Event {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y, ctrlKey })
  Object.defineProperties(event, {
    pointerId: { value: id },
    pointerType: { value: pointerType },
    isPrimary: { value: isPrimary },
  })
  return event
}

const ALL_WIDGET_KEYS = ['widget:clock', 'widget:monitor', 'widget:services'] as const

function workspace(overrides: Partial<DesktopWorkspace> = {}): DesktopWorkspace {
  return {
    schemaVersion: 3,
    resourceVersion: `sha256:${'1'.repeat(64)}`,
    available: true,
    hiddenEntryKeys: [],
    positions: {},
    widgetPositions: {},
    labels: {},
    shortcuts: [],
    ...overrides,
  }
}

function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
} {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('DesktopView icon layout interaction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetDesktopModeForTest()
    resetDesktopIconsForTest()
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    })
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    loadEntries.mockResolvedValue({
      apps: [], sites: [], visible: [], loadedAt: Date.now(),
    } satisfies DesktopEntries)
    loadWorkspace.mockResolvedValue(workspace())
    updateWorkspace.mockImplementation(async (body: DesktopWorkspaceUpdate) => workspace({
      resourceVersion: `sha256:${'2'.repeat(64)}`,
      hiddenEntryKeys: body.hiddenEntryKeys,
      positions: body.positions,
      widgetPositions: body.widgetPositions,
      labels: body.labels,
    }))
  })

  it('copies a command shortcut on Ctrl drop without moving the original', async () => {
    const id = 'a'.repeat(32)
    const shortcut = { id, name: 'Server', description: 'test', targetType: 'remote-command' as const, hostId: 'b'.repeat(32), command: 'uptime', createdAt: '', updatedAt: '' }
    loadWorkspace.mockResolvedValue(workspace({ shortcuts: [shortcut] }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.get(`[data-icon-key="shortcut:${id}"]`)
    const originalStyle = slot.attributes('style')
    slot.element.dispatchEvent(pointer('pointerdown', 30, 30, { ctrlKey: true }))
    window.dispatchEvent(pointer('pointermove', 145, 30, { ctrlKey: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.desktop__copy-drag-badge').exists()).toBe(true)
    expect(slot.attributes('style')).toBe(originalStyle)
    expect(wrapper.get('.desktop__copy-drag-preview').attributes('style')).toContain('translate3d(115px, 0px, 0)')
    window.dispatchEvent(pointer('pointermove', 200, 60, { ctrlKey: true }))
    await wrapper.vm.$nextTick()
    expect(slot.attributes('style')).toBe(originalStyle)
    expect(wrapper.get('.desktop__copy-drag-preview').attributes('style')).toContain('translate3d(170px, 30px, 0)')
    window.dispatchEvent(pointer('pointerup', 145, 30, { ctrlKey: true }))
    await flushPromises()
    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    const update = updateWorkspace.mock.calls[0]![0]
    expect(update.shortcuts).toHaveLength(2)
    expect(update.shortcuts[0]).toMatchObject({ id, name: 'Server', command: 'uptime' })
    expect(update.shortcuts[1]).toMatchObject({ name: 'Server - 副本', hostId: 'b'.repeat(32), command: 'uptime' })
    expect(update.shortcuts[1]!.id).not.toBe(id)
    expect(update.positions[`shortcut:${id}`]).toBeUndefined()
    expect(update.positions[`shortcut:${update.shortcuts[1]!.id}`]).toBeDefined()
    wrapper.unmount()
  })

  it('moves instead of copying when Ctrl is released before drop', async () => {
    const id = 'c'.repeat(32)
    loadWorkspace.mockResolvedValue(workspace({ shortcuts: [{ id, name: 'Link', description: '', targetType: 'url', url: 'https://example.com', createdAt: '', updatedAt: '' }] }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.get(`[data-icon-key="shortcut:${id}"]`)
    const originalStyle = slot.attributes('style')
    slot.element.dispatchEvent(pointer('pointerdown', 30, 30, { ctrlKey: true }))
    window.dispatchEvent(pointer('pointermove', 145, 30, { ctrlKey: true }))
    await wrapper.vm.$nextTick()
    expect(slot.attributes('style')).toBe(originalStyle)
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control', ctrlKey: false }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.desktop__copy-drag-preview').exists()).toBe(false)
    expect(slot.attributes('style')).not.toBe(originalStyle)
    window.dispatchEvent(pointer('pointerup', 145, 30))
    await flushPromises()
    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    expect(updateWorkspace.mock.calls[0]![0].shortcuts).toHaveLength(1)
    expect(updateWorkspace.mock.calls[0]![0].positions[`shortcut:${id}`]).toBeDefined()
    wrapper.unmount()
  })

  it('does not create a copy if the original icon cannot be read', async () => {
    const id = 'd'.repeat(32)
    loadWorkspace.mockResolvedValue(workspace({ shortcuts: [{ id, name: 'Link', description: '', targetType: 'url', url: 'https://example.com', iconURL: '/icon', createdAt: '', updatedAt: '' }] }))
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 404 }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    wrapper.get(`[data-icon-key="shortcut:${id}"]`).element.dispatchEvent(pointer('pointerdown', 30, 30, { ctrlKey: true }))
    window.dispatchEvent(pointer('pointermove', 145, 30, { ctrlKey: true }))
    window.dispatchEvent(pointer('pointerup', 145, 30, { ctrlKey: true }))
    await flushPromises()
    expect(updateWorkspace).not.toHaveBeenCalled()
    expect(fetchSpy).toHaveBeenCalledWith('/icon', { credentials: 'same-origin' })
    wrapper.unmount()
    fetchSpy.mockRestore()
  })

  it.each(['workspace', 'entries'])('keeps restored placement stable with a delayed %s response', async slow => {
    const workspaceRequest = deferred<DesktopWorkspace>()
    const entriesRequest = deferred<DesktopEntries>()
    loadWorkspace.mockReturnValue(workspaceRequest.promise)
    loadEntries.mockReturnValue(entriesRequest.promise)
    const saved = workspace({ groups: [{ id: 'a'.repeat(32), name: 'Saved', columns: 4, rows: 0, collapsed: false, members: ['nav:/overview', 'app:example'] }] })
    const app: DesktopEntry = { key: 'app:example', id: 'example', kind: 'app', name: 'Example', launch: 'external', url: 'https://example.com' }
    const catalog: DesktopEntries = { apps: [app], sites: [], visible: [app], loadedAt: Date.now() }
    const wrapper = mount(DesktopView, { attachTo: document.body })
    const grid = wrapper.get('.desktop__icons')
    await flushPromises()
    expect(grid.classes()).toContain('desktop__icons--initializing')
    expect(grid.attributes('inert')).toBeDefined()
    if (slow === 'workspace') entriesRequest.resolve(catalog)
    else workspaceRequest.resolve(saved)
    await flushPromises()
    expect(grid.classes().includes('desktop__icons--initializing')).toBe(slow === 'workspace')
    if (slow === 'entries') {
      expect(grid.attributes('inert')).toBeUndefined()
      expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('data-group-member')).toBe('a'.repeat(32))
      expect(wrapper.find('[data-icon-key="app:example"]').exists()).toBe(false)
    }
    const earlyGroupStyle = slow === 'entries' ? wrapper.get('.desktop-group').attributes('style') : undefined
    expect(grid.attributes('aria-busy')).toBe('true')
    workspaceRequest.resolve(saved)
    entriesRequest.resolve(catalog)
    await flushPromises()
    expect(grid.classes()).not.toContain('desktop__icons--initializing')
    expect(grid.attributes('inert')).toBeUndefined()
    expect(grid.attributes('aria-busy')).toBe('false')
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('data-group-member')).toBe('a'.repeat(32))
    expect(wrapper.get('[data-icon-key="app:example"]').attributes('data-group-member')).toBe('a'.repeat(32))
    if (earlyGroupStyle) expect(wrapper.get('.desktop-group').attributes('style')).toBe(earlyGroupStyle)
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()

    // Returning from classic mode measures the new surface before exposing cached groups.
    const remountRequest = deferred<DesktopWorkspace>()
    loadWorkspace.mockReturnValue(remountRequest.promise)
    const remounted = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    expect(remounted.get('.desktop__icons').classes()).toContain('desktop__icons--initializing')
    remountRequest.resolve(saved)
    await flushPromises()
    expect(remounted.get('.desktop__icons').classes()).not.toContain('desktop__icons--initializing')
    expect(remounted.get('[data-icon-key="nav:/overview"]').attributes('data-group-member')).toBe('a'.repeat(32))
    remounted.unmount()
  })

  it('releases the initial loading surface when requests fail', async () => {
    loadWorkspace.mockRejectedValue(new Error('offline'))
    loadEntries.mockRejectedValue(new Error('offline'))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.get('.desktop__icons').classes()).not.toContain('desktop__icons--initializing')
    expect(wrapper.get('.desktop__icons').attributes('inert')).toBeUndefined()
    expect(wrapper.find('[data-icon-key="nav:/overview"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('resizes both snapped panes from one accessible center divider and persists on release', async () => {
    window.localStorage.removeItem('kpanel:desktop-side-split:v1')
    const desktop = useDesktopMode()
    const leftId = desktop.openWindow('/overview', 'route.overview', false)
    const rightId = desktop.openWindow('/files', 'route.files', true)
    desktop.snapWindow(leftId, 'left')
    desktop.snapWindow(rightId, 'right')
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    const divider = wrapper.get('.desktop-window-split-resizer')
    expect(divider.attributes('role')).toBe('separator')
    expect(divider.attributes('aria-controls')).toBe(`desktop-window-${leftId} desktop-window-${rightId}`)
    expect(divider.attributes('aria-valuenow')).toBe('50')

    divider.element.dispatchEvent(pointer('pointerdown', 640, 300))
    expect(document.activeElement).toBe(divider.element)
    window.dispatchEvent(pointer('pointermove', 790, 300))
    window.dispatchEvent(pointer('pointerup', 790, 300))
    await flushPromises()

    expect(document.activeElement).not.toBe(divider.element)
    expect(desktop.sideSplitRatio.value).toBeCloseTo(0.62)
    expect(divider.attributes('aria-valuenow')).toBe('62')
    expect(wrapper.attributes('style')).toContain('--desktop-side-split-left-width: 775px')
    expect(wrapper.attributes('style')).toContain('--desktop-side-split-right-width: 475px')
    expect(Number(window.localStorage.getItem('kpanel:desktop-side-split:v1'))).toBeCloseTo(0.62)

    await divider.trigger('keydown', { key: 'ArrowLeft' })
    expect(desktop.sideSplitRatio.value).toBeLessThan(0.62)
    expect(Number(window.localStorage.getItem('kpanel:desktop-side-split:v1'))).toBeCloseTo(
      desktop.sideSplitRatio.value,
    )

    await divider.trigger('keydown', { key: 'Enter' })
    expect(desktop.sideSplitRatio.value).toBe(0.5)
    expect(Number(window.localStorage.getItem('kpanel:desktop-side-split:v1'))).toBe(0.5)
    wrapper.unmount()
  })

  it('starts ungrouped, creates a group from selection, collapses and dissolves without deleting entries', async () => {
    updateWorkspace.mockImplementation(async body => workspace({ positions: body.positions, groups: body.groups, resourceVersion: `sha256:${'3'.repeat(64)}` }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.find('.desktop-group').exists()).toBe(false)
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('style')).toContain('translate3d(')
    await wrapper.get('[data-icon-key="nav:/overview"] button').trigger('click')
    await wrapper.get('[data-icon-key="nav:/terminal"] button').trigger('click', { ctrlKey: true })
    const create = wrapper.findAll('.desktop__selection-actions button').find(item => item.text().includes('编为一组'))!
    await create.trigger('click')
    await flushPromises()
    expect(document.querySelector('.desktop-group-form')).toBeNull()
    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    expect(updateWorkspace.mock.calls[0]![0].groups?.[0]?.name).toBe('新分组')
    expect(updateWorkspace.mock.calls[0]![0].groups?.[0]?.rows).toBe(0)
    expect(updateWorkspace.mock.calls[0]![0].groups?.[0]?.members).toEqual(['nav:/overview', 'nav:/terminal'])
    expect(updateWorkspace.mock.calls[0]![0].groups?.[0]?.columns).toBe(4)
    expect(wrapper.findAll('.desktop-group')).toHaveLength(1)
    expect(wrapper.get('[data-icon-key="nav:/files"]').attributes('data-group-member')).toBeUndefined()
    await wrapper.get('.desktop-group__toggle').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('aria-hidden')).toBe('true')
    await wrapper.get('.desktop-group__menu').trigger('click')
    await flushPromises()
    const dissolve = [...document.querySelectorAll<HTMLButtonElement>('.desktop-group__actions button')].find(el => el.textContent?.includes('解散分组'))!
    dissolve.click()
    await flushPromises()
    expect(wrapper.find('.desktop-group').exists()).toBe(false)
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('style')).not.toContain('display: none')
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('style')).toContain('translate3d(')
    expect(updateWorkspace.mock.calls.at(-1)![0].hiddenEntryKeys).toEqual([])
    wrapper.unmount()
  })

  it('restores selection after failed one-step creation and allows retry without a form', async () => {
    updateWorkspace.mockRejectedValueOnce(new Error('disk full'))
    updateWorkspace.mockImplementationOnce(async body => workspace({ positions: body.positions, groups: body.groups }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('[data-icon-key="nav:/overview"] button').trigger('click')
    await wrapper.get('[data-icon-key="nav:/terminal"] button').trigger('click', { ctrlKey: true })
    const create = () => wrapper.findAll('.desktop__selection-actions button').find(item => item.text().includes('编为一组'))!
    await create().trigger('click'); await flushPromises()
    expect(wrapper.find('.desktop-group').exists()).toBe(false)
    expect(wrapper.get('.desktop__selection-actions').text()).toContain('2')
    expect(wrapper.get('.desktop-group-undo[role="alert"]').text()).toBeTruthy()
    expect(document.querySelector('.desktop-group-form')).toBeNull()
    await create().trigger('click'); await flushPromises()
    expect(wrapper.findAll('.desktop-group')).toHaveLength(1)
    expect(updateWorkspace).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('keeps member dimensions while collapsing to the upper-right and restores expansion', async () => {
    const group = { id: 'c'.repeat(32), name: '运维', columns: 4, collapsed: false, members: ['nav:/overview'] }
    loadWorkspace.mockResolvedValue(workspace({ groups: [group] }))
    updateWorkspace.mockImplementation(async body => workspace({ positions: body.positions, groups: body.groups }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const icon = wrapper.get<HTMLElement>('[data-icon-key="nav:/overview"]').element
    const expanded = { width: icon.style.width, height: icon.style.height, transform: icon.style.transform }
    await wrapper.get('.desktop-group__toggle').trigger('click'); await flushPromises()
    expect(icon.style.width).toBe(expanded.width)
    expect(icon.style.height).toBe(expanded.height)
    expect(icon.style.transform).toContain('scale(.5)')
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    await wrapper.get('.desktop-group__toggle').trigger('click'); await flushPromises()
    expect(icon.style.transform).toBe(expanded.transform)
    expect(icon.hasAttribute('aria-hidden')).toBe(false)
    wrapper.unmount()
  })

  it('restores group state on failed saves and never leaves grouped icons lost', async () => {
    const group = { id: 'a'.repeat(32), name: '运维', columns: 3, collapsed: false, members: ['nav:/overview'] }
    loadWorkspace.mockResolvedValue(workspace({ groups: [group] }))
    updateWorkspace.mockRejectedValue(new Error('disk full'))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('.desktop-group__toggle').trigger('click')
    await flushPromises()
    expect(wrapper.get('.desktop-group__toggle').attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('style')).not.toContain('display: none')
    wrapper.unmount()
  })

  it('reveals dissolution before the response and restores icons with a persistent error on failure', async () => {
    const group = { id: 'a'.repeat(32), name: '运维', columns: 3, collapsed: false, members: ['nav:/overview'] }
    loadWorkspace.mockResolvedValue(workspace({ groups: [group] }))
    const response = deferred<DesktopWorkspace>()
    updateWorkspace.mockReturnValue(response.promise)
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('.desktop-group__menu').trigger('click')
    await flushPromises()
    const dissolve = [...document.querySelectorAll<HTMLButtonElement>('.desktop-group__actions button')].find(el => el.textContent?.includes('解散分组'))!
    dissolve.click()
    await flushPromises()
    expect(wrapper.find('.desktop-group').exists()).toBe(false)
    expect(document.querySelector('.desktop-group-form')).toBeNull()
    response.reject(new Error('disk full'))
    await flushPromises()
    expect(wrapper.findAll('.desktop-group')).toHaveLength(1)
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('data-group-member')).toBe(group.id)
    expect(wrapper.get('.desktop-group-undo[role="alert"]').text()).toBeTruthy()
    wrapper.unmount()
  })

  it('restores the previous split after cancellation and hides the divider once no snapped window is visible', async () => {
    window.localStorage.removeItem('kpanel:desktop-side-split:v1')
    const desktop = useDesktopMode()
    const leftId = desktop.openWindow('/overview', 'route.overview', false)
    const rightId = desktop.openWindow('/files', 'route.files', true)
    desktop.snapWindow(leftId, 'left')
    desktop.snapWindow(rightId, 'right')
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    const divider = wrapper.get('.desktop-window-split-resizer')
    divider.element.dispatchEvent(pointer('pointerdown', 640, 300))
    window.dispatchEvent(pointer('pointermove', 790, 300))
    window.dispatchEvent(pointer('pointercancel', 790, 300))
    await flushPromises()

    expect(desktop.sideSplitRatio.value).toBe(0.5)
    expect(window.localStorage.getItem('kpanel:desktop-side-split:v1')).toBeNull()

    desktop.minimizeWindow(leftId)
    desktop.minimizeWindow(rightId)
    await flushPromises()
    expect(wrapper.find('.desktop-window-split-resizer').exists()).toBe(false)
    wrapper.unmount()
  })

  it('resizes a single snapped window from the divider and persists on release', async () => {
    window.localStorage.removeItem('kpanel:desktop-side-split:v1')
    const desktop = useDesktopMode()
    const leftId = desktop.openWindow('/overview', 'route.overview', false)
    desktop.snapWindow(leftId, 'left')
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    const divider = wrapper.get('.desktop-window-split-resizer')
    expect(divider.attributes('aria-controls')).toBe(`desktop-window-${leftId}`)

    divider.element.dispatchEvent(pointer('pointerdown', 640, 300))
    window.dispatchEvent(pointer('pointermove', 790, 300))
    window.dispatchEvent(pointer('pointerup', 790, 300))
    await flushPromises()

    expect(desktop.sideSplitRatio.value).toBeCloseTo(0.62)
    expect(wrapper.attributes('style')).toContain('--desktop-side-split-left-width: 775px')
    expect(Number(window.localStorage.getItem('kpanel:desktop-side-split:v1'))).toBeCloseTo(0.62)
    wrapper.unmount()
  })

  it('persists one snapped drop and suppresses the click generated after dragging', async () => {
    const desktop = useDesktopMode()
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.find('[data-icon-key="nav:/overview"]')
    const icon = slot.find('button')

    slot.element.dispatchEvent(pointer('pointerdown', 30, 30))
    window.dispatchEvent(pointer('pointermove', 145, 30))
    window.dispatchEvent(pointer('pointerup', 145, 30))
    await flushPromises()

    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    const saved = updateWorkspace.mock.calls[0]?.[0].positions['nav:/overview']
    expect(saved?.x).toBeGreaterThan(0)
    expect(saved?.y).toBe(0)

    await icon.trigger('click')
    await icon.trigger('dblclick')
    expect(desktop.windows.value).toHaveLength(0)

    // A new intentional pointer gesture clears only the stale synthetic-click
    // guard, so the next real double click remains usable without a timer.
    slot.element.dispatchEvent(pointer('pointerdown', 145, 30))
    window.dispatchEvent(pointer('pointerup', 145, 30))
    await icon.trigger('dblclick')
    expect(desktop.windows.value).toHaveLength(1)
    wrapper.unmount()
  })

  it.each([false, true])('preserves a moved icon when resizing with save pending=%s', async pending => {
    const request = deferred<DesktopWorkspace>()
    if (pending) updateWorkspace.mockReturnValueOnce(request.promise)
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.get('[data-icon-key="nav:/overview"]')
    slot.element.dispatchEvent(pointer('pointerdown', 30, 30))
    window.dispatchEvent(pointer('pointermove', 695, 330))
    window.dispatchEvent(pointer('pointerup', 695, 330))
    await flushPromises()
    const moved = slot.attributes('style')
    expect(moved).toContain('translate3d(665px, 300px, 0)')
    const body = updateWorkspace.mock.calls[0]![0]
    try {
      for (const [width, height] of [[1270, 800], [1920, 1080], [1280, 800], [650, 800], [1920, 1080]] as const) {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: height })
        window.dispatchEvent(new Event('resize'))
        await new Promise(resolve => setTimeout(resolve, 220))
        await flushPromises()
        if (width > 760) expect(slot.attributes('style')).toBe(moved)
      }
      if (pending) {
        request.resolve(workspace({ positions: body.positions, widgetPositions: body.widgetPositions }))
        await flushPromises()
        expect(slot.attributes('style')).toBe(moved)
      }
      expect(updateWorkspace).toHaveBeenCalledTimes(1)
    } finally {
      wrapper.unmount()
    }
  })

  it('preserves a moved widget when resizing instead of resetting its default column', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const widget = wrapper.get('[aria-label="widget:clock"]')
    widget.get('.desktop-widget__drag-handle').element.dispatchEvent(pointer('pointerdown', 900, 40))
    window.dispatchEvent(pointer('pointermove', 760, 180))
    window.dispatchEvent(pointer('pointerup', 760, 180))
    await flushPromises()
    const moved = widget.attributes('style')
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1270 })
      window.dispatchEvent(new Event('resize'))
      await new Promise(resolve => setTimeout(resolve, 220))
      await flushPromises()
      expect(widget.attributes('style')).toBe(moved)
      expect(updateWorkspace).toHaveBeenCalledTimes(1)
    } finally {
      wrapper.unmount()
    }
  })

  it('restores saved widget anchors when widening an initially compact desktop', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 650 })
    loadWorkspace.mockResolvedValueOnce(workspace({ widgetPositions: { 'widget:clock': { x: 0.5, y: 0 } } }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    try {
      expect(wrapper.find('[aria-label="widget:clock"]').exists()).toBe(false)
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
      window.dispatchEvent(new Event('resize'))
      await new Promise(resolve => setTimeout(resolve, 220))
      await flushPromises()
      expect(wrapper.get('[aria-label="widget:clock"]').attributes('style')).toContain('left: 570px')
      expect(updateWorkspace).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it.each([[1920, 1080], [1600, 1000], [1280, 1000]])('keeps grid spacing when growing to %sx%s and returning', async (width, height) => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const icons = wrapper.findAll('[data-icon-key]')
    const coordinates = () => icons.map(icon =>
      [...(icon.element as HTMLElement).style.transform.matchAll(/(-?[\d.]+)px/g)]
        .map(match => Math.round(Number(match[1]) * 1000) / 1000))
    const styles = coordinates()
    const widgets = ALL_WIDGET_KEYS.map(key => wrapper.get(`[aria-label="${key}"]`))
    const widgetTops = () => widgets.map(widget => Math.round(parseFloat((widget.element as HTMLElement).style.top)))
    const tops = widgetTops()
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height })
      window.dispatchEvent(new Event('resize'))
      await new Promise(resolve => setTimeout(resolve, 220))
      await flushPromises()
      expect(coordinates()).toEqual(styles)
      expect(widgetTops()).toEqual(tops)
      expect(parseFloat((widgets[0]!.element as HTMLElement).style.left)).toBeGreaterThanOrEqual(width - 24 - 375 - 95)
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
      window.dispatchEvent(new Event('resize'))
      await new Promise(resolve => setTimeout(resolve, 220))
      await flushPromises()
      expect(coordinates()).toEqual(styles)
      expect(widgetTops()).toEqual(tops)
      expect(updateWorkspace).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('persists a widget drop in widgetPositions and supports keyboard nudging', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const widget = wrapper.get('[aria-label="widget:clock"]')
    const handle = widget.find('.desktop-widget__drag-handle')

    handle.element.dispatchEvent(pointer('pointerdown', 900, 40))
    window.dispatchEvent(pointer('pointermove', 760, 180))
    window.dispatchEvent(pointer('pointerup', 760, 180))
    await flushPromises()

    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    expect(updateWorkspace.mock.calls[0]?.[0].widgetPositions['widget:clock']).toBeDefined()

    await widget.trigger('keydown', { key: 'ArrowLeft', ctrlKey: true })
    await flushPromises()
    expect(updateWorkspace).toHaveBeenCalledTimes(2)
    expect(updateWorkspace.mock.calls[1]?.[0].widgetPositions).toEqual(expect.objectContaining({
      'widget:clock': expect.any(Object),
    }))
    wrapper.unmount()
  })

  it('keeps the newest optimistic position while an earlier position write settles', async () => {
    const firstWrite = deferred<DesktopWorkspace>()
    const secondWrite = deferred<DesktopWorkspace>()
    updateWorkspace
      .mockImplementationOnce(() => firstWrite.promise)
      .mockImplementationOnce(() => secondWrite.promise)
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.get('[data-icon-key="nav:/overview"]')

    slot.element.dispatchEvent(pointer('pointerdown', 30, 30))
    window.dispatchEvent(pointer('pointermove', 145, 30))
    window.dispatchEvent(pointer('pointerup', 145, 30))
    await flushPromises()
    const firstPosition = updateWorkspace.mock.calls[0]![0].positions['nav:/overview']!

    slot.element.dispatchEvent(pointer('pointerdown', 145, 30))
    window.dispatchEvent(pointer('pointermove', 250, 30))
    window.dispatchEvent(pointer('pointerup', 250, 30))
    await flushPromises()
    const optimisticStyle = slot.attributes('style')
    expect(updateWorkspace).toHaveBeenCalledTimes(1)

    firstWrite.resolve(workspace({
      resourceVersion: `sha256:${'2'.repeat(64)}`,
      positions: { 'nav:/overview': firstPosition },
    }))
    await flushPromises()

    expect(updateWorkspace).toHaveBeenCalledTimes(2)
    expect(slot.attributes('style')).toBe(optimisticStyle)
    const finalBody = updateWorkspace.mock.calls[1]![0]
    secondWrite.resolve(workspace({
      resourceVersion: `sha256:${'3'.repeat(64)}`,
      positions: finalBody.positions,
    }))
    await flushPromises()

    expect(slot.attributes('style')).toBe(optimisticStyle)
    wrapper.unmount()
  })

  it('does not roll back a newer optimistic position when an earlier write fails', async () => {
    const firstWrite = deferred<DesktopWorkspace>()
    const secondWrite = deferred<DesktopWorkspace>()
    updateWorkspace
      .mockImplementationOnce(() => firstWrite.promise)
      .mockImplementationOnce(() => secondWrite.promise)
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.get('[data-icon-key="nav:/overview"]')

    slot.element.dispatchEvent(pointer('pointerdown', 30, 30))
    window.dispatchEvent(pointer('pointermove', 145, 30))
    window.dispatchEvent(pointer('pointerup', 145, 30))
    await flushPromises()
    slot.element.dispatchEvent(pointer('pointerdown', 145, 30))
    window.dispatchEvent(pointer('pointermove', 250, 30))
    window.dispatchEvent(pointer('pointerup', 250, 30))
    await flushPromises()
    const optimisticStyle = slot.attributes('style')

    firstWrite.reject(new Error('earlier write failed'))
    await flushPromises()

    expect(updateWorkspace).toHaveBeenCalledTimes(2)
    expect(slot.attributes('style')).toBe(optimisticStyle)
    const finalBody = updateWorkspace.mock.calls[1]![0]
    secondWrite.resolve(workspace({
      resourceVersion: `sha256:${'3'.repeat(64)}`,
      positions: finalBody.positions,
    }))
    await flushPromises()

    expect(slot.attributes('style')).toBe(optimisticStyle)
    wrapper.unmount()
  })

  it('captures the active pointer and safely releases it after a drop', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.find('[data-icon-key="nav:/overview"]')
    const setPointerCapture = vi.fn()
    const hasPointerCapture = vi.fn(() => true)
    const releasePointerCapture = vi.fn()
    Object.assign(slot.element, { setPointerCapture, hasPointerCapture, releasePointerCapture })

    slot.element.dispatchEvent(pointer('pointerdown', 30, 30))
    expect(setPointerCapture).not.toHaveBeenCalled()
    window.dispatchEvent(pointer('pointermove', 34, 30))
    expect(setPointerCapture).not.toHaveBeenCalled()
    window.dispatchEvent(pointer('pointermove', 145, 30))
    expect(setPointerCapture).toHaveBeenCalledWith(1)
    window.dispatchEvent(pointer('pointerup', 145, 30))
    await flushPromises()

    expect(hasPointerCapture).toHaveBeenCalledWith(1)
    expect(releasePointerCapture).toHaveBeenCalledWith(1)
    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('does not capture a normal click and keeps child click and double-click activation', async () => {
    const desktop = useDesktopMode()
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.find('[data-icon-key="nav:/overview"]')
    const icon = slot.find('button')
    const setPointerCapture = vi.fn()
    Object.assign(slot.element, { setPointerCapture })

    slot.element.dispatchEvent(pointer('pointerdown', 30, 30))
    window.dispatchEvent(pointer('pointerup', 30, 30))
    await icon.trigger('click')
    await flushPromises()

    expect(setPointerCapture).not.toHaveBeenCalled()
    expect(icon.classes()).toContain('desktop__icon--selected')

    await icon.trigger('dblclick')
    expect(desktop.windows.value).toHaveLength(1)
    wrapper.unmount()
  })

  it('selects intersecting icons with a desktop frame and exposes batch actions', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const root = wrapper.get<HTMLElement>('.desktop')
    const slots = wrapper.findAll<HTMLElement>('.desktop__icon-slot')
    vi.spyOn(slots[0]!.element, 'getBoundingClientRect').mockReturnValue({
      x: 20, y: 20, top: 20, right: 110, bottom: 116, left: 20,
      width: 90, height: 96, toJSON: () => ({}),
    })
    vi.spyOn(slots[1]!.element, 'getBoundingClientRect').mockReturnValue({
      x: 20, y: 120, top: 120, right: 110, bottom: 216, left: 20,
      width: 90, height: 96, toJSON: () => ({}),
    })

    root.element.dispatchEvent(pointer('pointerdown', 10, 10))
    window.dispatchEvent(pointer('pointermove', 125, 225))
    await flushPromises()
    expect(wrapper.find('.desktop__selection-box').exists()).toBe(true)
    window.dispatchEvent(pointer('pointerup', 125, 225))
    await flushPromises()

    expect(slots[0]!.find('button').classes()).toContain('desktop__icon--selected')
    expect(slots[1]!.find('button').classes()).toContain('desktop__icon--selected')
    expect(wrapper.find('.desktop__selection-box').exists()).toBe(false)
    expect(wrapper.find('.desktop__selection-actions').text()).toContain('已选 2 项')
    wrapper.unmount()
  })

  it('adds icons with Control and moves the selected group in one workspace write', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const overview = wrapper.get('[data-icon-key="nav:/overview"]')
    const monitoring = wrapper.get('[data-icon-key="nav:/monitoring"]')

    await overview.get('button').trigger('click')
    await monitoring.get('button').trigger('click', { ctrlKey: true })
    expect(wrapper.find('.desktop__selection-actions').text()).toContain('已选 2 项')

    overview.element.dispatchEvent(pointer('pointerdown', 30, 30))
    window.dispatchEvent(pointer('pointermove', 250, 30))
    window.dispatchEvent(pointer('pointerup', 250, 30))
    await flushPromises()

    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    const positions = updateWorkspace.mock.calls[0]![0].positions
    expect(positions['nav:/overview']?.x).toBeGreaterThan(0)
    expect(positions['nav:/monitoring']?.x).toBe(positions['nav:/overview']?.x)
    expect(positions['nav:/monitoring']?.y).toBeGreaterThan(positions['nav:/overview']?.y || 0)
    wrapper.unmount()
  })

  it('cancels a selection frame without replacing the previous selection', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const overview = wrapper.get('[data-icon-key="nav:/overview"] button')
    await overview.trigger('click')

    wrapper.get('.desktop').element.dispatchEvent(pointer('pointerdown', 400, 300))
    window.dispatchEvent(pointer('pointermove', 520, 420))
    window.dispatchEvent(pointer('pointercancel', 520, 420))
    await flushPromises()

    expect(overview.classes()).toContain('desktop__icon--selected')
    expect(wrapper.find('.desktop__selection-box').exists()).toBe(false)
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('selects all icons from the keyboard and offers every system icon for removal', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const desktop = wrapper.get<HTMLElement>('.desktop')
    desktop.element.focus()

    await desktop.trigger('keydown', { key: 'a', ctrlKey: true })
    expect(wrapper.findAll('.desktop__icon--selected')).toHaveLength(desktopApps.length)
    expect(wrapper.find('.desktop__selection-actions').text()).toContain(`已选 ${desktopApps.length} 项`)

    await desktop.trigger('keydown', { key: 'Delete' })
    await flushPromises()
    // Hiding applies to every selected system icon, including the guide entry.
    const dialog = Array.from(document.body.querySelectorAll<HTMLElement>('.modal-panel'))
      .find((panel) => panel.textContent?.includes(`确认从桌面移除 ${desktopApps.length} 项`))
    expect(dialog).toBeDefined()
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps a cross-page drag aligned while bounded edge scrolling advances the work area', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const workArea = wrapper.find<HTMLElement>('.desktop__icons').element
    const slot = wrapper.find('[data-icon-key="nav:/overview"]')
    let frameCallback: FrameRequestCallback | undefined
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frameCallback = callback
      return 71
    })
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    Object.defineProperties(workArea, {
      clientHeight: { configurable: true, value: 300 },
      scrollHeight: { configurable: true, value: 1_200 },
    })
    vi.spyOn(workArea, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, top: 0, right: 600, bottom: 300, left: 0,
      width: 600, height: 300, toJSON: () => ({}),
    })

    slot.element.dispatchEvent(pointer('pointerdown', 30, 100))
    window.dispatchEvent(pointer('pointermove', 30, 290))
    const before = Number.parseFloat((slot.attributes('style') || '').match(/translate3d\([^,]+,\s*([\d.]+)px/)?.[1] || '0')
    expect(frameCallback).toBeTypeOf('function')
    frameCallback?.(performance.now())
    await flushPromises()
    const after = Number.parseFloat((slot.attributes('style') || '').match(/translate3d\([^,]+,\s*([\d.]+)px/)?.[1] || '0')

    expect(workArea.scrollTop).toBeGreaterThan(0)
    expect(after).toBeGreaterThan(before)
    window.dispatchEvent(pointer('pointercancel', 30, 290))
    expect(cancelFrame).toHaveBeenCalledWith(71)
    requestFrame.mockRestore()
    cancelFrame.mockRestore()
    wrapper.unmount()
  })

  it('holds a newly expanded drag surface while the pointer returns from the bottom edge', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const workArea = wrapper.find<HTMLElement>('.desktop__icons').element
    const slot = wrapper.find('[data-icon-key="nav:/overview"]')
    let frameCallback: FrameRequestCallback | undefined
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frameCallback = callback
      return 72
    })
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    Object.defineProperties(workArea, {
      clientHeight: { configurable: true, value: 300 },
      scrollHeight: { configurable: true, value: 300 },
    })
    vi.spyOn(workArea, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, top: 0, right: 600, bottom: 300, left: 0,
      width: 600, height: 300, toJSON: () => ({}),
    })

    const heightOf = () => Number.parseFloat(
      (wrapper.find('.desktop__icons-scroll-space').attributes('style') || '')
        .match(/height:\s*([\d.]+)px/)?.[1] || '0',
    )
    const initialHeight = heightOf()

    slot.element.dispatchEvent(pointer('pointerdown', 30, 100))
    window.dispatchEvent(pointer('pointermove', 30, 290))
    frameCallback?.(performance.now())
    await flushPromises()
    const expandedHeight = heightOf()

    expect(expandedHeight).toBeGreaterThan(initialHeight)

    window.dispatchEvent(pointer('pointermove', 30, 150))
    await flushPromises()
    expect(heightOf()).toBe(expandedHeight)

    window.dispatchEvent(pointer('pointerup', 30, 150))
    await flushPromises()
    expect(heightOf()).toBeLessThan(expandedHeight)

    requestFrame.mockRestore()
    cancelFrame.mockRestore()
    wrapper.unmount()
  })

  it('cancels and restores the saved position when pointer capture is lost', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.find('[data-icon-key="nav:/overview"]')
    Object.assign(slot.element, {
      setPointerCapture: vi.fn(),
      hasPointerCapture: vi.fn(() => false),
      releasePointerCapture: vi.fn(),
    })

    slot.element.dispatchEvent(pointer('pointerdown', 30, 30))
    window.dispatchEvent(pointer('pointermove', 145, 30))
    await flushPromises()
    expect(slot.classes()).toContain('desktop__icon-slot--dragging')

    slot.element.dispatchEvent(pointer('lostpointercapture', 145, 30))
    await flushPromises()

    expect(slot.classes()).not.toContain('desktop__icon-slot--dragging')
    expect(slot.attributes('style')).toContain('left: 0px')
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('cancels an active drag when a second pointer appears', async () => {
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const slot = wrapper.find('[data-icon-key="nav:/overview"]')

    slot.element.dispatchEvent(pointer('pointerdown', 30, 30, { pointerType: 'touch' }))
    window.dispatchEvent(pointer('pointermove', 145, 30, { pointerType: 'touch' }))
    await flushPromises()
    expect(slot.classes()).toContain('desktop__icon-slot--dragging')

    window.dispatchEvent(pointer('pointerdown', 220, 120, {
      id: 2,
      pointerType: 'touch',
      isPrimary: false,
    }))
    await flushPromises()

    expect(slot.classes()).not.toContain('desktop__icon-slot--dragging')
    expect(slot.attributes('style')).toContain('left: 0px')
    expect(document.body.classList.contains('desktop-icon-dragging')).toBe(false)
    window.dispatchEvent(pointer('pointerup', 145, 30))
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps saved positions for hidden entries while auto-arranging visible icons', async () => {
    loadWorkspace.mockResolvedValueOnce(workspace({
      hiddenEntryKeys: ['app:hidden'],
      positions: { 'app:hidden': { x: 0.75, y: 0.5 } },
      widgetPositions: {
        'widget:clock': { x: 0.4073756432246998, y: 0 },
        'widget:monitor': { x: 0.7332761578044596, y: 0.3246753246753247 },
      },
    }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    await wrapper.trigger('contextmenu', { clientX: 220, clientY: 160 })
    await flushPromises()
    const manage = wrapper.findAll('.desktop__context-menu [role="menuitem"]')
      .find((item) => item.text().includes('桌面布局管理'))
    await manage?.trigger('click')
    await flushPromises()
    document.body.querySelector<HTMLButtonElement>('.desktop-icon-manager__layout-action')?.click()
    await flushPromises()

    expect(updateWorkspace).toHaveBeenCalledWith(expect.objectContaining({
      hiddenEntryKeys: ['app:hidden'],
      positions: expect.objectContaining({ 'app:hidden': { x: 0.75, y: 0.5 } }),
      widgetPositions: expect.objectContaining({
        'widget:clock': { x: 0.4073756432246998, y: 0 },
        'widget:monitor': { x: 0.7332761578044596, y: 0.3246753246753247 },
      }),
    }))
    wrapper.unmount()
  })

  it('keeps compact auto layout temporary and disables position writes', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 640 })
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    await wrapper.trigger('contextmenu', { clientX: 220, clientY: 160 })
    await flushPromises()
    const items = wrapper.findAll('.desktop__context-menu [role="menuitem"]')
    expect(items.slice(0, 3).map((item) => item.text())).toEqual([
      '刷新桌面',
      '添加快捷方式',
      '新建分组',
    ])
    expect(items.some((item) => item.text().includes('自动整理'))).toBe(false)
    expect(items.some((item) => item.text().includes('恢复默认位置'))).toBe(false)
    expect(items.some((item) => item.text().includes('整理模式'))).toBe(false)

    await items.find((item) => item.text().includes('桌面布局管理'))?.trigger('click')
    await flushPromises()
    const autoArrange = document.body.querySelector<HTMLButtonElement>('.desktop-icon-manager__layout-action')
    expect(autoArrange?.disabled).toBe(true)
    autoArrange?.click()
    await flushPromises()
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('pages compact icons sideways in row-major order without writing positions', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 568 })
    const extra: DesktopEntry = {
      key: 'app:extra',
      kind: 'app',
      id: 'extra',
      name: 'Extra app',
      launch: 'external',
      url: 'https://example.com',
    }
    loadEntries.mockResolvedValueOnce({
      apps: [extra], sites: [], visible: [extra], loadedAt: Date.now(),
    })
    loadWorkspace.mockResolvedValueOnce(workspace({ hiddenWidgetKeys: [...ALL_WIDGET_KEYS] }))

    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const offset = (key: string) => (wrapper.get(`[data-icon-key="${key}"]`).attributes('style') || '')
      .match(/translate3d\(([\d.]+)px,\s*([\d.]+)px/)!.slice(1, 3).map(Number)
    const grid = wrapper.get('.desktop__icons')

    // The jsdom work area is 296×480: three columns and four rows per page.
    expect(grid.classes()).toContain('desktop__icons--paged')
    const [overviewX, overviewY] = offset('nav:/overview')
    const [monitoringX, monitoringY] = offset('nav:/monitoring')
    const [, aiY] = offset('nav:/ai')
    expect(monitoringY).toBe(overviewY)
    expect(monitoringX).toBeGreaterThan(overviewX!)
    expect(aiY).toBeGreaterThan(overviewY!)
    const [extraX] = offset('app:extra')
    expect(extraX).toBeGreaterThanOrEqual(296)
    expect(wrapper.get('.desktop__icons-scroll-space').attributes('style')).toContain('height: 0px')
    expect(wrapper.findAll('.desktop__pager-page')).toHaveLength(2)
    expect(wrapper.find('.desktop__widget-page').exists()).toBe(false)

    const dots = wrapper.findAll('.desktop__pager-dot')
    expect(dots.map(dot => dot.attributes('aria-label'))).toEqual(['第 1 页，共 2 页', '第 2 页，共 2 页'])
    expect(dots[0]!.attributes('aria-current')).toBe('page')
    await dots[1]!.trigger('click')
    expect(dots[1]!.attributes('aria-current')).toBe('page')
    expect(dots[0]!.attributes('aria-current')).toBeUndefined()
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('follows the saved wide column order on compact pages', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 568 })
    loadWorkspace.mockResolvedValueOnce(workspace({
      positions: {
        'nav:/settings': { x: 0, y: 0 },
        'nav:/files': { x: 0, y: 0.2 },
        'nav:/overview': { x: 0.1, y: 0 },
      },
    }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const offset = (key: string) => (wrapper.get(`[data-icon-key="${key}"]`).attributes('style') || '')
      .match(/translate3d\(([\d.]+)px,\s*([\d.]+)px/)!.slice(1, 3).map(Number)

    const [settingsX, settingsY] = offset('nav:/settings')
    const [filesX, filesY] = offset('nav:/files')
    const [overviewX, overviewY] = offset('nav:/overview')
    const [monitoringX, monitoringY] = offset('nav:/monitoring')
    expect([settingsY, filesY, overviewY]).toEqual([settingsY, settingsY, settingsY])
    expect(settingsX).toBeLessThan(filesX!)
    expect(filesX).toBeLessThan(overviewX!)
    // Entries without a saved position follow the saved ones.
    expect(monitoringY).toBeGreaterThan(settingsY!)
    expect(monitoringX).toBe(settingsX)
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('opens a compact group as a folder sheet and returns focus when it closes', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })
    const id = 'b'.repeat(32)
    loadWorkspace.mockResolvedValueOnce(workspace({
      groups: [{ id, name: 'Tools', columns: 4, rows: 0, collapsed: true,
        members: ['nav:/terminal', 'nav:/files'], slots: { 'nav:/files': 0, 'nav:/terminal': 1 } }],
    }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    expect(wrapper.find('.desktop-group').exists()).toBe(false)
    expect(wrapper.get('[data-icon-key="nav:/terminal"]').attributes('style')).toContain('display: none')
    const tile = wrapper.get('.desktop-folder-tile')
    expect(tile.attributes('aria-label')).toBe('打开分组「Tools」，2 项')
    expect(tile.attributes('aria-expanded')).toBe('false')

    await tile.trigger('click')
    await flushPromises()
    const sheet = wrapper.get('.desktop-folder [role="dialog"]')
    expect(sheet.attributes('aria-modal')).toBe('true')
    expect(sheet.get('.desktop-folder__title').text()).toBe('Tools')
    expect(sheet.findAll('.desktop-folder__grid .desktop__icon').map(icon => icon.attributes('aria-label'))).toEqual(['文件', '终端'])
    expect(document.activeElement?.getAttribute('aria-label')).toBe('文件')
    expect(tile.attributes('aria-expanded')).toBe('true')
    // The sheet is not blank desktop space.
    await sheet.get('.desktop-folder__title').trigger('contextmenu', { clientX: 120, clientY: 300 })
    await flushPromises()
    expect(wrapper.find('.desktop__context-menu').exists()).toBe(false)

    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(wrapper.find('.desktop-folder [role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(tile.element)

    // Launching a member closes the sheet before the window opens.
    await tile.trigger('click')
    await flushPromises()
    await wrapper.get('.desktop-folder__grid .desktop__icon[aria-label="终端"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.desktop-folder [role="dialog"]').exists()).toBe(false)
    expect(useDesktopMode().windows.value.map(windowState => windowState.path)).toEqual(['/terminal'])
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('turns one compact page per vertical wheel notch', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 568 })
    loadWorkspace.mockResolvedValueOnce(workspace({ hiddenWidgetKeys: [...ALL_WIDGET_KEYS] }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const current = () => wrapper.findAll('.desktop__pager-dot').findIndex(dot => dot.attributes('aria-current') === 'page')
    const grid = wrapper.get('.desktop__icons').element
    const wheel = (deltaY: number, deltaX = 0) => {
      const event = new WheelEvent('wheel', { deltaX, deltaY, bubbles: true, cancelable: true })
      grid.dispatchEvent(event)
      return event
    }

    expect(current()).toBe(0)
    expect(wheel(120).defaultPrevented).toBe(true)
    await flushPromises()
    expect(current()).toBe(1)
    // A burst of notches within the throttle window turns only one page.
    wheel(120)
    await flushPromises()
    expect(current()).toBe(1)
    // Horizontal trackpad gestures stay with native snapping.
    expect(wheel(10, 80).defaultPrevented).toBe(false)
    wrapper.unmount()
  })

  it('shows the widgets on a phone -1 page that loads only once revealed', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 568 })
    const resources = vi.spyOn(api.system, 'resources').mockRejectedValue(new Error('offline'))
    loadWorkspace.mockResolvedValueOnce(workspace({
      hiddenWidgetKeys: ['widget:services'],
      widgetPositions: { 'widget:monitor': { x: 1, y: 0 }, 'widget:clock': { x: 1, y: 0.4 } },
    }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const dots = () => wrapper.findAll('.desktop__pager-dot')
    const current = () => dots().findIndex(dot => dot.attributes('aria-current') === 'page')

    // The desktop opens on the first icon page; the widget page sits to its left.
    expect(dots().map(dot => dot.attributes('aria-label'))).toEqual(['小插件', '第 1 页，共 2 页', '第 2 页，共 2 页'])
    expect(current()).toBe(1)
    expect(wrapper.findAll('.desktop__pager-page')).toHaveLength(3)
    expect(wrapper.get('.desktop__pager').isVisible()).toBe(true)
    const overviewX = Number((wrapper.get('[data-icon-key="nav:/overview"]').attributes('style') || '')
      .match(/translate3d\(([\d.]+)px/)![1])
    expect(overviewX).toBeGreaterThanOrEqual(296)
    const page = wrapper.get('.desktop__widget-page')
    expect(page.attributes('aria-label')).toBe('小插件')
    expect(page.findAll('.desktop-widget-slot')).toHaveLength(0)
    expect(resources).not.toHaveBeenCalled()

    await dots()[0]!.trigger('click')
    await flushPromises()
    expect(current()).toBe(0)
    expect(wrapper.get('.desktop__pager').isVisible()).toBe(false)
    // Visible widgets only, in their saved top-to-bottom order.
    expect(page.findAll('.desktop-widget-slot').map(slot => slot.attributes('aria-label'))).toEqual(['widget:monitor', 'widget:clock'])
    expect(resources).toHaveBeenCalledTimes(1)

    // Inside the widget column the wheel scrolls; at its bottom edge it turns to the icons.
    const column = page.element as HTMLElement
    Object.defineProperties(column, {
      scrollHeight: { configurable: true, value: 800 },
      clientHeight: { configurable: true, value: 300 },
    })
    const inside = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })
    column.dispatchEvent(inside)
    expect(inside.defaultPrevented).toBe(false)
    expect(current()).toBe(0)
    Object.defineProperty(column, 'scrollTop', { configurable: true, value: 500 })
    const edge = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })
    column.dispatchEvent(edge)
    await flushPromises()
    expect(edge.defaultPrevented).toBe(true)
    expect(current()).toBe(1)

    expect(wrapper.get('.desktop__pager').isVisible()).toBe(true)
    await page.get('.desktop__widget-page-edit').trigger('click')
    await flushPromises()
    expect(document.body.querySelector('.desktop-icon-manager__section--widgets')?.textContent).toContain('桌面小插件')
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
    resources.mockRestore()
  })

  it.each([false, true])('keeps a held group pixel-following across cells and collisions (collapsed=%s)', async collapsed => {
    const id = 'a'.repeat(32)
    const initial = workspace({ groups: [{ id, name: 'Group', members: ['nav:/overview', 'nav:/terminal'], columns: 4, collapsed }],
      positions: { [`group:${id}`]: { x: 0, y: 0 } },
      hiddenWidgetKeys: ['widget:clock', 'widget:monitor', 'widget:services'],
    })
    loadWorkspace.mockResolvedValueOnce(initial)
    updateWorkspace.mockImplementation(async body => ({ ...initial, ...body, shortcuts: initial.shortcuts, resourceVersion: `sha256:${'2'.repeat(64)}` }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const group = wrapper.get('.desktop-group')
    const header = group.get('.desktop-group__header')
    const original = group.attributes('style')
    header.element.dispatchEvent(pointer('pointerdown', 200, 80))
    // Irregular and reversing sub-cell increments must never snap or jump back while held.
    for (const [dx, dy] of [[13, 7], [14, 8], [95, 100], [96, 101], [23, 201], [24, 202]]) {
      window.dispatchEvent(pointer('pointermove', 200 + dx!, 80 + dy!))
      await flushPromises()
      expect(group.attributes('style')).toContain(`translate3d(${dx}px, ${dy}px, 0)`)
      expect(group.classes()).toContain('desktop-group--dragging')
      expect(updateWorkspace).not.toHaveBeenCalled()
    }
    window.dispatchEvent(pointer('pointercancel', 224, 282))
    await flushPromises()
    expect(group.attributes('style')).toBe(original)
    expect(group.classes()).not.toContain('desktop-group--dragging')
    expect(updateWorkspace).not.toHaveBeenCalled()
    header.element.dispatchEvent(pointer('pointerdown', 200, 80))
    window.dispatchEvent(pointer('pointermove', 213, 87))
    window.dispatchEvent(pointer('pointerup', 213, 87))
    await flushPromises()
    expect(updateWorkspace).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('keeps group containers and members accessible when dynamic entries overflow the position budget', async () => {
    const extras: DesktopEntry[] = Array.from({ length: 512 }, (_, index) => ({
      key: `app:overflow-${index}`, kind: 'app', id: `overflow-${index}`,
      name: `Extra ${index}`, launch: 'external', url: `https://example.com/${index}`,
    }))
    loadEntries.mockResolvedValueOnce({ apps: extras, sites: [], visible: extras, loadedAt: Date.now() })
    loadWorkspace.mockResolvedValueOnce(workspace({ groups: [{
      id: 'a'.repeat(32), name: 'Group', members: ['nav:/overview'], columns: 3, collapsed: false,
    }] }))
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.get('.desktop-group').attributes('style')).not.toContain('display: none')
    expect(wrapper.get('[data-icon-key="nav:/overview"]').attributes('style')).not.toContain('display: none')
    expect(wrapper.get('[data-icon-key="app:overflow-511"]').attributes('style')).not.toContain('display: none')
    expect(wrapper.find('.desktop__icons-overflow-note').exists()).toBe(true)
    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  }, 10_000)

  it('keeps icons beyond the 512-position limit separate and refuses false auto-arrange success', async () => {
    const firstOverflow = 512 - desktopApps.length
    const extras: DesktopEntry[] = Array.from({ length: firstOverflow + 1 }, (_, index) => ({
      key: `app:extra-${index}`,
      kind: 'app',
      id: `extra-${index}`,
      name: `Extra ${index}`,
      launch: 'external',
      url: `https://example.com/${index}`,
    }))
    loadEntries.mockResolvedValueOnce({
      apps: extras, sites: [], visible: extras, loadedAt: Date.now(),
    })

    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()
    const supported = wrapper.find(`[data-icon-key="app:extra-${firstOverflow - 1}"]`)
    const overflow = wrapper.find(`[data-icon-key="app:extra-${firstOverflow}"]`)

    expect(overflow.attributes('style')).not.toBe(supported.attributes('style'))
    expect(overflow.attributes('style')).not.toContain('display: none')
    expect(wrapper.find('.desktop__icons-overflow-note').text()).toContain('另有 1 个图标')

    await wrapper.trigger('contextmenu', { clientX: 220, clientY: 160 })
    await flushPromises()
    const manage = wrapper.findAll('.desktop__context-menu [role="menuitem"]')
      .find((item) => item.text().includes('桌面布局管理'))
    await manage?.trigger('click')
    await flushPromises()
    document.body.querySelector<HTMLButtonElement>('.desktop-icon-manager__layout-action')?.click()
    await flushPromises()

    expect(updateWorkspace).not.toHaveBeenCalled()
    wrapper.unmount()
  }, 10_000)

  it('reserves comfortable default vertical scroll space on wide desktops and expands below pinned windows', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    const workArea = wrapper.get<HTMLElement>('.desktop__icons').element
    vi.spyOn(workArea, 'getBoundingClientRect').mockReturnValue({
      x: 12, y: 16, top: 16, right: 1428, bottom: 828, left: 12,
      width: 1416, height: 812, toJSON: () => ({}),
    })
    window.dispatchEvent(new Event('resize'))
    await flushPromises()

    const scrollSpaceHeight = () => Number.parseFloat(
      (wrapper.get('.desktop__icons-scroll-space').attributes('style') || '')
        .match(/height:\s*([\d.]+)px/)?.[1] || '0',
    )
    // Default wide desktop is scrollable immediately without needing icons to overflow first.
    const defaultHeight = scrollSpaceHeight()
    expect(defaultHeight).toBeGreaterThan(812 + 300)

    const desktop = useDesktopMode()
    const firstId = desktop.openWindow('/overview', 'route.overview', false)
    const secondId = desktop.openWindow('/files', 'route.files', true)
    await flushPromises()

    // Pin button sits immediately to the left of minimize in the titlebar actions.
    const firstWindowEl = document.body.querySelector<HTMLElement>(`#desktop-window-${firstId}`)!
    const actions = Array.from(firstWindowEl.querySelectorAll<HTMLButtonElement>('.desktop-window__action'))
    expect(actions[0]?.classList.contains('desktop-window__action--pin')).toBe(true)
    expect(actions[1]?.classList.contains('desktop-window__action--minimize')).toBe(true)

    // Pin both windows in place snapped to desktop grid multiples (even when icons sit behind them).
    const firstFloatBeforePin = { ...desktop.windows.value.find((item) => item.id === firstId)!.geometry }
    actions[0]!.click()
    await flushPromises()
    desktop.updateGeometry(secondId, { left: 202, top: 116, width: 660, height: 496 })
    await flushPromises()
    const secondWindowEl = document.body.querySelector<HTMLElement>(`#desktop-window-${secondId}`)!
    secondWindowEl.querySelector<HTMLButtonElement>('.desktop-window__action--pin')!.click()
    await flushPromises()

    const firstState = desktop.windows.value.find((item) => item.id === firstId)!
    const secondState = desktop.windows.value.find((item) => item.id === secondId)!
    expect(firstState.pinned).toBe(true)
    expect(secondState.pinned).toBe(true)
    expect(firstState.pinnedGeometry).not.toBeNull()
    expect(secondState.pinnedGeometry).not.toBeNull()

    // Both pinned windows are mounted inside the scrollable desktop work area.
    const pinnedHost = wrapper.get('.desktop__pinned-windows').element
    expect(pinnedHost.querySelector(`#desktop-window-${firstId}`)).not.toBeNull()
    expect(pinnedHost.querySelector(`#desktop-window-${secondId}`)).not.toBeNull()

    // Both pinned windows calibrate to desktop grid multiples and pin right in place.
    const a = firstState.pinnedGeometry!
    const b = secondState.pinnedGeometry!
    expect(a.left % 95).toBe(0)
    expect(a.top % 100).toBe(0)
    expect((a.width + 5) % 95).toBe(0)
    expect((a.height + 4) % 100).toBe(0)
    expect(Math.abs(a.left - (firstFloatBeforePin.left - 12))).toBeLessThanOrEqual(48)
    expect(Math.abs(a.top - (firstFloatBeforePin.top - 16))).toBeLessThanOrEqual(50)
    expect(b).toEqual({ left: 190, top: 100, width: 660, height: 496 })

    // Moving a pinned window lower expands comfortable reserve below the lowest pinned window.
    desktop.updatePinnedGeometry(secondId, { left: 190, top: 1000, width: 660, height: 496 }, { width: 1416, height: 812 })
    await flushPromises()
    const lowestPinnedBottom = Math.max(a.top + a.height, 1000 + 496)
    expect(scrollSpaceHeight()).toBeGreaterThanOrEqual(lowestPinnedBottom + 360)

    // Clicking the pin button again cleanly returns the window to floating mode.
    pinnedHost.querySelector<HTMLButtonElement>(`#desktop-window-${firstId} .desktop-window__action--pin`)!.click()
    await flushPromises()
    expect(desktop.windows.value.find((item) => item.id === firstId)?.pinned).toBe(false)
    expect(pinnedHost.querySelector(`#desktop-window-${firstId}`)).toBeNull()
    expect(document.body.querySelector(`#desktop-window-${firstId}`)).not.toBeNull()

    wrapper.unmount()
  })

  it('reveals an offscreen pinned window smoothly from the taskbar and preserves body scroll across pin toggles', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
    const previousMatchMedia = window.matchMedia
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      })),
    })
    const wrapper = mount(DesktopView, { attachTo: document.body })
    await flushPromises()

    const workArea = wrapper.get<HTMLElement>('.desktop__icons').element
    Object.defineProperties(workArea, {
      clientHeight: { configurable: true, value: 812 },
      scrollHeight: { configurable: true, value: 2600 },
    })
    vi.spyOn(workArea, 'getBoundingClientRect').mockReturnValue({
      x: 12, y: 16, top: 16, right: 1428, bottom: 828, left: 12,
      width: 1416, height: 812, toJSON: () => ({}),
    })
    window.dispatchEvent(new Event('resize'))
    await flushPromises()

    const desktop = useDesktopMode()
    const id = desktop.openWindow('/overview', 'route.overview', false)
    await flushPromises()

    const bodyEl = document.body.querySelector<HTMLElement>(`#desktop-window-${id} .desktop-window__body`)!
    bodyEl.scrollTop = 140

    // Pin window; internal body scrollTop stays preserved across the teleport move.
    document.body.querySelector<HTMLButtonElement>(`#desktop-window-${id} .desktop-window__action--pin`)!.click()
    await flushPromises()
    expect(document.body.querySelector<HTMLElement>(`#desktop-window-${id} .desktop-window__body`)!.scrollTop).toBe(140)

    // Place the pinned window further down on the desktop (grid-aligned 7x5) and scroll away to top.
    desktop.updatePinnedGeometry(id, { left: 190, top: 1300, width: 660, height: 496 }, { width: 1416, height: 812 })
    workArea.scrollTop = 0
    await flushPromises()

    // Clicking the focused pinned window's taskbar item while scrolled away reveals it instead of minimizing it.
    const taskbarItem = wrapper.get<HTMLButtonElement>(`[data-window-id="${id}"]`)
    expect(taskbarItem.classes()).toContain('desktop__taskbar-item--pinned')
    await taskbarItem.trigger('click')
    await flushPromises()

    expect(desktop.windows.value.find((item) => item.id === id)?.minimized).toBe(false)
    expect(workArea.scrollTop).toBeGreaterThan(900)

    // Clicking the taskbar item again while the pinned window is visible minimizes it and reclaims its extra scroll height.
    const expandedScrollHeight = Number.parseFloat(
      (wrapper.get('.desktop__icons-scroll-space').attributes('style') || '').match(/height:\s*([\d.]+)px/)?.[1] || '0',
    )
    await taskbarItem.trigger('click')
    await flushPromises()
    expect(desktop.windows.value.find((item) => item.id === id)?.minimized).toBe(true)
    const minimizedScrollHeight = Number.parseFloat(
      (wrapper.get('.desktop__icons-scroll-space').attributes('style') || '').match(/height:\s*([\d.]+)px/)?.[1] || '0',
    )
    expect(minimizedScrollHeight).toBeLessThan(expandedScrollHeight)

    // Restore and drag the pinned window titlebar while the desktop is scrolled down:
    // the window must move by the pointer delta (never jump by scrollTop), show the
    // live desktop-grid snap guide, and snap cleanly to the nearest grid slot on release.
    desktop.restoreWindow(id)
    await flushPromises()
    workArea.scrollTop = 720
    const beforeDrag = { ...desktop.windows.value.find((item) => item.id === id)!.pinnedGeometry! }
    const titlebar = document.body.querySelector<HTMLElement>(`#desktop-window-${id} .desktop-window__titlebar`)!
    titlebar.dispatchEvent(pointer('pointerdown', 300, 140))
    window.dispatchEvent(pointer('pointermove', 405, 255))
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
    await flushPromises()
    // Mid-drag tracks the pointer delta directly without jumping by scrollTop=720.
    expect(desktop.windows.value.find((item) => item.id === id)!.pinnedGeometry).toEqual({
      left: 295,
      top: 1415,
      width: beforeDrag.width,
      height: beforeDrag.height,
    })
    const guide = wrapper.find('.desktop__pinned-snap-guide')
    expect(guide.exists()).toBe(true)
    expect(guide.attributes('style')).toContain('left: 285px;')
    expect(guide.attributes('style')).toContain('top: 1400px;')
    window.dispatchEvent(pointer('pointerup', 405, 255))
    await flushPromises()
    expect(wrapper.find('.desktop__pinned-snap-guide').exists()).toBe(false)
    const afterDrag = desktop.windows.value.find((item) => item.id === id)!.pinnedGeometry!
    // Moved +105,+115 from (190, 1300) -> live (295, 1415) -> snaps cleanly to col 3 (285), row 14 (1400).
    expect(afterDrag).toEqual({ left: 285, top: 1400, width: beforeDrag.width, height: beforeDrag.height })

    // Resizing the east edge snaps to desktop grid columns while keeping the left edge stationary.
    const eastHandle = document.body.querySelector<HTMLElement>(`#desktop-window-${id} .desktop-window__resize--e`)!
    eastHandle.dispatchEvent(pointer('pointerdown', 945, 1600))
    window.dispatchEvent(pointer('pointermove', 1035, 1600))
    window.dispatchEvent(pointer('pointerup', 1035, 1600))
    await flushPromises()
    const afterResize = desktop.windows.value.find((item) => item.id === id)!.pinnedGeometry!
    expect(afterResize).toEqual({ left: 285, top: 1400, width: 755, height: beforeDrag.height })

    // Pinning a second floating window already positioned over empty scrolled space pins it in place without scrolling.
    workArea.scrollTop = 800
    const secondId = desktop.openWindow('/files', 'route.files', true)
    desktop.updateGeometry(secondId, { left: 490, top: 116, width: 660, height: 496 })
    await flushPromises()
    document.body.querySelector<HTMLButtonElement>(`#desktop-window-${secondId} .desktop-window__action--pin`)!.click()
    await flushPromises()
    const pinnedSecond = desktop.windows.value.find((item) => item.id === secondId)!.pinnedGeometry!
    // left = 490 - 12 = 478 -> col 5 (475); top = (116 - 16) + 800 = 900 -> row 9 (900), clear of top icons (<=796) and window 1 (1400).
    expect(pinnedSecond).toEqual({ left: 475, top: 900, width: 660, height: 496 })
    expect(workArea.scrollTop).toBe(800)

    Object.defineProperty(window, 'matchMedia', { configurable: true, value: previousMatchMedia })
    wrapper.unmount()
  })
})
