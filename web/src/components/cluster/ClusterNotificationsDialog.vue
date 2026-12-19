<script setup lang="ts">
import NotificationChannels from './NotificationChannels.vue'
import { useRouter } from 'vue-router'
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { CheckCircle2, LoaderCircle, RefreshCw, Send, ShieldCheck } from '@lucide/vue'
import ModalDialog from '@/components/common/ModalDialog.vue'
import { useI18n } from '@/i18n'
import { phrase, usePhraseCatalog } from '@/i18n/phrase'
import { api } from '@/lib/api'
import { notificationErrorMessage } from '@/lib/notificationChannels'
import { formatDateTime } from '@/lib/format'
import type { ClusterNotificationChannel, ClusterNotificationProvider, ClusterNotificationRules, ClusterNotificationSnapshot } from '@/types/api'

usePhraseCatalog((locale) => locale === 'en-US'
  ? import('@/i18n/pages/ClusterNotifications/en-US').then((module) => module.default)
  : import('@/i18n/pages/ClusterNotifications/zh-TW').then((module) => module.default))

const props = defineProps<{
  open: boolean
  settingsTab?: 'notifications' | 'share' | 'remote'
  busy?: boolean
}>()

const { locale } = useI18n()
const router = useRouter()
function viewHistory(): void { if (operationBusy.value) return; emit('close'); void router.push({ path: '/activity', query: { tab: 'notifications' } }) }

const emit = defineEmits<{
  close: []
  busy: [value: boolean]
}>()

const loading = ref(false)
const saving = ref(false)
const channelBusy = ref(false)
const operationBusy = computed(() => saving.value || channelBusy.value || discovering.value || testing.value)
const discovering = ref(false)
const testing = ref(false)
watch(operationBusy, (value) => emit('busy', value))
const snapshot = ref<ClusterNotificationSnapshot>()
const saveLabel = computed(() => {
  if (saving.value) return '正在保存…'
  return snapshot.value?.channels ? '保存通知规则' : '保存设置'
})
const errorMessage = ref('')
const statusMessage = ref('')
let loadController: AbortController | undefined
let loadSequence = 0

const form = reactive({
  enabled: false,
  cpuEnabled: true,
  cpuThresholdPercent: 90,
  memoryEnabled: true,
  memoryThresholdPercent: 90,
  diskEnabled: true,
  diskThresholdPercent: 90,
  trafficEnabled: false,
  trafficThresholdMiBPerSecond: 100,
  trafficTotalReceivedEnabled: false,
  trafficTotalReceivedThresholdGiB: 100,
  trafficTotalSentEnabled: false,
  trafficTotalSentThresholdGiB: 100,
  sshLoginEnabled: true,
  hostOfflineEnabled: true,
  serviceChecksEnabled: false,
  hostExpiryEnabled: false,
  panelLoginEnabled: false,
  backupEnabled: false,
  channelCredential: '',
})

const notificationProviders = [
  { id: 'telegram', name: 'Telegram', glyph: '' },
  { id: 'feishu', name: '飞书', glyph: 'F' },
  { id: 'dingtalk', name: '钉钉', glyph: 'D' },
  { id: 'wecom', name: '企业微信', glyph: 'W' },
] as const

const selectedProvider = ref<ClusterNotificationProvider>('telegram')

const activeChannel = computed<ClusterNotificationChannel>(() => {
  const value = snapshot.value
  if (value?.channel) return value.channel
  return {
    provider: value?.provider || 'telegram',
    configured: value?.telegram.configured || false,
    ready: value?.telegram.ready || false,
    status: value?.telegram.status || 'not_configured',
    botUsername: value?.telegram.botUsername,
    lastCheckedAt: value?.telegram.lastCheckedAt,
    lastSuccessAt: value?.telegram.lastSuccessAt,
    lastErrorCode: value?.telegram.lastErrorCode,
  }
})

const selectedIsActive = computed(() => selectedProvider.value === activeChannel.value.provider)
const selectedChannel = computed<ClusterNotificationChannel>(() => selectedIsActive.value
  ? activeChannel.value
  : { provider: selectedProvider.value, configured: false, ready: false, status: 'not_configured' })
