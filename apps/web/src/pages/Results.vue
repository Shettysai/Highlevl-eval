<template>
  <main class="page" v-if="data">
    <!-- Header -->
    <div class="head">
      <div>
        <div class="eyebrow">{{ data.dataset.name }} · Experiment {{ data.experiment.id }}</div>
        <h1>{{ data.experiment.name }}</h1>
        <div class="row meta">
          <span class="chip">{{ data.testCases.length }} test cases × {{ data.variants.length }} variants × {{ data.experiment.repeats }} repeats</span>
          <span class="chip">{{ data.progress.total }} runs</span>
          <span class="chip" :class="{ on: data.experiment.judge }">judge {{ data.experiment.judge ? 'on' : 'off' }}</span>
          <span class="chip">{{ usd(totalCost) }} total</span>
        </div>
      </div>
      <div class="progress card card-pad" v-if="running">
        <div class="row" style="justify-content: space-between">
          <span><span class="dot pulse" style="background: var(--accent)" /> Running</span>
          <span class="num muted">{{ data.progress.finished }} / {{ data.progress.total }}</span>
        </div>
        <RateBar :value="data.progress.finished / data.progress.total" :height="6" />
      </div>
    </div>

    <!-- Verdicts -->
    <section v-for="(cmp, ci) in data.comparisons" :key="cmp.b" class="verdict card" :class="{ selectable: data.comparisons.length > 1, selected: data.comparisons.length > 1 && ci === sel }" @click="sel = ci" :style="{ '--v': VERDICT_META[cmp.pass.verdict].color, '--vs': VERDICT_META[cmp.pass.verdict].soft }">
      <div class="verdict-text">
        <span class="vpill">{{ VERDICT_META[cmp.pass.verdict].label }}</span>
        <h2 class="vtitle">
          <span :style="{ color: colorOf(cmp.b) }">{{ nameOf(cmp.b) }}</span>
          <template v-if="cmp.pass.verdict === 'better'"> passes more test cases than </template>
          <template v-else-if="cmp.pass.verdict === 'worse'"> passes fewer test cases than </template>
          <template v-else-if="cmp.pass.verdict === 'no-difference'"> scores the same as </template>
          <template v-else> vs </template>
          <span :style="{ color: colorOf(cmp.a) }">{{ nameOf(cmp.a) }}</span>
        </h2>
        <div class="big num">{{ cmp.pass.n ? pts(cmp.pass.diff) : '–' }}</div>
        <div class="muted num">
          pass rate {{ pct(rate(cmp.a)) }} → {{ pct(rate(cmp.b)) }} · 95% range {{ pts(cmp.pass.ci.low) }} to {{ pts(cmp.pass.ci.high) }}
        </div>
        <div class="vnote" v-if="cmp.pass.verdict === 'cant-tell'">
          The range crosses zero.
          <template v-if="cmp.pass.extraPairsNeeded">About {{ cmp.pass.extraPairsNeeded }} more paired runs would settle a difference this size.</template>
          <template v-else-if="cmp.pass.diff === 0">No sign of an effect: any real difference is inside {{ pts(cmp.pass.ci.low) }} to {{ pts(cmp.pass.ci.high) }}.</template>
          <template v-else>More runs are needed.</template>
        </div>
      </div>
      <div class="verdict-viz">
        <div class="axis-labels"><span>{{ nameOf(cmp.b) }} worse</span><span>0</span><span>{{ nameOf(cmp.b) }} better</span></div>
        <CiStrip :diff="cmp.pass.diff" :ci="cmp.pass.ci" :verdict="cmp.pass.verdict" :n="cmp.pass.n" big />
        <div class="axis-ticks num"><span>−100</span><span>−50</span><span>0</span><span>+50</span><span>+100 pts</span></div>
        <div class="pairs">
          <div class="pairs-bar">
            <div :style="{ flex: cmp.pass.wins, background: 'var(--pass)' }" />
            <div :style="{ flex: cmp.pass.ties, background: 'var(--border)' }" />
            <div :style="{ flex: cmp.pass.losses, background: 'var(--fail)' }" />
          </div>
          <div class="row pairs-legend">
            <span><span class="dot" style="background: var(--pass)" /> {{ nameOf(cmp.b) }} won <b class="num">{{ cmp.pass.wins }}</b></span>
            <span><span class="dot" style="background: var(--border)" /> tied <b class="num">{{ cmp.pass.ties }}</b></span>
            <span><span class="dot" style="background: var(--fail)" /> {{ nameOf(cmp.a) }} won <b class="num">{{ cmp.pass.losses }}</b></span>
            <span class="faint">· {{ cmp.pass.n }} pairs: same test case, same repeat</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Scoreboard -->
    <section class="section">
      <div class="section-head"><h2>Scoreboard</h2><span class="muted">Pass = all 4 code checks correct. Bars show the 95% range.</span></div>
      <div class="grid score-grid">
        <div v-for="(p, i) in data.perVariant" :key="p.variant.id" class="card card-pad sc" :style="{ '--c': VARIANT_COLORS[i % VARIANT_COLORS.length] }">
          <div class="row" style="justify-content: space-between">
            <h3><span class="swatch" /> {{ p.variant.name }}</h3>
            <span v-if="i === 0" class="chip">baseline</span>
          </div>
          <VariantChips :variant="p.variant" compact />
          <div class="sc-rate">
            <span class="num sc-big">{{ pct(p.passRate) }}</span>
            <span class="muted num">{{ p.passed }}/{{ p.done }} passed<template v-if="p.errors"> · {{ p.errors }} errors</template></span>
          </div>
          <RateBar :value="p.passRate" :ci="p.ci" :color="VARIANT_COLORS[i % VARIANT_COLORS.length]" :height="12" />
          <div class="muted num ci-text">95% range {{ pct(p.ci.low) }}–{{ pct(p.ci.high) }}</div>
          <div class="kv num">
            <div><span>Checks correct</span><b>{{ pct(p.meanScore) }}</b></div>
            <div><span>Judge (1–5)</span><b>{{ p.judgeMean != null ? p.judgeMean.toFixed(2) : '–' }}</b></div>
            <div><span>Cost / run</span><b>{{ usd(p.costPerRun) }}</b></div>
            <div><span>Time / run</span><b>{{ secs(p.meanDurationS) }}</b></div>
          </div>
        </div>
      </div>
    </section>

    <!-- Where the change comes from -->
    <div class="tabs" v-if="data.comparisons.length > 1">
      <span class="eyebrow">Compare with {{ nameOf(data.comparisons[0].a) }}:</span>
      <button v-for="(c, ci) in data.comparisons" :key="c.b" class="tab" :class="{ on: ci === sel }" @click="sel = ci" :style="{ '--c': colorOf(c.b) }">
        <span class="dot" :style="{ background: colorOf(c.b) }" /> {{ nameOf(c.b) }}
      </button>
    </div>
    <section class="section" v-for="cmp in selected" :key="'w' + cmp.b">
      <div class="section-head">
        <h2>Where the difference comes from <span class="muted">· {{ nameOf(cmp.b) }} − {{ nameOf(cmp.a) }}</span></h2>
        <span class="muted">A real effect moves some checks and leaves others flat.</span>
      </div>
      <div class="card card-pad">
        <div class="forest">
          <div class="frow fhead">
            <span />
            <div class="faxis num"><span>−100</span><span>0</span><span>+100 pts</span></div>
            <span class="num">change</span>
            <span />
          </div>
          <div v-for="c in CHECKS" :key="c.id" class="frow">
            <div>
              <div class="fname">{{ c.label }}</div>
              <div class="frates num muted">{{ pct(checkRate(cmp.a, c.id)) }} → {{ pct(checkRate(cmp.b, c.id)) }}</div>
            </div>
            <CiStrip :diff="cmp.checks[c.id].diff" :ci="cmp.checks[c.id].ci" :verdict="cmp.checks[c.id].verdict" :n="cmp.checks[c.id].n" />
            <span class="num fdiff" :style="{ color: VERDICT_META[cmp.checks[c.id].verdict].color }">{{ pts(cmp.checks[c.id].diff) }}</span>
            <span class="chip" :style="{ background: VERDICT_META[cmp.checks[c.id].verdict].soft, color: VERDICT_META[cmp.checks[c.id].verdict].color, borderColor: 'transparent' }">
              {{ VERDICT_META[cmp.checks[c.id].verdict].label }}
            </span>
          </div>
          <div class="fdivider"><span>Separate signal · not part of pass/fail</span></div>
          <div class="frow">
            <div>
              <div class="fname">Reply quality (judge)</div>
              <div class="frates num muted">{{ judgeOf(cmp.a) }} → {{ judgeOf(cmp.b) }} of 5</div>
            </div>
            <template v-if="cmp.judge.n">
              <CiStrip :diff="cmp.judge.diff" :ci="cmp.judge.ci" :verdict="cmp.judge.verdict" :n="cmp.judge.n" />
              <span class="num fdiff" :style="{ color: VERDICT_META[cmp.judge.verdict].color }">{{ pts(cmp.judge.diff) }}</span>
              <span class="chip" :style="{ background: VERDICT_META[cmp.judge.verdict].soft, color: VERDICT_META[cmp.judge.verdict].color, borderColor: 'transparent' }">
                {{ VERDICT_META[cmp.judge.verdict].label }}
              </span>
            </template>
            <span v-else class="muted" style="grid-column: span 3">Judge was off for this experiment.</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Per task dumbbell -->
    <section class="section" v-for="cmp in selected" :key="'d' + cmp.b">
      <div class="section-head">
        <h2>Pass rate per test case</h2>
        <div class="row legend">
          <span><span class="dot" :style="{ background: colorOf(cmp.a) }" /> {{ nameOf(cmp.a) }}</span>
          <span><span class="dot" :style="{ background: colorOf(cmp.b) }" /> {{ nameOf(cmp.b) }}</span>
        </div>
      </div>
      <div class="card card-pad">
        <div v-for="l in cmp.byTestCase" :key="l.testCaseId" class="drow">
          <div class="dname">
            <span>{{ testCaseTitle(l.testCaseId) }}</span>
            <span class="chip diff" :class="testCaseDifficultyClass(l.testCaseId)">{{ testCaseDifficulty(l.testCaseId) }}</span>
          </div>
          <div class="dtrack">
            <div class="dgrid"><span v-for="t in 5" :key="t" /></div>
            <template v-if="l.a != null && l.b != null">
              <div class="dline" :style="{ left: `${Math.min(l.a, l.b) * 100}%`, width: `${Math.abs(l.b - l.a) * 100}%`, background: l.b > l.a ? 'var(--pass)' : l.b < l.a ? 'var(--fail)' : 'transparent' }" />
              <span class="ddot" :style="{ left: `${l.a * 100}%`, background: colorOf(cmp.a) }" />
              <span class="ddot" :style="{ left: `${l.b * 100}%`, background: colorOf(cmp.b) }" />
            </template>
          </div>
          <span class="num dval" :style="{ color: l.a != null && l.b != null ? (l.b > l.a ? 'var(--pass)' : l.b < l.a ? 'var(--fail)' : 'var(--faint)') : 'var(--faint)' }">
            {{ l.a != null && l.b != null ? pts(l.b - l.a) : '–' }}
          </span>
        </div>
        <div class="drow daxis num muted"><span /><div class="row" style="justify-content: space-between"><span>0%</span><span>50%</span><span>100%</span></div><span /></div>
      </div>
    </section>

    <!-- Every run -->
    <section class="section">
      <div class="section-head">
        <h2>Every run</h2>
        <div class="row legend muted">
          <span>Each tile is one run; click it to see why.</span>
          <span class="mini-legend"><span class="q ok" /><span class="q no" /><span class="q ok" /><span class="q ok" /></span>
          <span>{{ CHECKS.map((c) => c.label).join(' · ') }}</span>
        </div>
      </div>
      <div class="card card-pad table-wrap">
        <table class="matrix">
          <thead>
            <tr>
              <th>Test case</th>
              <th v-for="(c, i) in data.variants" :key="c.id" :style="{ color: VARIANT_COLORS[i % VARIANT_COLORS.length] }">{{ c.name }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in data.testCases" :key="l.id">
              <td class="mname">{{ l.title }}</td>
              <td v-for="c in data.variants" :key="c.id">
                <div class="row" style="gap: 6px">
                  <RunCell v-for="r in runsFor(l.id, c.id)" :key="r.id" :run="r" />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Cost and time -->
    <section class="section">
      <div class="section-head"><h2>Cost and time</h2><span class="muted">Measured from the runs, per run.</span></div>
      <div class="grid cost-grid">
        <div class="card card-pad" v-for="m in costMetrics" :key="m.label">
          <div class="eyebrow">{{ m.label }}</div>
          <div v-for="(p, i) in data.perVariant" :key="p.variant.id" class="cbar">
            <span class="cname">{{ p.variant.name }}</span>
            <div class="ctrack"><div :style="{ width: `${(m.get(p) / m.max) * 100}%`, background: VARIANT_COLORS[i % VARIANT_COLORS.length] }" /></div>
            <span class="num cval">{{ m.fmt(m.get(p)) }}</span>
          </div>
        </div>
      </div>
    </section>
  </main>
  <main v-else class="page muted">{{ error ?? 'Loading…' }}</main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { api, CHECKS, CheckId, VARIANT_COLORS, PerVariant, pct, pts, Results, RunSummary, secs, usd, VERDICT_META } from '../api';
import CiStrip from '../components/CiStrip.vue';
import VariantChips from '../components/VariantChips.vue';
import RateBar from '../components/RateBar.vue';
import RunCell from '../components/RunCell.vue';

const props = defineProps<{ id: string }>();
const data = ref<Results | null>(null);
const error = ref<string | null>(null);
let es: EventSource | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

async function load() {
  try {
    data.value = await api.results(props.id);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

onMounted(async () => {
  await load();
  if (data.value?.experiment.status === 'running') {
    es = api.events(props.id);
    es.onmessage = (m) => {
      const run = JSON.parse(m.data) as RunSummary;
      const d = data.value;
      if (!d) return;
      const i = d.runs.findIndex((r) => r.id === run.id);
      if (i >= 0) d.runs[i] = run;
      // Stats are computed server-side; refresh them at most once a second while runs land.
      if (!refreshTimer) refreshTimer = setTimeout(async () => { refreshTimer = null; await load(); if (!running.value) es?.close(); }, 1000);
    };
  }
});
onBeforeUnmount(() => { es?.close(); if (refreshTimer) clearTimeout(refreshTimer); });

const sel = ref(0);
const selected = computed(() => (data.value?.comparisons[sel.value] ? [data.value.comparisons[sel.value]] : []));
const running = computed(() => !!data.value && data.value.progress.finished < data.value.progress.total);
const totalCost = computed(() => data.value?.perVariant.reduce((s, p) => s + p.costUsd, 0) ?? 0);
const idx = (id: string) => data.value!.variants.findIndex((c) => c.id === id);
const nameOf = (id: string) => data.value!.variants[idx(id)]?.name ?? id;
const colorOf = (id: string) => VARIANT_COLORS[idx(id)] ?? 'var(--accent)';
const pc = (id: string) => data.value!.perVariant.find((p) => p.variant.id === id)!;
const rate = (id: string) => pc(id).passRate;
const checkRate = (id: string, c: CheckId) => pc(id).checkRates[c];
const judgeOf = (id: string) => (pc(id).judgeMean != null ? pc(id).judgeMean!.toFixed(2) : '–');
const runsFor = (testCaseId: string, variantId: string) => data.value!.runs.filter((r) => r.testCaseId === testCaseId && r.variantId === variantId).sort((a, b) => a.repeat - b.repeat);
const testCase = (id: string) => data.value!.testCases.find((l) => l.id === id);
const testCaseTitle = (id: string) => testCase(id)?.title ?? id;
const testCaseDifficulty = (id: string) => testCase(id)?.difficulty ?? '';
const testCaseDifficultyClass = (id: string) => ({ easy: 'pass', medium: 'warn', hard: 'fail' })[testCaseDifficulty(id)] ?? '';

const costMetrics = computed(() => {
  const ps = data.value?.perVariant ?? [];
  const mk = (label: string, get: (p: PerVariant) => number, fmt: (x: number) => string) => ({ label, get, fmt, max: Math.max(1e-9, ...ps.map(get)) });
  return [
    mk('Cost per run', (p) => p.costPerRun ?? 0, usd),
    mk('Time per run', (p) => p.meanDurationS ?? 0, secs),
    mk('Tokens per run', (p) => p.meanTokens ?? 0, (x) => `${(x / 1000).toFixed(1)}k`),
  ];
});
</script>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; flex-wrap: wrap; margin-bottom: 20px; }
.head h1 { margin: 4px 0 10px; }
.meta { gap: 6px; }
.progress { min-width: 260px; display: grid; gap: 10px; padding: 14px 16px; }

.verdict {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 32px; padding: 26px 28px; margin-top: 16px;
  background: linear-gradient(135deg, var(--vs) 0%, var(--surface) 55%); border-color: color-mix(in srgb, var(--v) 30%, var(--border));
}
.verdict.selectable { cursor: pointer; transition: box-shadow 0.15s; }
.verdict.selectable:not(.selected) { opacity: 0.72; }
.verdict.selected { box-shadow: 0 0 0 2px var(--v); }
.tabs { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 28px; position: sticky; top: 58px; z-index: 5; padding: 8px 0; background: var(--bg); }
.tab { border: 1px solid var(--border); background: var(--surface); color: var(--muted); padding: 6px 12px; border-radius: 999px; font-weight: 500; display: inline-flex; gap: 6px; align-items: center; }
.tab.on { color: var(--text); border-color: var(--c); box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 25%, transparent); }
.vpill { display: inline-block; background: var(--v); color: white; font-weight: 700; font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; padding: 4px 12px; border-radius: 999px; }
.vtitle { font-size: 20px; margin: 12px 0 6px; line-height: 1.3; }
.big { font-size: 56px; font-weight: 700; letter-spacing: -0.04em; color: var(--v); line-height: 1.05; }
.vnote { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--warn-soft); color: var(--warn); font-size: 13px; }
.verdict-viz { display: flex; flex-direction: column; justify-content: center; gap: 8px; }
.axis-labels, .axis-ticks { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
.axis-ticks { color: var(--faint); font-size: 11px; }
.pairs { margin-top: 14px; }
.pairs-bar { display: flex; height: 10px; border-radius: 999px; overflow: hidden; gap: 2px; }
.pairs-legend { margin-top: 8px; font-size: 12.5px; color: var(--muted); gap: 14px; }

.score-grid { grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); }
.sc { display: grid; gap: 10px; border-top: 4px solid var(--c); }
.swatch { display: inline-block; width: 10px; height: 10px; border-radius: 3px; background: var(--c); margin-right: 4px; }
.sc-rate { display: flex; align-items: baseline; gap: 10px; margin-top: 4px; }
.sc-big { font-size: 38px; font-weight: 700; letter-spacing: -0.03em; color: var(--c); }
.ci-text { font-size: 12px; margin-top: -4px; }
.kv { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; padding-top: 10px; border-top: 1px solid var(--border); }
.kv div { display: flex; flex-direction: column; }
.kv span { font-size: 11.5px; color: var(--muted); }
.kv b { font-size: 15px; font-weight: 600; }

