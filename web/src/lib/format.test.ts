// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { resetLocaleForTest, setLocale } from '@/i18n'
import { clampPercent, formatBytes, formatDateTime, formatDuration, formatHostDateTime, formatPercent, relativeTime, shortId } from './format'

afterEach(() => {
  resetLocaleForTest()
})

describe('format helpers', () => {
  it('formats binary byte values without losing units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(0.5)).toBe('1 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1024 ** 3 * 1.5)).toBe('1.5 GB')
    expect(formatBytes(undefined)).toBe('—')
  })

  it('formats stable human durations', () => {
    expect(formatDuration(42)).toBe('42 秒')
    expect(formatDuration(3660)).toBe('1 小时 1 分钟')
    expect(formatDuration(90000)).toBe('1 天 1 小时')
  })

  it('formats observations in the host timezone', () => {
    expect(formatHostDateTime('2026-07-26T00:00:00Z', 'Asia/Shanghai')).toContain('08:00:00')
    expect(formatHostDateTime('invalid', 'Asia/Shanghai')).toBe('—')
  })

  it('follows changes to the locale and host zone without keeping an invalid zone', async () => {
    const value = sampleDate.toISOString()
    for (const locale of ['en-US', 'zh-TW', 'zh-CN', 'en-US'] as const) {
      await setLocale(locale, false)
      expect(relativeTime(value, sampleDate.getTime() + 90_000))
        .toBe(new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-1, 'minute'))
      const utc = formatHostDateTime(value)
      expect(formatHostDateTime(value, 'Asia/Shanghai')).not.toBe(utc)
      expect(formatHostDateTime(value, 'invalid-zone')).toBe(`${formatDateTime(value)} invalid-zone`)
      expect(formatHostDateTime(value, 'UTC')).toBe(utc)
    }
  })

  it('follows the active locale for shared date formatting', async () => {
    await setLocale('en-US', false)
    const english = formatDateTime('2026-07-26T00:00:00Z')
    await setLocale('zh-TW', false)
    const traditional = formatDateTime('2026-07-26T00:00:00Z')

    expect(english).toBe(new Intl.DateTimeFormat('en-US', dateOptions).format(sampleDate))
    expect(traditional).toBe(new Intl.DateTimeFormat('zh-TW', dateOptions).format(sampleDate))
  })

  it('guards percentages and resource identifiers', () => {
    expect(clampPercent(-5)).toBe(0)
    expect(clampPercent(120)).toBe(100)
    expect(formatPercent(72.25)).toBe('72.3%')
    expect(shortId('1234567890abcdef')).toBe('1234567890ab')
  })
})

const sampleDate = new Date('2026-07-26T00:00:00Z')
const dateOptions: Intl.DateTimeFormatOptions = {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
}