const selectedProviderName = computed(() => notificationProviders.find((provider) => provider.id === selectedProvider.value)?.name || 'Telegram')
const credentialRequiredForSave = computed(() => !form.channelCredential.trim() && !selectedChannel.value.configured)
const saveBlocked = computed(() => snapshot.value?.channels ? false : form.enabled && !form.channelCredential.trim() && !selectedChannel.value.configured)
const credentialLabel = computed(() => selectedProvider.value === 'telegram' ? 'Bot API key' : 'Webhook 地址')
const credentialPlaceholder = computed(() => {
  if (selectedChannel.value.configured) return '已保存，留空则保持不变'
  switch (selectedProvider.value) {
    case 'feishu': return 'https://open.feishu.cn/open-apis/bot/v2/hook/...'
    case 'dingtalk': return 'https://oapi.dingtalk.com/robot/send?access_token=...'
    case 'wecom': return 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...'
    default: return '粘贴 BotFather 提供的 key'
  }
})

function chooseProvider(provider: ClusterNotificationProvider): void {
  if (provider === selectedProvider.value) return
  selectedProvider.value = provider
  form.channelCredential = ''
}

function channelFor(provider: ClusterNotificationProvider): ClusterNotificationChannel {
  return provider === activeChannel.value.provider
    ? activeChannel.value
    : { provider, configured: false, ready: false, status: 'not_configured' }
}

function applySnapshot(value: ClusterNotificationSnapshot): void {
  const activeElement = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
    ? document.activeElement
    : undefined
  const modalControl = activeElement?.closest('.modal-panel') ? activeElement : undefined
  const activeLabel = modalControl?.getAttribute('aria-label') || ''
  const activeText = modalControl?.textContent?.trim() || ''
  snapshot.value = value
  selectedProvider.value = value.channel?.provider || value.provider || 'telegram'
  form.enabled = value.enabled
  form.cpuEnabled = value.rules.cpuEnabled
  form.cpuThresholdPercent = value.rules.cpuThresholdPercent
  form.memoryEnabled = value.rules.memoryEnabled
  form.memoryThresholdPercent = value.rules.memoryThresholdPercent
  form.diskEnabled = value.rules.diskEnabled
  form.diskThresholdPercent = value.rules.diskThresholdPercent
  form.trafficEnabled = value.rules.trafficEnabled
  form.trafficThresholdMiBPerSecond = value.rules.trafficThresholdMiBPerSecond
  form.trafficTotalReceivedEnabled = value.rules.trafficTotalReceivedEnabled
  form.trafficTotalReceivedThresholdGiB = value.rules.trafficTotalReceivedThresholdGiB || 100
  form.trafficTotalSentEnabled = value.rules.trafficTotalSentEnabled
  form.trafficTotalSentThresholdGiB = value.rules.trafficTotalSentThresholdGiB || 100
  form.sshLoginEnabled = value.rules.sshLoginEnabled
  form.hostOfflineEnabled = value.rules.hostOfflineEnabled
  form.serviceChecksEnabled = value.rules.serviceChecksEnabled ?? false
  form.hostExpiryEnabled = value.rules.hostExpiryEnabled ?? false
  form.panelLoginEnabled = value.rules.panelLoginEnabled ?? false
  form.backupEnabled = value.rules.backupEnabled ?? false
  form.channelCredential = ''
  if (modalControl) {
    void nextTick(() => {
      if (modalControl.isConnected) {
        modalControl.focus({ preventScroll: true })
        return
      }
      const panel = document.querySelector('.modal-panel')
      if (!panel) return
      const replacement = Array.from(panel.querySelectorAll<HTMLElement>('button, input, select, textarea'))
        .find((element) =>
          (activeLabel && element.getAttribute('aria-label') === activeLabel) ||
          (!activeLabel && activeText && element.textContent?.trim() === activeText),
        )
      replacement?.focus({ preventScroll: true })
    })
  }
}

function applyChannelSnapshot(value: ClusterNotificationSnapshot): void {
  // Channel saves must not discard unsaved threshold/rule edits in this dialog.
  snapshot.value = value
}

function rulesFromForm(): ClusterNotificationRules {
  return {
    cpuEnabled: form.cpuEnabled,
    cpuThresholdPercent: form.cpuThresholdPercent,
    memoryEnabled: form.memoryEnabled,
    memoryThresholdPercent: form.memoryThresholdPercent,
    diskEnabled: form.diskEnabled,
    diskThresholdPercent: form.diskThresholdPercent,
    trafficEnabled: form.trafficEnabled,
    trafficThresholdMiBPerSecond: form.trafficThresholdMiBPerSecond,
    trafficTotalReceivedEnabled: form.trafficTotalReceivedEnabled,
    trafficTotalReceivedThresholdGiB: form.trafficTotalReceivedThresholdGiB,
    trafficTotalSentEnabled: form.trafficTotalSentEnabled,
    trafficTotalSentThresholdGiB: form.trafficTotalSentThresholdGiB,
    sshLoginEnabled: form.sshLoginEnabled,
    hostOfflineEnabled: form.hostOfflineEnabled,
    serviceChecksEnabled: form.serviceChecksEnabled,
    hostExpiryEnabled: form.hostExpiryEnabled,
    panelLoginEnabled: form.panelLoginEnabled,
    backupEnabled: form.backupEnabled,
  }
}

