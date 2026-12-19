// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import dialogSource from './ClusterNotificationsDialog.vue?raw'
import Dialog from './ClusterNotificationsDialog.vue'
import english from '@/i18n/pages/ClusterNotifications/phrases.json?locale=en-US'
import traditional from '@/i18n/pages/ClusterNotifications/phrases.json?locale=zh-TW'
import { notificationPhrases } from '@/i18n/pages/ClusterNotifications/labels'

const mocks = vi.hoisted(() => ({ push: vi.fn(), read: vi.fn(), save: vi.fn(), discover: vi.fn(), test: vi.fn(), updateChannel: vi.fn(), channelAction: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/lib/api', () => ({ ApiError: class extends Error {}, api: { cluster: {
  notifications: mocks.read,
  updateNotifications: mocks.save,
  discoverNotifications: mocks.discover,
  testNotifications: mocks.test,
  updateNotificationChannel: mocks.updateChannel,
  notificationChannelAction: mocks.channelAction,
} } }))
vi.mock('@/i18n', () => ({ getLocale: () => 'zh-CN', useI18n: () => ({ locale: ref('zh-CN') }) }))
vi.mock('@/i18n/phrase', () => ({ usePhraseCatalog: vi.fn(), phrase: (value: string) => value, translatePhrase: (s: string) => s }))

