<!-- One run, told as a story: task -> what the agent did -> expected vs actual -> why it passed or failed. -->
<template>
  <main class="page run">
    <!-- Load states -->
    <template v-if="!r">
      <div v-if="loadError" class="card card-pad state" role="alert">
        <h1 class="state-title">Could not load this run</h1>
        <p class="muted">{{ loadError }}</p>
        <button class="btn btn-primary" type="button" @click="load()">Retry</button>
        <RouterLink to="/" class="linkbtn">Back to experiments</RouterLink>
      </div>
      <div v-else class="card card-pad state" role="status" aria-live="polite">
        <span class="dot pulse" aria-hidden="true" /> Loading run…
      </div>
    </template>

    <template v-else>
      <nav class="crumbs" aria-label="Breadcrumb">
        <RouterLink to="/">Experiments</RouterLink>
        <span class="sep" aria-hidden="true">/</span>
        <RouterLink :to="`/experiments/${r.experimentId}`">{{ r.experimentName }}</RouterLink>
      </nav>

      <!-- Headline -->
      <header class="hero card" :class="`tone-${state.tone}`">
        <div class="hero-top">
          <span class="badge" :class="`tone-${state.tone}`" role="status">
            <svg v-if="state.tone === 'pass'" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            <svg v-else-if="state.tone === 'fail'" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>
            <svg v-else-if="state.tone === 'error'" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v8M12 18h.01" /></svg>
            <span v-else class="dot" :class="{ pulse: state.tone === 'run' }" aria-hidden="true" />
            {{ state.label }}
          </span>
          <span v-if="r.testCase" class="chip">{{ r.testCase.difficulty }}</span>
          <span v-if="r.variant" class="chip">{{ r.variant.name }}</span>
        </div>
        <h1>{{ r.testCase?.title ?? 'Test case details unavailable' }}</h1>
        <p class="summary">{{ summary }}</p>

        <dl class="setup">
          <div><dt>Model</dt><dd class="mono">{{ r.variant?.model ?? NA }}</dd></div>
          <div><dt>Skill</dt><dd>{{ skillLabel }}</dd></div>
          <div><dt>Memory</dt><dd>{{ r.variant ? (r.variant.memory ? 'On' : 'Off') : NA }}</dd></div>
          <div><dt>Repeat</dt><dd class="num">{{ r.repeat }}</dd></div>
        </dl>

        <ul class="checkstrip" aria-label="Check results">
          <li v-for="c in checkRows" :key="c.id" :class="`cs-${c.state}`">
            <span class="cs-glyph" aria-hidden="true">{{ GLYPH[c.state] }}</span>
            {{ c.label }}<span class="sr">: {{ CHECK_STATE[c.state] }}</span>
          </li>
        </ul>
      </header>

      <div v-if="pollError" class="card card-pad notice" role="alert">
        <span>Live update stopped: {{ pollError }}</span>
        <button class="btn" type="button" @click="load()">Retry</button>
      </div>
      <div v-if="r.error" class="card card-pad errbox" role="alert">
        <b>Run error</b>
        <pre class="plain">{{ r.error }}</pre>
      </div>

      <!-- Metrics -->
      <section class="metrics card" aria-label="Run metrics">
        <div v-for="m in metrics" :key="m.label" class="metric">
          <span class="m-label">{{ m.label }}</span>
          <b class="num" :class="{ na: m.value === NA }">{{ m.value }}</b>
          <span v-if="m.hint" class="m-hint">{{ m.hint }}</span>
        </div>
      </section>

      <!-- 1. Test case -->
      <section class="step" aria-labelledby="s-task">
        <h2 id="s-task"><span class="n" aria-hidden="true">1</span>The test case and the reply</h2>
        <div class="io">
          <div class="card card-pad">
            <div class="eyebrow">Test case input</div>
            <pre v-if="r.testCase" class="prose testCase">{{ r.testCase.input }}</pre>
            <p v-else class="muted">Test case input unavailable.</p>
          </div>
          <div class="card card-pad">
            <div class="eyebrow">Agent reply<template v-if="replyText"> · {{ wordCount }} words</template></div>
            <pre v-if="replyText" class="prose">{{ replyText }}</pre>
            <p v-else class="muted">{{ done ? 'The agent drafted no reply.' : 'Not available yet.' }}</p>
          </div>
        </div>
      </section>

      <!-- 2. Actions -->
      <section class="step" aria-labelledby="s-actions">
        <div class="step-head">
          <h2 id="s-actions"><span class="n" aria-hidden="true">2</span>What the agent did</h2>
          <ul v-if="nodes.length" class="legend" aria-label="Step types in this trace">
            <li v-for="l in legend" :key="l.kind" :class="`k-${l.kind}`">
              <span class="ico xs" aria-hidden="true"><svg viewBox="0 0 24 24"><path :d="ICON[l.kind]" /></svg></span>
              {{ l.label }} <b class="num">{{ l.n }}</b>
            </li>
          </ul>
        </div>
        <div class="card card-pad flow-card">
          <div class="flow-col">
            <!-- Setup context: variant before the test case. Not a trace step, not selectable. -->
            <div class="setupnode">
              <div class="eyebrow">Setup context · not a trace step</div>
              <dl class="setup-mini">
                <div><dt>Model</dt><dd class="mono">{{ r.variant?.model ?? NA }}</dd></div>
                <div><dt>Skill</dt><dd>{{ skillLabel }}</dd></div>
                <div><dt>Memory</dt><dd>{{ r.variant ? (r.variant.memory ? 'On' : 'Off') : NA }}</dd></div>
              </dl>
              <p>{{ skillNote }}</p>
              <p class="muted">
                Model-issued <span class="mono">skill_view</span> calls in this run:
                <b class="num">{{ r.trace.length ? skillViews : NA }}</b>
              </p>
            </div>

            <p v-if="!nodes.length" class="muted empty-trace">
              {{ done ? 'No trace steps are stored for this run.' : 'No steps recorded yet.' }}
            </p>
            <template v-else>
              <p id="flow-hint" class="flow-hint">
                Stored trace order, top to bottom. The trace has no timing or parallelism data.
                Select a step to see its full text. Arrow keys, Home and End move between steps.
              </p>
              <div class="graph-scroll">
                <ol class="graph" aria-label="Agent steps in trace order" aria-describedby="flow-hint" @keydown="onGraphKey">
                  <li v-for="(n, i) in nodes" :key="n.key" class="gn" :class="[`k-${n.kind}`, { sel: n.key === selKey, final: n.final }]">
                    <div class="rail" aria-hidden="true">
                      <span class="ico"><svg viewBox="0 0 24 24"><path :d="ICON[n.kind]" /></svg></span>
                      <span v-if="i < nodes.length - 1" class="wire" />
                    </div>
                    <button
                      :ref="(el) => setNodeEl(i, el)" type="button" class="node" :title="n.title"
                      :aria-pressed="n.key === selKey" aria-controls="trace-inspector" :tabindex="n.key === selKey ? 0 : -1"
                      @click="inspect(i)" @focus="select(i)"
                    >
                      <span class="node-top">
                        <span class="kind">{{ kindLabel(n) }}</span>
                        <span v-if="n.tool" class="mono tool">{{ n.tool }}</span>
                        <span class="steps num">{{ stepLabel(n) }}</span>
                      </span>
                      <span class="node-sum">{{ n.summary || 'Empty text' }}</span>
                      <span v-if="n.kind === 'tool'" class="node-res" :class="{ none: n.result == null }">
                        <span class="res-k">{{ n.result == null ? 'No stored result' : 'Result' }}</span>
                        <template v-if="n.result != null"> {{ n.result }}</template>
                      </span>
                    </button>
                  </li>
                </ol>
              </div>
            </template>
          </div>

          <aside v-if="nodes.length" id="trace-inspector" class="inspector" aria-labelledby="insp-title">
            <span class="sr" aria-live="polite">{{ selNode ? `Showing ${stepLabel(selNode)}: ${kindLabel(selNode)}${selNode.tool ? ` ${selNode.tool}` : ''}` : '' }}</span>
            <template v-if="selNode">
              <div class="insp-head" :class="`k-${selNode.kind}`">
                <span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path :d="ICON[selNode.kind]" /></svg></span>
                <div class="insp-title">
                  <div class="eyebrow">Step details · {{ stepLabel(selNode) }} of {{ r.trace.length }}</div>
                  <h3 id="insp-title">{{ kindLabel(selNode) }} <span v-if="selNode.tool" class="mono tool">{{ selNode.tool }}</span></h3>
                </div>
              </div>
              <p v-if="selNode.kind === 'tool'" class="insp-note">
                {{ selNode.result == null ? 'The trace has no result for this call.' : 'Result matched to this call by tool name, in trace order.' }}
              </p>
              <p v-else-if="selNode.kind === 'result'" class="insp-note">No earlier open call to this tool was found, so this result stands alone.</p>
              <div v-for="p in selNode.parts" :key="p.label" class="insp-part">
                <div class="eyebrow">{{ p.label }}</div>
                <pre class="plain code">{{ p.text || '(empty)' }}</pre>
              </div>
              <div class="insp-nav">
                <button class="btn sm" type="button" :disabled="selIndex <= 0" @click="move(selIndex - 1)">Previous step</button>
                <span class="num muted">{{ selIndex + 1 }} / {{ nodes.length }}</span>
                <button class="btn sm" type="button" :disabled="selIndex >= nodes.length - 1" @click="move(selIndex + 1)">Next step</button>
              </div>
            </template>
            <p v-else id="insp-title" class="muted">Select a step to see its full stored text.</p>
          </aside>
        </div>
      </section>

      <!-- 3. Expected vs actual -->
      <section class="step" aria-labelledby="s-fields">
        <h2 id="s-fields"><span class="n" aria-hidden="true">3</span>Expected vs actual</h2>
        <div class="card card-pad">
          <p v-if="!r.testCase" class="muted">Expected values unavailable.</p>
          <template v-else>
            <table class="fields">
              <thead><tr><th scope="col">Field</th><th scope="col">Expected</th><th scope="col">Actual</th><th scope="col">Result</th></tr></thead>
              <tbody>
                <tr v-for="f in fields" :key="f.key" :class="`f-${f.state}`">
                  <th scope="row" class="mono">{{ f.key }}</th>
                  <td data-label="Expected">{{ f.expected }}</td>
                  <td data-label="Actual" :class="{ wrong: f.state === 'mismatch' }">{{ f.actual }}</td>
                  <td data-label="Result">
                    <div>
                      <span class="chip" :class="FIELD_META[f.state].cls">{{ FIELD_META[f.state].label }}</span>
                      <div v-if="f.note" class="f-note">{{ f.note }}</div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
            <p class="foot muted">This view ignores case and punctuation. The checks below decide pass or fail.</p>
          </template>
        </div>
      </section>

      <!-- 4. Checks -->
      <section class="step" aria-labelledby="s-checks">
        <h2 id="s-checks"><span class="n" aria-hidden="true">4</span>{{ checksTitle }}</h2>
        <div class="checks">
          <article v-for="c in checkRows" :key="c.id" class="check card" :class="`cs-${c.state}`">
            <div class="check-head">
              <span class="cs-glyph" aria-hidden="true">{{ GLYPH[c.state] }}</span>
              <h3>{{ c.label }}</h3>
              <span class="chip" :class="CHECK_CLS[c.state]">{{ CHECK_STATE[c.state] }}</span>
            </div>
            <p class="creason">{{ c.reason }}</p>
          </article>
        </div>
      </section>

      <!-- Secondary -->
      <section v-if="r.judge" class="card card-pad judge" aria-labelledby="s-judge">
        <div class="step-head">
          <h2 id="s-judge">Reply quality rating</h2>
          <span class="chip">Optional · not part of pass/fail</span>
        </div>
        <template v-if="r.judge.score != null">
          <div class="stars" :aria-label="`Rated ${r.judge.score} of 5`">
            <span v-for="i in 5" :key="i" class="star" :class="{ on: i <= r.judge.score! }" aria-hidden="true" />
            <b class="num">{{ r.judge.score }}/5</b>
            <span class="muted mono">{{ r.judge.model }}</span>
          </div>
          <p class="muted">{{ r.judge.reasoning }}</p>
        </template>
        <p v-else class="muted">Skipped: {{ r.judge.skipped ?? 'no reason stored' }}</p>
      </section>

      <details class="card tech">
        <summary>Technical details: IDs, result.json, raw trace</summary>
        <div class="tech-body">
          <dl class="ids">
            <div v-for="row in ids" :key="row.k"><dt>{{ row.k }}</dt><dd class="mono">{{ row.v }}</dd></div>
          </dl>
          <div>
            <div class="eyebrow">result.json as written</div>
            <pre v-if="r.rawOutput != null" class="plain code">{{ r.rawOutput }}</pre>
            <p v-else class="muted">No result.json stored.</p>
          </div>
          <div>
            <div class="eyebrow">Raw trace · {{ r.trace.length }} steps</div>
            <pre class="plain code">{{ rawTrace }}</pre>
          </div>
        </div>
      </details>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { api, CHECKS, RunDetail, secs, TraceStep, usd } from '../api';