async function load(preserveDrafts = false): Promise<void> {
  if (saving.value || channelBusy.value) return
  loadController?.abort()
  const controller = new AbortController()
  loadController = controller
  const sequence = ++loadSequence
  loading.value = true
  errorMessage.value = ''
  statusMessage.value = ''
  try {
    const value = await api.cluster.notifications(controller.signal)
    if (sequence !== loadSequence) return
    if (preserveDrafts && snapshot.value) {
      snapshot.value = value
      statusMessage.value = '已重新读取最新设置；未保存内容已保留。'
    } else applySnapshot(value)
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === 'AbortError') return
    if (sequence !== loadSequence) return
    errorMessage.value = notificationErrorMessage(reason)
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

async function save(): Promise<void> {
  if (!snapshot.value || operationBusy.value || loading.value) return
  const credentialProvided = Boolean(form.channelCredential.trim())
  saving.value = true
  errorMessage.value = ''
  statusMessage.value = ''
  try {
    const value = await api.cluster.updateNotifications({
      enabled: form.enabled,
      locale: locale.value,
      rules: rulesFromForm(),
      provider: credentialProvided || form.enabled ? selectedProvider.value : activeChannel.value.provider,
      channelCredential: form.channelCredential.trim() || undefined,
      expectedResourceVersion: snapshot.value.resourceVersion,
    })
    applySnapshot(value)
    statusMessage.value = selectedProvider.value === 'telegram' && value.telegramBinding ? '请发送验证命令，再点击发现私聊。' : credentialProvided
      ? (selectedProvider.value === 'telegram' ? 'Bot API key 已保存并完成连接。' : '渠道凭据已保存并通过发送验证。')
      : '通知设置已保存。'
  } catch (reason) {
    errorMessage.value = notificationErrorMessage(reason)
  } finally {
    saving.value = false
  }
}

async function discover(): Promise<void> {
  if (!snapshot.value || discovering.value) return
  discovering.value = true
  errorMessage.value = ''
  statusMessage.value = ''
  try {
    applySnapshot(await api.cluster.discoverNotifications(snapshot.value.resourceVersion))
    statusMessage.value = snapshot.value?.telegramBinding ? '请发送验证命令，再点击发现私聊。' : '已找到私聊会话，通知通道已就绪。'
  } catch (reason) {
    await load(true)
    errorMessage.value = notificationErrorMessage(reason)
  } finally {
    discovering.value = false
  }
}

async function testChannel(): Promise<void> {
  if (testing.value) return
  testing.value = true
  errorMessage.value = ''
  statusMessage.value = ''
  try {
    applySnapshot(await api.cluster.testNotifications())
    statusMessage.value = '测试消息已发送。'
  } catch (reason) {
    await load(true)
    errorMessage.value = notificationErrorMessage(reason)
  } finally {
    testing.value = false
  }
}

function statusLabel(value?: ClusterNotificationChannel['status']): string {
  switch (value) {
    case 'ready': return '已连接'
    case 'waiting_for_chat': return '等待私聊'
    case 'error': return '需要检查'
    default: return '未配置'
  }
}

function statusClass(value?: ClusterNotificationChannel['status']): string {
  return value === 'ready' ? 'is-ready' : value === 'error' ? 'is-error' : 'is-pending'
}

function notificationLocaleLabel(value: ClusterNotificationSnapshot['locale']): string {
  if (value === 'en-US') return 'English'
  return phrase(value === 'zh-TW' ? '繁體中文' : '简体中文')
}

let loadedForOpen = false
watch(
  () => [props.open, props.settingsTab] as const,
  ([open, tab]) => {
    if (open && (!tab || tab === 'notifications') && !loadedForOpen) {
      loadedForOpen = true
      void load()
    } else if (!open) {
      loadedForOpen = false
      loadSequence += 1
      loadController?.abort()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  loadSequence += 1
  loadController?.abort()
})
</script>

<template>
  <ModalDialog
    :open="open"
    :title="phrase(settingsTab ? '集群设置' : '集群通知')"
    :description="phrase(settingsTab ? '管理集群通知、公开分享与远程访问。' : '事件默认保存在本机，可选开启外部渠道推送。')"
    size="medium"
    :close-disabled="operationBusy || busy"
    @close="!operationBusy && !busy && emit('close')"
  >
    <slot name="tabs" />
    <div v-show="!settingsTab || settingsTab === 'notifications'" id="cluster-settings-notifications" role="tabpanel" :aria-labelledby="settingsTab ? 'cluster-settings-tab-notifications' : undefined" class="cluster-notifications">
      <div v-if="loading && !snapshot" class="cluster-notifications__state" role="status" aria-live="polite">
        <LoaderCircle class="spin" :size="20" />
        <span>{{ phrase('正在读取通知设置…') }}</span>
      </div>

      <div v-else-if="errorMessage && !snapshot" class="cluster-notifications__state cluster-notifications__state--error" role="alert">
        <strong>{{ phrase('暂时无法读取通知设置') }}</strong>
        <p>{{ phrase(errorMessage) }}</p>
        <button class="button button--secondary" type="button" @click="load()">
          <RefreshCw :size="15" /> {{ phrase('重试') }}
        </button>
      </div>

      <template v-else-if="snapshot">
        <section class="cluster-notifications__local" :role="snapshot.localRecording === false ? 'alert' : 'status'">
          <strong>{{ phrase(snapshot.localRecording === false ? '本地记录暂时不可用' : '本地记录已启用') }}</strong>
          <button class="button button--secondary" type="button" @click="viewHistory">{{ phrase('查看通知记录') }}</button>
          <p v-if="snapshot.localRecording === false">{{ phrase('请检查 KPanel 数据目录，恢复前无法保存新的通知。') }}</p>
        </section>
        <NotificationChannels v-if="snapshot.channels" :snapshot="snapshot" :disabled="saving || loading" @busy="channelBusy = $event" @updated="applyChannelSnapshot" @reload="load(true)" />
        <template v-else>
        <section class="cluster-notifications__providers" aria-labelledby="cluster-notifications-provider-title">
          <div class="cluster-notifications__section-heading">
            <div>
              <h3 id="cluster-notifications-provider-title">{{ phrase('通知渠道') }}</h3>
              <p>{{ phrase('选择接收告警的通知渠道；同一时间只保存一个活动渠道。') }}</p>
            </div>
          </div>
          <div class="cluster-notifications__provider-grid" role="radiogroup" :aria-label="phrase('通知渠道')">
            <button
              v-for="provider in notificationProviders"
              :key="provider.id"
              class="cluster-notifications__provider"
              :class="[statusClass(channelFor(provider.id).status), { 'is-selected': selectedProvider === provider.id }]"
              type="button"
              role="radio"
              :aria-checked="selectedProvider === provider.id"
              :title="phrase('当前可用')"
              @click="chooseProvider(provider.id)"
            >
              <span class="cluster-notifications__provider-icon" aria-hidden="true">
                <Send v-if="provider.id === 'telegram'" :size="16" />
                <span v-else>{{ provider.glyph }}</span>
              </span>
              <span class="cluster-notifications__provider-copy">
                <strong>{{ phrase(provider.name) }}</strong>
                <span class="cluster-notifications__status">
                  <span class="cluster-notifications__status-dot" />{{ phrase(statusLabel(channelFor(provider.id).status)) }}
                </span>
              </span>
              <ShieldCheck v-if="channelFor(provider.id).ready" class="cluster-notifications__ready-icon" :size="17" />
              <CheckCircle2 v-else-if="selectedProvider === provider.id" class="cluster-notifications__provider-selected-icon" :size="17" />
            </button>
          </div>
          <p v-if="selectedProvider === 'telegram' && selectedChannel.botUsername" class="cluster-notifications__provider-detail">
            @{{ selectedChannel.botUsername }}<span v-if="selectedChannel.lastCheckedAt"> · {{ phrase('最近检查') }} {{ formatDateTime(selectedChannel.lastCheckedAt) }}</span>
          </p>
          <p v-else-if="selectedProvider === 'telegram'" class="cluster-notifications__provider-detail">{{ phrase('保存后，在机器人私聊中发送本次验证命令，再点击发现私聊。验证命令五分钟内有效，仅当前登录会话可完成绑定。') }}</p>
          <div v-if="selectedProvider === 'telegram' && snapshot?.telegramBinding" role="status">
            <p>{{ phrase('请发送验证命令，再点击发现私聊。') }}</p>
            <code>{{ snapshot.telegramBinding.command }}</code>
            <p>{{ phrase('验证截止时间') }}: <time :datetime="snapshot.telegramBinding.expiresAt">{{ new Date(snapshot.telegramBinding.expiresAt).toLocaleTimeString() }}</time></p>
          </div>
          <p v-if="selectedProvider !== 'telegram'" class="cluster-notifications__provider-detail">
            <strong>{{ phrase(selectedProviderName) }}</strong> ·
            <span v-if="selectedChannel.ready">{{ phrase('渠道已就绪') }}<span v-if="selectedChannel.lastCheckedAt"> · {{ phrase('最近检查') }} {{ formatDateTime(selectedChannel.lastCheckedAt) }}</span></span>
            <span v-else>{{ phrase('粘贴群机器人 Webhook 地址；保存时会先发送一条验证消息。') }}</span>
          </p>
        </section>

        <label class="field cluster-notifications__token">
          <span>{{ phrase(credentialLabel) }}</span>
          <input
            v-model="form.channelCredential"
            type="password"
            autocomplete="new-password"
            :aria-label="phrase(credentialLabel)"
            :placeholder="credentialPlaceholder.startsWith('https://') ? credentialPlaceholder : phrase(credentialPlaceholder)"
          />
          <small>{{ phrase('凭据仅保存在当前 KPanel 的受保护数据目录，不会显示在页面或通知内容中。') }} {{ phrase('切换渠道并保存时会替换已存凭据。') }}</small>
        </label>

        <div class="cluster-notifications__channel-actions">
          <button class="button button--secondary" type="button" :disabled="saving || discovering || testing || credentialRequiredForSave" @click="save">
            <LoaderCircle v-if="saving" class="spin" :size="15" />
            <Send v-else :size="15" />
            {{ phrase(saving ? '正在连接…' : ((form.channelCredential.trim() || !selectedChannel.configured) ? (selectedProvider === 'telegram' ? '保存并连接' : '保存并验证') : '保存设置')) }}
          </button>
          <button v-if="selectedProvider === 'telegram'" class="button button--secondary" type="button" :disabled="saving || discovering || testing || !selectedChannel.configured" @click="discover">
            <LoaderCircle v-if="discovering" class="spin" :size="15" />
            <RefreshCw v-else :size="15" />
            {{ phrase(discovering ? '正在发现…' : '重新发现私聊') }}
          </button>
          <button class="button button--secondary" type="button" :disabled="saving || discovering || testing || !selectedChannel.ready" @click="testChannel">
            <LoaderCircle v-if="testing" class="spin" :size="15" />
            <CheckCircle2 v-else :size="15" />
            {{ phrase(testing ? '正在发送…' : '发送测试消息') }}
          </button>
        </div>

        </template>
        <section class="cluster-notifications__section cluster-notifications__locale">
          <div class="cluster-notifications__section-heading">
            <div>
              <h3>{{ phrase('语言与时间') }}</h3>
              <p>{{ phrase('通知语言在保存时跟随当前 KPanel 界面；时间使用通知中心宿主机系统时区。') }}</p>
            </div>
          </div>
          <div class="cluster-notifications__locale-grid">
            <div>
              <span>{{ phrase('通知语言') }}</span>
              <strong>{{ notificationLocaleLabel(snapshot.locale) }}</strong>
              <small>{{ phrase('当前界面') }}：{{ notificationLocaleLabel(locale) }} · {{ phrase('保存设置后生效') }}</small>
            </div>
            <div>
              <span>{{ phrase('宿主机时区') }}</span>
              <strong>{{ snapshot.timezone || 'UTC+00:00' }}</strong>
              <small>{{ phrase('消息时间带 UTC 偏移，跨时区查看也不会混淆。') }}</small>
            </div>
          </div>
        </section>

        <section class="cluster-notifications__section">
          <div class="cluster-notifications__section-heading">
            <div>
              <h3>{{ phrase('外部推送') }}</h3>
              <p>{{ phrase('关闭后继续保存本地记录，只暂停外部发送。') }}</p>
            </div>
            <label class="cluster-notifications__switch">
              <input v-model="form.enabled" type="checkbox" :aria-label="phrase('外部推送')" />
              <span aria-hidden="true" />
            </label>
          </div>
        </section>

        <section class="cluster-notifications__section">
          <div class="cluster-notifications__section-heading">
            <div>
              <h3>{{ phrase('资源阈值') }}</h3>
              <p>{{ phrase('应用于本机和所有已接入主机；资源占用和网络吞吐连续 3 次达到阈值，累计收发各自达到阈值后通知一次。') }}</p>
            </div>
          </div>
          <div class="cluster-notifications__rules">
            <label class="cluster-notifications__rule">
              <input v-model="form.cpuEnabled" type="checkbox" :aria-label="phrase('启用 CPU 通知')" />
              <span><strong>{{ phrase('CPU 使用率') }}</strong><small>{{ phrase('超过阈值提醒，恢复后发送一条恢复消息。') }}</small></span>
              <span class="cluster-notifications__threshold"><input v-model.number="form.cpuThresholdPercent" type="number" min="1" max="100" :aria-label="phrase('CPU 阈值百分比')" /><em>%</em></span>
            </label>
            <label class="cluster-notifications__rule">
              <input v-model="form.memoryEnabled" type="checkbox" :aria-label="phrase('启用内存通知')" />
              <span><strong>{{ phrase('内存使用率') }}</strong><small>{{ phrase('超过阈值提醒，恢复后发送一条恢复消息。') }}</small></span>
              <span class="cluster-notifications__threshold"><input v-model.number="form.memoryThresholdPercent" type="number" min="1" max="100" :aria-label="phrase('内存阈值百分比')" /><em>%</em></span>
            </label>
            <label class="cluster-notifications__rule">
              <input v-model="form.diskEnabled" type="checkbox" :aria-label="phrase('启用磁盘通知')" />
              <span><strong>{{ phrase('磁盘使用率') }}</strong><small>{{ phrase('超过阈值提醒；无效或未知数据不会误报。') }}</small></span>
              <span class="cluster-notifications__threshold"><input v-model.number="form.diskThresholdPercent" type="number" min="1" max="100" :aria-label="phrase('磁盘阈值百分比')" /><em>%</em></span>
            </label>
            <label class="cluster-notifications__rule">
              <input v-model="form.trafficEnabled" type="checkbox" :aria-label="phrase('启用流量通知')" />
              <span><strong>{{ phrase('网络吞吐') }}</strong><small>{{ phrase('按收发总速率计算，首次采样使用已有速率。') }}</small></span>
              <span class="cluster-notifications__threshold"><input v-model.number="form.trafficThresholdMiBPerSecond" type="number" min="1" max="1048576" :aria-label="phrase('流量阈值')" /><em>MiB/s</em></span>
            </label>
            <label class="cluster-notifications__rule">
              <input v-model="form.trafficTotalReceivedEnabled" type="checkbox" :aria-label="phrase('启用累计接收通知')" />
              <span><strong>{{ phrase('累计接收') }}</strong><small>{{ phrase('累计接收达到阈值后通知一次；计数器重置后重新累计。') }}</small></span>
              <span class="cluster-notifications__threshold"><input v-model.number="form.trafficTotalReceivedThresholdGiB" type="number" min="1" max="1048576" :aria-label="phrase('累计接收阈值')" /><em>GiB</em></span>
            </label>
            <label class="cluster-notifications__rule">
              <input v-model="form.trafficTotalSentEnabled" type="checkbox" :aria-label="phrase('启用累计传送通知')" />
              <span><strong>{{ phrase('累计传送') }}</strong><small>{{ phrase('累计传送达到阈值后通知一次；计数器重置后重新累计。') }}</small></span>
              <span class="cluster-notifications__threshold"><input v-model.number="form.trafficTotalSentThresholdGiB" type="number" min="1" max="1048576" :aria-label="phrase('累计传送阈值')" /><em>GiB</em></span>
            </label>
          </div>
        </section>

        <section class="cluster-notifications__section">
          <div class="cluster-notifications__section-heading">
            <div>
              <h3>{{ phrase('事件通知') }}</h3>
              <p>{{ phrase('失联沿用集群现有状态；SSH 登录只发送新的登录事件。') }}</p>
            </div>
          </div>
          <div class="cluster-notifications__event-rules">
            <label class="cluster-notifications__event-rule cluster-notifications__expiry-rule">
              <span><strong>{{ phrase('服务器到期提醒') }}</strong><small>{{ phrase('统一提醒所有已填写到期日期的主机，按当前 KPanel 时区，在提前 7、3、1 天及到期当天各提醒一次。') }}</small></span>
              <input v-model="form.hostExpiryEnabled" type="checkbox" :aria-label="phrase('启用服务器到期提醒')" />
            </label>
            <label class="cluster-notifications__event-rule cluster-notifications__service-rule">
              <span><strong>{{ phrase('服务异常通知') }}</strong><small>{{ phrase('监控所有主机的 Ping、TCP、HTTP 检测项，连续 3 次失败时告警，恢复后通知。') }}</small></span>
              <input v-model="form.serviceChecksEnabled" type="checkbox" :aria-label="phrase('启用服务异常通知')" />
            </label>
            <label class="cluster-notifications__event-rule">
              <span><strong>{{ phrase('主机掉线 / 失联') }}</strong><small>{{ phrase('连续 3 次处于过期、离线、授权失败或协议异常状态时提醒。') }}</small></span>
              <input v-model="form.hostOfflineEnabled" type="checkbox" :aria-label="phrase('启用主机掉线通知')" />
            </label>
            <label class="cluster-notifications__event-rule">
              <span><strong>{{ phrase('SSH 登录') }}</strong><small>{{ phrase('仅传递用户、来源、方式和时间，不传递原始日志。') }}</small></span>
              <input v-model="form.sshLoginEnabled" type="checkbox" :aria-label="phrase('启用 SSH 登录通知')" />
            </label>
            <label class="cluster-notifications__event-rule">
              <span><strong>{{ phrase('面板登录') }}</strong><small>{{ phrase('有人登录本 KPanel 时提醒，包含用户、来源、登录方式和时间，不传递密码或验证码。') }}</small></span>
              <input v-model="form.panelLoginEnabled" type="checkbox" :aria-label="phrase('启用面板登录通知')" />
            </label>
            <label class="cluster-notifications__event-rule cluster-notifications__backup-rule">
              <span><strong>{{ phrase('自动备份通知') }}</strong><small>{{ phrase('当前面板的自动备份失败、漏跑或旧副本清理失败时提醒，成功恢复后通知。') }}</small></span>
              <input v-model="form.backupEnabled" type="checkbox" :aria-label="phrase('启用自动备份通知')" />
            </label>
          </div>
        </section>

        <p v-if="statusMessage" class="cluster-notifications__message" role="status" aria-live="polite">
          <CheckCircle2 :size="16" />{{ phrase(statusMessage) }}
        </p>
        <p v-if="errorMessage" class="cluster-notifications__error" role="alert">{{ phrase(errorMessage) }}</p>
        <button v-if="errorMessage" type="button" class="button button--secondary" :disabled="operationBusy || loading" @click="load(true)">{{ phrase('重新读取设置') }}</button>
      </template>
    </div>
    <slot />

    <template #footer>
      <slot v-if="settingsTab && settingsTab !== 'notifications'" name="footer" />
      <template v-else>
      <button class="button button--secondary" type="button" :disabled="operationBusy || busy" @click="emit('close')">{{ phrase('关闭') }}</button>
      <button class="button button--primary" type="button" :disabled="operationBusy || busy || loading || !snapshot || saveBlocked" @click="save">
        <LoaderCircle v-if="saving" class="spin" :size="15" />
        {{ phrase(saveLabel) }}
      </button>
      </template>
    </template>
  </ModalDialog>
</template>

<style scoped>
.cluster-notifications__local { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface-subtle); font-size: 14px; line-height: 1.5; }
.cluster-notifications__local > strong { min-width: 0; overflow-wrap: anywhere; }
.cluster-notifications__local > button { justify-self: end; }
.cluster-notifications__local p { grid-column: 1 / -1; margin: 0; color: var(--text-soft); }
.cluster-notifications {
  display: grid;
  gap: 14px;
  color: var(--text-soft);
  font-size: 14px;
}

.cluster-notifications__state {
  display: grid;
  min-height: 180px;
  place-items: center;
  align-content: center;
  gap: 9px;
  color: var(--muted);
  text-align: center;
}

.cluster-notifications__state--error {
  justify-items: center;
  color: var(--danger);
}

.cluster-notifications__state--error strong {
  color: var(--text);
}

.cluster-notifications__state--error p,
.cluster-notifications__error,
.cluster-notifications__message {
  margin: 0;
  line-height: 1.5;
}

.cluster-notifications__state--error p {
  max-width: 38em;
  color: var(--text-soft);
}

.cluster-notifications__providers {
  display: grid;
  gap: 11px;
}

.cluster-notifications__provider-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.cluster-notifications__provider {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 74px;
  align-items: center;
  gap: 8px;
  padding: 10px;
  color: var(--text-soft);
  text-align: left;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  transition: background 160ms ease, border-color 160ms ease, box-shadow 160ms ease, opacity 160ms ease;
}

.cluster-notifications__provider:not(:disabled) {
  cursor: pointer;
}

.cluster-notifications__provider:not(:disabled):hover {
  background: var(--surface-raised);
  border-color: var(--border-strong);
}

.cluster-notifications__provider.is-selected {
  background: var(--surface-raised);
  border-color: color-mix(in srgb, var(--brand) 58%, var(--border));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 12%, transparent);
}

