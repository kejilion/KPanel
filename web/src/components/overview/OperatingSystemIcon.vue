<script setup lang="ts">
import { computed } from 'vue'
import { operatingSystemMark } from '@/lib/operatingSystemMarks'

const props = defineProps<{
  distro: string
  label: string
  showTooltip?: boolean
}>()

const mark = computed(() => operatingSystemMark(props.distro))
const style = computed(() => ({
  '--os-accent': mark.value.accent,
  '--os-foreground': mark.value.foreground || '#ffffff',
}))
</script>

<template>
  <span
    class="os-identity__mark"
    :title="props.showTooltip === false ? undefined : props.label"
    :style="style"
    aria-hidden="true"
  >
    <img v-if="mark.image" :src="mark.image" alt="" aria-hidden="true" />
    <span v-else class="os-identity__svg" v-html="mark.svg" />
  </span>
</template>