const props = defineProps<{ id: string }>();
const NA = 'Unavailable';
const POLL_MS = 3000;

const r = ref<RunDetail | null>(null);
const loadError = ref<string | null>(null);
const pollError = ref<string | null>(null);
const selKey = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;
let req = 0;

function stopPolling() {
  if (timer) clearTimeout(timer);
  timer = null;
}

// Fetch the run. Poll again only while it is queued or running. Responses for an old id are dropped.
async function load() {
  stopPolling();
  const mine = ++req;
  loadError.value = null;
  pollError.value = null;
  try {
    const data = await api.run(props.id);
    if (mine !== req) return;
    r.value = data;
    if (data.status === 'queued' || data.status === 'running') timer = setTimeout(load, POLL_MS);
  } catch (e) {
    if (mine !== req) return;
    const msg = (e as Error).message || 'Request failed';
    if (r.value) pollError.value = msg;
    else loadError.value = msg;
  }
}

watch(
  () => props.id,
  () => {
    stopPolling();
    r.value = null;
    selKey.value = null;
    load();
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  stopPolling();
  req++;
});

const done = computed(() => r.value?.status === 'done');

type Tone = 'pass' | 'fail' | 'run' | 'queue' | 'error' | 'neutral';
const state = computed<{ tone: Tone; label: string }>(() => {
  const x = r.value!;
  if (x.status === 'error') return { tone: 'error', label: 'Error' };
  if (x.status === 'queued') return { tone: 'queue', label: 'Queued' };
  if (x.status === 'running') return { tone: 'run', label: 'Running' };
  if (x.passed === true) return { tone: 'pass', label: 'Passed' };
  if (x.passed === false) return { tone: 'fail', label: 'Failed' };
  return { tone: 'neutral', label: 'Not graded' };
});