.cluster-notifications__provider.is-disabled {
  cursor: not-allowed;
  opacity: .52;
}

.cluster-notifications__provider-icon {
  display: grid;
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  place-items: center;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 10px;
}

.cluster-notifications__provider-copy {
  display: grid;
  min-width: 0;
  gap: 3px;
  align-content: center;
}

.cluster-notifications__provider-copy strong {
  color: var(--text);
  font-size: 13px;
  line-height: 1.2;
  white-space: nowrap;
}

.cluster-notifications__provider-detail {
  margin: -2px 0 0;
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.cluster-notifications__provider-status--disabled {
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
}

.cluster-notifications__provider-selected-icon {
  position: absolute;
  right: 8px;
  bottom: 8px;
  color: var(--brand);
}

.cluster-notifications__status {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
}

.cluster-notifications__status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--muted);
}

.is-ready .cluster-notifications__status {
  color: var(--success);
}

.is-ready .cluster-notifications__status-dot {
  background: var(--success);
}

.is-error .cluster-notifications__status {
  color: var(--danger);
}

.is-error .cluster-notifications__status-dot {
  background: var(--danger);
}

.cluster-notifications__ready-icon {
  position: absolute;
  top: 8px;
  right: 8px;
  color: var(--success);
}

.field.cluster-notifications__token {
  gap: 6px;
}

