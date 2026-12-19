// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { useJobPolling } from './useJobPolling'

const storageKey = 'test:active-job'
function setup() {
  vi.useFakeTimers()
  const read = vi.fn<(id: string, signal: AbortSignal) => Promise<void>>().mockResolvedValue(undefined)
  const missing = vi.fn()
  const windowActive = ref(true)
  let poll!: ReturnType<typeof useJobPolling>
  const wrapper = mount({
    setup() {
      poll = useJobPolling({ storageKey, read, missing, windowActive, activeDelay: 2_000 })
      return () => null
    },
  })
  return { poll, read, missing, windowActive, close: () => wrapper.unmount() }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  localStorage.removeItem(storageKey)
})

describe('background jobs', () => {
  it('retries transient errors and leaves another window’s selection intact on 404', async () => {
    const { poll, read, missing, close } = setup()
    read.mockRejectedValueOnce(new ApiError('restart', 503)).mockRejectedValueOnce(new ApiError('gone', 404))
    poll.start('one')
    await vi.advanceTimersByTimeAsync(1_999)
    expect(read).toHaveBeenCalledOnce()
    expect(localStorage.getItem(storageKey)).toBe('one')
    localStorage.setItem(storageKey, 'two')
    poll.start('one', false)
    expect(localStorage.getItem(storageKey)).toBe('two')
    poll.start('one', true)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(read).toHaveBeenCalledTimes(2)
    expect(missing).toHaveBeenCalledWith('one')
    expect(localStorage.getItem(storageKey)).toBe('two')
    expect(poll.id).toBe('')
    close()
  })

  it('ignores stale failures after switching jobs and never re-arms a closed window', async () => {
    const { poll, read, missing, windowActive, close } = setup()
    let reject!: (reason: Error) => void
    read.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
    poll.start('one')
    windowActive.value = false
    poll.start('two')
    expect(read.mock.calls[0]?.[1].aborted).toBe(true)
    reject(new ApiError('gone', 404))
    await vi.advanceTimersByTimeAsync(14_999)
    expect(missing).not.toHaveBeenCalled()
    expect(read).toHaveBeenCalledOnce()
    read.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
    await vi.advanceTimersByTimeAsync(1)
    expect(read.mock.calls[1]?.[0]).toBe('two')
    close()
    expect(read.mock.calls[1]?.[1].aborted).toBe(true)
    reject(new Error('late'))
    poll.start('three', true)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(read).toHaveBeenCalledTimes(2)
    expect(localStorage.getItem(storageKey)).toBe('two')
  })

  it('continues in memory when browser storage is disabled and clears timers on close', async () => {
    const { poll, read, close } = setup()
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('denied') })
    await expect(poll.restore(read)).resolves.toBeUndefined()
    poll.start('one')
    await vi.advanceTimersByTimeAsync(2_000)
    expect(read).toHaveBeenCalledTimes(2)
    poll.forget('one')
    close()
    await vi.advanceTimersByTimeAsync(4_000)
    expect(read).toHaveBeenCalledTimes(2)
  })
})
