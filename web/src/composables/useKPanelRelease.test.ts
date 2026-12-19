// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import type { KPanelReleaseInfo } from '@/types/api'
import { useKPanelRelease } from './useKPanelRelease'

const stable: KPanelReleaseInfo = {
  channel: 'stable', version: '1.31.0', imageDigest: 'stable-digest', stale: false, cached: true,
  notes: [{ kind: 'changed', text: 'stable' }],
}
const preview: KPanelReleaseInfo = { ...stable, channel: 'preview', version: '1.32.0-rc.1', imageDigest: 'rc-digest' }
function setup() {
  let state!: ReturnType<typeof useKPanelRelease>
  const wrapper = mount({
    setup() {
      state = useKPanelRelease()
      return () => null
    },
  })
  return { ...state, close: () => wrapper.unmount() }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('KPanel release notes', () => {
  it('keeps embedded notes and refuses a stale result from the other channel', async () => {
    let finish!: (result: KPanelReleaseInfo) => void
    const get = vi.spyOn(api.settings.kpanelRelease, 'get').mockImplementation(() => new Promise(done => { finish = done }))
    const view = setup()
    const first = view.requestKPanelRelease('stable', () => true)
    expect(view.kpanelReleaseLoading.value).toBe(true)
    await view.requestKPanelRelease('preview', () => true, preview)
    expect(get).toHaveBeenCalledOnce()
    expect(get.mock.calls[0]?.[1]?.aborted).toBe(true)
    finish(stable)
    await first
    expect(view.kpanelRelease.value).toEqual(preview)
    expect(view.kpanelReleaseLoading.value).toBe(false)
    await view.requestKPanelRelease(undefined, () => true)
    expect(view.kpanelRelease.value).toBeUndefined()
    expect(get).toHaveBeenCalledOnce()
    view.close()
  })

  it('allows retry after timeout, ignores late responses and aborts on unmount', async () => {
    vi.useFakeTimers()
    const get = vi.spyOn(api.settings.kpanelRelease, 'get').mockResolvedValue(stable)
    const view = setup()
    const first = view.requestKPanelRelease('stable', () => true)
    vi.advanceTimersByTime(6000)
    await first
    expect(view.kpanelReleaseLoading.value).toBe(false)
    expect(view.kpanelRelease.value).toBeUndefined()
    expect(view.kpanelReleaseError.value).toBeTruthy()
    await view.requestKPanelRelease('stable', () => false)
    expect(view.kpanelRelease.value).toBeUndefined()
    await view.requestKPanelRelease('stable', () => true)
    expect(view.kpanelRelease.value).toEqual(stable)
    expect(view.kpanelReleaseError.value).toBe('')
    const retry = view.requestKPanelRelease('preview', () => true)
    view.close()
    await retry
    expect(get.mock.calls.at(-1)?.[1]?.aborted).toBe(true)
    expect(view.kpanelRelease.value).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
  })
})
