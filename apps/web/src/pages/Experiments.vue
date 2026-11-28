<template>
  <main class="page">
    <section class="hero">
      <div>
        <div class="eyebrow">Agent Evals Platform</div>
        <h1>Did the change make the agent better?</h1>
        <p class="muted lede">Pick variants, run the same test cases under each one several times, and get a verdict with a confidence range.</p>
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

    <section class="card card-pad new" v-if="dataset">
      <div class="section-head">
        <h2>New experiment</h2>
        <span class="muted">{{ dataset.name }} · {{ dataset.testCases.length }} test cases</span>
      </div>
      <!-- Line-up: what will run, in order. First entry is the baseline. -->
      <div class="lineup">
        <div class="lineup-head">
          <span class="eyebrow">Comparing</span>
          <span class="muted small">{{ order.length ? `${order.length} variant${order.length === 1 ? '' : 's'} · first is the baseline (A)` : 'Nothing selected yet' }}</span>
        </div>
        <ul v-if="entries.length" class="lineup-chips" aria-label="Selected variants">
          <li v-for="(e, i) in entries" :key="e.id" class="lchip" :class="{ base: i === 0 }">
            <span class="slot">{{ slotLabel(i) }}</span>
            <span class="lname" :title="e.label">{{ e.label }}</span>
            <span v-if="e.kind === 'variant'" class="lkind">custom</span>
            <button type="button" class="lx" :disabled="busy" :aria-label="`Remove ${e.label}`" @click="removeEntry(e)">
              <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
            </button>
          </li>
        </ul>
        <p v-if="entries[0]" class="base-sum">
          <span class="base-k">Baseline</span>
          <span class="base-v">{{ entries[0].label }}</span>
          <span class="mono base-m">{{ entries[0].model || 'no model' }}</span>
          <span class="muted">{{ entries[0].detail }}</span>
        </p>
        <p v-else class="muted small empty-hint">Pick a preset or add a custom variant to start.</p>
      </div>

      <!-- Presets: collapsed by default. -->
      <div class="disclosure" :class="{ open: presetsOpen }">
        <button type="button" class="disc-btn" :aria-expanded="presetsOpen" aria-controls="preset-panel" @click="presetsOpen = !presetsOpen">
          <svg class="chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 3 7.5 6 4.5 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span class="disc-title">Presets</span>
          <span class="muted small">{{ selectedPresetCount }} of {{ dataset.variants.length }} selected</span>
          <span class="disc-action">{{ presetsOpen ? 'Hide presets' : 'Browse presets' }}</span>
        </button>
        <div v-show="presetsOpen" id="preset-panel" class="pick">
          <button
            v-for="c in dataset.variants" :key="c.id" class="variant" :class="{ sel: order.includes(c.id) }"
            :aria-pressed="order.includes(c.id)" :disabled="busy" @click="toggle(c.id)" type="button"
          >
            <span class="badge" v-if="order.includes(c.id)">{{ order.indexOf(c.id) === 0 ? 'A · baseline' : `B${order.length > 2 ? order.indexOf(c.id) : ''}` }}</span>
            <div class="variant-name">{{ c.name }}</div>
            <div class="muted variant-desc">{{ c.description }}</div>
            <VariantChips :variant="c" compact />
          </button>
        </div>
      </div>

      <details class="task-picker">
        <summary>Test cases <span class="muted">· {{ selectedTestCaseIds.length }} of {{ dataset.testCases.length }} selected</span></summary>
        <div class="task-actions">
          <button type="button" class="btn" :disabled="busy" @click="selectedTestCaseIds = dataset.testCases.map((testCase) => testCase.id)">Select all</button>
          <button type="button" class="btn" :disabled="busy" @click="selectedTestCaseIds = []">Clear</button>
          <button v-if="dataset.id === 'lead-assistant'" type="button" class="btn" :disabled="busy" @click="selectInterviewTestCases">3 interview scenarios</button>
          <span class="muted small">Use one repeat for a short walkthrough.</span>
        </div>
        <div class="task-options">
          <label v-for="testCase in dataset.testCases" :key="testCase.id">
            <input v-model="selectedTestCaseIds" type="checkbox" :value="testCase.id" :disabled="busy" />
            <span>{{ testCase.title }}</span><span class="muted small">{{ testCase.difficulty }}</span>
          </label>
        </div>
        <p v-if="!selectedTestCaseIds.length" class="err">Select at least one test case.</p>
      </details>

      <!-- Custom variants -->
      <div class="vsection">
        <div class="vsection-head">
          <div>
            <h3>Custom variants</h3>
            <span class="muted small">{{ variants.length }} of {{ MAX_VARIANTS }}</span>
          </div>
          <div class="catalog" role="status" aria-live="polite">
            <span class="chip prov">OpenAI only</span>
            <span v-if="catalog.state === 'loading'" class="muted small"><span class="dot pulse" style="background: var(--accent)" /> Loading model catalog…</span>
            <span v-else-if="catalog.state === 'ready' && catalog.source === 'openai'" class="muted small">{{ catalog.models.length }} models from the OpenAI catalog</span>
            <span v-else class="small cat-warn">
              {{ catalog.state === 'error' ? `Model catalog failed to load (${catalog.error}). Showing dataset models.` : (catalog.notice ?? 'OpenAI catalog unavailable. Showing dataset models.') }}
              <button type="button" class="link" @click="loadModels">Retry</button>
            </span>
          </div>
        </div>

        <fieldset class="vgrid" :disabled="busy">
          <legend class="sr-only">Custom variants</legend>
          <section
            v-for="(variant, index) in variants" :key="variant.id" class="vcard"
            :class="{ base: order[0] === variant.id, bad: !!modelError(variant) }" :aria-labelledby="`vt-${variant.id}`"
          >
            <header class="vcard-head">
              <span class="slot" :class="{ on: order.includes(variant.id) }">{{ order.includes(variant.id) ? slotLabel(order.indexOf(variant.id)) : '–' }}</span>
              <h4 :id="`vt-${variant.id}`">Variant {{ index + 1 }}</h4>
              <span v-if="order[0] === variant.id" class="muted small">baseline</span>
              <button type="button" class="icon-btn" :aria-label="`Remove variant ${index + 1}`" @click="removeVariant(variant.id)">
                <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
              </button>
            </header>

            <div class="field">
              <label class="flabel" :for="`model-${variant.id}`">Model</label>
              <ModelPicker
                :id="`model-${variant.id}`" v-model="variant.model" :options="modelOptions" :badges="MODEL_BADGES"
                :invalid="!!modelError(variant)" :disabled="busy" :describedby="`model-hint-${variant.id}`"
              />
              <p :id="`model-hint-${variant.id}`" class="hint" :class="{ 'hint-err': !!modelError(variant), 'hint-warn': !modelError(variant) && !(hasMeasuredCost(variant.model.trim())) }">
                {{ modelError(variant) ?? (hasMeasuredCost(variant.model.trim()) ? `Measured cost about ${usd(COST_PER_RUN[variant.model.trim()])} per run` : 'No measured cost for this model. Estimate unavailable.') }}
              </p>
            </div>

            <div class="field">
              <label class="flabel" :for="`skill-${variant.id}`">Skill</label>
              <select :id="`skill-${variant.id}`" v-model="variant.skill" class="select" @change="variant.skillMode = 'discover'">
                <option :value="null">None</option>
                <option v-for="skill in dataset.skills" :key="skill" :value="skill">{{ skill.split('/').at(-1) }}</option>
              </select>
            </div>

            <div v-if="variant.skill" class="field">
              <span :id="`mode-l-${variant.id}`" class="flabel">Skill loading</span>
              <div class="seg" role="radiogroup" :aria-labelledby="`mode-l-${variant.id}`">
                <label class="seg-opt">
                  <input v-model="variant.skillMode" type="radio" :name="`mode-${variant.id}`" value="discover" />
                  <span>Install only</span>
                </label>
                <label class="seg-opt">
                  <input v-model="variant.skillMode" type="radio" :name="`mode-${variant.id}`" value="preload" />
                  <span>Preload</span>
                </label>
              </div>
              <p class="hint">{{ MODE_HELP[variant.skillMode ?? 'discover'] }}</p>
            </div>

            <label class="switch-row">
              <span class="switch-text">
                <span class="flabel">Memory</span>
                <span class="hint">{{ dataset.memorySeed ? 'Start the agent with the dataset memory seed.' : 'This dataset has no memory seed.' }}</span>
              </span>
              <input v-model="variant.memory" type="checkbox" role="switch" class="switch" :disabled="!dataset.memorySeed" />
            </label>
          </section>

          <button type="button" class="vadd" :disabled="busy || variants.length >= MAX_VARIANTS" @click="addVariant">
            <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
            <span>{{ variants.length >= MAX_VARIANTS ? `Limit of ${MAX_VARIANTS} variants reached` : 'Add variant' }}</span>
          </button>
        </fieldset>
      </div>

      <div class="controls">
        <label class="ctl">
          <span class="eyebrow">Repeats per test case</span>
          <div class="stepper">
            <button type="button" class="btn" aria-label="Decrease repeats" :disabled="busy || repeats <= 1" @click="repeats = Math.max(1, repeats - 1)">−</button>
            <span class="num">{{ repeats }}</span>
            <button type="button" class="btn" aria-label="Increase repeats" :disabled="busy || repeats >= 10" @click="repeats = Math.min(10, repeats + 1)">+</button>
          </div>
        </label>
        <label class="ctl toggle">
          <span class="eyebrow">Reply judge</span>
          <span class="row"><input type="checkbox" v-model="judge" :disabled="busy" /> Claude grades reply quality</span>
        </label>
        <div class="ctl estimate">
          <span class="eyebrow">This will run</span>
          <span>
            <b class="num">{{ totalRuns }}</b> runs ·
            <b v-if="estCost != null" class="num">~{{ usd(estCost) }}</b><span v-else class="muted">cost unavailable</span>
            · <b class="num">~{{ estMinutes }} min</b>
          </span>
          <span v-if="unpricedModels.length" class="hint est-note">
            No measured cost for <span class="mono">{{ unpricedModels.join(', ') }}</span>. Costs are measured for gpt-4.1-mini and gpt-4.1 only.
          </span>
        </div>
        <button class="btn btn-primary go" :disabled="!canRun" :aria-busy="busy" @click="start">
          {{ busy ? 'Starting…' : 'Run experiment →' }}
        </button>
      </div>
      <p v-if="invalidCount" class="err">Fix {{ invalidCount === 1 ? 'the model ID' : `${invalidCount} model IDs` }} before you run.</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </section>

    <section class="section">
      <div class="section-head"><h2>History</h2><span class="muted">{{ list.length }} so far</span></div>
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
              <RateBar :value="r.passRate" :ci="r.ci" :color="VARIANT_COLORS[i % VARIANT_COLORS.length]" :height="8" />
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
import { api, VARIANT_COLORS, ExperimentListItem, AgentVariantInput, pct, Dataset, usd, VERDICT_META } from '../api';
import VariantChips from '../components/VariantChips.vue';
import RateBar from '../components/RateBar.vue';
import ModelPicker from '../components/ModelPicker.vue';

