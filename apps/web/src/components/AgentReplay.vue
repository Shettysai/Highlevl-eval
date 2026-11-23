<template>
  <div class="replay">
    <div class="cases" role="tablist" aria-label="Replay case">
      <button v-for="(c, i) in CASES" :key="c.key" type="button" role="tab" :aria-selected="ci === i" :class="{ on: ci === i }" @click="pick(i)">
        <b>{{ c.title }}</b><span>{{ c.sub }}</span>
      </button>
    </div>

    <ol class="rail" aria-label="Replay steps">
      <li v-for="(s, i) in STEPS" :key="s" :class="{ done: i < step, on: i === step }">
        <button type="button" @click="go(i)"><i>{{ i + 1 }}</i>{{ s }}</button>
      </li>
    </ol>

    <p v-if="err" class="err">Could not load the stored runs: {{ err }}. Start the API with npm run dev.</p>
    <p v-else-if="!A || !B" class="muted">Loading the two stored runs…</p>

    <template v-else>
      <!-- 1. the lead -->
      <div class="email" :class="cls(0)">
        <div class="email-head"><span class="pill">lead.md</span><span class="muted">inbound website form · same for both setups</span></div>
        <pre>{{ A.lead?.lead }}</pre>
      </div>

      <div class="lanes">
        <div v-for="(r, li) in [A, B]" :key="r.id" class="lane" :class="li ? 'b' : 'a'">
          <div class="lane-head">
            <span class="sw" />
            <b>{{ r.config?.name }}</b>
            <RouterLink :to="`/runs/${r.id}`" class="open">open run →</RouterLink>
          </div>

          <!-- 2. what the agent was given -->
          <div class="block" :class="cls(1)">
            <div class="bl">Given to the agent</div>
            <div class="chips">
              <span class="chip on mono">{{ r.config?.model }}</span>
              <span class="chip">task prompt</span>
              <span v-if="r.config?.skills.length" class="chip" :class="r.config?.skillMode === 'discover' ? 'warn' : 'pass'">
                skill {{ r.config?.skillMode === 'discover' ? 'installed, not loaded' : 'loaded into prompt' }}
              </span>
              <span v-else class="chip ghost">no skill</span>
              <span v-if="r.config?.memory" class="chip pass">memory: Northwind is a customer</span>
              <span v-else class="chip ghost">no memory</span>
            </div>
          </div>

          <!-- 3. tool calls -->
          <div class="block" :class="cls(2)">
            <div class="bl">What it did · {{ r.apiCalls }} model calls · {{ r.durationS?.toFixed(1) }} s</div>
            <div class="tools">
              <span v-for="(t, ti) in toolCalls(r)" :key="ti" class="tool" :class="{ skill: t.name === 'skill_view' }">
                <b>{{ t.name }}</b> {{ t.arg }}
              </span>
              <span v-if="r.config?.skillMode === 'discover' && !toolCalls(r).some((t) => t.name === 'skill_view')" class="tool miss">skill_view never called</span>
            </div>
          </div>

          <!-- 4. result.json -->
          <div class="block" :class="cls(3)">
            <div class="bl">result.json</div>
            <div class="fields">
              <div v-for="f in FIELDS" :key="f.k" class="field" :class="fieldCls(r, f)">
                <span class="k">{{ f.k }}</span>
                <span class="v">{{ show(r.output?.[f.k]) }}</span>
              </div>
            </div>
          </div>

          <!-- 5. checks -->
          <div class="block" :class="cls(4)">
            <div class="bl">Code checks · {{ r.passed ? 'pass' : 'fail' }}</div>
            <div class="checks">
              <span v-for="c in r.checkResults" :key="c.id" class="ck" :class="c.pass ? 'ok' : 'no'" :title="c.reason">
                {{ c.pass ? '✓' : '✗' }} {{ CHECK_NAME[c.id] }}<small v-if="!c.pass">{{ c.reason }}</small>
              </span>
            </div>
          </div>

          <!-- 6. repeats -->
          <div class="block" :class="cls(5)">
            <div class="bl">All 3 repeats of this lead</div>
            <div class="reps">
              <span v-for="x in repeats(r.configId)" :key="x.id" class="rep" :class="x.passed ? 'ok' : 'no'">{{ x.passed ? '✓' : '✗' }}</span>
              <b>{{ repeats(r.configId).filter((x) => x.passed).length }} / {{ repeats(r.configId).length }} passed</b>
            </div>
          </div>
        </div>
      </div>

      <div class="takeaway" :class="cls(5)">
        <span class="chip" :class="CASES[ci].tone">{{ CASES[ci].verdict }}</span>
        <p>{{ CASES[ci].takeaway }}</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { api, CheckId, Results, RunDetail } from '../api';