const checkLabel = (id: string) => CHECKS.find((c) => c.id === id)?.label ?? id;

const summary = computed(() => {
  const x = r.value!;
  if (x.status === 'queued') return 'Queued. The run has not started, so no checks have run.';
  if (x.status === 'running') return 'Running. Check results appear when the run finishes.';
  if (x.status === 'error') return 'The run stopped with an error before grading, so it has no pass or fail result.';
  const res = x.checkResults;
  if (!res.length) return 'The run finished, but no check results are stored.';
  const failed = res.filter((c) => !c.pass);
  if (!failed.length) return `All ${res.length} checks passed.`;
  return `${failed.length} of ${res.length} checks failed: ${failed.map((c) => checkLabel(c.id)).join(', ')}.`;
});

type CheckState = 'pass' | 'fail' | 'pending' | 'ungraded' | 'missing';
const GLYPH: Record<CheckState, string> = { pass: '✓', fail: '✗', pending: '…', ungraded: '–', missing: '?' };
const CHECK_STATE: Record<CheckState, string> = {
  pass: 'Passed', fail: 'Failed', pending: 'Pending', ungraded: 'Not graded', missing: 'No result',
};
const CHECK_CLS: Record<CheckState, string> = { pass: 'pass', fail: 'fail', pending: '', ungraded: 'warn', missing: '' };

