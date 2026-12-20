import { desktopArtworkName, type DesktopApp } from './desktopApps'
import type { DesktopShellStyle } from '@/stores/desktopShellStyle'

export function desktopAppIconURL(app: DesktopApp | undefined, style: DesktopShellStyle): string | undefined {
  if (!app) return undefined
  const name = desktopArtworkName(app.path)
  const version = app.path === '/browser' ? 'v2' : 'v1'
  return style !== 'modern' && name
    ? `/desktop-icons/${style}/${name}-${version}.svg`
    : app.desktopIconURL
}
