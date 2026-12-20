<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch, watchEffect, type WatchStopHandle } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import ToastHost from '@/components/feedback/ToastHost.vue'
import FileConflictDialog from '@/components/files/FileConflictDialog.vue'
import { cancelFileConflicts } from '@/lib/fileConflicts'
import MusicMiniPlayer from '@/components/music/MusicMiniPlayer.vue'
import { useMusicPlayer } from '@/stores/musicPlayer'
import { useI18n } from '@/i18n'
import { installPhraseLocalization, usePhraseCatalog } from '@/i18n/phrase'
import { useDesktopMode } from '@/stores/desktopMode'
import { useSession } from '@/stores/session'
import { useSiteBranding } from '@/stores/branding'
import { useLiveNotifications } from '@/composables/useLiveNotifications'
import { stopPreferencesSync } from '@/lib/preferencesSync'
import { retryPendingTerminalCloses } from '@/lib/terminalClose'
import { retryPendingAppJobStops } from '@/lib/appJobQuietStop'

const route = useRoute()
const i18n = useI18n()
const desktop = useDesktopMode()
const session = useSession()
const music = useMusicPlayer()
// Navigation does not own audio. Authentication and app teardown do.
watch(() => session.state.authenticated ? session.state.user?.id : undefined, (id, previous) => {
  if (!id || id !== previous) cancelFileConflicts()
  if ((!id || (previous && id !== previous)) && music.state.current) { stopPreferencesSync(); music.stop() }
  if (id) {
    retryPendingTerminalCloses()
    retryPendingAppJobStops(id, () => session.state.authenticated ? session.state.user?.id || '' : '')
  }
}, { flush: 'sync', immediate: true })
onBeforeUnmount(() => { stopPreferencesSync(); music.stop() })
const branding = useSiteBranding()
const brandIcons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]')).map((link) => ({
  link, href: link.href, type: link.type, sizes: link.getAttribute('sizes'),
}))
const panelActive = computed(() => session.state.authenticated && !route.meta.public)
useLiveNotifications(panelActive)
let stopPhraseLocalization: WatchStopHandle | null = null

usePhraseCatalog('shared')

const retryAfterOnline = () => {
  const owner = session.state.authenticated ? session.state.user?.id || '' : ''
  if (!owner) return
  retryPendingTerminalCloses()
  retryPendingAppJobStops(owner, () => session.state.authenticated ? session.state.user?.id || '' : '')
}

onMounted(() => {
  window.addEventListener('online', retryAfterOnline)
  const root = document.querySelector<HTMLElement>('#app')
  if (root) stopPhraseLocalization = installPhraseLocalization(root)
})

onBeforeUnmount(() => { window.removeEventListener('online', retryAfterOnline); stopPhraseLocalization?.() })

watchEffect(() => {
  const title = desktop.mode.value === 'desktop' && !route.meta.public
    ? i18n.t('desktop.aboutTitle')
    : route.meta.titleKey ? i18n.t(route.meta.titleKey) : ''
  document.title = title ? `${title} · ${branding.name.value}` : branding.name.value
})

watchEffect(() => {
  document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.setAttribute('content', branding.name.value)
})

// Reassigning a link can trigger another favicon request even for the same URL.
watch(() => branding.value.value.icon, (custom, previous) => {
  if (!custom && !previous) return
  brandIcons.forEach(({ link, href, type, sizes }) => {
    link.href = custom || href
    link.type = custom ? 'image/png' : type
    if (custom || sizes === null) link.removeAttribute('sizes')
    else link.setAttribute('sizes', sizes)
  })
}, { immediate: true })
</script>

<template>
  <RouterView />
  <MusicMiniPlayer v-if="panelActive && music.state.current" />
  <ToastHost />
  <FileConflictDialog v-if="panelActive" />
</template>
