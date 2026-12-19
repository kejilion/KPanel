<script setup lang="ts">
import { ref, watch } from 'vue'
import { countryFlagURL } from '@/lib/countryFlags'

const props = defineProps<{
  countryCode: string
  label: string
}>()

const source = ref('')
watch(
  () => props.countryCode.trim().toLowerCase(),
  async (code, _, onCleanup) => {
    let active = true
    onCleanup(() => { active = false })
    source.value = ''
    const url = await countryFlagURL(code)
    if (active) source.value = url
  },
  { immediate: true },
)
</script>

<template>
  <img
    v-if="source"
    class="country-flag"
    :src="source"
    :alt="`${props.label}国旗`"
    width="22"
    height="22"
  />
</template>