const router = useRouter();
const dataset = ref<(Dataset & { skills: string[] }) | null>(null);
const list = ref<ExperimentListItem[]>([]);
const order = ref<string[]>(['baseline', 'with-skill']);
const variants = ref<AgentVariantInput[]>([]);
const selectedTestCaseIds = ref<string[]>([]);
function selectInterviewTestCases() {
  const ids = ['01-clear-hot', '03-unsubscribe', '07-existing-customer'];
  selectedTestCaseIds.value = (dataset.value?.testCases ?? []).filter((testCase) => ids.includes(testCase.id)).map((testCase) => testCase.id);
}
const presetsOpen = ref(false);
const MAX_VARIANTS = 12;
const MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/;
const MODE_HELP: Record<'discover' | 'preload', string> = {
  discover: 'The skill is installed. The agent decides when to read it.',
  preload: 'The skill text is in the prompt from the first turn.',
};
let nextVariant = 1;

// Model catalog loads in the background. Dataset models are always available as a fallback.
const datasetModels = computed(() => [...new Set((dataset.value?.variants ?? []).map((c) => c.model))]);
const catalog = ref<{ state: 'loading' | 'ready' | 'error'; models: string[]; source: 'openai' | 'dataset' | null; notice: string | null; error: string | null }>(
  { state: 'loading', models: [], source: null, notice: null, error: null },
);
const modelOptions = computed(() => [...new Set([...datasetModels.value, ...catalog.value.models])]);
let catalogReq = 0;
async function loadModels() {
  const req = ++catalogReq;
  catalog.value = { ...catalog.value, state: 'loading', error: null };
  try {
    const r = await api.models();
    if (req !== catalogReq) return;
    catalog.value = { state: 'ready', models: r.models, source: r.source, notice: r.notice, error: null };
  } catch (e) {
    if (req !== catalogReq) return;
    catalog.value = { ...catalog.value, state: 'error', error: (e as Error).message };
  }
}