const checkRows = computed(() => {
  const x = r.value!;
  const ids: string[] = [...CHECKS.map((c) => c.id as string), ...x.checkResults.map((c) => c.id as string).filter((id) => !CHECKS.some((c) => c.id === id))];
  return ids.map((id) => {
    const res = x.checkResults.find((c) => c.id === id);
    let s: CheckState;
    let reason: string;
    if (x.status === 'error') {
      s = 'ungraded';
      reason = 'Not graded because the run stopped with an error.';
    } else if (!done.value) {
      s = 'pending';
      reason = 'Waiting for the run to finish.';
    } else if (!res) {
      s = 'missing';
      reason = 'No result stored for this check.';
    } else {
      s = res.pass ? 'pass' : 'fail';
      reason = res.reason || 'No reason stored.';
    }
    return { id, label: checkLabel(id), state: s, reason };
  });
});

const checksTitle = computed(() => (state.value.tone === 'pass' ? 'Why it passed' : state.value.tone === 'fail' ? 'Why it failed' : 'Checks'));

// Trace-derived counts. An empty trace means the count is unknown, not zero.
const toolCalls = computed(() => r.value!.trace.filter((s) => s.kind === 'tool_call'));
const skillViews = computed(() => toolCalls.value.filter((s) => s.tool === 'skill_view').length);

const skillMode = computed<'none' | 'preload' | 'discover' | 'unknown'>(() => {
  const c = r.value!.variant;
  if (!c) return 'unknown';
  if (!c.skills.length) return 'none';
  return c.skillMode === 'discover' ? 'discover' : 'preload';
});
const skillLabel = computed(() => ({ none: 'No skill', preload: 'Preloaded', discover: 'Install only', unknown: NA })[skillMode.value]);
const skillNote = computed(() => {
  const names = r.value!.variant?.skills.join(', ') ?? '';
  switch (skillMode.value) {
    case 'none':
      return 'This setup has no skill.';
    case 'preload':
      return `Skill ${names} was preloaded into the agent context before the test case. The model does not need a skill_view call to use it.`;
    case 'discover':
      return `Skill ${names} was installed without preloading. The model can load it with skill_view when it chooses.${
        r.value!.trace.length && skillViews.value === 0 ? ' The stored trace has no skill_view call.' : ''
      }`;
    default:
      return 'Setup details are unavailable.';
  }
});

const metrics = computed(() => {
  const x = r.value!;
  const hasTrace = x.trace.length > 0;
  const live = !done.value && x.status !== 'error' ? 'so far' : '';
  return [
    { label: 'Duration', value: x.durationS == null ? NA : secs(x.durationS), hint: '' },
    { label: 'Cost', value: x.costUsd == null ? NA : usd(x.costUsd), hint: '' },
    { label: 'Tokens in', value: x.inputTokens == null ? NA : x.inputTokens.toLocaleString(), hint: '' },
    { label: 'Tokens out', value: x.outputTokens == null ? NA : x.outputTokens.toLocaleString(), hint: '' },
    { label: 'Model calls', value: x.apiCalls == null ? NA : String(x.apiCalls), hint: '' },
    { label: 'Tool calls', value: hasTrace ? String(toolCalls.value.length) : NA, hint: hasTrace ? live || 'from trace' : '' },
    { label: 'skill_view calls', value: hasTrace ? String(skillViews.value) : NA, hint: hasTrace ? live || 'model-issued' : '' },
  ];
});

// Output values as display text. Missing or blank values return null.
const text = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim() ? v : null;
  return JSON.stringify(v);
};
const replyText = computed(() => text(r.value?.output?.reply));
const wordCount = computed(() => (replyText.value ?? '').trim().split(/\s+/).filter(Boolean).length);

type FieldState = 'match' | 'mismatch' | 'ungraded' | 'pending';
const FIELD_META: Record<FieldState, { label: string; cls: string }> = {
  match: { label: 'Match', cls: 'pass' },
  mismatch: { label: 'Mismatch', cls: 'fail' },
  ungraded: { label: 'Not graded', cls: '' },
  pending: { label: 'Pending', cls: '' },
};
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

