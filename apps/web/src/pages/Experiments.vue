<template>
  <main class="page">
    <section class="hero">
      <div>
        <div class="eyebrow">Agent Evals Platform</div>
        <h1>Did the change make the agent better?</h1>
        <p class="muted lede">Pick configurations, run the same tasks under each one several times, and get a verdict with a confidence range.</p>
      </div>
      <svg class="flow" viewBox="0 0 652 86" aria-hidden="true">
        <g v-for="(s, i) in flow" :key="s" :transform="`translate(${i * 132}, 0)`">
          <rect width="112" height="58" y="14" rx="12" fill="var(--surface)" stroke="var(--border)" />
          <text x="56" y="40" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--text)">{{ s }}</text>
          <text x="56" y="57" text-anchor="middle" font-size="10.5" fill="var(--muted)">{{ flowSub[i] }}</text>
          <path v-if="i < flow.length - 1" d="M116 43 h12" stroke="var(--faint)" stroke-width="1.5" marker-end="url(#arr)" />
        </g>
        <defs><marker id="arr" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L6 3L0 6z" fill="var(--faint)" /></marker></defs>
      </svg>
    </section>

    <section class="card card-pad new" v-if="suite">
      <div class="section-head">
        <h2>New experiment</h2>
        <span class="muted">{{ suite.name }} · {{ suite.leads.length }} tasks</span>
      </div>
      <div class="pick">
        <button
          v-for="c in suite.configs" :key="c.id" class="cfg" :class="{ sel: order.includes(c.id) }"
          @click="toggle(c.id)" type="button"
        >
          <span class="badge" v-if="order.includes(c.id)">{{ order.indexOf(c.id) === 0 ? 'A · baseline' : `B${order.length > 2 ? order.indexOf(c.id) : ''}` }}</span>
          <div class="cfg-name">{{ c.name }}</div>
          <div class="muted cfg-desc">{{ c.description }}</div>
          <ConfigChips :config="c" compact />
        </button>
      </div>
      <div class="controls">
        <label class="ctl">
          <span class="eyebrow">Repeats per task</span>
          <div class="stepper">
            <button type="button" class="btn" @click="repeats = Math.max(1, repeats - 1)">−</button>
            <span class="num">{{ repeats }}</span>
            <button type="button" class="btn" @click="repeats = Math.min(10, repeats + 1)">+</button>
          </div>
        </label>
        <label class="ctl toggle">
          <span class="eyebrow">Reply judge</span>
          <span class="row"><input type="checkbox" v-model="judge" /> Claude grades reply quality</span>
        </label>
        <div class="ctl estimate">
          <span class="eyebrow">This will run</span>
          <span><b class="num">{{ totalRuns }}</b> runs · <b class="num">~{{ usd(estCost) }}</b> · <b class="num">~{{ estMinutes }} min</b></span>
        </div>
        <button class="btn btn-primary go" :disabled="order.length < 1 || busy" @click="start">
          {{ busy ? 'Starting…' : 'Run experiment →' }}
        </button>
      </div>
      <p v-if="error" class="err">{{ error }}</p>
    </section>

    <section class="section">
      <div class="section-head"><h2>Experiments</h2><span class="muted">{{ list.length }} so far</span></div>
      <div v-if="!list.length" class="card card-pad muted">No experiments yet. Start one above.</div>
      <div class="grid exp-grid">
        <RouterLink v-for="e in list" :key="e.id" :to="`/experiments/${e.id}`" class="card card-pad exp">
          <div class="row" style="justify-content: space-between">
            <h3>{{ e.name }}</h3>
            <span v-if="e.headline && e.rates.length === 2" class="chip" :style="{ background: VERDICT_META[e.headline.verdict].soft, color: VERDICT_META[e.headline.verdict].color, borderColor: 'transparent' }">
              {{ VERDICT_META[e.headline.verdict].label }}
            </span>
          </div>
          <div class="rates" v-if="e.rates?.length">
            <div v-for="(r, i) in e.rates" :key="r.name" class="rate-row">
              <span class="rname">{{ r.name }}</span>
              <RateBar :value="r.passRate" :ci="r.ci" :color="CONFIG_COLORS[i]" :height="8" />
              <span class="num rv">{{ pct(r.passRate) }}</span>
              <span class="vmark" :title="r.verdict ? VERDICT_META[r.verdict].label + ' than baseline' : 'baseline'" :style="{ color: r.verdict ? VERDICT_META[r.verdict].color : 'var(--faint)' }">
                {{ r.verdict === 'better' ? '▲' : r.verdict === 'worse' ? '▼' : r.verdict ? '≈' : 'A' }}
              </span>
            </div>
          </div>
          <div class="row muted foot num">
            <span v-if="e.status === 'running'"><span class="dot pulse" style="background: var(--accent)" /> {{ e.finished }}/{{ e.total }} runs</span>
            <span v-else>{{ e.total }} runs</span>
            <span>· {{ usd(e.costUsd) }}</span>
            <span>· {{ new Date(e.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) }}</span>
          </div>
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, CONFIG_COLORS, ExperimentListItem, pct, Suite, usd, VERDICT_META } from '../api';
import ConfigChips from '../components/ConfigChips.vue';
import RateBar from '../components/RateBar.vue';

