import { afterEach, describe, expect, it, vi } from 'vitest'
import { allowRouteWarmup } from './navigation'

afterEach(() => vi.unstubAllGlobals())

describe('static route warmup', () => {
  it.each([
    [undefined, true],
    [{ saveData: false, effectiveType: '4g' }, true],
    [{ saveData: true, effectiveType: '4g' }, false],
    [{ effectiveType: 'slow-2g' }, false],
    [{ effectiveType: '2g' }, false],
  ])('respects the browser network preference %j', (connection, expected) => {
    vi.stubGlobal('navigator', { connection })
    expect(allowRouteWarmup()).toBe(expected)
  })
})