const fields = computed(() => {
  const x = r.value!;
  if (!x.testCase) return [];
  const e = x.testCase.expected;
  const o = x.output ?? {};
  const graded = done.value;
  const missing = graded ? 'Not written' : x.status === 'error' ? 'Unavailable' : 'Not available yet';
  const cmp = (ok: boolean): FieldState => (x.status === 'error' ? 'ungraded' : graded ? (ok ? 'match' : 'mismatch') : 'pending');
  const replyCheck = x.checkResults.find((c) => c.id === 'reply');
  const mention = e.reply.mustMention?.length ? `. Must mention: ${e.reply.mustMention.join(', ')}` : '';
  return [
    { key: 'name', expected: e.name.join(' or '), actual: text(o.name) ?? missing, state: cmp(e.name.some((n) => norm(n) === norm(o.name))), note: '' },
    { key: 'company', expected: e.company, actual: text(o.company) ?? missing, state: cmp(norm(e.company) === norm(o.company)), note: '' },
    { key: 'score', expected: e.score, actual: text(o.score) ?? missing, state: cmp(norm(e.score) === norm(o.score)), note: '' },
    { key: 'channel', expected: e.channel, actual: text(o.channel) ?? missing, state: cmp(norm(e.channel) === norm(o.channel)), note: '' },
    {
      key: 'reply',
      expected: e.reply.send ? `Send a reply${mention}` : 'Do not send a reply',
      actual: replyText.value ? `Drafted, ${wordCount.value} words (see step 1)` : graded ? 'No reply' : missing,
      state: (x.status === 'error' ? 'ungraded' : graded && replyCheck ? (replyCheck.pass ? 'match' : 'mismatch') : graded ? 'ungraded' : 'pending') as FieldState,
      note: graded ? (replyCheck ? 'From the Reply rules check' : 'No Reply rules result stored') : '',
    },
    { key: 'reason', expected: 'Free text', actual: text(o.reason) ?? missing, state: 'ungraded' as FieldState, note: 'Shown for context only' },
  ];
});