const router = useRouter();
const suite = ref<Suite | null>(null);
const list = ref<ExperimentListItem[]>([]);
const order = ref<string[]>(['baseline', 'with-skill']);
const repeats = ref(3);
const judge = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);
const flow = ['Prepare', 'Run', 'Record', 'Score', 'Compare'];
const flowSub = ['fresh Hermes home', 'one process / run', 'trace · tokens · $', 'checks + judge', 'paired 95% range'];

// Rough per-run cost by model, from measured runs. Only used for the pre-run estimate.
const COST_PER_RUN: Record<string, number> = { 'gpt-4.1-mini': 0.003, 'gpt-4.1': 0.015 };

const totalRuns = computed(() => (suite.value?.leads.length ?? 0) * order.value.length * repeats.value);
const estCost = computed(() => {
  if (!suite.value) return 0;
  const perRep = order.value.reduce((s, id) => s + (COST_PER_RUN[suite.value!.configs.find((c) => c.id === id)?.model ?? ''] ?? 0.01), 0);
  return perRep * suite.value.leads.length * repeats.value + (judge.value ? totalRuns.value * 0.0008 : 0);
});
const estMinutes = computed(() => Math.max(1, Math.ceil((totalRuns.value * 11) / 4 / 60)));

function toggle(id: string) {
  order.value = order.value.includes(id) ? order.value.filter((x) => x !== id) : [...order.value, id];
}

async function refresh() {
  list.value = await api.experiments();
}
let timer: ReturnType<typeof setInterval>;
onMounted(async () => {
  const suites = await api.suites();
  suite.value = suites[0] ?? null;
  await refresh();
  timer = setInterval(() => list.value.some((e) => e.status === 'running') && refresh(), 3000);
});
onBeforeUnmount(() => clearInterval(timer));

async function start() {
  busy.value = true;
  error.value = null;
  try {
    const e = await api.create({ suiteId: suite.value!.id, configIds: order.value, repeats: repeats.value, judge: judge.value });
    router.push(`/experiments/${e.id}`);
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 600px); gap: 24px; align-items: center; margin: 12px 0 24px; }
.hero h1 { font-size: 32px; margin: 6px 0 8px; }
.lede { font-size: 15px; max-width: 520px; margin: 0; }
.flow { width: 100%; height: auto; }

.new { padding: 22px; }
.pick { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
.cfg {
  position: relative; text-align: left; background: var(--surface); border: 1.5px solid var(--border); border-radius: 12px; padding: 14px;
  display: grid; gap: 8px; color: var(--text); transition: all 0.15s;
}
.cfg:hover { border-color: var(--accent); }
.cfg.sel { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent); }
.cfg-name { font-weight: 600; font-size: 15px; }
.cfg-desc { font-size: 12.5px; min-height: 36px; }
.badge { position: absolute; top: -9px; right: 10px; background: var(--accent); color: white; font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }

.controls { display: flex; gap: 28px; align-items: flex-end; margin-top: 18px; flex-wrap: wrap; }
.ctl { display: grid; gap: 6px; }
.stepper { display: flex; align-items: center; gap: 10px; }
.stepper .btn { width: 32px; height: 32px; padding: 0; }
.stepper span { font-size: 18px; font-weight: 600; min-width: 20px; text-align: center; }
.toggle input { accent-color: var(--accent); width: 16px; height: 16px; }
.estimate b { font-weight: 600; }
.go { margin-left: auto; padding: 11px 20px; font-size: 15px; }
.err { color: var(--fail); }

.exp-grid { grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); }
.exp { display: grid; gap: 12px; transition: border-color 0.15s, transform 0.15s; }
.exp:hover { border-color: var(--accent); transform: translateY(-1px); }
.rates { display: grid; gap: 7px; }
.rate-row { display: grid; grid-template-columns: 130px 1fr 40px 16px; gap: 10px; align-items: center; font-size: 12.5px; }
.rname { color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rv { text-align: right; font-weight: 600; }
.vmark { font-size: 11px; font-weight: 700; text-align: center; }
.foot { font-size: 12px; gap: 6px; }

@media (max-width: 860px) {
  .hero { grid-template-columns: 1fr; }
  .hero h1 { font-size: 24px; }
  .go { margin-left: 0; width: 100%; }
}
</style>