function snapshot() { return {
  enabled: false, locale: 'zh-CN', timezone: 'UTC', resourceVersion: 'v1', updatedAt: new Date().toISOString(),
  rules: { cpuEnabled: true, cpuThresholdPercent: 90, memoryEnabled: true, memoryThresholdPercent: 90, diskEnabled: true, diskThresholdPercent: 90, trafficEnabled: false, trafficThresholdMiBPerSecond: 100, trafficTotalReceivedEnabled: false, trafficTotalReceivedThresholdGiB: 100, trafficTotalSentEnabled: false, trafficTotalSentThresholdGiB: 100, sshLoginEnabled: true, hostOfflineEnabled: true },
  telegram: { configured: false, ready: false, status: 'not_configured' },
  provider: 'telegram',
  channel: { provider: 'telegram', configured: false, ready: false, status: 'not_configured' },
  resources: { certificateStatus: 'ready', containerStatus: 'ready', observedAt: new Date().toISOString(), stateCapacityReached: false,
    certificates: [{ id: 'a'.repeat(64), name: 'expired.test', expiresAt: '2020-01-01T00:00:00Z', known: true, maintenance: 'unknown' }],
    containers: [{ id: 'b'.repeat(64), name: 'important', state: 'running', health: 'healthy', resourceVersion: 'r1', known: true }, { id: 'c'.repeat(64), name: 'unknown', state: '', resourceVersion: '', known: false }],
  },
} }
const wrappers: ReturnType<typeof mount>[] = []
async function open() {
  const wrapper = mount(Dialog, { props: { open: true }, global: { stubs: { ModalDialog: { template: '<div><slot /><slot name="footer" /></div>' } } } })
  wrappers.push(wrapper); await flushPromises(); return wrapper
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.read.mockResolvedValue(snapshot())
  mocks.save.mockImplementation(async (input) => ({
    ...snapshot(),
    enabled: input.enabled,
    locale: input.locale,
    rules: input.rules,
    provider: input.provider,
    channel: { provider: input.provider, configured: true, ready: true, status: 'ready' },
    resourceVersion: 'v2',
  }))
  mocks.discover.mockResolvedValue(snapshot())
  mocks.test.mockResolvedValue(snapshot())
})
afterEach(() => wrappers.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('multi-channel draft and mutation coordination', () => {
  it('still refreshes legacy channel status after a failed test and retains the error explanation', async () => {
    const connected = { ...snapshot(), channel: { provider: 'telegram', configured: true, ready: true, status: 'ready' } }
    mocks.read.mockResolvedValueOnce(connected).mockResolvedValue({ ...connected, channel: { ...connected.channel, ready: false, status: 'error' } })
    mocks.test.mockRejectedValue(new Error('network'))
    const wrapper = await open()
    await wrapper.findAll('button').find(button => button.text() === '发送测试消息')!.trigger('click')
    await flushPromises()
    expect(mocks.read).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[role="alert"]').text()).toContain('检查网络')
    expect(wrapper.findAll('button').find(button => button.text() === '发送测试消息')!.attributes('disabled')).toBeDefined()
  })
  const multi = () => ({ ...snapshot(), channels: [{ provider: 'telegram', enabled: true, configured: true, ready: true, status: 'ready' }] })
  it('disables rule saving during channel mutations and retains rule edits', async () => {
    mocks.read.mockResolvedValue(multi())
    let complete!: (value: ReturnType<typeof multi>) => void
    mocks.updateChannel.mockReturnValue(new Promise(resolve => { complete = resolve }))
    const wrapper = await open()
    await wrapper.get('input[aria-label="CPU 阈值百分比"]').setValue(92)
    const channels = wrapper.get('.notification-channels')
    await channels.findAll('button').find(button => button.text() === '保存渠道')!.trigger('click')
    expect(wrapper.findAll('button').find(button => button.text() === '保存通知规则')!.attributes('disabled')).toBeDefined()
    complete({ ...multi(), resourceVersion: 'v2' })
    await flushPromises()
    expect(wrapper.findAll('button').find(button => button.text() === '保存通知规则')!.attributes('disabled')).toBeUndefined()
    expect((wrapper.get('input[aria-label="CPU 阈值百分比"]').element as HTMLInputElement).value).toBe('92')
  })
  it('refreshes a conflict without unmounting channel drafts or replacing unsaved rules', async () => {
    mocks.read.mockResolvedValue(multi())
    mocks.updateChannel.mockRejectedValue(new Error('network'))
    const wrapper = await open()
    await wrapper.get('input[aria-label="CPU 阈值百分比"]').setValue(92)
    const channels = wrapper.get('.notification-channels')
    await channels.get('input[type="password"]').setValue('draft-token')
    await channels.get('input[type="checkbox"]').setValue(false)
    await channels.findAll('button').find(button => button.text() === '保存渠道')!.trigger('click')
    await flushPromises()
    let complete!: (value: ReturnType<typeof multi>) => void
    mocks.read.mockReturnValue(new Promise(resolve => { complete = resolve }))
    await channels.findAll('button').find(button => button.text() === '重新读取设置')!.trigger('click')
    expect(wrapper.find('.notification-channels').exists()).toBe(true)
    complete({ ...multi(), resourceVersion: 'v3' })
    await flushPromises()
    expect((channels.get('input[type="password"]').element as HTMLInputElement).value).toBe('draft-token')
    expect((channels.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(false)
    expect((wrapper.get('input[aria-label="CPU 阈值百分比"]').element as HTMLInputElement).value).toBe('92')
    await channels.findAll('button').find(button => button.text() === '保存渠道')!.trigger('click')
    await flushPromises()
    expect(mocks.updateChannel).toHaveBeenLastCalledWith(expect.objectContaining({ expectedResourceVersion: 'v3', credential: 'draft-token', enabled: false }))
  })
})

describe('withdrawn local resource notifications', () => {
  it('keeps automatic backup notices off until the administrator enables them', async () => {
    const wrapper = await open()
    const toggle = wrapper.get('input[aria-label="启用自动备份通知"]')
    expect((toggle.element as HTMLInputElement).checked).toBe(false)
    await toggle.setValue(true)
    await wrapper.findAll('button').find(button => button.text().includes('保存设置'))!.trigger('click')
    await flushPromises()
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ rules: expect.objectContaining({ backupEnabled: true }) }))
  })
  it('keeps editable threshold values at the 14px control baseline', () => {
    const rule = dialogSource.match(/\.cluster-notifications__threshold input\s*\{([^}]+)\}/)?.[1]
    expect(rule).toMatch(/font-size:\s*14px;/)
  })
  it('hides resources even when a compatible server returns enabled rules and inventory', async () => {
    const value: any = snapshot()
    value.rules.resourceAlerts = { certificatesEnabled: true, containers: [{ id: 'b'.repeat(64), enabled: true }] }
    mocks.read.mockResolvedValue(value)
    const wrapper = await open()
    expect(wrapper.find('.resource-notifications').exists()).toBe(false)
    for (const text of ['本机资源提醒', 'expired.test', 'important', '启用证书到期提醒']) expect(wrapper.text()).not.toContain(text)
    for (const label of ['CPU 阈值百分比', '内存阈值百分比', '磁盘阈值百分比', '流量阈值', '累计接收阈值', '累计传送阈值', '启用主机掉线通知', '启用 SSH 登录通知']) expect(wrapper.find(`input[aria-label="${label}"]`).exists()).toBe(true)
    expect(wrapper.text()).toContain('连续 3 次处于过期、离线、授权失败或协议异常状态时提醒。')
    await wrapper.get('input[aria-label="CPU 阈值百分比"]').setValue(85)
    await wrapper.findAll('button').find((button) => button.text() === '保存设置')!.trigger('click'); await flushPromises()
    const input = mocks.save.mock.calls[0]![0]
    expect(input.rules.cpuThresholdPercent).toBe(85)
    expect(input.rules.resourceAlerts).toBeUndefined()
    expect(input.expectedResourceVersion).toBe('v1')
  })
  it('remains compatible with an old API without resource fields', async () => {
    const value: any = snapshot(); delete value.resources; delete value.provider; delete value.channel; mocks.read.mockResolvedValue(value)
    const wrapper = await open()
    expect(wrapper.text()).not.toContain('本机资源提醒')
    await wrapper.findAll('button').find((button) => button.text() === '保存设置')!.trigger('click'); await flushPromises()
    expect(mocks.save.mock.calls[0]![0].rules.resourceAlerts).toBeUndefined()
  })
  it('shows a read failure and recovers through retry', async () => {
    mocks.read.mockRejectedValueOnce(new Error('fixture unavailable')); const wrapper = await open()
    expect(wrapper.text()).toContain('暂时无法读取通知设置')
    await wrapper.findAll('button').find((button) => button.text() === '重试')!.trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('事件通知')
    expect(wrapper.text()).not.toContain('本机资源提醒')
  })
  it('retains translated compatibility phrases', () => {
    for (const entries of [english, traditional]) { const catalog = new Map<string, string>(entries); for (const text of Object.values(notificationPhrases)) expect(catalog.get(text)?.trim()).toBeTruthy() }
    expect(new Set(english.map(([source]) => source))).toEqual(new Set(traditional.map(([source]) => source)))
  })
})