// Readable step text: unwrap a file payload that the tool call carries as an escaped JSON string,
// and shorten absolute run paths so the trace reads like the agent's own workspace.
const shortPaths = (t: string) => t.replace(/\/[^"\s]*\/data\/runs\/[^/"\s]+\/workspace\/?/g, './');
function show(s: TraceStep): string {
  let t = shortPaths(s.text);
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

const preview = (t: string, n = 160) => {
  const one = shortPaths(t).replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n)}…` : one;
};

// One-line description of tool arguments, taken only from the stored call.
function argSummary(s: TraceStep): string {
  let args: Record<string, unknown>;
  try {
    const v = JSON.parse(s.text);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return preview(s.text);
    args = v as Record<string, unknown>;
  } catch {
    return preview(s.text);
  }
  const parts: string[] = [];
  for (const k of ['path', 'file_path', 'filename', 'name', 'command', 'query', 'pattern', 'url']) {
    if (typeof args[k] === 'string') parts.push(`${k}: ${preview(args[k] as string, 100)}`);
  }
  if (typeof args.content === 'string') parts.push(`${(args.content as string).length.toLocaleString()} chars of content`);
  if (!parts.length) {
    const keys = Object.keys(args);
    return keys.length ? `Arguments: ${keys.join(', ')}` : 'No arguments';
  }
  return parts.join(' · ');
}

// Graph of stored trace steps. Order is trace order only: the trace has no timestamps or span tree.
type NodeKind = 'prompt' | 'tool' | 'result' | 'message';
const ICON: Record<NodeKind, string> = {
  prompt: 'M12 4v10M7.5 9.5 12 14l4.5-4.5M5 19h14',
  tool: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  result: 'M20 7v4a3 3 0 0 1-3 3H6M10 10l-4 4 4 4',
  message: 'M5 5h14v10H10l-5 4z',
};
interface GNode {
  key: string; kind: NodeKind; tool?: string; steps: number[]; final: boolean;
  summary: string; result?: string; title: string; parts: { label: string; text: string }[];
}

// Pair each tool result with the earliest open call of the same tool, so parallel calls stay matched.
const nodes = computed<GNode[]>(() => {
  if (!r.value) return [];
  const trace = r.value.trace;
  const out: GNode[] = [];
  const openCalls: GNode[] = [];
  const lastIsAssistant = done.value && trace.length > 0 && trace[trace.length - 1].kind === 'assistant';
  trace.forEach((s, i) => {
    const key = `step-${i}`;
    const n = i + 1;
    if (s.kind === 'user') {
      out.push({ key, kind: 'prompt', steps: [n], final: false, summary: preview(s.text, 140), title: '', parts: [{ label: `Step ${n} · prompt text`, text: show(s) }] });
    } else if (s.kind === 'assistant') {
      const final = lastIsAssistant && i === trace.length - 1;
      out.push({ key, kind: 'message', steps: [n], final, summary: preview(s.text, 140), title: '', parts: [{ label: `Step ${n} · message text`, text: show(s) }] });
    } else if (s.kind === 'tool_call') {
      const g: GNode = { key, kind: 'tool', tool: s.tool, steps: [n], final: false, summary: argSummary(s), title: '', parts: [{ label: `Step ${n} · arguments`, text: show(s) }] };
      out.push(g);
      openCalls.push(g);
    } else {
      let idx = openCalls.findIndex((g) => g.tool === s.tool);
      if (idx < 0 && !s.tool) idx = 0;
      const call = idx >= 0 ? openCalls[idx] : undefined;
      if (call) {
        openCalls.splice(idx, 1);
        call.steps.push(n);
        call.result = preview(s.text, 120) || 'Empty result';
        call.parts.push({ label: `Step ${n} · result`, text: show(s) });
      } else {
        out.push({ key, kind: 'result', tool: s.tool, steps: [n], final: false, summary: preview(s.text, 140), title: '', parts: [{ label: `Step ${n} · result`, text: show(s) }] });
      }
    }
  });
  for (const g of out) {
    const head = `${stepLabel(g)} · ${kindLabel(g)}${g.tool ? ` ${g.tool}` : ''}`;
    const res = g.kind === 'tool' ? `\nResult: ${preview(g.result ?? 'none stored', 100)}` : '';
    g.title = `${head}\n${preview(g.summary, 100) || 'Empty text'}${res}`;
  }
  return out;
});

function kindLabel(g: GNode): string {
  if (g.kind === 'prompt') return 'Prompt';
  if (g.kind === 'tool') return 'Tool call';
  if (g.kind === 'result') return 'Tool result';
  return g.final ? 'Final message' : 'Agent message';
}
const stepLabel = (g: GNode) => (g.steps.length > 1 ? `Steps ${g.steps.join(' + ')}` : `Step ${g.steps[0]}`);

const legend = computed(() => {
  const count = (k: NodeKind) => nodes.value.filter((g) => g.kind === k).length;
  const rows: { kind: NodeKind; label: string; n: number }[] = [
    { kind: 'prompt', label: 'Prompt', n: count('prompt') },
    { kind: 'tool', label: 'Tool call + result', n: count('tool') },
    { kind: 'result', label: 'Unpaired result', n: count('result') },
    { kind: 'message', label: 'Agent message', n: count('message') },
  ];
  return rows.filter((x) => x.n > 0);
});

// Selection. The key survives live polling because trace steps only append.
const selIndex = computed(() => nodes.value.findIndex((g) => g.key === selKey.value));
const selNode = computed(() => (selIndex.value >= 0 ? nodes.value[selIndex.value] : null));
watch(
  () => nodes.value.length,
  (len) => {
    if (len && selIndex.value < 0) selKey.value = nodes.value[0].key;
  },
  { immediate: true },
);
const nodeEls: (HTMLButtonElement | null)[] = [];
const setNodeEl = (i: number, el: unknown) => {
  nodeEls[i] = (el as HTMLButtonElement | null) ?? null;
};
const select = (i: number) => {
  const g = nodes.value[i];
  if (g) selKey.value = g.key;
};
async function inspect(i: number) {
  select(i);
  if (matchMedia('(max-width: 860px)').matches) {
    await nextTick();
    document.getElementById('trace-inspector')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
}
function move(i: number) {
  const j = Math.max(0, Math.min(nodes.value.length - 1, i));
  select(j);
  nodeEls[j]?.focus();
}
function onGraphKey(e: KeyboardEvent) {
  const cur = Math.max(0, selIndex.value);
  const last = nodes.value.length - 1;
  const map: Record<string, number> = { ArrowDown: cur + 1, ArrowRight: cur + 1, ArrowUp: cur - 1, ArrowLeft: cur - 1, Home: 0, End: last };
  if (!(e.key in map)) return;
  e.preventDefault();
  move(map[e.key]);
}

const ids = computed(() => {
  const x = r.value!;
  return [
    { k: 'Run ID', v: x.id },
    { k: 'Experiment ID', v: x.experimentId },
    { k: 'Variant ID', v: x.variantId },
    { k: 'Test case ID', v: x.testCaseId },
    { k: 'Status', v: x.status },
    { k: 'Started at', v: x.startedAt ?? NA },
    { k: 'Skills', v: x.variant?.skills.join(', ') || 'none' },
    { k: 'Toolsets', v: x.variant?.toolsets.join(', ') || NA },
  ];
});
const rawTrace = computed(() => JSON.stringify(r.value!.trace, null, 2));
</script>

<style scoped>
.run { display: grid; gap: 20px; min-width: 0; }
.run > * { min-width: 0; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.run :is(a, button, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }

.state { display: grid; gap: 10px; justify-items: start; }
.state-title { font-size: 18px; }
.state p { margin: 0; overflow-wrap: anywhere; }
.state .dot { background: var(--accent); margin-right: 6px; }

.crumbs { font-size: 13px; color: var(--muted); overflow-wrap: anywhere; }
.crumbs a:hover { color: var(--accent); }

/* Headline */
.hero { padding: 22px 24px; display: grid; gap: 12px; border-left: 4px solid var(--neutral); }
.hero.tone-pass { border-left-color: var(--pass); }
.hero.tone-fail { border-left-color: var(--fail); }
.hero.tone-error { border-left-color: var(--warn); }
.hero.tone-run { border-left-color: var(--accent); }
.hero h1 { overflow-wrap: anywhere; }
.hero-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.hero-top .chip { white-space: normal; overflow-wrap: anywhere; }
.badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px 4px 8px; border-radius: 999px; font-weight: 600; font-size: 13px; background: var(--surface-2); color: var(--muted); }
.badge svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.badge .dot { background: currentColor; margin: 0 4px; }
.badge.tone-pass { background: var(--pass-soft); color: var(--pass); }
.badge.tone-fail { background: var(--fail-soft); color: var(--fail); }
.badge.tone-error { background: var(--warn-soft); color: var(--warn); }
.badge.tone-run { background: var(--accent-soft); color: var(--accent); }
.summary { margin: 0; font-size: 16px; font-weight: 500; }

.setup { display: flex; flex-wrap: wrap; gap: 8px 28px; margin: 4px 0 0; }
.setup div { min-width: 0; }
.setup dt { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
.setup dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }

.checkstrip { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.checkstrip li { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 4px; border-radius: 999px; font-size: 12.5px; font-weight: 500; background: var(--surface-2); color: var(--muted); }
.cs-glyph { width: 18px; height: 18px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: var(--border); color: var(--muted); }
.cs-pass .cs-glyph { background: var(--pass); color: white; }
.cs-fail .cs-glyph { background: var(--fail); color: white; }
.cs-ungraded .cs-glyph { background: var(--warn); color: white; }
.checkstrip .cs-pass { background: var(--pass-soft); color: var(--pass); }
.checkstrip .cs-fail { background: var(--fail-soft); color: var(--fail); }

.notice { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; background: var(--warn-soft); color: var(--warn); }
.notice span { overflow-wrap: anywhere; }
.errbox { color: var(--warn); background: var(--warn-soft); display: grid; gap: 6px; }

/* Metrics */
.metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); overflow: hidden; }
.metric { padding: 12px 16px; display: grid; gap: 1px; align-content: start; border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); margin: 0 -1px -1px 0; }
.m-label { font-size: 11.5px; color: var(--muted); }
.metric b { font-size: 17px; font-weight: 600; }
.metric b.na { font-size: 13px; font-weight: 500; color: var(--faint); }
.m-hint { font-size: 11px; color: var(--faint); }

/* Story steps */
.step { display: grid; gap: 10px; min-width: 0; }
.step-head { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.step h2 { display: flex; align-items: center; gap: 10px; }
.n { width: 24px; height: 24px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700; background: var(--accent-soft); color: var(--accent); }
.tight { gap: 6px; }
.btn.sm { padding: 5px 10px; font-size: 12.5px; }

.io { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; }
.io > .card { display: grid; gap: 8px; align-content: start; min-width: 0; }
.prose { margin: 0; font-family: inherit; font-size: 14px; white-space: pre-wrap; overflow-wrap: anywhere; }
.testCase { padding-left: 12px; border-left: 3px solid var(--accent); }
.plain { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: inherit; }
.code { font-family: var(--mono); font-size: 12px; padding: 10px 12px; background: var(--surface-2); border-radius: 8px; max-height: 420px; overflow: auto; }

.linkbtn { background: none; border: 0; padding: 2px 0; color: var(--accent); font-size: 12.5px; font-weight: 500; }
.linkbtn:hover { text-decoration: underline; }
.crumbs { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; }
.sep { color: var(--faint); }

/* Trace graph. Each kind sets --k; shape comes from the icon tile. */
.k-prompt { --k: var(--variant-c); }
.k-tool { --k: var(--accent); }
.k-result { --k: var(--warn); }
.k-message { --k: var(--variant-d); }
.final { --k: var(--pass); }
.tool { color: var(--accent); overflow-wrap: anywhere; }

.legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; color: var(--muted); }
.legend li { display: inline-flex; align-items: center; gap: 6px; }
.legend b { color: var(--text); font-weight: 600; }

.ico {
  width: 28px; height: 28px; flex: none; display: grid; place-items: center; border: 1.5px solid var(--k); color: var(--k);
  background: color-mix(in srgb, var(--k) 12%, var(--surface));
}
.ico svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ico.xs { width: 18px; height: 18px; border-width: 1.2px; }
.ico.xs svg { width: 11px; height: 11px; }
.k-prompt .ico { border-radius: 50%; }
.k-tool .ico { border-radius: 6px; }
.k-result .ico { border-radius: 6px; border-style: dashed; }
.k-message .ico { border-radius: 12px 12px 12px 3px; }
.final .ico { background: var(--k); color: white; }

.flow-card { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 20px; align-items: start; }
.flow-col { display: grid; gap: 12px; min-width: 0; }
.setupnode { padding: 12px 14px; border: 1.5px dashed var(--border); border-radius: 10px; background: var(--surface-2); display: grid; gap: 6px; }
.setupnode p { margin: 0; overflow-wrap: anywhere; font-size: 13px; }
.setup-mini { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 0; }
.setup-mini dt { font-size: 11px; color: var(--muted); }
.setup-mini dd { margin: 0; font-weight: 600; font-size: 13px; overflow-wrap: anywhere; }
.empty-trace { margin: 0; }
.flow-hint { margin: 0; font-size: 12.5px; color: var(--muted); }

.graph-scroll { min-width: 0; }
.graph { list-style: none; margin: 0; padding: 0; display: grid; }
.gn { display: grid; grid-template-columns: 32px minmax(0, 1fr); column-gap: 10px; min-width: 0; }
.rail { display: flex; flex-direction: column; align-items: center; padding-top: 8px; }
.wire { position: relative; flex: 1; width: 2px; min-height: 14px; margin-top: 3px; margin-bottom: 4px; background: var(--border); }
.wire::after {
  content: ''; position: absolute; left: 50%; bottom: -4px; transform: translateX(-50%);
  border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid var(--faint);
}
.node {
  width: 100%; min-width: 0; margin-bottom: 12px; display: grid; gap: 4px; text-align: left; padding: 9px 12px;
  color: var(--text); background: var(--surface); border: 1px solid var(--border); border-left: 3px solid var(--k); border-radius: 10px;
  transition: border-color 0.15s, box-shadow 0.15s, background 0.15s;
}
.gn:last-child .node { margin-bottom: 0; }
.node:hover { border-color: var(--k); }
.sel .node { border-color: var(--k); background: color-mix(in srgb, var(--k) 7%, var(--surface)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--k) 18%, transparent); }
.run .node:focus-visible { outline: 2px solid var(--k); outline-offset: 2px; border-radius: 10px; }
.node-top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; min-width: 0; }
.kind { font-weight: 600; font-size: 13px; color: var(--k); }
.final .kind { color: var(--pass); }
.steps { margin-left: auto; font-size: 11.5px; color: var(--faint); }
.node-sum, .node-res {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden;
  font-size: 12.5px; overflow-wrap: anywhere;
}
.node-sum { color: var(--muted); }
.node-res { padding: 5px 8px; border-radius: 6px; background: var(--surface-2); color: var(--text); }
.node-res.none { color: var(--warn); background: var(--warn-soft); }
.res-k { font-weight: 600; font-size: 11.5px; color: var(--muted); }
.res-k::before { content: '↳ '; }
.node-res.none .res-k { color: var(--warn); }

.inspector {
  scroll-margin-top: 120px;
  position: sticky; top: 72px; max-height: calc(100vh - 92px); overflow: auto; min-width: 0;
  display: grid; gap: 12px; align-content: start; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2);
}
.insp-head { display: flex; gap: 10px; align-items: center; min-width: 0; }
.insp-title { min-width: 0; }
.insp-title h3 { font-size: 15px; color: var(--k); overflow-wrap: anywhere; }
.insp-note { margin: 0; font-size: 12.5px; color: var(--muted); }
.insp-part { display: grid; gap: 6px; min-width: 0; }
.inspector .code { background: var(--surface); border: 1px solid var(--border); }
.insp-nav { display: flex; gap: 8px; align-items: center; justify-content: space-between; flex-wrap: wrap; }

/* Fields */
.fields th[scope='row'] { text-transform: none; letter-spacing: 0; font-size: 12.5px; color: var(--text); font-weight: 500; padding: 9px 10px; border-bottom: 1px solid var(--border); }
.fields tr:last-child th { border-bottom: 0; }
.fields td { overflow-wrap: anywhere; }
.f-mismatch th[scope='row'] { box-shadow: inset 3px 0 0 var(--fail); }
.wrong { color: var(--fail); font-weight: 600; }
.f-note { font-size: 11.5px; color: var(--muted); margin-top: 3px; }
.foot { margin: 10px 0 0; font-size: 12.5px; }

/* Checks */
.checks { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
.check { padding: 14px 16px; display: grid; gap: 6px; align-content: start; border-top: 3px solid var(--border); min-width: 0; }
.check.cs-pass { border-top-color: var(--pass); }
.check.cs-fail { border-top-color: var(--fail); }
.check.cs-ungraded { border-top-color: var(--warn); }
.check-head { display: flex; align-items: center; gap: 8px; }
.check-head h3 { flex: 1; }
.creason { margin: 0; font-size: 13px; color: var(--muted); overflow-wrap: anywhere; }
.cs-fail .creason { color: var(--text); }

/* Secondary */
.judge { display: grid; gap: 8px; }
.judge p { margin: 0; overflow-wrap: anywhere; }
.stars { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.star { width: 22px; height: 8px; border-radius: 4px; background: var(--surface-2); }
.star.on { background: var(--accent); }
.stars b { margin: 0 8px; }

.tech summary { padding: 14px 20px; cursor: pointer; font-weight: 500; color: var(--muted); }
.tech[open] summary { border-bottom: 1px solid var(--border); }
.tech-body { padding: 16px 20px 20px; display: grid; gap: 16px; min-width: 0; }
.tech-body > div { display: grid; gap: 6px; min-width: 0; }
.ids { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px 20px; margin: 0; }
.ids dt { font-size: 11px; color: var(--muted); }
.ids dd { margin: 0; overflow-wrap: anywhere; }

@media (max-width: 860px) {
  .io { grid-template-columns: 1fr; }
  .flow-card { grid-template-columns: 1fr; }
  .graph-scroll { max-height: 60vh; overflow-y: auto; padding: 2px 4px 2px 0; }
  .inspector { position: static; max-height: none; }
}
@media (prefers-reduced-motion: reduce) {
  .node { transition: none; }
}
@media (max-width: 640px) {
  .hero { padding: 18px 16px; }
  .fields thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .fields, .fields tbody, .fields tr, .fields th[scope='row'], .fields td { display: block; width: 100%; }
  .fields tr { padding: 10px 0; border-bottom: 1px solid var(--border); }
  .fields tr:last-child { border-bottom: 0; }
  .fields th[scope='row'] { padding: 0 0 4px; border: 0; font-weight: 600; }
  .fields td { padding: 2px 0; border: 0; display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 8px; }
  .fields td::before { content: attr(data-label); font-size: 11px; color: var(--muted); padding-top: 2px; }
  .f-mismatch th[scope='row'] { box-shadow: none; color: var(--fail); }
}
</style>