function addVariant() {
  const model = datasetModels.value[0];
  if (!model || variants.value.length >= MAX_VARIANTS) return;
  const id = `custom-${nextVariant++}`;
  variants.value.push({ id, model, memory: false, skill: null, skillMode: 'discover' });
  order.value.push(id);
}

function removeVariant(id: string) {
  variants.value = variants.value.filter((v) => v.id !== id);
  order.value = order.value.filter((selected) => selected !== id);
}

function modelError(v: AgentVariantInput): string | null {
  const m = v.model.trim();
  if (!m) return 'Enter a model ID.';
  if (!MODEL_RE.test(m)) return 'Use letters, digits and . _ : / - only. Start with a letter or digit. Max 200 characters.';
  return null;
}
const invalidCount = computed(() => variants.value.filter((v) => modelError(v)).length);

// Line-up shown outside the presets drawer. Order matches order[]; index 0 is the baseline.
interface Entry { id: string; kind: 'preset' | 'variant'; label: string; model: string; detail: string }
const skillName = (s: string) => s.split('/').at(-1) ?? s;
const entries = computed<Entry[]>(() => order.value.flatMap((id): Entry[] => {
  const vi = variants.value.findIndex((v) => v.id === id);
  if (vi >= 0) {
    const v = variants.value[vi];
    const skill = v.skill ? `${skillName(v.skill)} (${v.skillMode === 'preload' ? 'preloaded' : 'install only'})` : 'no skill';
    return [{ id, kind: 'variant', label: `Variant ${vi + 1}`, model: v.model.trim(), detail: `${skill} · memory ${v.memory ? 'on' : 'off'}` }];
  }
  const c = dataset.value?.variants.find((x) => x.id === id);
  if (!c) return [];
  const skill = c.skills.length ? `${c.skills.map(skillName).join(', ')}${c.skillMode === 'preload' ? ' (preloaded)' : ''}` : 'no skill';
  return [{ id, kind: 'preset', label: c.name, model: c.model, detail: `${skill} · memory ${c.memory ? 'on' : 'off'}` }];
}));
const slotLabel = (i: number) => (i === 0 ? 'A' : order.value.length > 2 ? `B${i}` : 'B');
const selectedPresetCount = computed(() => (dataset.value?.variants ?? []).filter((c) => order.value.includes(c.id)).length);
function removeEntry(e: Entry) {
  if (e.kind === 'variant') removeVariant(e.id);
  else toggle(e.id);
}

