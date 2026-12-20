// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { expect, it, vi } from 'vitest'
import SplitLayoutMenu from './SplitLayoutMenu.vue'

it.each([true, false])('shares keyboard navigation and keeps Escape scoped (editor=%s)', async editor => {
  const menu = mount(SplitLayoutMenu, { props: { modelValue: 'rows', editor }, attachTo: document.body })
  const trigger = menu.get('button')
  const parent = vi.fn()
  document.addEventListener('keydown', parent)
  try {
    await trigger.trigger('click')
    await nextTick()
    const focus = () => document.activeElement?.getAttribute('data-layout')
    expect(focus()).toBe('rows')
    await menu.trigger('keydown', { key: 'End' })
    expect(focus()).toBe('grid')
    await menu.trigger('keydown', { key: 'ArrowDown' })
    expect(focus()).toBe('single')
    await menu.trigger('keydown', { key: 'ArrowUp' })
    expect(focus()).toBe('grid')
    parent.mockClear()
    await menu.trigger('keydown', { key: 'Escape' })
    expect(parent).toHaveBeenCalledTimes(editor ? 0 : 1)
    expect(document.activeElement).toBe(trigger.element)
    expect(trigger.attributes('aria-expanded')).toBe('false')
    await trigger.trigger('click')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(menu.find('[role="menu"]').exists()).toBe(false)
  } finally {
    document.removeEventListener('keydown', parent)
    menu.unmount()
  }
})
