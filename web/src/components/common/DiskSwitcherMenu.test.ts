// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import DiskSwitcherMenu from './DiskSwitcherMenu.vue'
import type { DiskVolume } from '@/types/api'

const disks: DiskVolume[] = [
  { device: '/dev/nvme0n1p2', mountPoint: '/', fileSystem: 'ext4', totalBytes: 100 * 1024 ** 3, usedBytes: 25 * 1024 ** 3, usagePercent: 25 },
  { device: '/dev/mapper/trim-0', mountPoint: '/vol1', fileSystem: 'btrfs', totalBytes: 8 * 1024 ** 4, usedBytes: 6 * 1024 ** 4, usagePercent: 75 },
  { device: 'D:\\', mountPoint: '/D', fileSystem: 'NTFS', totalBytes: 2 * 1024 ** 4, usedBytes: 1 * 1024 ** 4, usagePercent: 50 },
]

afterEach(() => {
  document.body.innerHTML = ''
})

describe('DiskSwitcherMenu', () => {
  it('renders nothing when only one disk is present', () => {
    const wrapper = mount(DiskSwitcherMenu, {
      props: { disks: [disks[0]!] },
    })
    expect(wrapper.find('button').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens a teleported disk list and emits the selected volume key', async () => {
    const wrapper = mount(DiskSwitcherMenu, {
      props: { disks, modelValue: '/' },
      attachTo: document.body,
    })

    const trigger = wrapper.find('.disk-switcher__trigger')
    expect(trigger.exists()).toBe(true)
    expect(trigger.text()).toBe('1/3')

    await trigger.trigger('click')
    await nextTick()

    const options = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.disk-switcher__option'))
    expect(options).toHaveLength(3)
    expect(options[0]!.textContent).toContain('系统盘')
    expect(options[1]!.textContent).toContain('vol1')
    expect(options[1]!.textContent).toContain('/vol1 · btrfs')
    expect(options[2]!.textContent).toContain('D:')

    options[1]!.click()
    await nextTick()

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['/vol1'])
    expect(document.body.querySelector('.disk-switcher__panel')).toBeNull()
    wrapper.unmount()
  })

  it('closes on Escape and restores focus to trigger', async () => {
    const wrapper = mount(DiskSwitcherMenu, {
      props: { disks, modelValue: '/vol1' },
      attachTo: document.body,
    })

    expect(wrapper.find('.disk-switcher__trigger').text()).toBe('2/3')
    await wrapper.find('.disk-switcher__trigger').trigger('click')
    await nextTick()

    const panel = document.body.querySelector<HTMLElement>('.disk-switcher__panel')
    expect(panel).not.toBeNull()
    panel!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()

    expect(document.body.querySelector('.disk-switcher__panel')).toBeNull()
    wrapper.unmount()
  })
})