const CASES = [
  { key: 'label', title: 'Skill fixes the label', sub: 'clear hot lead', exp: '4b1ffcf5', a: 'baseline', b: 'with-skill', lead: '01-clear-hot',
    verdict: 'better', tone: 'pass', takeaway: 'Without the rules the model calls a $500/month, 6-week lead "warm". The skill defines hot as budget ≥ $300 and start within 3 months, so the label flips to hot.' },
  { key: 'unsub', title: 'Skill respects an unsubscribe', sub: 'unsubscribe request', exp: '4b1ffcf5', a: 'baseline', b: 'with-skill', lead: '03-unsubscribe',
    verdict: 'better', tone: 'pass', takeaway: 'Both setups skip the reply, but the baseline still plans to email. The skill says the channel is none when someone opts out.' },
  { key: 'memory', title: 'Memory knows the customer', sub: 'existing customer', exp: '6c40fff9', a: 'baseline', b: 'skill-memory', lead: '07-existing-customer',
    verdict: 'better', tone: 'pass', takeaway: 'Nothing in the email says Northwind is already a customer. Only the memory line does, so only that setup names Sam, their account manager.' },
  { key: 'unused', title: 'Installed skill never opened', sub: 'same lead, skill not loaded', exp: '6c40fff9', a: 'baseline', b: 'skill-discover', lead: '01-clear-hot',
    verdict: "can't tell", tone: '', takeaway: 'The skill was on disk and listed, but the agent never called skill_view (0 of 24 runs). Same behaviour as baseline. Only the trace shows why.' },
];
const STEPS = ['Lead arrives', 'Setup loaded', 'Agent acts', 'Writes answer', 'Checks score it', 'Repeat × 3'];
const FIELDS: { k: string; check: CheckId }[] = [
  { k: 'name', check: 'extraction' }, { k: 'company', check: 'extraction' }, { k: 'score', check: 'label' },
  { k: 'channel', check: 'channel' }, { k: 'reply', check: 'reply' },
];
const CHECK_NAME: Record<CheckId, string> = { extraction: 'Extraction', label: 'Lead label', channel: 'Channel', reply: 'Reply rules' };

const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ci = ref(0);
const step = ref(STEPS.length - 1); // complete at rest
const A = ref<RunDetail | null>(null);
const B = ref<RunDetail | null>(null);
const results = ref<Results | null>(null);
const err = ref('');
const cache = new Map<string, Results>();
let timer: number | null = null;

async function load() {
  const c = CASES[ci.value];
  A.value = B.value = null; err.value = '';
  try {
    const res = cache.get(c.exp) ?? (await api.results(c.exp));
    cache.set(c.exp, res);
    results.value = res;
    const find = (cfg: string) => res.runs.find((r) => r.configId === cfg && r.leadId === c.lead && r.repeat === 1);
    const ra = find(c.a), rb = find(c.b);
    if (!ra || !rb) throw new Error('runs not found in experiment ' + c.exp);
    [A.value, B.value] = await Promise.all([api.run(ra.id), api.run(rb.id)]);
  } catch (e) { err.value = (e as Error).message; }
}

const repeats = (cfg: string) => (results.value?.runs ?? []).filter((r) => r.configId === cfg && r.leadId === CASES[ci.value].lead).sort((x, y) => x.repeat - y.repeat);

const toolCalls = (r: RunDetail) => r.trace.filter((t) => t.kind === 'tool_call').map((t) => {
  let arg = '';
  try { const j = JSON.parse(t.text); arg = j.path ?? j.name ?? ''; } catch { /* keep empty */ }
  return { name: t.tool ?? 'tool', arg: String(arg).split('/').pop() };
});

const show = (v: unknown) => (v === '' ? '(no reply)' : v == null ? '–' : String(v));
const fieldCls = (r: RunDetail, f: { k: string; check: CheckId }) => {
  const other = r === A.value ? B.value : A.value;
  const changed = show(r.output?.[f.k]) !== show(other?.output?.[f.k]) && f.k !== 'reply';
  const pass = r.checkResults.find((c) => c.id === f.check)?.pass;
  return { changed, bad: changed && pass === false, good: changed && pass === true };
};
const cls = (i: number) => ({ pending: i > step.value, active: i === step.value && timer != null });

function stop() { if (timer) clearInterval(timer); timer = null; }
function play() {
  stop(); step.value = 0;
  timer = window.setInterval(() => { if (step.value >= STEPS.length - 1) stop(); else step.value++; }, 1800);
}
function go(i: number) { stop(); step.value = i; }
function next(d: number) { stop(); step.value = Math.min(STEPS.length - 1, Math.max(0, step.value + d)); }
async function pick(i: number) { stop(); ci.value = i; await load(); if (!reduce) play(); else step.value = STEPS.length - 1; }