const repeats = ref(3);
const judge = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);
const flow = ['Prepare', 'Run', 'Record', 'Score', 'Compare'];
const flowSub = ['fresh Hermes home', 'one process / run', 'trace · tokens · $', 'checks + judge', 'paired 95% range'];

// Rough per-run cost by model, from measured runs. Only used for the pre-run estimate.
// No estimate for other models: we have no measured cost for them.
const COST_PER_RUN: Record<string, number> = { 'gpt-4.1-mini': 0.003, 'gpt-4.1': 0.015 };
const hasMeasuredCost = (model: string) => Object.hasOwn(COST_PER_RUN, model);
const MODEL_BADGES: Record<string, string> = Object.fromEntries(Object.keys(COST_PER_RUN).map((m) => [m, 'cost measured']));

const totalRuns = computed(() => selectedTestCaseIds.value.length * order.value.length * repeats.value);
const modelFor = (id: string) => variants.value.find((v) => v.id === id)?.model.trim() ?? dataset.value?.variants.find((c) => c.id === id)?.model ?? '';
const unpricedModels = computed(() => [...new Set(order.value.map(modelFor).filter((m) => m && !hasMeasuredCost(m)))]);
const estCost = computed<number | null>(() => {
  if (!dataset.value) return 0;
  if (unpricedModels.value.length || order.value.some((id) => !modelFor(id))) return null;
  const perRep = order.value.reduce((s, id) => s + COST_PER_RUN[modelFor(id)], 0);
  return perRep * selectedTestCaseIds.value.length * repeats.value + (judge.value ? totalRuns.value * 0.0008 : 0);
});
const canRun = computed(() => order.value.length >= 1 && selectedTestCaseIds.value.length > 0 && !busy.value && invalidCount.value === 0);
const estMinutes = computed(() => Math.max(1, Math.ceil((totalRuns.value * 11) / 4 / 60)));