.forest { display: grid; gap: 6px; }
.frow { display: grid; grid-template-columns: 170px minmax(0, 1fr) 80px 120px; gap: 16px; align-items: center; padding: 6px 0; }
.fhead { padding: 0; font-size: 11px; color: var(--faint); }
.faxis { display: flex; justify-content: space-between; }
.fname { font-weight: 600; }
.frates { font-size: 12px; }
.fdiff { font-weight: 600; text-align: right; }
.fdivider { border-top: 1px dashed var(--border); margin: 8px 0 2px; position: relative; }
.fdivider span { position: absolute; top: -9px; left: 0; background: var(--surface); padding-right: 10px; font-size: 11px; color: var(--faint); text-transform: uppercase; letter-spacing: 0.06em; }

.legend { gap: 14px; font-size: 13px; }
.drow { display: grid; grid-template-columns: 260px minmax(0, 1fr) 80px; gap: 16px; align-items: center; padding: 7px 0; }
.dname { display: flex; gap: 8px; align-items: center; font-weight: 500; }
.chip.diff { font-size: 10.5px; padding: 0 7px; }
.dtrack { position: relative; height: 20px; }
.dgrid { position: absolute; inset: 0; display: flex; justify-content: space-between; }
.dgrid span { width: 1px; background: var(--border); }
.dline { position: absolute; top: 50%; height: 3px; transform: translateY(-50%); border-radius: 2px; transition: all 0.4s; }
.ddot { position: absolute; top: 50%; width: 14px; height: 14px; border-radius: 50%; transform: translate(-50%, -50%); border: 2.5px solid var(--surface); transition: left 0.4s; }
.dval { text-align: right; font-weight: 600; }
.daxis { font-size: 11px; padding-top: 0; }