defineExpose({ play, stop, next, playing: () => timer != null });
onMounted(load);
onBeforeUnmount(stop);
</script>

<style scoped>
.replay { display: grid; gap: 14px; }
.cases { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.cases button { text-align: left; font: inherit; background: var(--surface-2); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; cursor: pointer; display: grid; gap: 2px; color: var(--text); }
.cases button span { font-size: 12px; color: var(--muted); }
.cases button.on { border-color: var(--accent); background: var(--accent-soft); }
.cases button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.rail { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
.rail button { width: 100%; font: inherit; font-size: 12.5px; font-weight: 500; color: var(--muted); background: none; border: 0; border-top: 3px solid var(--border); padding: 8px 2px 0; text-align: left; cursor: pointer; display: flex; gap: 6px; align-items: center; transition: color .3s, border-color .3s; }
.rail i { font: 600 11px var(--mono); font-style: normal; }
.rail li.done button { border-color: var(--accent); color: var(--text); }
.rail li.on button { border-color: var(--accent); color: var(--accent); }

.err { color: var(--fail); }
.email { background: var(--surface-2); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; display: grid; gap: 6px; }
.email-head { display: flex; gap: 10px; align-items: center; font-size: 12.5px; }
.email pre { margin: 0; white-space: pre-wrap; font-family: inherit; font-size: 13.5px; line-height: 1.55; }
.pill { font: 500 11.5px var(--mono); background: var(--surface); border: 1px solid var(--border); border-radius: 6px; padding: 1px 7px; }

.lanes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.lane { border: 1px solid var(--border); border-radius: 12px; padding: 14px; display: grid; gap: 12px; align-content: start; border-top: 4px solid var(--cfg-a); }
.lane.b { border-top-color: var(--cfg-b); }
.lane-head { display: flex; align-items: center; gap: 8px; }
.lane-head .sw { width: 10px; height: 10px; border-radius: 3px; background: var(--cfg-a); }
.lane.b .lane-head .sw { background: var(--cfg-b); }
.open { margin-left: auto; font-size: 12.5px; color: var(--accent); }
.block { display: grid; gap: 6px; transition: opacity .35s, transform .35s; border-radius: 8px; }
.bl { font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.pending { opacity: .12; transform: translateY(4px); }
.active { box-shadow: 0 0 0 2px var(--accent); padding: 6px; margin: -6px; }
.email.active, .takeaway.active { margin: 0; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip.ghost { opacity: .6; }
.tools { display: flex; flex-wrap: wrap; gap: 6px; }
.tool { font: 12px var(--mono); background: var(--surface-2); border: 1px solid var(--border); border-radius: 6px; padding: 3px 8px; }
.tool b { color: var(--accent); font-weight: 600; }
.tool.miss { border-style: dashed; color: var(--warn); }
.fields { display: grid; gap: 4px; }
.field { display: grid; grid-template-columns: 74px minmax(0, 1fr); gap: 8px; font-size: 13px; padding: 4px 8px; border-radius: 6px; background: var(--surface-2); }
.field .k { font: 500 12px var(--mono); color: var(--muted); }
.field .v { overflow-wrap: anywhere; }
.field.good { background: var(--pass-soft); box-shadow: inset 3px 0 0 var(--pass); }
.field.bad { background: var(--fail-soft); box-shadow: inset 3px 0 0 var(--fail); }
.checks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.ck { font-size: 12.5px; font-weight: 600; padding: 6px 8px; border-radius: 6px; display: grid; gap: 2px; }
.ck small { font-weight: 400; font-size: 11.5px; }
.ck.ok { background: var(--pass-soft); color: var(--pass); }
.ck.no { background: var(--fail-soft); color: var(--fail); }
.reps { display: flex; gap: 6px; align-items: center; }
.rep { width: 28px; height: 28px; border-radius: 6px; display: grid; place-items: center; font-weight: 700; }
.rep.ok { background: var(--pass-soft); color: var(--pass); }
.rep.no { background: var(--fail-soft); color: var(--fail); }
.reps b { margin-left: 6px; font-size: 13.5px; }
.takeaway { display: flex; gap: 12px; align-items: center; background: var(--surface-2); border-radius: 10px; padding: 12px 14px; transition: opacity .35s; }
.takeaway p { font-size: 14px; }

@media (max-width: 760px) {
  .cases { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rail { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .lanes { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) { .block, .takeaway, .rail button { transition: none; } }
</style>
