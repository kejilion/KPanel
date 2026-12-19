// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import DeferredJobTerminal from './DeferredJobTerminal.vue'

const load = vi.hoisted(() => vi.fn())
vi.mock('@/lib/lazyModuleLoader', () => ({ createLazyModuleLoader: () => ({ load }) }))
const connect = vi.fn()
const terminal = {
  default: defineComponent({
    props: ['jobId', 'inputOpen', 'kind', 'headless', 'compact'],
    setup(props) {
      connect(props.jobId)
      return () => h('output', props.jobId)
    },
  }),
}

describe('deferred job terminal', () => {
  it('retries loading the viewer and connects once with the latest props', async () => {
    load.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(terminal)
    const wrapper = mount(DeferredJobTerminal, {
      props: { jobId: 'old', kind: 'site', compact: true },
      attrs: { class: 'diagnostic-interactive-terminal' },
    })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('任务终端加载失败')
    expect(wrapper.find('output').exists()).toBe(false)
    await wrapper.setProps({ jobId: 'current', inputOpen: true })
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(load.mock.calls).toEqual([['terminal'], ['terminal']])
    expect(connect.mock.calls).toEqual([['current']])
    expect(wrapper.getComponent(terminal.default).props()).toMatchObject({
      jobId: 'current', inputOpen: true, kind: 'site', compact: true,
    })
    expect(wrapper.get('output').classes()).toContain('diagnostic-interactive-terminal')
    await wrapper.setProps({ inputOpen: false })
    expect(wrapper.getComponent(terminal.default).props('inputOpen')).toBe(false)
    wrapper.unmount()
  })

  it('never starts a late connection after the job view closes', async () => {
    connect.mockClear()
    load.mockResolvedValueOnce(terminal)
    const wrapper = mount(DeferredJobTerminal, { props: { jobId: 'closed', headless: true } })
    wrapper.unmount()
    await flushPromises()
    expect(connect).not.toHaveBeenCalled()
  })
})
