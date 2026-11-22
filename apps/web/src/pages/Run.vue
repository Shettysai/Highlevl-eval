<template>
  <main class="page" v-if="r">
    <div class="crumbs muted">
      <RouterLink :to="`/experiments/${r.experimentId}`">← {{ r.experimentName }}</RouterLink>
    </div>

    <div class="head">
      <div class="status" :class="r.status === 'done' ? (r.passed ? 'pass' : 'fail') : 'other'">
        <svg v-if="r.passed" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        <svg v-else-if="r.status === 'done'" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" /></svg>
        <span v-else>{{ r.status }}</span>
      </div>
      <div class="head-text">
        <div class="eyebrow">{{ r.config?.name }} · repeat {{ r.repeat }} · run {{ r.id }}</div>
        <h1>{{ r.lead?.title }}</h1>
        <ConfigChips v-if="r.config" :config="r.config" />
      </div>
      <div class="checkring" v-if="r.status === 'done'">
        <svg viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="26" fill="none" stroke="var(--surface-2)" stroke-width="8" />
          <circle
            v-for="(c, i) in r.checkResults" :key="c.id" cx="32" cy="32" r="26" fill="none" :stroke="c.pass ? 'var(--pass)' : 'var(--fail)'"
            stroke-width="8" :stroke-dasharray="`${arc - 4} ${circ - arc + 4}`" :stroke-dashoffset="-i * arc + circ / 4" />
        </svg>
        <div class="ringtext"><b class="num">{{ passedCount }}/{{ r.checkResults.length }}</b><span>checks</span></div>
      </div>
    </div>

    <div class="metrics card">
      <div v-for="m in metrics" :key="m.label"><span>{{ m.label }}</span><b class="num">{{ m.value }}</b></div>
    </div>

    <div v-if="r.error" class="card card-pad errbox"><b>Run error:</b> {{ r.error }}</div>

    <div class="cols">
      <div class="grid">
        <!-- Checks -->
        <section class="card card-pad">
          <h2>Why it {{ r.passed ? 'passed' : 'failed' }}</h2>
          <div class="checks">
            <div v-for="c in r.checkResults" :key="c.id" class="check" :class="c.pass ? 'ok' : 'no'">
              <span class="ci">{{ c.pass ? '✓' : '✗' }}</span>
              <div>
                <div class="cname">{{ CHECKS.find((x) => x.id === c.id)?.label }}</div>
                <div class="creason">{{ c.reason }}</div>
              </div>
            </div>
          </div>
        </section>

        <!-- Expected vs got -->
        <section class="card card-pad" v-if="r.lead">
          <h2>Expected vs got</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Field</th><th>Expected</th><th>Agent wrote</th></tr></thead>
              <tbody>
                <tr v-for="f in fields" :key="f.key" :class="f.ok ? '' : 'bad'">
                  <td class="mono">{{ f.key }}</td>
                  <td>{{ f.expected }}</td>
                  <td :class="{ wrong: !f.ok }">{{ f.got }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="reply" v-if="r.output?.reply">
            <div class="eyebrow">Reply draft · {{ wordCount }} words</div>
            <p>{{ r.output.reply }}</p>
          </div>
        </section>

        <!-- Judge -->
        <section class="card card-pad judge" v-if="r.judge">
          <div class="row" style="justify-content: space-between">
            <h2>Reply quality judge</h2>
            <span class="chip">{{ r.judge.model }} · not part of pass/fail</span>
          </div>
          <template v-if="r.judge.score != null">
            <div class="stars">
              <span v-for="i in 5" :key="i" class="star" :class="{ on: i <= r.judge.score! }" />
              <b class="num">{{ r.judge.score }}/5</b>
            </div>
            <p class="muted">{{ r.judge.reasoning }}</p>
          </template>
          <p v-else class="muted">Skipped: {{ r.judge.skipped }}</p>
        </section>
      </div>

      <div class="grid">
        <!-- Lead -->
        <section class="card card-pad" v-if="r.lead">
          <div class="row" style="justify-content: space-between">
            <h2>The task</h2>
            <span class="chip">{{ r.lead.difficulty }}</span>
          </div>
          <pre class="lead">{{ r.lead.lead }}</pre>
        </section>

        <!-- Timeline -->
        <section class="card card-pad">
          <h2>What the agent did <span class="muted">· {{ r.trace.length }} steps</span></h2>
          <ol class="timeline">
            <li v-for="(s, i) in r.trace" :key="i" :class="s.kind">
              <span class="tdot">{{ icon(s.kind) }}</span>
              <div class="tbody">
                <div class="tlabel">{{ label(s) }}</div>
                <pre v-if="s.text" class="ttext" :class="{ clipped: !open.has(i) && show(s).length > 280 }" @click="toggle(i)">{{ show(s) }}</pre>
              </div>
            </li>
          </ol>
        </section>

        <section class="card card-pad" v-if="r.rawOutput != null">
          <h2>result.json <span class="muted">as written</span></h2>
          <pre class="raw">{{ r.rawOutput }}</pre>
        </section>
      </div>
    </div>
  </main>
  <main v-else class="page muted">{{ error ?? 'Loading…' }}</main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { api, CHECKS, RunDetail, secs, TraceStep, usd } from '../api';
import ConfigChips from '../components/ConfigChips.vue';

const props = defineProps<{ id: string }>();
const r = ref<RunDetail | null>(null);
const error = ref<string | null>(null);
const open = reactive(new Set<number>());

async function load() {
  try {
    r.value = await api.run(props.id);
  } catch (e) {
    error.value = (e as Error).message;
  }
}
onMounted(load);
watch(() => props.id, load);

const circ = 2 * Math.PI * 26;
const arc = computed(() => circ / Math.max(1, r.value?.checkResults.length ?? 1));
const passedCount = computed(() => r.value?.checkResults.filter((c) => c.pass).length ?? 0);
const wordCount = computed(() => String(r.value?.output?.reply ?? '').trim().split(/\s+/).filter(Boolean).length);

const metrics = computed(() => {
  const x = r.value!;
  return [
    { label: 'Time', value: secs(x.durationS) },
    { label: 'Cost', value: usd(x.costUsd) },
    { label: 'Tokens in / out', value: x.inputTokens != null ? `${x.inputTokens.toLocaleString()} / ${x.outputTokens?.toLocaleString()}` : '–' },
    { label: 'Model calls', value: x.apiCalls ?? '–' },
    { label: 'Tool calls', value: x.trace.filter((s) => s.kind === 'tool_call').length },
    { label: 'Judge', value: x.judge?.score != null ? `${x.judge.score}/5` : '–' },
  ];
});

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const fields = computed(() => {
  const x = r.value!;
  const e = x.lead!.expected;
  const o = x.output ?? {};
  return [
    { key: 'name', expected: e.name.join(' or '), got: o.name ?? '—', ok: e.name.some((n) => norm(n) === norm(o.name)) },
    { key: 'company', expected: e.company, got: o.company ?? '—', ok: norm(e.company) === norm(o.company) },
    { key: 'score', expected: e.score, got: o.score ?? '—', ok: norm(e.score) === norm(o.score) },
    { key: 'channel', expected: e.channel, got: o.channel ?? '—', ok: norm(e.channel) === norm(o.channel) },
    {
      key: 'reply',
      expected: e.reply.send ? `send${e.reply.mustMention ? `, must mention ${e.reply.mustMention.join(', ')}` : ''}` : 'no reply',
      got: o.reply ? 'drafted (below)' : 'empty',
      ok: x.checkResults.find((c) => c.id === 'reply')?.pass ?? false,
    },
    { key: 'reason', expected: '—', got: o.reason ?? '—', ok: true },
  ];
});

const icon = (k: TraceStep['kind']) => ({ user: '▸', assistant: '✦', tool_call: '⚙', tool_result: '↩' })[k];
const label = (s: TraceStep) =>
  ({ user: 'Task prompt', assistant: 'Agent', tool_call: `Calls ${s.tool}`, tool_result: `${s.tool ?? 'Tool'} returned` })[s.kind];
// Readable step text: unwrap a file payload that the tool call carries as an escaped JSON string,
// and shorten absolute run paths so the trace reads like the agent's own workspace.
function show(s: TraceStep): string {
  let t = s.text.replace(/\/[^"\s]*\/data\/runs\/[^/"\s]+\/workspace\/?/g, './');
  if (s.kind === 'tool_call') {
    try {
      const args = JSON.parse(t) as Record<string, unknown>;
      if (typeof args.content === 'string') {
        let body = args.content;
        try { body = JSON.stringify(JSON.parse(body), null, 2); } catch { /* not JSON: keep as written */ }
        const rest = Object.entries(args).filter(([k]) => k !== 'content').map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
        t = `${rest.join('\n')}\n───\n${body}`;
      }
    } catch { /* keep raw */ }
  }
  return t;
}
const toggle = (i: number) => (open.has(i) ? open.delete(i) : open.add(i));
</script>

<style scoped>
.crumbs { margin-bottom: 14px; font-size: 13px; }
.crumbs a:hover { color: var(--accent); }
.head { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
.head-text { flex: 1; min-width: 240px; display: grid; gap: 6px; }
.status { width: 64px; height: 64px; border-radius: 18px; display: grid; place-items: center; color: white; font-weight: 700; font-size: 12px; }
.status svg { width: 34px; height: 34px; stroke: white; stroke-width: 3; fill: none; stroke-linecap: round; stroke-linejoin: round; }
.status.pass { background: var(--pass); }
.status.fail { background: var(--fail); }
.status.other { background: var(--neutral); }
.checkring { position: relative; width: 76px; height: 76px; }
.checkring svg { width: 100%; height: 100%; transform: rotate(0deg); }
.ringtext { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; line-height: 1.1; }
.ringtext b { font-size: 17px; }
.ringtext span { font-size: 10px; color: var(--muted); }

.metrics { display: grid; grid-template-columns: repeat(6, 1fr); margin: 20px 0; }
.metrics div { padding: 14px 18px; display: grid; gap: 2px; border-right: 1px solid var(--border); }
.metrics div:last-child { border-right: 0; }
.metrics span { font-size: 11.5px; color: var(--muted); }
.metrics b { font-size: 18px; font-weight: 600; }
.errbox { color: var(--warn); background: var(--warn-soft); margin-bottom: 16px; }

.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
h2 { margin-bottom: 12px; }
.checks { display: grid; gap: 8px; }
.check { display: flex; gap: 12px; padding: 10px 12px; border-radius: 10px; }
.check.ok { background: var(--pass-soft); }
.check.no { background: var(--fail-soft); }
.ci { width: 22px; height: 22px; flex: none; border-radius: 50%; display: grid; place-items: center; color: white; font-size: 12px; font-weight: 700; }
.ok .ci { background: var(--pass); }
.no .ci { background: var(--fail); }
.cname { font-weight: 600; }
.creason { font-size: 13px; color: var(--muted); }
.no .creason { color: var(--fail); }
.wrong { color: var(--fail); font-weight: 600; }
tr.bad td:first-child { box-shadow: inset 3px 0 0 var(--fail); }
.reply { margin-top: 14px; padding: 14px; border-radius: 10px; background: var(--surface-2); }
.reply p { margin: 6px 0 0; white-space: pre-wrap; }
.stars { display: flex; align-items: center; gap: 4px; margin-bottom: 6px; }
.star { width: 22px; height: 8px; border-radius: 4px; background: var(--surface-2); }
.star.on { background: var(--accent); }
.stars b { margin-left: 8px; }
.judge p { margin: 0; }

.lead { white-space: pre-wrap; font-family: inherit; font-size: 14px; background: var(--surface-2); padding: 14px; border-radius: 10px; margin: 0; border-left: 3px solid var(--accent); }
.timeline { list-style: none; margin: 0; padding: 0; position: relative; }
.timeline::before { content: ''; position: absolute; left: 13px; top: 8px; bottom: 8px; width: 2px; background: var(--border); }
.timeline li { display: flex; gap: 12px; padding: 6px 0; position: relative; }
.tdot { width: 28px; height: 28px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 13px; background: var(--surface); border: 2px solid var(--border); z-index: 1; }
.tool_call .tdot { border-color: var(--accent); color: var(--accent); }
.tool_result .tdot { border-color: var(--faint); color: var(--muted); }
.assistant .tdot { background: var(--accent); border-color: var(--accent); color: white; }
.tbody { min-width: 0; flex: 1; }
.tlabel { font-weight: 600; font-size: 13px; padding-top: 4px; }
.ttext { margin: 4px 0 0; padding: 8px 10px; background: var(--surface-2); border-radius: 8px; white-space: pre-wrap; word-break: break-word; cursor: pointer; }
.ttext.clipped { max-height: 96px; overflow: hidden; mask-image: linear-gradient(to bottom, black 60%, transparent); }
.raw { margin: 0; padding: 12px; background: var(--surface-2); border-radius: 10px; white-space: pre-wrap; word-break: break-word; }

@media (max-width: 960px) {
  .cols { grid-template-columns: 1fr; }
  .metrics { grid-template-columns: repeat(3, 1fr); }
  .metrics div:nth-child(3) { border-right: 0; }
  .metrics div:nth-child(-n + 3) { border-bottom: 1px solid var(--border); }
}
</style>
