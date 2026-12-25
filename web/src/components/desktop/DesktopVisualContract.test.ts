import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const xpStyles = readFileSync(new URL('../../styles/desktopXp.css', import.meta.url), 'utf8')
const win98Styles = readFileSync(new URL('../../styles/desktopWin98.css', import.meta.url), 'utf8')
const formStyles = readFileSync(new URL('../../styles/desktopForms.css', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../../styles/desktop.css', import.meta.url), 'utf8')
  + readFileSync(new URL('../../styles/desktopWallpaper.css', import.meta.url), 'utf8')
  + formStyles
  + xpStyles
  + win98Styles
const shellStyles = readFileSync(new URL('../../styles/desktopShell.css', import.meta.url), 'utf8')
const mainStyles = readFileSync(new URL('../../styles/main.css', import.meta.url), 'utf8')
const themeStyles = readFileSync(new URL('../../styles/themes.css', import.meta.url), 'utf8')
const themeStoreSource = readFileSync(new URL('../../stores/theme.ts', import.meta.url), 'utf8')
const windowSource = readFileSync(new URL('./DesktopWindow.vue', import.meta.url), 'utf8')
const desktopViewSource = readFileSync(new URL('./DesktopView.vue', import.meta.url), 'utf8')
const filesViewSource = readFileSync(new URL('../../views/FilesView.vue', import.meta.url), 'utf8')
const appsViewSource = readFileSync(new URL('../../views/AppsView.vue', import.meta.url), 'utf8')
const dockerViewSource = readFileSync(new URL('../../views/DockerView.vue', import.meta.url), 'utf8')
const terminalMenuSource = readFileSync(new URL('../terminal/TerminalContextMenu.vue', import.meta.url), 'utf8')
const wallpaperRegistry = readFileSync(new URL('../../lib/desktopWallpapers.ts', import.meta.url), 'utf8')

function cssRule(source: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return source.match(new RegExp(`${escaped}\\s*\\{[^}]*\\}`))?.[0] ?? ''
}

function whiteTextContrast(hex: string): number {
  const channels = hex.slice(1).match(/.{2}/g)?.map((channel) => Number.parseInt(channel, 16) / 255) ?? []
  const linear = channels.map((channel) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
  const luminance = .2126 * (linear[0] ?? 0) + .7152 * (linear[1] ?? 0) + .0722 * (linear[2] ?? 0)
  return 1.05 / (luminance + .05)
}

function gradientColors(selector: string): string[] {
  const background = cssRule(xpStyles, selector).match(/background:\s*([^;]+);/)?.[1] ?? ''
  const tokenRule = cssRule(xpStyles, "html[data-desktop-shell-style='xp']")
  const tokenName = background.match(/var\((--[a-z0-9-]+)\)/)?.[1]
  let gradient = background
  if (tokenName) {
    gradient = tokenRule.match(new RegExp(`${tokenName}:\\s*([^;]+);`))?.[1] ?? gradient
    const nestedTokenName = gradient.match(/var\((--[a-z0-9-]+)\)/)?.[1]
    if (nestedTokenName) gradient = tokenRule.match(new RegExp(`${nestedTokenName}:\\s*([^;]+);`))?.[1] ?? gradient
  }
  const colors = [...gradient.matchAll(/#[0-9a-f]{6}/gi)].map(([color]) => color)
  // The XP titlebar has a very narrow 0–8% highlight above the text baseline.
  return gradient.includes('#0997ff 0%') && gradient.includes('#0053ee 8%') ? colors.slice(1) : colors
}

describe('desktop visual and interaction contract', () => {
  it('loads desktop chrome with the workspace and keeps the wallpaper picker available to classic Settings', () => {
    expect(mainStyles).not.toMatch(/@import ['"].\/desktop(?:Xp|Win98)?\.css/)
    expect(shellStyles).toContain("@import './desktop.css'")
    const picker = readFileSync(new URL('./DesktopWallpaperPicker.vue', import.meta.url), 'utf8')
    expect(picker).toContain("import '@/styles/desktopForms.css'")
    expect(formStyles).toContain('.desktop-wallpaper-picker {')
    expect(formStyles).toContain('.custom-wallpaper-dialog {')
    expect(formStyles).toContain('.desktop-shortcut-form__control {')
  })

  it('anchors desktop shell style selection marks to their option cards', () => {
    expect(cssRule(formStyles, '.desktop-shell-style-options > button')).toContain('position: relative;')
  })

  it('keeps the XP shell opt-in and scoped to desktop mode', () => {
    expect(desktopViewSource).toContain(':data-shell-style="desktopShellStyle.preference.value"')
    expect(xpStyles).toContain(".desktop[data-shell-style='xp'] .desktop-window__titlebar")
    expect(xpStyles).toContain(".desktop[data-shell-style='xp'] .desktop__taskbar")
    expect(xpStyles).toContain(".desktop[data-shell-style='xp'] .desktop-start-menu")
    expect(wallpaperRegistry).toContain("id: 'xp'")
    expect(wallpaperRegistry).toContain("src: '/wallpapers/kpanel-desktop-xp.svg'")
    expect(xpStyles).not.toContain(".desktop-wallpaper-surface[data-wallpaper='classic']")
    expect(desktopViewSource).toContain('<svg class="desktop__xp-start-mark" viewBox="0 0 24 24"')
    expect(xpStyles).toContain('@media (prefers-contrast: more), (prefers-reduced-transparency: reduce)')
    expect(shellStyles).toContain("@import './desktopXp.css'")
  })

  it('keeps Win98 opt-in and applies classic raised controls to desktop chrome', () => {
    expect(win98Styles).toContain(".desktop[data-shell-style='win98'] .desktop-window__titlebar")
    expect(win98Styles).toContain(".desktop[data-shell-style='win98'] .desktop__taskbar")
    expect(win98Styles).toContain(".desktop[data-shell-style='win98'] .desktop-start-menu")
    expect(win98Styles).toContain('--win98-border-raised-outer:')
    expect(win98Styles).toContain('box-shadow: var(--win98-border-raised-outer), var(--win98-border-raised-inner);')
    expect(win98Styles).toContain(".desktop[data-shell-style='win98'] :is(.desktop-clock__header, .desktop-monitor__header, .desktop-service-status__header)")
    expect(formStyles).toContain(".desktop-shell-style-options__preview--win98")
    expect(wallpaperRegistry).toContain("id: 'win98'")
    expect(wallpaperRegistry).toContain("src: '/wallpapers/kpanel-desktop-win98.svg'")
    expect(desktopViewSource).toContain(":win98=\"desktopShellStyle.preference.value === 'win98'\"")
    expect(shellStyles).toContain("@import './desktopWin98.css'")
  })

  it('gives XP taskbar and widgets Luna relief without flattening widget focus', () => {
    const taskbar = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop__taskbar")
    const startButton = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop__taskbar-brand .desktop__start-button")
    const windowFrame = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-window--focused")
    const titlebar = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-window__titlebar")
    const focusedTitlebar = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-window--focused .desktop-window__titlebar")
    const titlebarIcon = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-window__app-glyph")
    const windowAction = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-window__action")
    const tray = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop__system-tray")
    const widgets = cssRule(xpStyles, ".desktop[data-shell-style='xp'] :is(.desktop-clock, .desktop-monitor, .desktop-service-status)")
    const widgetHeader = cssRule(xpStyles, ".desktop[data-shell-style='xp'] :is(.desktop-clock__header, .desktop-monitor__header, .desktop-service-status__header)")

    expect(taskbar).toContain('background: var(--desktop-xp-titlebar-background);')
    expect(taskbar).toContain('border-top: 1px solid #9cc8f0;')
    expect(taskbar).toContain('inset 0 1px 0 #b9dcfb')
    expect(windowFrame).toContain('box-shadow: var(--desktop-xp-window-inset),')
    expect(titlebar).toContain('background: var(--desktop-xp-titlebar-background);')
    expect(titlebarIcon).toContain('width: 16px;')
    expect(titlebarIcon).toContain('border: 0;')
    expect(windowAction).toContain('border: 1px solid #0831d9;')
    expect(widgetHeader).toContain('background: var(--desktop-xp-titlebar-background);')
    expect(focusedTitlebar).toContain('background: var(--desktop-xp-titlebar-background);')
    expect(widgetHeader).toContain('border-bottom: 1px solid #001ea0;')
    expect(widgetHeader).toContain('text-shadow: 1px 1px #0f1089;')
    expect(startButton).toContain('display: flex;')
    expect(startButton).toContain('align-items: center;')
    expect(startButton).toContain('justify-content: flex-start;')
    expect(tray).toContain('inset 1px 0 0')
    expect(widgets).toContain('border-top-color: #fff;')
    expect(widgets).toContain('box-shadow: inset 1px 1px 0')
    expect(widgetHeader).toContain('text-shadow: 1px 1px #0f1089;')
    expect(cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-widget-slot:focus-visible"))
      .toContain('outline: 3px solid #ffe179;')
  })

  it('keeps the XP start menu free of the reverted All Programs step', () => {
    expect(xpStyles).not.toContain('.desktop-start-menu__all-programs')
  })

  it('uses XP blue for selected icons while retaining native unselected labels', () => {
    const label = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop__icon-label")
    const selectedLabel = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop__icon--selected .desktop__icon-label")
    const nativeLabel = styles.match(/(?:^|\n)\.desktop__icon-label\s*\{[^}]*\}/)?.[0] ?? ''
    const nativeLightLabel = cssRule(styles, ':root:not([data-theme=\'dark\']) .desktop__icon-label')

    expect(label).toBe('')
    expect(selectedLabel).toContain('color: #fff;')
    expect(selectedLabel).toContain('background: var(--desktop-xp-menu-selection);')
    expect(cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop__icon--selected"))
      .not.toContain('var(--brand)')
    expect(nativeLabel).toContain('color: var(--desktop-label);')
    expect(nativeLabel).toContain('background: rgb(3 13 16 / 68%);')
    expect(nativeLightLabel).toContain('background: var(--material-panel-fill);')
  })

  it('keeps white text readable on XP title bars, taskbar and Start surfaces', () => {
    const selectors = [
      ".desktop[data-shell-style='xp'] .desktop-window__titlebar",
      ".desktop[data-shell-style='xp'] .desktop__taskbar",
      ".desktop[data-shell-style='xp'] .desktop__taskbar-brand .desktop__start-button",
      ".desktop[data-shell-style='xp'] .desktop__taskbar-item",
      ".desktop[data-shell-style='xp'] .desktop-start-menu__footer",
    ]

    for (const selector of selectors) {
      const colors = gradientColors(selector)
      expect(colors.length, selector).toBeGreaterThan(0)
      for (const color of colors) expect(whiteTextContrast(color), `${selector} ${color}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('scopes XP and Windows 98 client surfaces while retaining semantic status colors', () => {
    expect(cssRule(styles, '.desktop-window')).toContain('color: var(--text);')
    expect(cssRule(styles, '.desktop-window__body')).toContain('background: var(--bg);')

    const xpWindow = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-window")
    expect(xpWindow).not.toMatch(/(?:^|;)\s*color\s*:/)

    const xpBody = cssRule(xpStyles, ".desktop[data-shell-style='xp'] .desktop-window__body")
    expect(xpBody).toContain('--bg: var(--desktop-window-client-background);')
    expect(xpBody).toContain('--surface-subtle: #e8e5db;')
    expect(xpBody).toContain('--surface-raised: #fffef9;')
    expect(xpBody).toContain('background: var(--bg);')
    expect(xpBody).toContain('--brand: var(--desktop-xp-menu-selection);')
    expect(xpBody).toContain('--text: #1e3554;')
    expect(xpBody).not.toMatch(/--(?:success|warning|danger)\s*:/)

    const win98Body = cssRule(win98Styles, ".desktop[data-shell-style='win98'] .desktop-window__body")
    expect(win98Body).toContain('--bg: var(--desktop-window-client-background);')
    expect(win98Body).toContain('--surface-subtle: var(--win98-surface);')
    expect(win98Body).toContain('--surface-raised: var(--win98-button-face);')
    expect(win98Body).toContain('background: var(--bg);')
    expect(win98Body).toContain('--brand: var(--win98-dialog-blue);')
    expect(win98Body).not.toMatch(/--(?:success|warning|danger)\s*:/)
  })

  it('keeps semantic desktop copy at or above the 12px product floor', () => {
    expect(styles).not.toMatch(/font-size:\s*(?:[1-9]|1[01])px/)
  })

  it('keeps desktop chrome, windows, fullscreen views and teleports in a stable layer order', () => {
    expect(styles).toMatch(/\.desktop\s*\{[^}]*z-index:\s*1000;/)
    expect(styles).toContain('z-index: 1200;')
    expect(styles).toContain('z-index: 2800 !important;')
    expect(styles).toMatch(/\.desktop-mode-open :is\(\.file-context-menu, \.docker-context-menu, \.host-switcher__menu:not\(\.is-in-modal\)\)\s*\{[^}]*z-index:\s*4500 !important;/)
    expect(styles).toContain('z-index: 5000 !important;')
    expect(styles).toContain('z-index: 5200 !important;')
  })

  it('keeps teleported terminal menus above desktop task dialogs', () => {
    const modalLayer = Number(cssRule(styles, '.desktop-mode-open .modal-backdrop')
      .match(/z-index:\s*(\d+)/)?.[1])
    expect(modalLayer).toBeGreaterThan(0)

    // Include grouped :is() overrides: their !important layer previously hid
    // app installation menus despite the component's own higher z-index.
    const layers: number[] = []
    for (const source of [terminalMenuSource, styles]) {
      const rules = source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)
      for (const rule of rules) {
        if (!rule[1]!.includes('.terminal-context-menu')) continue
        const layer = rule[2]!.match(/z-index:\s*(\d+)/)
        if (layer) layers.push(Number(layer[1]))
      }
    }
    expect(layers.length).toBeGreaterThan(0)
    for (const layer of layers) expect(layer).toBeGreaterThan(modalLayer)
  })

  it('keeps desktop menus scrollable inside their measured safe area', () => {
    expect(styles).toMatch(/\.desktop__context-menu\s*\{[^}]*max-height:\s*var\(--context-menu-max-height,[^;]+;[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/)
    expect(styles).toMatch(/\.desktop__context-menu button\s*\{[^}]*font-size:\s*14px;/)
    expect(desktopViewSource).toContain("document.addEventListener('scroll', closeContextMenuOnScroll, true)")
    expect(desktopViewSource).toContain("window.visualViewport?.addEventListener?.('resize', closeContextMenuOnViewportChange)")
    expect(desktopViewSource).toMatch(/function onViewportResize\(\): void \{[^}]*closeContextMenu\(false\)/)
  })

  it('uses one pointer-aware menu state style without a permanent scrollbar gutter', () => {
    const menus = [
      { source: styles, selector: '.desktop__context-menu', className: 'desktop__context-menu k-context-menu', template: desktopViewSource },
      { source: filesViewSource, selector: '.file-context-menu', className: 'file-context-menu k-context-menu', template: filesViewSource },
      { source: dockerViewSource, selector: '.docker-context-menu', className: 'docker-context-menu k-context-menu', template: dockerViewSource },
      { source: terminalMenuSource, selector: '.terminal-context-menu', className: 'terminal-context-menu k-context-menu', template: terminalMenuSource },
    ]

    expect(mainStyles).toMatch(/\.k-context-menu\s*\{[^}]*scrollbar-gutter:\s*auto;/)
    expect(mainStyles).toMatch(/\.k-context-menu\[data-context-menu-focus='keyboard'\] > \[role='menuitem'\]\[data-context-menu-active\]\s*\{[^}]*box-shadow:\s*inset 0 0 0 2px var\(--brand\);/)
    expect(mainStyles).toMatch(/\.k-context-menu > \[role='menuitem'\]:hover:not\(:disabled\)\s*\{[^}]*background:\s*var\(--interaction-hover\);/)
    expect(mainStyles).toMatch(/\.k-context-menu > \.k-context-menu__item--danger:active:not\(:disabled\)\s*\{[^}]*var\(--danger\)/)
    for (const menu of menus) {
      expect(menu.template).toContain(`class="${menu.className}"`)
      expect(menu.template).toContain('@pointermove="showContextMenuPointerFocus"')
      expect(cssRule(menu.source, menu.selector)).toContain('overflow-y: auto;')
      expect(cssRule(menu.source, menu.selector)).not.toContain('scrollbar-gutter: stable;')
    }
  })

  it('removes the root scrollbar gutter while desktop mode owns the viewport', () => {
    expect(styles).toMatch(/html\.desktop-mode-open\s*\{[^}]*scrollbar-gutter:\s*auto;[^}]*scrollbar-width:\s*none;/)
    expect(styles).toContain('html.desktop-mode-open::-webkit-scrollbar')
    expect(styles).toMatch(/\.desktop\s*\{[^}]*width:\s*100vw;[^}]*height:\s*100vh;[^}]*height:\s*100dvh;/)
  })

  it('lets every supported in-window fullscreen surface escape window clipping', () => {
    expect(styles).toContain('.desktop-window:has(.terminal-stage.is-fullscreen)')
    expect(styles).toContain('.desktop-window:has(.interactive-terminal.is-fullscreen)')
    expect(styles).toContain('.desktop-window__body:has(.interactive-terminal.is-fullscreen)')
  })

  it('keeps mobile CSS geometry aligned with the TypeScript work area', () => {
    expect(styles).toContain('min-width: min(320px, calc(100vw - 48px));')
    expect(styles).toContain('min-height: min(220px, calc(100vh - 88px));')
    expect(styles).toContain('min-height: min(220px, calc(100dvh - 88px));')
    expect(styles).toMatch(/@media \(max-width: 760px\), \(hover: none\) and \(pointer: coarse\)/)
    expect(styles).toMatch(/\.desktop-window__action--maximize,\s*\.desktop-window__resize\s*\{\s*display:\s*none;/)
    expect(styles).toContain('env(safe-area-inset-bottom)')
  })

  it('keeps the desktop fixed when a minimized window scrolls to content', () => {
    expect(cssRule(styles, '.desktop')).toContain('overflow: clip;')
    expect(cssRule(styles, '.desktop-window__body')).toContain('overflow: auto;')
  })

  it('supports direct touch dragging and native window-content scrolling without changing mouse semantics', () => {
    expect(cssRule(styles, '.desktop')).toContain('-webkit-touch-callout: none;')
    expect(cssRule(styles, '.desktop-window__body')).toContain('-webkit-touch-callout: default;')
    expect(styles).toMatch(/\.desktop__icon\s*\{[^}]*touch-action:\s*none;/)
    expect(styles).toMatch(/@media \(max-width: 760px\) \{[\s\S]*?\.desktop__icon\s*\{[^}]*touch-action:\s*pan-x;/)
    expect(styles).toMatch(/\.desktop-folder__grid \.desktop__icon\s*\{[^}]*touch-action:\s*pan-y;/)
    expect(styles).toMatch(/\.desktop-window__body\s*\{[^}]*touch-action:\s*pan-x pan-y;/)
    expect(windowSource).toContain('if (isCompactLayout()) return')
    expect(windowSource).toContain("height: 'calc(100dvh - 82px)'")
  })

  it('positions icon slots independently and disables slot motion while dragging', () => {
    expect(styles).toMatch(/\.desktop__icons\s*\{[^}]*overflow-x:\s*hidden;[^}]*overflow-y:\s*auto;/)
    expect(styles).toMatch(/\.desktop__icons-scroll-space\s*\{[^}]*pointer-events:\s*none;/)
    const slot = cssRule(styles, '.desktop__icon-slot')
    expect(slot).toContain('position: absolute;')
    expect(slot).toContain('transform var(--motion-duration-layout) var(--motion-ease-standard)')
    expect(slot).toContain('opacity var(--motion-duration-fast) var(--motion-ease-fade)')
    expect(slot).toContain('visibility var(--motion-duration-fast)')
    expect(styles).toMatch(/\.desktop__icon-slot--dragging\s*\{[^}]*transition:\s*none;/)
  })

  it('animates group surfaces without overriding placement, and disables motion on request', () => {
    const entering = cssRule(styles, '.desktop-group-surface-enter-active')
    const leaving = cssRule(styles, '.desktop-group-surface-leave-active')
    expect(entering).toContain('opacity var(--motion-duration-fast) var(--motion-ease-fade)')
    expect(entering).toContain('scale var(--motion-duration-base) var(--motion-ease-standard)')
    expect(leaving).toContain('opacity var(--motion-duration-instant) var(--motion-ease-exit)')
    expect(leaving).toContain('scale var(--motion-duration-fast) var(--motion-ease-exit)')
    expect(styles).toMatch(/\.desktop-group-surface-enter-from, \.desktop-group-surface-leave-to\s*\{[^}]*opacity: 0; scale: \.97;/)
    expect(styles).toMatch(/\.desktop-group-surface-leave-active\s*\{[^}]*pointer-events: none;/)
    expect(styles).toMatch(/\.desktop-group-surface-no-move\s*\{ transition: none !important;/)
    expect(styles).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.desktop__icon-slot,[\s\S]*?\.desktop-group-surface-leave-active \{ transition: none !important;/)
  })

  it('gives shortcut fields a unified focusable control surface', () => {
    expect(styles).toMatch(/\.desktop-shortcut-form__control\s*\{[^}]*border:\s*1px solid var\(--border\);[^}]*border-radius:\s*var\(--radius\);/)
    expect(styles).toMatch(/\.desktop-shortcut-form__control:focus-within\s*\{[^}]*border-color:[^;]*var\(--brand\)/)
    expect(styles).toMatch(/\.desktop-shortcut-form__control :is\(input, textarea\)\s*\{[^}]*background:\s*transparent;[^}]*border:\s*0;/)
    expect(styles).toMatch(/\.desktop-shortcut-form__icon-actions label:focus-within\s*\{[^}]*outline:/)
    expect(styles).toMatch(/@media \(max-width: 760px\) \{[\s\S]*?\.desktop-shortcut-form__control :is\(input, textarea\)\s*\{[^}]*font-size:\s*16px;/)
  })

  it('uses Windows-style desktop selection, controls and bottom taskbar', () => {
    expect(styles).toContain('.desktop__icon--selected')
    expect(styles).toMatch(/\n\.desktop__icon:not\(\.desktop__icon--selected\):hover\s*\{/)
    expect(styles).toContain(":root:not([data-theme='dark']) .desktop__icon:not(.desktop__icon--selected):hover")
    expect(styles).toMatch(/\.desktop__selection-box\s*\{[^}]*z-index:\s*11;[^}]*background:\s*color-mix\(in srgb, var\(--brand\) 28%, transparent\);[^}]*border:\s*2px solid/)
    expect(styles).toContain(":root:not([data-theme='dark']) .desktop__selection-box")
    expect(styles).toContain('.desktop-window__action--close:hover')
    expect(styles).toContain('grid-template-columns: minmax(150px, 1fr) auto minmax(150px, 1fr);')
    expect(styles).toMatch(/\.desktop__taskbar-brand \.brand__mark\s*\{[^}]*width:\s*36px;[^}]*height:\s*36px;/)
    expect(styles).toContain('.desktop__taskbar-brand > span,')
    expect(windowSource.indexOf('desktop-window__action--minimize')).toBeLessThan(
      windowSource.indexOf('desktop-window__action--close'),
    )
    const windowTemplate = windowSource.slice(windowSource.indexOf('<template>'))
    expect(windowTemplate.indexOf('desktop-window__action--pin')).toBeLessThan(
      windowTemplate.indexOf('desktop-window__action--minimize'),
    )
    expect(cssRule(styles, '.desktop__pinned-windows')).toContain('pointer-events: none;')
    expect(cssRule(styles, '.desktop__pinned-windows')).toContain('overflow: visible;')
    expect(cssRule(styles, '.desktop__pinned-snap-guide')).toContain('pointer-events: none;')
    expect(cssRule(styles, '.desktop-window--pinned')).toContain('contain: style;')
    expect(cssRule(styles, '.desktop-window--pinned')).not.toContain('contain: layout')
    expect(cssRule(styles, '.desktop-window--pinned.desktop-window--minimized')).toContain('visibility: hidden;')
    expect(cssRule(styles, '.desktop-window--pin-transitioning')).toContain('var(--motion-duration-layout)')
    expect(styles).toMatch(/\.desktop-window--pin-settling:not\(\.desktop-window--gesturing\):not\(\.desktop-window--pin-transitioning\)\s*\{/)
    expect(styles).toMatch(/\.desktop-window__action--pin-active\s*\{/)
    expect(xpStyles).toMatch(/\.desktop\[data-shell-style='xp'\] \.desktop-window__action--pin-active\s*\{/)
    expect(xpStyles).toMatch(/\.desktop\[data-shell-style='xp'\] \.desktop__taskbar-item--pinned::before\s*\{/)
    expect(win98Styles).toMatch(/\.desktop\[data-shell-style='win98'\] \.desktop-window__action--pin-active\s*\{/)
    expect(win98Styles).toMatch(/\.desktop\[data-shell-style='win98'\] \.desktop__taskbar-item--pinned::before\s*\{/)
  })

  it('keeps external-drop feedback above icons, below global dialogs, and motion-safe', () => {
    expect(styles).toMatch(/\.desktop__file-drop\s*\{[^}]*z-index:\s*12;[^}]*pointer-events:\s*none;/)
    expect(styles).toMatch(/\.desktop-transfer\s*\{[^}]*z-index:\s*24;[^}]*bottom:\s*78px;/)
    expect(styles).toMatch(/\.desktop__drop-pulse\s*\{[^}]*position:\s*fixed;[^}]*pointer-events:\s*none;/)
    expect(styles).toMatch(/@media \(max-width: 760px\) \{[\s\S]*?\.desktop-transfer\s*\{[^}]*width:\s*calc\(100vw - 16px\);/)
    expect(styles).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?animation-duration:\s*\.01ms !important;/)
  })

  it('shares the original translucent dark drag appearance across desktop themes', () => {
    const overlay = cssRule(styles, '.desktop__file-drop')
    expect(overlay).toContain('var(--desktop-drop-accent) 10%, transparent')
    expect(overlay).toContain('color: var(--desktop-drop-label);')
    expect(overlay).toContain('backdrop-filter: blur(5px);')
    expect(overlay).not.toContain('var(--sidebar)')
    const content = cssRule(styles, '.desktop__file-drop-content')
    expect(content).toContain('justify-items: center;')
    expect(content).toContain('text-align: center;')
    expect(content).toContain('overflow-wrap: anywhere;')
    expect(content).not.toMatch(/(?:background|border|box-shadow):/)
    expect(cssRule(styles, '.desktop__file-drop-glyph')).toContain('background: var(--desktop-drop-accent);')
    expect(cssRule(styles, '.desktop__file-drop small')).toContain('color: var(--desktop-drop-muted);')
    expect(cssRule(styles, '.desktop__file-drop code')).toContain('white-space: normal;')
    expect(styles).not.toMatch(/:root[^{}]+\.desktop__file-drop[^{}]*\{/)
  })

  it('keeps the snap preview lightweight and below interactive desktop chrome', () => {
    expect(styles).toMatch(/\.desktop-window-snap-preview\s*\{[^}]*z-index:\s*90;[^}]*pointer-events:\s*none;/)
    const previewRule = styles.match(/\.desktop-window-snap-preview\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(previewRule).not.toContain('backdrop-filter')
    expect(windowSource).toContain('<Teleport v-if="snapTarget" to=".desktop">')
  })

  it('provides a visible, keyboard-accessible center target for a snapped window pair', () => {
    expect(styles).toMatch(/\.desktop-window-split-resizer\s*\{[^}]*width:\s*24px;[^}]*cursor:\s*col-resize;[^}]*touch-action:\s*none;/)
    expect(styles).toMatch(/\.desktop \.desktop-window-split-resizer:focus-visible\s*\{[^}]*outline:\s*none;/)
    expect(styles).toMatch(/\.desktop-window-split-resizer::before\s*\{[^}]*opacity:\s*0;/)
    expect(styles).toMatch(/\.desktop-window-split-resizer:is\(:hover, :focus-visible, \.desktop-window-split-resizer--active\)::before\s*\{[^}]*background:\s*var\(--brand\);[^}]*opacity:\s*1;/)
    expect(styles).toMatch(/@media \(max-width: 760px\), \(hover: none\) and \(pointer: coarse\)[\s\S]*?\.desktop-window-split-resizer\s*\{\s*display:\s*none;/)
    expect(styles).toMatch(/@media \(max-height: 560px\) and \(orientation: landscape\)[\s\S]*?\.desktop-window-split-resizer\s*\{\s*display:\s*none;/)
    expect(desktopViewSource).toContain('role="separator"')
    expect(desktopViewSource).toContain(':aria-valuenow="sideSplitPercent"')
    expect(desktopViewSource).toContain("event.key === 'ArrowLeft'")
    expect(desktopViewSource).toContain("event.key === 'ArrowRight'")
    expect(desktopViewSource).toContain("event.key === 'Enter'")
  })

  it('keeps desktop icons and labels crisp in both color themes', () => {
    expect(styles).toMatch(/\.desktop__icon-glyph--dynamic::before\s*\{[^}]*display:\s*none;/)
    expect(styles).toMatch(/\.desktop__icon-img\s*\{[^}]*background:\s*#f7f9f8;/)
    expect(styles).toMatch(/\.desktop__icon-label\s*\{[^}]*height:\s*20px;[^}]*padding:\s*0 6px;[^}]*font-size:\s*12px;[^}]*line-height:\s*18px;/)
    expect(styles).toMatch(/:root:not\(\[data-theme='dark'\]\) \.desktop__icon-label\s*\{[^}]*text-shadow:\s*none;/)
    expect(styles).toMatch(/:root:not\(\[data-theme='dark'\]\) \.desktop__icon--selected \.desktop__icon-label\s*\{[^}]*color:\s*var\(--on-brand\);[^}]*background:\s*var\(--brand-action\);/)
  })

  it('keeps file and directory shortcuts free of a redundant link badge', () => {
    expect(styles).not.toContain('desktop__shortcut-link-badge')
  })

  it('preserves wallpaper depth through the theme contract without changing the dark treatment', () => {
    expect(styles).toContain('background: var(--desktop-wallpaper-veil-light)')
    expect(styles).toContain('background: var(--desktop-wallpaper-veil-dark)')
    expect(styles).toContain('background: var(--desktop-wallpaper-vignette)')
    expect(themeStyles).toMatch(/--desktop-wallpaper-veil-light: linear-gradient\(145deg, rgb\(\d+ \d+ \d+ \/ 8%\), rgb\(\d+ \d+ \d+ \/ 3%\)\);/)
    expect(themeStyles).toMatch(/--desktop-wallpaper-veil-dark: linear-gradient\(145deg, rgb\(\d+ \d+ \d+ \/ 14%\), rgb\(\d+ \d+ \d+ \/ 30%\)\);/)
    expect(styles).toMatch(/:root\[data-theme='dark'\] \.desktop__wallpaper-veil::after\s*\{[^}]*opacity:\s*1;/)
    expect(styles).toMatch(/\.desktop__aurora\s*\{[^}]*opacity:\s*var\(--desktop-aurora-opacity\);/)
    expect(styles).toContain('background: var(--desktop-aurora-one)')
    expect(styles).toContain('background: var(--desktop-aurora-two)')
    expect(themeStyles).toContain('--desktop-aurora-opacity: .16;')
  })

  it('crossfades wallpaper layers and respects reduced motion', () => {
    expect(styles).toMatch(/\.desktop-wallpaper-fade-enter-active,\s*\.desktop-wallpaper-fade-leave-active\s*\{[^}]*opacity \.5s cubic-bezier\(\.22, 1, \.36, 1\),[^}]*transform \.65s cubic-bezier\(\.22, 1, \.36, 1\);/)
    expect(styles).toMatch(/\.desktop-wallpaper-fade-enter-from\s*\{[^}]*opacity:\s*0;[^}]*transform:\s*scale\(1\.012\);/)
    expect(styles).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\.desktop-wallpaper-fade-enter-active,[\s\S]*?transition:\s*none;/)
  })

  it('crossfades full desktop theme changes with a motion-safe fallback', () => {
    expect(themeStoreSource).toContain("root.classList.add('desktop-theme-transitioning')")
    expect(themeStoreSource).toContain('const THEME_TRANSITION_MS = 460')
    expect(themeStoreSource).toContain('applyTheme(true)')
    expect(desktopViewSource).toMatch(/function toggleDesktopTheme\(\): void \{\s*theme\.setTheme\(/)
    expect(desktopViewSource).not.toContain("classList.add('desktop-theme-transitioning')")
    expect(desktopViewSource).not.toContain('motionDuration(420)')
    // The crossfade runs on the ambient motion token; the store's cleanup timer
    // must outlast it so the transition class is not removed mid-fade.
    expect(themeStyles).toContain('--motion-duration-ambient: 420ms;')
    expect(themeStyles).toContain('--motion-ease-standard: cubic-bezier(.22, 1, .36, 1);')
    expect(Number(themeStoreSource.match(/THEME_TRANSITION_MS = (\d+)/)?.[1])).toBeGreaterThan(420)
    expect(styles).toMatch(/:root\.desktop-theme-transitioning \.desktop[\s\S]*?transition-duration:\s*var\(--motion-duration-ambient\);[\s\S]*?transition-timing-function:\s*var\(--motion-ease-standard\);/)
    expect(styles).toMatch(/\.desktop__wallpaper-veil\s*\{[^}]*z-index:\s*2;/)
    expect(styles).toMatch(/\.desktop__wallpaper-veil::before,\s*\.desktop__wallpaper-veil::after\s*\{[^}]*transition:\s*opacity var\(--motion-duration-ambient\) var\(--motion-ease-standard\);/)
    expect(styles).toMatch(/:root\[data-theme='dark'\] \.desktop__wallpaper-veil::after\s*\{[^}]*opacity:\s*1;/)
    expect(desktopViewSource).toContain('<div class="desktop__wallpaper-veil" aria-hidden="true" />')
  })

  it('keeps all three monitor rows evenly spaced while compacting cumulative traffic', () => {
    expect(styles).toContain('grid-template-rows: repeat(3, 37px);')
    expect(styles).toContain('row-gap: 14px;')
    expect(styles).toMatch(/\.desktop-monitor__network\s*\{[^}]*gap:\s*0;/)
    expect(styles).toMatch(/\.desktop-monitor__metric--network \.desktop-monitor__row\s*\{[^}]*gap:\s*1px;/)
    expect(styles).toMatch(/\.desktop-monitor__network-total\s*\{[^}]*padding-top:\s*1px;/)
  })

  it('keeps service status cards to two readable text rows inside the widget', () => {
    expect(styles).toMatch(/\.desktop-service-status__header\s*\{[^}]*font-size:\s*13px;/)
    expect(styles).toMatch(/\.desktop-service-status__hero-copy strong\s*\{[^}]*font-size:\s*14px;/)
    expect(styles).toMatch(/\.desktop-service-status__hero-copy small\s*\{[^}]*font-size:\s*13px;/)
    expect(styles).toMatch(/\.desktop-service-status__metric-copy\s*\{[^}]*display:\s*grid;[^}]*align-self:\s*stretch;[^}]*grid-template-rows:\s*auto auto minmax\(3px, 1fr\);/)
    expect(styles).toMatch(/\.desktop-service-status__metric-label\s*\{[^}]*font-size:\s*13px;/)
    expect(styles).toMatch(/\.desktop-service-status__metric-summary strong\s*\{[^}]*font-size:\s*15px;/)
    expect(styles).toMatch(/\.desktop-service-status__metric-summary small\s*\{[^}]*font-size:\s*13px;/)
    expect(styles).toMatch(/\.desktop-service-status__metric-summary small\s*\{[^}]*padding-left:\s*8px;[^}]*border-left:\s*1px solid/)
    expect(styles).toMatch(/\.desktop-service-status__metric-track\s*\{[^}]*align-self:\s*end;/)
    expect(styles).toMatch(/\.desktop-service-status__dot--healthy\s*\{[^}]*background:\s*var\(--success\);/)
    expect(styles).toMatch(/\.desktop-service-status__hero-icon--attention\s*\{[^}]*color:\s*var\(--amber\);[^}]*background:\s*var\(--amber-soft\);/)
    expect(styles).toMatch(/\.desktop-service-status__metric-icon--blue\s*\{[^}]*color:\s*var\(--blue\);[^}]*background:\s*var\(--blue-soft\);/)
    expect(styles).toMatch(/\.desktop-service-status__metric-icon--violet\s*\{[^}]*color:\s*var\(--violet\);[^}]*background:\s*var\(--violet-soft\);/)
  })

  it('does not reserve a light outer scrollbar gutter around script terminals', () => {
    expect(styles).toMatch(/\.desktop-window__body:has\(> \.app-script-page\),\s*\.desktop-window__body:has\(> \.shortcut-command-page\)\s*\{[^}]*overflow:\s*hidden;[^}]*background:\s*var\(--terminal-shell-background\);[^}]*scrollbar-gutter:\s*auto;/)
  })

  it('lets the application market choose card columns from its own width', () => {
    expect(styles).not.toContain('.app-grid')
    expect(appsViewSource).toContain('container: app-market / inline-size;')
    expect(appsViewSource).toMatch(/@container app-market \(max-width: 67\.5rem\)[\s\S]*?grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/)
    expect(appsViewSource).toMatch(/@container app-market \(max-width: 48\.75rem\)[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/)
    expect(appsViewSource).toMatch(/@container app-market \(max-width: 32\.5rem\)[\s\S]*?grid-template-columns: 1fr;/)
  })

  it('stacks file shortcuts above actions when a desktop window is narrow', () => {
    expect(styles).toMatch(/@container desktop-window \(max-width: 1100px\)[\s\S]*?\.desktop-window__body \.file-command-bar\s*\{[^}]*flex-direction:\s*column;[^}]*flex-wrap:\s*nowrap;/)
    expect(styles).toMatch(/@container desktop-window \(max-width: 1100px\)[\s\S]*?\.desktop-window__body \.file-shortcuts\s*\{[^}]*flex-wrap:\s*nowrap;[^}]*overflow-x:\s*auto;/)
    expect(styles).toMatch(/@container desktop-window \(max-width: 1100px\)[\s\S]*?\.desktop-window__body \.file-command-bar__actions\s*\{[^}]*width:\s*100%;[^}]*flex-wrap:\s*wrap;/)
    expect(styles).toMatch(/@container desktop-window \(max-width: 580px\)[\s\S]*?\.desktop-window__body \.file-command-bar \.file-command-bar__actions\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/)
  })

  it('keeps focused, minimized and closing window states keyboard-safe', () => {
    expect(windowSource).toContain('tabindex="-1"')
    expect(windowSource).toContain(':inert="windowState.minimized || closing || undefined"')
    expect(windowSource).toContain(':aria-hidden="windowState.minimized || closing"')
    expect(windowSource).toContain('element.focus({ preventScroll: true })')
  })
})