.field.cluster-notifications__token small {
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
  line-height: 1.45;
}

.cluster-notifications__channel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cluster-notifications__locale-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.cluster-notifications__locale-grid > div {
  display: grid;
  min-width: 0;
  gap: 4px;
  padding: 10px 11px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.cluster-notifications__locale-grid span {
  color: var(--muted);
  font-size: 12px;
}

.cluster-notifications__locale-grid strong {
  color: var(--text);
  font-size: 13px;
}

.cluster-notifications__locale-grid small {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.4;
}

.cluster-notifications__section {
  display: grid;
  gap: 11px;
  padding-top: 13px;
  border-top: 1px solid var(--border);
}

.cluster-notifications__section-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.cluster-notifications__section-heading h3 {
  margin: 0;
  color: var(--text);
  font-size: 14px;
}

.cluster-notifications__section-heading p {
  margin: 3px 0 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.45;
}

.cluster-notifications__switch {
  position: relative;
  display: inline-flex;
  width: 38px;
  height: 22px;
  flex: 0 0 auto;
  align-items: center;
}

.cluster-notifications__switch input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.cluster-notifications__switch span {
  width: 38px;
  height: 22px;
  cursor: pointer;
  background: var(--border-strong);
  border-radius: 999px;
  transition: background 160ms ease;
}

.cluster-notifications__switch span::after {
  display: block;
  width: 16px;
  height: 16px;
  margin: 3px;
  content: '';
  background: var(--surface-raised);
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .18);
  transition: transform 160ms ease;
}

