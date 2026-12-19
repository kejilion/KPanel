// Visual assets handed to protocol-2 share themes. Loaded lazily, and only for such themes,
// so the public page never pays for them otherwise. Everything here comes from bundled,
// reviewed packages: a theme receives bare SVG path data (to build its own <svg> and colour
// freely) and flag images as data: URLs (the theme CSP only allows its own files and data:).
import { countryFlagURL } from './countryFlags'
import { distributionMark, oracleMark } from './operatingSystemMarks'
import { regionCenters } from '@/components/cluster/globeData'
import type { PublicClusterShareSnapshot } from '@/types/api'
import { detectOperatingSystemIdentity } from './operatingSystem'

export type RegionCenters = Readonly<Record<string, readonly [number, number]>>
export interface ShareThemeSystemMark { path: string; image: string; accent: string }
export interface ShareThemeAssets { centers: RegionCenters; flags: Readonly<Record<string, string>>; systems: Readonly<Record<string, ShareThemeSystemMark>> }

const pathOf = (svg: string) => /\sd="([^"]+)"/.exec(svg)?.[1] || ''

async function imageURL(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob()
  return await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob) })
}

export function systemKey(os?: string) { return detectOperatingSystemIdentity({ os }).key }

/** Resolves only the flags and marks this snapshot needs; a missing asset is simply left out. */
export async function loadShareThemeAssets(snapshot: PublicClusterShareSnapshot): Promise<ShareThemeAssets> {
  const codes = [...new Set(snapshot.items.map(host => (host.location.countryCode || '').trim().toUpperCase()).filter(code => /^[A-Z]{2}$/.test(code)))]
  const flags: Record<string, string> = {}
  await Promise.all(codes.map(async code => {
    const url = await countryFlagURL(code)
    if (url) flags[code] = url
  }))
  const systems: Record<string, ShareThemeSystemMark> = {}
  for (const key of new Set(snapshot.items.map(host => systemKey(host.os)))) {
    if (key === 'oracle') {
      try {
        systems.oracle = { path: '', image: await imageURL(oracleMark.image), accent: oracleMark.accent }
      } catch { /* no mark */ }
      continue
    }
    const { svg, accent } = distributionMark(key)
    systems[key] = { path: pathOf(svg), image: '', accent }
  }
  return { centers: regionCenters, flags, systems }
}
