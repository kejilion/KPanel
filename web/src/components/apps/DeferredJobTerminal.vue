<script lang="ts">
import { createLazyModuleLoader } from '@/lib/lazyModuleLoader'

const viewers = createLazyModuleLoader({ terminal: () => import('./AppInteractiveTerminal.vue') })
</script>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import ErrorState from '@/components/feedback/ErrorState.vue'
import LoadingState from '@/components/feedback/LoadingState.vue'
import { useI18n } from '@/i18n'
import type { JobTerminalProps } from './AppInteractiveTerminal.vue'

const props = defineProps<JobTerminalProps>()
const { t } = useI18n()
const viewer = shallowRef<typeof import('./AppInteractiveTerminal.vue').default>()
const failed = ref(false)

async function load() {
  failed.value = false
  try {
    viewer.value = (await viewers.load('terminal')).default
  } catch {
    failed.value = true
  }
}
void load()
</script>

<template>
  <component :is="viewer" v-if="viewer" v-bind="props" />
  <ErrorState v-else-if="failed" :message="t('terminal.viewerLoadFailed')" @retry="load" />
  <LoadingState v-else :rows="1" />
</template>
