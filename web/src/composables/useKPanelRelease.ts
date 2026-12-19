import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { useI18n } from '@/i18n'
import { ApiError, api } from '@/lib/api'
import type { KPanelReleaseInfo } from '@/types/api'

export function useKPanelRelease() {
  const { t } = useI18n()
  const kpanelRelease = shallowRef<KPanelReleaseInfo>()
  const kpanelReleaseError = ref('')
  const active = shallowRef<AbortController>()
  const kpanelReleaseLoading = computed(() => Boolean(active.value))
  let timer: ReturnType<typeof setTimeout> | undefined

  function stopKPanelReleaseRequest() {
    clearTimeout(timer)
    active.value?.abort()
    active.value = undefined
  }

  async function requestKPanelRelease(
    channel: KPanelReleaseInfo['channel'] | undefined,
    isCurrent: () => boolean,
    known?: KPanelReleaseInfo,
  ): Promise<void> {
    stopKPanelReleaseRequest()
    kpanelRelease.value = known
    kpanelReleaseError.value = ''
    if (!channel || known?.notes?.length || known?.upgradeNotes?.length) return

    const controller = new AbortController()
    active.value = controller
    timer = setTimeout(() => {
      if (active.value !== controller) return
      stopKPanelReleaseRequest()
      if (isCurrent()) kpanelReleaseError.value = t('kpanelUpdate.loadFailed')
    }, 6_000)
    try {
      const release = await api.settings.kpanelRelease.get(channel, controller.signal)
      if (active.value === controller && isCurrent()) kpanelRelease.value = release
    } catch (reason) {
      if (active.value === controller && isCurrent()) {
        kpanelReleaseError.value = reason instanceof ApiError ? reason.message : t('kpanelUpdate.loadFailed')
      }
    } finally {
      if (active.value === controller) stopKPanelReleaseRequest()
    }
  }

  onBeforeUnmount(stopKPanelReleaseRequest)
  return { kpanelRelease, kpanelReleaseLoading, kpanelReleaseError, requestKPanelRelease, stopKPanelReleaseRequest }
}
