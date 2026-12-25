<script setup lang="ts">
import type { Component } from 'vue'
import { computed } from 'vue'
import { phrase } from '@/i18n/phrase'
import { clampPercent } from '@/lib/format'

const props = withDefaults(
  defineProps<{
    label: string
    labelTitle?: string
    literalLabel?: boolean
    hasCornerAction?: boolean
    value: string
    detail?: string
    percent?: number
    icon: Component
    tone?: 'brand' | 'blue' | 'violet' | 'amber'
  }>(),
  {
    labelTitle: '',
    literalLabel: false,
    hasCornerAction: false,
    detail: '',
    percent: undefined,
    tone: 'brand',
  },
)

const normalizedPercent = computed(() => clampPercent(props.percent))
const displayLabel = computed(() => (props.literalLabel ? props.label : phrase(props.label)))
</script>

<template>
  <article class="metric-card">
    <div class="metric-card__top" :class="{ 'metric-card__top--with-action': hasCornerAction }">
      <span class="metric-card__icon" :class="`metric-card__icon--${tone}`">
        <component :is="icon" :size="19" :stroke-width="1.9" aria-hidden="true" />
      </span>
      <span
        class="metric-card__label"
        :class="{ 'metric-card__label--literal': literalLabel }"
        :title="labelTitle || undefined"
      >{{ displayLabel }}</span>
    </div>
    <strong>{{ value }}</strong>
    <div v-if="percent !== undefined" class="progress-track" :aria-label="`${displayLabel} ${value}`">
      <span :style="{ width: `${normalizedPercent}%` }" />
    </div>
    <small>{{ detail || '　' }}</small>
  </article>
</template>
