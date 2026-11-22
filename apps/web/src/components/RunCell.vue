<!-- One run as a 2×2 tile: each quarter is one check. Border shows overall pass/fail. -->
<template>
  <RouterLink :to="`/runs/${run.id}`" class="cell" :class="cls" :title="title">
    <template v-if="run.status === 'done' && run.checks">
      <span v-for="c in CHECKS" :key="c.id" class="q" :class="run.checks[c.id] ? 'ok' : 'no'" />
    </template>
    <span v-else-if="run.status === 'error'" class="err">!</span>
  </RouterLink>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { CHECKS, RunSummary } from '../api';

const props = defineProps<{ run: RunSummary }>();
const cls = computed(() => ({
  pass: props.run.passed === true,
  fail: props.run.passed === false,
  running: props.run.status === 'running',
  queued: props.run.status === 'queued',
  error: props.run.status === 'error',
}));
const title = computed(() => {
  const r = props.run;
  if (r.status !== 'done') return `repeat ${r.repeat}: ${r.status}${r.error ? ` (${r.error})` : ''}`;
  const failed = CHECKS.filter((c) => r.checks && !r.checks[c.id]).map((c) => c.label);
  return `repeat ${r.repeat}: ${r.passed ? 'PASS' : 'FAIL'}${failed.length ? `, failed ${failed.join(', ')}` : ''}${r.judgeScore != null ? ` · judge ${r.judgeScore}/5` : ''}`;
});
</script>

<style scoped>
.cell {
  width: 30px; height: 30px; border-radius: 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; padding: 3px;
  border: 2px solid var(--border); background: var(--surface); transition: transform 0.12s;
}
.cell:hover { transform: scale(1.15); z-index: 1; }
.cell.pass { border-color: var(--pass); }
.cell.fail { border-color: var(--fail); }
.q { border-radius: 2px; }
.q.ok { background: var(--pass); opacity: 0.85; }
.q.no { background: var(--fail); opacity: 0.85; }
.cell.running { border-color: var(--accent); background: var(--accent-soft); animation: pulse 1.2s infinite; }
.cell.queued { border-style: dashed; }
.cell.error { border-color: var(--warn); background: var(--warn-soft); display: flex; align-items: center; justify-content: center; }
.err { color: var(--warn); font-weight: 700; }
</style>
