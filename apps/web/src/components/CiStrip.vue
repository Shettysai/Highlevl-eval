<!-- Forest-plot row: the difference B − A as a dot, its 95% range as a bar, and a zero line. -->
<template>
  <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" class="strip" :style="{ height: `${H}px` }" role="img" :aria-label="aria">
    <rect x="0" :y="H / 2 - 9" :width="W" height="18" rx="9" fill="var(--surface-2)" />
    <template v-if="axis">
      <line v-for="t in ticks" :key="t" :x1="x(t)" :x2="x(t)" :y1="H / 2 - 9" :y2="H / 2 + 9" stroke="var(--border)" stroke-width="1" />
    </template>
    <line :x1="x(0)" :x2="x(0)" y1="2" :y2="H - 2" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="3 3" />
    <rect v-if="hasData" :x="x(ci.low)" :y="H / 2 - 4" :width="Math.max(2, x(ci.high) - x(ci.low))" height="8" rx="4" :fill="color" opacity="0.35" />
    <circle v-if="hasData" :cx="x(diff)" :cy="H / 2" :r="big ? 8 : 6" :fill="color" stroke="var(--surface)" stroke-width="2.5" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Interval, Verdict, VERDICT_META } from '../api';

const props = withDefaults(defineProps<{ diff: number; ci: Interval; verdict: Verdict; n?: number; big?: boolean; axis?: boolean }>(), {
  n: 1,
  big: false,
  axis: true,
});
const W = 600;
const H = computed(() => (props.big ? 36 : 26)).value;
const x = (v: number) => ((Math.max(-1, Math.min(1, v)) + 1) / 2) * W;
const ticks = [-0.5, 0.5];
const color = computed(() => VERDICT_META[props.verdict].color);
const hasData = computed(() => props.n > 0);
const aria = computed(() => `difference ${(props.diff * 100).toFixed(0)} points, range ${(props.ci.low * 100).toFixed(0)} to ${(props.ci.high * 100).toFixed(0)}`);
</script>

<style scoped>
.strip { width: 100%; display: block; overflow: visible; }
</style>