.matrix td { vertical-align: middle; }
.mname { font-weight: 500; white-space: nowrap; }
.mini-legend { display: inline-grid; grid-template-columns: 1fr 1fr; gap: 2px; width: 18px; height: 18px; padding: 2px; border: 2px solid var(--fail); border-radius: 5px; }
.q { border-radius: 1px; }
.q.ok { background: var(--pass); }
.q.no { background: var(--fail); }

.cost-grid { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
.cbar { display: grid; grid-template-columns: 110px 1fr 64px; gap: 10px; align-items: center; margin-top: 10px; font-size: 13px; }
.cname { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--muted); }
.ctrack { height: 10px; background: var(--surface-2); border-radius: 999px; overflow: hidden; }
.ctrack div { height: 100%; border-radius: 999px; }
.cval { text-align: right; font-weight: 600; }

@media (max-width: 860px) {
  .verdict { grid-template-columns: 1fr; gap: 20px; padding: 20px; }
  .big { font-size: 44px; }
  .frow { grid-template-columns: 1fr 70px; }
  .frow > :nth-child(2) { grid-column: 1 / -1; grid-row: 2; }
  .frow > :nth-child(4) { display: none; }
  .fhead { display: none; }
  .drow { grid-template-columns: 1fr 64px; }
  .drow .dtrack { grid-column: 1 / -1; grid-row: 2; }
  .daxis { display: none; }
}
</style>