.cluster-notifications__switch input:checked + span {
  background: var(--brand);
}

.cluster-notifications__switch input:checked + span::after {
  transform: translateX(16px);
}

.cluster-notifications__switch input:focus-visible + span {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.cluster-notifications__rules,
.cluster-notifications__event-rules {
  display: grid;
  gap: 8px;
}

.cluster-notifications__rule,
.cluster-notifications__event-rule {
  display: grid;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.cluster-notifications__rule {
  grid-template-columns: auto minmax(0, 1fr) auto;
}

.cluster-notifications__event-rule {
  grid-template-columns: minmax(0, 1fr) auto;
}

.cluster-notifications__rule > input,
.cluster-notifications__event-rule > input {
  width: 16px;
  height: 16px;
  accent-color: var(--brand);
}

.cluster-notifications__rule strong,
.cluster-notifications__event-rule strong {
  display: block;
  color: var(--text);
  font-size: 13px;
}

.cluster-notifications__rule small,
.cluster-notifications__event-rule small {
  display: block;
  margin-top: 2px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
}

.cluster-notifications__expiry-rule strong, .cluster-notifications__service-rule strong,
.cluster-notifications__backup-rule strong { font-size: 14px; }
.cluster-notifications__expiry-rule small, .cluster-notifications__service-rule small,
.cluster-notifications__backup-rule small { font-size: 13px; }

.cluster-notifications__threshold {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}

.cluster-notifications__threshold input {
  width: 72px;
  height: 34px;
  padding: 0 8px;
  font-size: 14px;
  color: var(--text);
  text-align: right;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
}

.cluster-notifications__threshold input:focus {
  border-color: var(--brand);
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 16%, transparent);
}

.cluster-notifications__threshold em {
  min-width: 34px;
  font-style: normal;
}

.cluster-notifications__message {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--success);
}

.cluster-notifications__error {
  color: var(--danger);
}

@media (max-width: 620px) {
  .cluster-notifications__provider-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .cluster-notifications__channel-actions .button {
    flex: 1 1 145px;
  }

  .cluster-notifications__rule {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .cluster-notifications__threshold {
    grid-column: 2;
  }

  .cluster-notifications__locale-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

</style>
