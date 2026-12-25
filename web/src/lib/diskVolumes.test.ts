// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  diskLocationText,
  diskMetaText,
  diskShortLabel,
  diskUsageTone,
  formatDiskHoverSummary,
  normalizeDiskVolumes,
  selectActiveDisk,
} from './diskVolumes'
import type { DiskVolume } from '@/types/api'

const nasVolumes: DiskVolume[] = [
  { device: '/dev/mapper/trim-0', mountPoint: '/vol1', fileSystem: 'btrfs', totalBytes: 8_000, usedBytes: 6_400, usagePercent: 80 },
  { device: '/dev/nvme0n1p2', mountPoint: '/', fileSystem: 'ext4', totalBytes: 1_000, usedBytes: 250, usagePercent: 25 },
  { device: '/dev/mapper/cachedev1', mountPoint: '/share/CACHEDEV1_DATA', fileSystem: 'ext4', totalBytes: 4_000, usedBytes: 3_720, usagePercent: 93 },
]

describe('diskVolumes', () => {
  it('places root mount first and deduplicates mounts', () => {
    const volumes = normalizeDiskVolumes([
      ...nasVolumes,
      { ...nasVolumes[0]! },
      { device: '/dev/zero', mountPoint: '/empty', fileSystem: 'ext4', totalBytes: 0, usedBytes: 0, usagePercent: 0 },
    ])
    expect(volumes.map((item) => item.mountPoint)).toEqual(['/', '/vol1', '/share/CACHEDEV1_DATA'])
  })

  it('formats labels for root, NAS volumes, and Windows drives', () => {
    expect(diskShortLabel({ mountPoint: '/', device: '/dev/sda1' }, '系统盘')).toBe('系统盘')
    expect(diskShortLabel({ mountPoint: '/vol1', device: '/dev/mapper/trim-0' }, '系统盘')).toBe('vol1')
    expect(diskShortLabel({ mountPoint: '/volume2', device: '/dev/md2' }, '系统盘')).toBe('volume2')
    expect(diskShortLabel({ mountPoint: '/share/CACHEDEV1_DATA', device: '/dev/md0' }, '系统盘')).toBe('CACHEDEV1_DATA')
    expect(diskShortLabel({ mountPoint: '/D', device: 'D:\\' }, '系统盘')).toBe('D:')
    expect(diskLocationText({ mountPoint: '/D', device: 'D:\\' })).toBe('D:\\')
    expect(diskMetaText({ mountPoint: '/vol1', device: '/dev/mapper/trim-0', fileSystem: 'btrfs' })).toBe('/vol1 · btrfs')
  })

  it('keeps selected volume when present and falls back cleanly when unmounted', () => {
    const selected = selectActiveDisk(nasVolumes, '/vol1', { usedBytes: 0 })
    expect(selected.index).toBe(1)
    expect(selected.isPrimary).toBe(false)
    expect(selected.activeKey).toBe('/vol1')
    expect(selected.usagePercent).toBe(80)

    const fallback = selectActiveDisk(nasVolumes, '/removed', { usedBytes: 0 })
    expect(fallback.index).toBe(0)
    expect(fallback.isPrimary).toBe(true)
    expect(fallback.activeKey).toBe('/')

    const legacy = selectActiveDisk(undefined, '/vol1', { usedBytes: 50, totalBytes: 100, usagePercent: 50 })
    expect(legacy.volumes).toEqual([])
    expect(legacy.usedBytes).toBe(50)
    expect(legacy.totalBytes).toBe(100)
  })

  it('assigns usage tones and hover summary lines', () => {
    expect(diskUsageTone(50)).toBe('normal')
    expect(diskUsageTone(75)).toBe('warning')
    expect(diskUsageTone(90)).toBe('danger')

    const summary = formatDiskHoverSummary(
      nasVolumes,
      '系统盘',
      (used, total) => `${used}/${total}`,
      (pct) => `${pct}%`,
    )
    expect(summary).toContain('系统盘 (/) · 25% (250/1000)')
    expect(summary).toContain('/vol1 · 80% (6400/8000)')
  })

  it('caps normalized disk counts and strips unsafe control or bidi characters', () => {
    const raw: DiskVolume[] = Array.from({ length: 40 }, (_, i) => ({
      device: `/dev/sd\u202E${i}`,
      mountPoint: `/vol\u202E${i}\u2028`,
      fileSystem: 'ext4\u200F',
      totalBytes: 1_000,
      usedBytes: 500,
      usagePercent: 50,
    }))
    const normalized = normalizeDiskVolumes(raw)
    expect(normalized).toHaveLength(32)
    expect(normalized[0]?.mountPoint).toBe('/vol0')
    expect(normalized[0]?.device).toBe('/dev/sd0')
    expect(normalized[0]?.fileSystem).toBe('ext4')
  })
})