function toggle(id: string) {
  order.value = order.value.includes(id) ? order.value.filter((x) => x !== id) : [...order.value, id];
}

async function refresh() {
  list.value = await api.experiments();
}
let timer: ReturnType<typeof setInterval>;
onMounted(async () => {
  void loadModels();
  const datasets = await api.datasets();
  dataset.value = datasets[0] ?? null;
  selectedTestCaseIds.value = dataset.value?.testCases.map((testCase) => testCase.id) ?? [];
  await refresh();
  timer = setInterval(() => list.value.some((e) => e.status === 'running') && refresh(), 3000);
});
onBeforeUnmount(() => clearInterval(timer));

async function start() {
  if (!canRun.value) return;
  busy.value = true;
  error.value = null;
  try {
    const e = await api.create({ datasetId: dataset.value!.id, variantIds: order.value, testCaseIds: selectedTestCaseIds.value,
      variants: variants.value.map(({ skillMode, ...v }) => {
        const out = { ...v, model: v.model.trim() };
        return v.skill ? { ...out, skillMode } : out;
      }), repeats: repeats.value, judge: judge.value });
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
.task-picker { margin-top: 12px; border: 1px solid var(--border); border-radius: 12px; padding: 10px 14px; }
.task-picker summary { cursor: pointer; font-weight: 600; }
.task-picker summary span { font-weight: 400; }
.task-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 12px 0; }
.task-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 8px; }
.task-options label { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px; background: var(--surface-2); border-radius: 8px; }
.task-options input { accent-color: var(--accent); flex: none; }
.task-options label > span:first-of-type { flex: 1; min-width: 0; }
.small { font-size: 12.5px; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.link { border: 0; background: none; padding: 0; color: var(--accent); font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
button:focus-visible, .select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

/* Line-up */
.lineup { display: grid; gap: 10px; padding: 14px 16px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 12px; min-width: 0; }
.lineup-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.lineup-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; min-width: 0; }
.lchip {
  display: inline-flex; align-items: center; gap: 7px; max-width: 100%; min-width: 0; padding: 3px 4px 3px 4px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 999px; font-size: 13px;
}
.lchip.base { border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 14%, transparent); }
.slot {
  flex: none; display: inline-grid; place-items: center; min-width: 24px; height: 22px; padding: 0 6px; border-radius: 999px;
  font-size: 11px; font-weight: 700; background: var(--surface-2); color: var(--muted); font-variant-numeric: tabular-nums;
}
.lchip.base .slot, .vcard.base .slot { background: var(--accent); color: white; }
.slot.on { background: var(--accent-soft); color: var(--accent); }
.lname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.lkind { flex: none; font-size: 10.5px; color: var(--faint); text-transform: uppercase; letter-spacing: 0.06em; }
.lx { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border: 0; border-radius: 50%; background: transparent; color: var(--muted); }
.lx:hover:not(:disabled) { background: var(--fail-soft); color: var(--fail); }
.lx:disabled { opacity: 0.4; cursor: not-allowed; }
.base-sum { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 0; font-size: 13px; min-width: 0; }
.base-k { font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); }
.base-v { font-weight: 600; }
.base-m { color: var(--text); overflow-wrap: anywhere; }
.empty-hint { margin: 0; }

/* Presets disclosure */
.disclosure { margin-top: 12px; border: 1px solid var(--border); border-radius: 12px; }
.disc-btn {
  width: 100%; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 11px 14px; border: 0; border-radius: 12px;
  background: transparent; color: var(--text); text-align: left;
}
.disc-btn:hover { background: var(--surface-2); }
.chev { flex: none; color: var(--muted); transition: transform 0.15s; }
.disclosure.open .chev { transform: rotate(90deg); }
.disc-title { font-weight: 600; }
.disc-action { margin-left: auto; color: var(--accent); font-weight: 600; font-size: 13px; }
.disclosure .pick { padding: 12px 14px 14px; border-top: 1px solid var(--border); }