describe('notification channels', () => {
  it('saves one global expiry rule, restores it on reopen, and retains edits on failure', async () => {
    const wrapper = await open()
    const checkbox = () => wrapper.get('input[aria-label="启用服务器到期提醒"]')
    const save = () => wrapper.findAll('button').find(button => button.text() === '保存设置')!.trigger('click')
    expect((checkbox().element as HTMLInputElement).checked).toBe(false)
    expect(wrapper.text()).toContain('所有已填写到期日期的主机')
    await checkbox().setValue(true); await save(); await flushPromises()
    expect(mocks.save.mock.lastCall?.[0]).toMatchObject({ enabled: false, rules: { hostExpiryEnabled: true }, expectedResourceVersion: 'v1' })
    mocks.read.mockResolvedValue({ ...snapshot(), rules: mocks.save.mock.lastCall![0].rules, resourceVersion: 'v2' })
    await wrapper.setProps({ open: false }); await wrapper.setProps({ open: true }); await flushPromises()
    expect((checkbox().element as HTMLInputElement).checked).toBe(true)
    await checkbox().setValue(false)
    mocks.save.mockRejectedValueOnce(new Error('offline'))
    await save(); await flushPromises()
    expect((checkbox().element as HTMLInputElement).checked).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('检查网络')
    await save(); await flushPromises()
    expect(mocks.save.mock.lastCall?.[0].rules.hostExpiryEnabled).toBe(false)
  })
  it('defaults service alerts off and saves the global rule with existing settings', async () => {
    const wrapper = await open()
    const checkbox = wrapper.get('input[aria-label="启用服务异常通知"]')
    expect((checkbox.element as HTMLInputElement).checked).toBe(false)
    expect(wrapper.findAll('button').some(button => button.text() === '服务异常通知')).toBe(false)
    await checkbox.setValue(true)
    await wrapper.findAll('button').find(button => button.text() === '保存设置')!.trigger('click')
    await flushPromises()
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ rules: expect.objectContaining({ serviceChecksEnabled: true }), expectedResourceVersion: 'v1' }))
    mocks.read.mockResolvedValue({ ...snapshot(), rules: mocks.save.mock.calls[0]![0].rules, resourceVersion: 'v2' })
    await wrapper.setProps({ open: false }); await wrapper.setProps({ open: true }); await flushPromises()
    expect((wrapper.get('input[aria-label="启用服务异常通知"]').element as HTMLInputElement).checked).toBe(true)
    await wrapper.get('input[aria-label="启用服务异常通知"]').setValue(false)
    await wrapper.findAll('button').find(button => button.text() === '保存设置')!.trigger('click'); await flushPromises()
    expect(mocks.save.mock.lastCall?.[0].rules.serviceChecksEnabled).toBe(false)
  })
  it('defaults panel login notices off and saves them with the other event rules', async () => {
    const wrapper = await open()
    const checkbox = () => wrapper.get('input[aria-label="启用面板登录通知"]')
    expect((checkbox().element as HTMLInputElement).checked).toBe(false)
    expect(wrapper.text()).toContain('不传递密码或验证码')
    await checkbox().setValue(true)
    await wrapper.findAll('button').find(button => button.text() === '保存设置')!.trigger('click'); await flushPromises()
    expect(mocks.save.mock.lastCall?.[0]).toMatchObject({ rules: { panelLoginEnabled: true, sshLoginEnabled: true }, expectedResourceVersion: 'v1' })
    mocks.read.mockResolvedValue({ ...snapshot(), rules: mocks.save.mock.lastCall![0].rules, resourceVersion: 'v2' })
    await wrapper.setProps({ open: false }); await wrapper.setProps({ open: true }); await flushPromises()
    expect((checkbox().element as HTMLInputElement).checked).toBe(true)
    await checkbox().setValue(false)
    await wrapper.findAll('button').find(button => button.text() === '保存设置')!.trigger('click'); await flushPromises()
    expect(mocks.save.mock.lastCall?.[0].rules.panelLoginEnabled).toBe(false)
  })
  it('keeps the service checkbox selection when saving fails', async () => {
    const wrapper = await open()
    await wrapper.get('input[aria-label="启用服务异常通知"]').setValue(true)
    mocks.save.mockRejectedValue(new Error('offline'))
    await wrapper.findAll('button').find(button => button.text() === '保存设置')!.trigger('click'); await flushPromises()
    expect((wrapper.get('input[aria-label="启用服务异常通知"]').element as HTMLInputElement).checked).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toContain('检查网络')
  })
  it('enables robot providers and saves a validated Webhook without rendering the secret', async () => {
    mocks.save.mockResolvedValueOnce({
      ...snapshot(), provider: 'feishu',
      channel: { provider: 'feishu', configured: true, ready: true, status: 'ready' },
      telegramBinding: { command: '/start unrelated-proof', expiresAt: '2026-10-25T01:05:00Z' },
    })
    const wrapper = await open()
    const feishu = wrapper.findAll('button').find((button) => button.text().includes('飞书'))
    expect(feishu?.attributes('disabled')).toBeUndefined()
    await feishu!.trigger('click')

    const credential = 'https://open.feishu.cn/open-apis/bot/v2/hook/supersecret123'
    await wrapper.get('input[aria-label="Webhook 地址"]').setValue(credential)
    await wrapper.findAll('button').find((button) => button.text() === '保存并验证')!.trigger('click')
    await flushPromises()

    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      provider: 'feishu',
      channelCredential: credential,
      expectedResourceVersion: 'v1',
    }))
    expect(wrapper.text()).toContain('渠道凭据已保存并通过发送验证。')
    expect(wrapper.text()).not.toContain('请发送验证命令，再点击发现私聊。')
    expect(wrapper.html()).not.toContain('supersecret123')
  })

  it('shows chat discovery only for Telegram', async () => {
    const wrapper = await open()
    expect(wrapper.text()).toContain('重新发现私聊')
    await wrapper.findAll('button').find((button) => button.text().includes('钉钉'))!.trigger('click')
    expect(wrapper.text()).not.toContain('重新发现私聊')
    expect(wrapper.text()).toContain('保存时会先发送一条验证消息')
  })
})


describe('local recording', () => {
  it('saves rules without channel credentials after browsing an optional provider', async () => {
    const wrapper = await open()
    expect(wrapper.text()).toContain('本地记录已启用')
    await wrapper.findAll('button').find(button => button.text().includes('飞书'))!.trigger('click')
    await wrapper.get('input[aria-label="CPU 阈值百分比"]').setValue(85)
    const save = wrapper.findAll('button').find(button => button.text() === '保存设置')!
    expect(save.attributes('disabled')).toBeUndefined()
    await save.trigger('click'); await flushPromises()
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ enabled: false, provider: 'telegram', channelCredential: undefined, rules: expect.objectContaining({ cpuThresholdPercent: 85 }) }))
    await wrapper.findAll('button').find(button => button.text() === '查看通知记录')!.trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({ path: '/activity', query: { tab: 'notifications' } })
  })
  it('shows storage failures distinctly from channel setup', async () => {
    mocks.read.mockResolvedValue({ ...snapshot(), localRecording: false })
    const wrapper = await open()
    expect(wrapper.text()).toContain('本地记录暂时不可用')
    expect(wrapper.text()).not.toContain('本地记录已启用')
  })
})
