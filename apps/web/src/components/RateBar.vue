<!-- A 0–100% bar with the 95% range drawn as a whisker. -->
<template>
  <div class="rate" :style="{ height: `${height}px` }" :title="title">
    <div class="fill" :style="{ width: `${(value ?? 0) * 100}%`, background: color }" />
    <template v-if="ci && value != null">
      <div class="whisker" :style="{ left: `${ci.low * 100}%`, width: `${(ci.high - ci.low) * 100}%` }" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Interval } from '../api';

const props = withDefaults(defineProps<{ value: number | null; ci?: Interval; color?: string; height?: number }>(), {
  color: 'var(--accent)',
  height: 10,
});
const title = computed(() =>
  props.value == null ? 'no data' : `${(props.value * 100).toFixed(0)}%${props.ci ? ` (95% range ${(props.ci.low * 100).toFixed(0)}–${(props.ci.high * 100).toFixed(0)}%)` : ''}`,
);
</script>

<style scoped>
.rate { position: relative; width: 100%; background: var(--surface-2); border-radius: 999px; overflow: visible; }
.fill { position: absolute; inset: 0 auto 0 0; border-radius: 999px; transition: width 0.5s ease; }
.whisker {
  position: absolute; top: 50%; height: 2px; transform: translateY(-50%); background: var(--text); opacity: 0.55;
}
.whisker::before, .whisker::after { content: ''; position: absolute; top: -4px; width: 2px; height: 10px; background: inherit; }
.whisker::before { left: 0; }
.whisker::after { right: 0; }
</style>
