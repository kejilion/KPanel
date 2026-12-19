import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'

it('keeps the page heading in the classic shell or desktop window', () => {
  const shell = readFileSync(new URL('../layout/AppShell.vue', import.meta.url), 'utf8')
  const desktop = readFileSync(new URL('../desktop/DesktopWindow.vue', import.meta.url), 'utf8')
  expect(shell).toContain('<strong>{{ pageTitle }}</strong>')
  expect(desktop).toContain('class="desktop-window__title-label">{{ title }}')
  const views = new URL('../../views/', import.meta.url)
  for (const file of readdirSync(views).filter(name => name.endsWith('.vue'))) {
    expect(readFileSync(new URL(file, views), 'utf8'), file).not.toContain('<PageHeader')
  }
})