/* Custom variants */
.vsection { margin-top: 20px; }
.vsection-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; margin-bottom: 10px; }
.vsection-head > div:first-child { display: flex; align-items: baseline; gap: 10px; }
.catalog { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.chip.prov { font-weight: 600; }
.cat-warn { color: var(--warn); }
.vgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 12px; margin: 0; padding: 0; border: 0; min-width: 0; }
.vcard {
  display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 12px 14px 14px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; transition: border-color 0.15s;
}
.vcard.base { border-color: var(--accent); }
.vcard.bad { border-color: color-mix(in srgb, var(--fail) 55%, var(--border)); }
.vcard-head { display: flex; align-items: center; gap: 8px; min-height: 28px; }
.vcard-head h4 { margin: 0; font-size: 14px; font-weight: 600; }
.icon-btn { margin-left: auto; display: grid; place-items: center; width: 28px; height: 28px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--muted); }
.icon-btn:hover:not(:disabled) { background: var(--fail-soft); color: var(--fail); }
.icon-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.field { display: grid; gap: 5px; min-width: 0; }
.flabel { font-size: 12px; font-weight: 600; color: var(--muted); }
.select {
  width: 100%; height: 36px; padding: 0 10px; color: var(--text); background: var(--surface); border: 1px solid var(--border);
  border-radius: 8px; font: inherit; font-size: 13px;
}
.select:disabled { opacity: 0.6; cursor: not-allowed; }
.hint { margin: 0; font-size: 12px; line-height: 1.4; color: var(--muted); }
.hint-err { color: var(--fail); }
.hint-warn { color: var(--warn); }
.seg { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 9px; }
.seg-opt { position: relative; }
.seg-opt input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.seg-opt input:disabled { cursor: not-allowed; }
.seg-opt span { display: block; padding: 5px 8px; border-radius: 7px; text-align: center; font-size: 13px; font-weight: 500; color: var(--muted); transition: background 0.15s, color 0.15s; }
.seg-opt input:checked + span { background: var(--surface); color: var(--text); box-shadow: 0 0 0 1px var(--border), 0 1px 2px rgba(20, 24, 36, 0.08); }
.seg-opt input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 1px; }
.switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: auto; padding-top: 10px; border-top: 1px solid var(--border); cursor: pointer; }
.switch-text { display: grid; gap: 2px; min-width: 0; }
.switch {
  appearance: none; flex: none; position: relative; width: 36px; height: 20px; margin: 0; border-radius: 999px;
  background: var(--border); cursor: pointer; transition: background 0.15s;
}
.switch::after {
  content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
  background: white; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25); transition: transform 0.15s;
}
.switch:checked { background: var(--accent); }
.switch:checked::after { transform: translateX(16px); }
.switch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.switch:disabled { opacity: 0.45; cursor: not-allowed; }
.vadd {
  display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 120px; padding: 14px;
  border: 1.5px dashed var(--border); border-radius: 12px; background: transparent; color: var(--muted); font-weight: 600;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}
.vadd:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.vadd:disabled { opacity: 0.55; cursor: not-allowed; }
.est-note { max-width: 360px; }

.pick { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 12px; }
.variant {
  position: relative; text-align: left; background: var(--surface); border: 1.5px solid var(--border); border-radius: 12px; padding: 14px;
  display: grid; gap: 8px; color: var(--text); transition: all 0.15s;
}
.variant:hover:not(:disabled) { border-color: var(--accent); }
.variant:disabled { opacity: 0.6; cursor: not-allowed; }
.variant.sel { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent); }
.variant-name { font-weight: 600; font-size: 15px; }
.variant-desc { font-size: 12.5px; min-height: 36px; }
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

.exp-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); }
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
@media (max-width: 520px) {
  .new { padding: 16px; }
  .lineup { padding: 12px; }
  .disc-action { margin-left: 22px; }
  .vadd { min-height: 56px; }
  .controls { gap: 16px; }
  .rate-row { grid-template-columns: minmax(0, 110px) minmax(0, 1fr) 40px 16px; }
}
</style>
