<!-- How it works: a user-stepped explainer plus a walkthrough built only from the live API. -->
<template>
  <main class="page hw">
    <header class="hero">
      <div class="eyebrow">How it works</div>
      <h1>How Agent Evals works</h1>
      <p class="lede">
        Run the same test cases under two or more agent setups. Code checks score every run.
        A paired comparison with the first setup says better, worse or can't tell yet.
      </p>
      <nav class="toc" aria-label="On this page">
        <a v-for="s in SECTIONS" :key="s.id" :href="`#${s.id}`" @click.prevent="jump(s.id)">{{ s.label }}</a>
      </nav>
    </header>

    <!-- 1. Pipeline -->
    <section id="pipeline" class="board" aria-labelledby="h-pipeline">
      <div class="board-head">
        <div class="bh">
          <div class="eyebrow">1 · The pipeline</div>
          <h2 id="h-pipeline">From a dataset to a verdict</h2>
          <p class="sub">Select a stage to see what goes in and what comes out.</p>
        </div>
        <div class="stepper">
          <button class="btn sm" type="button" :disabled="stage === 0" @click="stage--">Previous</button>
          <span class="count num" aria-hidden="true">{{ stage + 1 }} / {{ STAGES.length }}</span>
          <button class="btn sm" type="button" :disabled="stage === STAGES.length - 1" @click="stage++">Next</button>
        </div>
      </div>

      <ol class="stages" aria-label="Pipeline stages">
        <li v-for="(s, i) in STAGES" :key="s.t" :class="{ on: stage === i, opt: s.optional, past: i < stage }">
          <button type="button" class="stage" :aria-pressed="stage === i" aria-controls="stage-detail" @click="stage = i">
            <span class="st-n num">{{ i + 1 }}</span>
            <span class="st-txt">
              <span class="st-t">{{ s.t }}</span>
              <span class="st-s">{{ s.s }}</span>
            </span>
          </button>
        </li>
      </ol>

      <div id="stage-detail" class="detail" role="region" :aria-label="`Stage ${stage + 1}: ${cur.t}`" aria-live="polite">
        <div class="d-main">
          <h3>
            <span class="d-n num">{{ String(stage + 1).padStart(2, '0') }}</span>{{ cur.t }}
            <span v-if="cur.optional" class="chip warn">Optional</span>
          </h3>
          <p>{{ cur.body }}</p>
          <RouterLink v-if="stageLink" :to="stageLink.to" class="see">{{ stageLink.label }} →</RouterLink>
        </div>
        <div class="d-io">
          <div class="io-box">
            <div class="eyebrow">In</div>
            <ul><li v-for="x in cur.inputs" :key="x">{{ x }}</li></ul>
          </div>
          <span class="io-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h13M13 7l5 5-5 5" /></svg></span>
          <div class="io-box">
            <div class="eyebrow">Out</div>
            <ul><li v-for="x in cur.outputs" :key="x">{{ x }}</li></ul>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. Architecture -->
    <section id="architecture" class="board" aria-labelledby="h-arch">
      <div class="board-head">
        <div class="bh">
          <div class="eyebrow">2 · Architecture</div>
          <h2 id="h-arch">What talks to what</h2>
          <p class="sub">Arrows show the agent path. The judge branch is optional and never decides pass or fail. Select a box for details.</p>
        </div>
      </div>

      <div class="arch">
        <div v-for="lane in LANES" :key="lane.id" class="lane" :class="`lane-${lane.id}`">
          <div class="lane-h">{{ lane.label }}</div>
          <button
            v-for="(k, j) in lane.nodes" :key="k" type="button" class="an"
            :class="[j === 0 ? 'main' : 'sub', ARCH[k].tone, { sel: archSel === k, detached: ARCH[k].detached }]"
            :aria-pressed="archSel === k" aria-controls="arch-detail" @click="archSel = k"
          >
            <span class="an-t">{{ ARCH[k].title }}</span>
            <span class="an-s">{{ ARCH[k].sub }}</span>
          </button>
        </div>
      </div>

      <ul class="legend" aria-label="Legend">
        <li><i class="sw core" />Agent path</li>
        <li><i class="sw file" />Files and storage</li>
        <li><i class="sw judge" />Optional judge, outside pass/fail</li>
        <li><i class="sw ext" />Outside service</li>
      </ul>

      <div id="arch-detail" class="detail arch-detail" role="region" :aria-label="`Details: ${archNode.title}`" aria-live="polite">
        <div class="d-main">
          <h3>{{ archNode.title }}</h3>
          <p>{{ archNode.does }}</p>
          <RouterLink v-if="archNode.see" :to="archNode.see.to" class="see">{{ archNode.see.label }} →</RouterLink>
        </div>
        <div class="d-io">
          <div class="io-box"><div class="eyebrow">Receives</div><p>{{ archNode.gets }}</p></div>
          <span class="io-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h13M13 7l5 5-5 5" /></svg></span>
          <div class="io-box"><div class="eyebrow">Sends</div><p>{{ archNode.gives }}</p></div>
        </div>
      </div>
    </section>

    <!-- 3. Skills and memory -->
    <section id="levers" class="board" aria-labelledby="h-levers">
      <div class="board-head">
        <div class="bh">
          <div class="eyebrow">3 · Skills and memory</div>
          <h2 id="h-levers">How the levers reach the agent</h2>
          <p class="sub">Each run starts from a fresh Hermes home. Only the files the setup asks for are copied in.</p>
        </div>
      </div>
      <div class="levers">
        <article v-for="m in LEVERS" :key="m.t" class="lever" :class="`lv-${m.id}`">
          <h3>{{ m.t }}</h3>
          <div class="mini" aria-hidden="true">
            <span class="mbox" :class="m.from.cls">{{ m.from.label }}</span>
            <span class="mlink" :class="m.link.cls"><span>{{ m.link.label }}</span></span>
            <span class="mbox agent">Agent</span>
          </div>
          <p>{{ m.body }}</p>
          <p class="lv-trace"><b>On the run page:</b> {{ m.trace }}</p>
        </article>
      </div>
    </section>

    <!-- 4. Live walkthrough -->
    <section id="walkthrough" class="board" aria-labelledby="h-walk">
      <div class="board-head">
        <div class="bh">
          <div class="eyebrow">4 · Live data</div>
          <h2 id="h-walk">Walk through a real experiment</h2>
          <p class="sub">Everything in this section comes from the selected experiment in the current database.</p>
        </div>
        <div v-if="list && list.length" class="picker">
          <label for="exp-pick" class="eyebrow">Experiment</label>
          <select id="exp-pick" v-model="selId" class="select">
            <option v-for="e in list" :key="e.id" :value="e.id">{{ e.name }} · {{ when(e.createdAt) }}</option>
          </select>
        </div>
      </div>

      <div v-if="listError" class="state err-state" role="alert">
        <p>Could not load History: {{ listError }}</p>
        <button class="btn" type="button" @click="loadList">Retry</button>
      </div>
      <div v-else-if="!list" class="state" role="status"><span class="dot pulse" aria-hidden="true" /> Loading History…</div>
      <div v-else-if="!list.length" class="state">
        <p>No experiments in History yet. Build one to see a walkthrough here.</p>
        <RouterLink to="/" class="btn btn-primary">Build an experiment</RouterLink>
      </div>
      <div v-else-if="resError" class="state err-state" role="alert">
        <p>Could not load this experiment: {{ resError }}</p>
        <button class="btn" type="button" @click="loadResults(selId)">Retry</button>
      </div>
      <div v-else-if="!res || resLoading" class="state" role="status"><span class="dot pulse" aria-hidden="true" /> Loading experiment…</div>

      <template v-else>
        <dl class="facts">
          <div><dt>Dataset</dt><dd>{{ res.dataset.name }}</dd></div>
          <div><dt>Test cases</dt><dd class="num">{{ testCaseIds.length }}</dd></div>
          <div><dt>Setups</dt><dd class="num">{{ setups.length }}</dd></div>
          <div><dt>Repeats</dt><dd class="num">{{ res.experiment.repeats }}</dd></div>
          <div><dt>Runs finished</dt><dd class="num">{{ res.progress.finished }} / {{ res.progress.total }}</dd></div>
          <div><dt>Estimated cost{{ partialCost ? ' · partial' : '' }}</dt><dd class="num">{{ costKnown ? usd(totalCost) : 'Unavailable' }}</dd></div>
          <div><dt>Judge</dt><dd>{{ res.experiment.judge ? 'On' : 'Off' }}</dd></div>
          <div><dt>Status</dt><dd>{{ res.experiment.status === 'running' ? 'Running' : 'Done' }}</dd></div>
        </dl>
        <p class="formula num">
          {{ testCaseIds.length }} test case{{ testCaseIds.length === 1 ? '' : 's' }} × {{ setups.length }} setup{{ setups.length === 1 ? '' : 's' }}
          × {{ res.experiment.repeats }} repeat{{ res.experiment.repeats === 1 ? '' : 's' }} = <b>{{ res.runs.length }} runs</b>
          <span v-if="res.experiment.status === 'running'" class="muted"> · still running, <button class="linkbtn" type="button" @click="loadResults(selId)">refresh</button></span>
        </p>

        <!-- Setups -->
        <h3 class="wt">Setups <span class="muted">· the first is the baseline (A)</span></h3>
        <div class="setups">
          <article v-for="s in setups" :key="s.variant.id" class="setup" :style="{ '--c': s.color }">
            <div class="setup-h">
              <span class="slot">{{ s.slot }}</span>
              <b class="setup-name">{{ s.variant.name }}</b>
            </div>
            <div class="setup-meta">
              <span class="mono">{{ s.variant.model }}</span>
              <span>{{ skillText(s.variant) }}</span>
              <span>Memory {{ s.variant.memory ? 'on' : 'off' }}</span>
            </div>
            <div class="setup-score">
              <b class="num">{{ s.pc ? `${s.pc.passed} of ${s.pc.done}` : '–' }}</b>
              <span class="muted">finished runs passed<template v-if="s.pc?.errors"> · {{ s.pc.errors }} errors</template></span>
            </div>
          </article>
        </div>

        <!-- Per task -->
        <h3 class="wt">Per task <span class="muted">· each tile is one run, open it to inspect</span></h3>
        <div class="tasks">
          <article v-for="t in testCaseRows" :key="t.id" class="task">
            <div class="task-h">
              <b>{{ t.title }}</b>
              <span v-if="t.difficulty" class="chip">{{ t.difficulty }}</span>
            </div>
            <div v-for="row in t.rows" :key="row.variant.id" class="trow" :style="{ '--c': row.color }">
              <span class="tname"><span class="slot sm">{{ row.slot }}</span>{{ row.variant.name }}</span>
              <span class="tiles">
                <RouterLink
                  v-for="run in row.runs" :key="run.id" :to="`/runs/${run.id}`" class="tile" :class="`t-${tileState(run)}`"
                  :title="`${t.title} · ${row.variant.name} · repeat ${run.repeat}: ${TILE_LABEL[tileState(run)]}`"
                  :aria-label="`${t.title}, ${row.variant.name}, repeat ${run.repeat}: ${TILE_LABEL[tileState(run)]}`"
                >{{ TILE_GLYPH[tileState(run)] }}</RouterLink>
              </span>
              <span class="tcount num">{{ row.passed }}/{{ row.finished }}</span>
            </div>
          </article>
        </div>

        <!-- Comparisons -->
        <h3 class="wt">Paired comparison <span class="muted">· pass rate, each setup minus the baseline</span></h3>
        <p v-if="!res.comparisons.length" class="muted">This experiment has one setup, so there is nothing to compare.</p>
        <div v-else class="forest">
          <div class="axis-head" aria-hidden="true">
            <span class="fl" />
            <span class="track ticks"><span v-for="t in TICKS" :key="t" :style="{ left: pos(t / 100) }">{{ fmtTick(t) }}</span></span>
          </div>
          <div v-for="c in res.comparisons" :key="c.a + c.b" class="frow">
            <div class="fl">
              <b>{{ variantName(c.b) }}</b>
              <span class="muted"> vs {{ variantName(c.a) }}</span>
              <div class="fsub num">
                {{ pts(c.pass.diff) }}, 95% range {{ pts(c.pass.ci.low) }} to {{ pts(c.pass.ci.high) }} ·
                {{ c.pass.n }} pairs · {{ c.pass.wins }} wins, {{ c.pass.ties }} ties, {{ c.pass.losses }} losses
              </div>
            </div>
            <div class="track" role="img" :aria-label="`${variantName(c.b)} minus ${variantName(c.a)}: ${pts(c.pass.diff)}, range ${pts(c.pass.ci.low)} to ${pts(c.pass.ci.high)}`">
              <span class="zero" />
              <span class="bar" :style="barStyle(c.pass.ci.low, c.pass.ci.high, c.pass.verdict)" />
              <span class="pt" :style="{ left: pos(c.pass.diff), background: VERDICT_META[c.pass.verdict].color }" />
            </div>
            <span class="vtag" :style="{ color: VERDICT_META[c.pass.verdict].color, background: VERDICT_META[c.pass.verdict].soft }">
              {{ VERDICT_META[c.pass.verdict].label }}
            </span>
          </div>
        </div>

        <div class="caveat" role="note">
          <b>Observed example, not a benchmark.</b>
          <span>
            {{ maxPairs ? `The largest comparison here has ${maxPairs} pair${maxPairs === 1 ? '' : 's'}.` : 'No finished pairs yet.' }}
            Small samples can produce unstable intervals, even narrow ones. These observations describe only the sampled test cases.
            Use more test cases and repeats before you treat a result as a measured effect.
          </span>
        </div>

        <div class="links">
          <RouterLink :to="`/experiments/${res.experiment.id}`" class="btn btn-primary">Open full results →</RouterLink>
          <RouterLink v-if="sampleRun" :to="`/runs/${sampleRun.id}`" class="btn">
            Inspect a {{ sampleRun.passed ? 'passing' : 'failing' }} run →
          </RouterLink>
        </div>
      </template>
    </section>

    <!-- 5. Reading the range -->
    <section id="confidence" class="board" aria-labelledby="h-conf">
      <div class="board-head">
        <div class="bh">
          <div class="eyebrow">5 · Reading the range</div>
          <h2 id="h-conf">How a verdict is called</h2>
          <p class="sub">Runs pair up by task and repeat. The bar is the 95% range of the paired difference. Where it sits against zero picks the word.</p>
        </div>
      </div>
      <div class="rules">
        <div v-for="r in RULES" :key="r.v" class="rule" :style="{ '--c': VERDICT_META[r.v].color }">
          <b>{{ VERDICT_META[r.v].label }}</b><span>{{ r.text }}</span>
        </div>
      </div>
      <div class="forest illus">
        <div class="illus-tag">Illustrative shapes, not data</div>
        <div class="axis-head" aria-hidden="true">
          <span class="fl" />
          <span class="track ticks"><span v-for="t in TICKS" :key="t" :style="{ left: pos(t / 100) }">{{ fmtTick(t) }}</span></span>
        </div>
        <div v-for="x in ILLUS" :key="x.v" class="frow">
          <div class="fl"><b>{{ x.label }}</b></div>
          <div class="track" role="img" :aria-label="`Illustrative ${x.label}`">
            <span class="zero" />
            <span class="bar" :style="barStyle(x.lo, x.hi, x.v)" />
            <span class="pt" :style="{ left: pos(x.d), background: VERDICT_META[x.v].color }" />
          </div>
          <span class="vtag" :style="{ color: VERDICT_META[x.v].color, background: VERDICT_META[x.v].soft }">{{ VERDICT_META[x.v].label }}</span>
        </div>
      </div>
      <p class="note">
        A verdict describes these runs on these test cases. It does not prove the change causes the same effect elsewhere.
        When the range crosses zero, the results page estimates how many more pairs would be needed if the effect held.
      </p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { AgentVariant, api, VARIANT_COLORS, ExperimentListItem, pts, Results, RunSummary, usd, Verdict, VERDICT_META } from '../api';

const SECTIONS = [
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'levers', label: 'Skills and memory' },
  { id: 'walkthrough', label: 'Live walkthrough' },
  { id: 'confidence', label: 'Reading the range' },
];
const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });

// ---- Pipeline ----
interface Stage { t: string; s: string; body: string; inputs: string[]; outputs: string[]; optional?: boolean }
const STAGES: Stage[] = [
  {
    t: 'Choose a dataset', s: 'tasks · expected · prompt',
    body: 'A dataset holds the test cases and the expected answer for each. Its prompt, skill files and memory seed are editable on the Datasets page.',
    inputs: ['Test case inputs (lead emails)', 'Expected fields and reply rules', 'Prompt, skill files, memory seed'],
    outputs: ['A dataset ready to run'],
  },
  {
    t: 'Pick setups', s: 'models · test cases · repeats',
    body: 'Choose preset variants or custom variants. Each one sets the model, the skill (none, install only or preload) and memory. Pick the test cases, the repeat count and the judge. The first setup is the baseline.',
    inputs: ['Setups to compare', 'Selected test cases', 'Repeats per test case', 'Judge on or off'],
    outputs: ['tasks × setups × repeats queued runs'],
  },
  {
    t: 'Isolated run', s: 'fresh Hermes per run',
    body: 'The NestJS queue starts one Python process per run. Each gets a fresh Hermes home and workspace, so nothing leaks between runs. Skill and memory files are copied in only when the setup asks.',
    inputs: ['Test case input', 'Dataset prompt', 'Setup: model, skill mode, memory'],
    outputs: ['Hermes conversation', 'result.json in the workspace'],
  },
  {
    t: 'Record', s: 'output · trace · tokens · cost',
    body: 'The API stores the agent output, a readable conversation and tool trace, token counts, estimated model cost and run duration in SQLite.',
    inputs: ['Process result'],
    outputs: ['Run row: output, trace, tokens, cost, duration'],
  },
  {
    t: 'Run assertions', s: 'deterministic pass/fail',
    body: 'Code compares result.json with the expected answer: extraction, lead label, channel and reply rules. A run passes only when all four pass. The same output always gets the same score.',
    inputs: ['result.json', 'Expected answer'],
    outputs: ['4 check results with reasons', 'Pass or fail'],
  },
  {
    t: 'LLM judge', s: 'optional quality rating', optional: true,
    body: 'If the judge is on, a separate Anthropic model rates the reply from 1 to 5. The rating sits next to the checks. It never changes pass or fail.',
    inputs: ['Test case input', 'Agent reply'],
    outputs: ['Score 1 to 5 with reasoning'],
  },
  {
    t: 'Compare', s: 'paired 95% range',
    body: 'Each setup is compared with the baseline. Runs pair up by task and repeat to keep the test case mix aligned. A 95% range on the paired differences gives the verdict.',
    inputs: ['Pass or fail per run, per setup'],
    outputs: ['Difference, 95% range, verdict', 'Pass rate per setup'],
  },
  {
    t: 'Inspect a run', s: 'one run in detail',
    body: 'Open any run to see the test case, the reply, expected vs actual, each check reason and the full tool trace as a step graph.',
    inputs: ['One run'],
    outputs: ['Why it passed or failed'],
  },
];
const stage = ref(0);
const cur = computed(() => STAGES[stage.value]);
const stageLink = computed<{ to: string; label: string } | null>(() => {
  switch (stage.value) {
    case 0: return { to: '/datasets', label: 'Open Datasets' };
    case 1: return { to: '/', label: 'Build an experiment' };
    case 6: return res.value ? { to: `/experiments/${res.value.experiment.id}`, label: 'See a real comparison' } : null;
    case 7: return sampleRun.value ? { to: `/runs/${sampleRun.value.id}`, label: 'Inspect a real run' } : null;
    default: return null;
  }
});

// ---- Architecture ----
type Tone = 'core' | 'file' | 'judge' | 'ext';
interface ArchNode { title: string; sub: string; tone: Tone; does: string; gets: string; gives: string; detached?: boolean; see?: { to: string; label: string } }
const ARCH: Record<string, ArchNode> = {
  web: {
    title: 'Web app', sub: 'Vue · experiments, datasets, runs', tone: 'core',
    does: 'Edit datasets, build experiments, watch progress and open any run.',
    gets: 'JSON results and live progress events.',
    gives: 'REST calls to /api: create experiments, read results and runs, edit dataset content.',
    see: { to: '/', label: 'Open experiments' },
  },
  api: {
    title: 'NestJS API', sub: 'REST · events · run queue', tone: 'core',
    does: 'Expands test cases × setups × repeats into runs, queues them, scores each finished run and builds the results.',
    gets: 'Experiment requests from the web app. Results from each Python process.',
    gives: 'One spawn per run, with the test case and the setup. Progress events back to the browser.',
  },
  dataset: {
    title: 'Dataset files', sub: 'datasets/<id>/', tone: 'file',
    does: 'Test cases, expected answers, prompt, skill files, memory seed and preset variants, stored as plain files.',
    gets: 'Edits made on the Datasets page.',
    gives: 'Test case and setup content for each run.',
    see: { to: '/datasets', label: 'Open Datasets' },
  },
  score: {
    title: 'Assertions + stats', sub: '4 checks · Wilson · paired range', tone: 'core',
    does: 'Runs the 4 deterministic checks on each output. Computes a Wilson range per setup and a paired 95% range per comparison.',
    gets: 'result.json and the expected answer.',
    gives: 'Pass or fail with reasons. Verdicts for the results page.',
  },
  db: {
    title: 'SQLite', sub: 'local database file', tone: 'file',
    does: 'Stores experiments and every run with its output, trace, checks, judge note, tokens and cost.',
    gets: 'Run records from the API.',
    gives: 'History, results and run details.',
  },
  judge: {
    title: 'Judge', sub: 'optional · reply only', tone: 'judge',
    does: 'When the judge is on, sends the test case and the reply to Anthropic for a 1 to 5 rating. Kept apart from pass or fail.',
    gets: 'Test case input and the agent reply.',
    gives: 'A score and reasoning, shown beside the checks.',
  },
  hermes: {
    title: 'Hermes agent', sub: 'Python · one process per run', tone: 'core',
    does: 'The agent under test. It loops: ask the model, run the tool the model picks, repeat until done.',
    gets: 'Test case, prompt, model, toolsets, skill mode and memory setting.',
    gives: 'Messages, tool calls, token counts and cost back to the API.',
  },
  folder: {
    title: 'Run folder', sub: 'fresh home + workspace', tone: 'file',
    does: 'Created new for each run. Skill files and the memory seed land here only when the setup asks. The agent writes result.json here.',
    gets: 'Setup files from the API. Tool writes from the agent.',
    gives: 'result.json and any files the agent reads.',
  },
  openai: {
    title: 'OpenAI', sub: 'agent model', tone: 'ext',
    does: 'Serves model calls for the agent under test. The model name comes from the setup.',
    gets: 'Chat requests with tool schemas.',
    gives: 'Model replies and tool choices.',
  },
  anthropic: {
    title: 'Anthropic', sub: 'called by the judge only', tone: 'judge', detached: true,
    does: 'Used only by the optional judge. Never runs the agent.',
    gets: 'Judge requests.',
    gives: 'Reply ratings.',
  },
};
const LANES = [
  { id: 'browser', label: 'Browser', nodes: ['web'] },
  { id: 'api', label: 'Node · NestJS', nodes: ['api', 'dataset', 'score', 'db', 'judge'] },
  { id: 'py', label: 'Python · per run', nodes: ['hermes', 'folder'] },
  { id: 'ext', label: 'Model providers', nodes: ['openai', 'anthropic'] },
];
const archSel = ref('api');
const archNode = computed(() => ARCH[archSel.value]);

// ---- Skills and memory ----
const LEVERS = [
  {
    id: 'none', t: 'No skill', from: { label: 'No skill', cls: 'off' }, link: { label: 'nothing', cls: 'none' },
    body: 'The run has no skill files. The agent uses the test case prompt and any enabled memory.',
    trace: 'the setup card says no skill.',
  },
  {
    id: 'discover', t: 'Install only', from: { label: 'SKILL.md on disk', cls: 'file' }, link: { label: 'on demand', cls: 'dashed' },
    body: 'The skill starts outside the prompt. The model may choose to load it with skill_view.',
    trace: 'the graph shows each skill_view call, and the metrics count them.',
  },
  {
    id: 'preload', t: 'Preload', from: { label: 'Skill text', cls: 'core' }, link: { label: 'in context', cls: 'solid' },
    body: 'The skill text is in the agent context from the first turn. No skill_view call is needed.',
    trace: 'shown as setup context, not as a step the model took.',
  },
  {
    id: 'memory', t: 'Memory', from: { label: 'Memory seed', cls: 'file' }, link: { label: 'when on', cls: 'solid' },
    body: 'With memory on, the dataset memory seed is copied into the run before the test case. With it off, no memory seed is copied. Each run has its own memory store.',
    trace: 'the setup card shows memory on or off.',
  },
];

// ---- Live walkthrough ----
const list = ref<ExperimentListItem[] | null>(null);
const listError = ref<string | null>(null);
const selId = ref('');
const res = ref<Results | null>(null);
const resError = ref<string | null>(null);
const resLoading = ref(false);
let listReq = 0;
let resReq = 0;

async function loadList() {
  const mine = ++listReq;
  listError.value = null;
  try {
    const data = await api.experiments();
    if (mine !== listReq) return;
    const sorted = [...data].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    list.value = sorted;
    if (!sorted.some((e) => e.id === selId.value)) selId.value = sorted[0]?.id ?? '';
  } catch (e) {
    if (mine !== listReq) return;
    listError.value = (e as Error).message || 'Request failed';
  }
}
async function loadResults(id: string) {
  const mine = ++resReq;
  resError.value = null;
  if (!id) { res.value = null; return; }
  resLoading.value = true;
  try {
    const data = await api.results(id);
    if (mine !== resReq) return;
    res.value = data;
  } catch (e) {
    if (mine !== resReq) return;
    resError.value = (e as Error).message || 'Request failed';
  } finally {
    if (mine === resReq) resLoading.value = false;
  }
}
watch(selId, (id) => loadResults(id));
onMounted(loadList);
onBeforeUnmount(() => { listReq++; resReq++; });

const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const skillName = (s: string) => s.split('/').at(-1) ?? s;
const skillText = (c: AgentVariant) =>
  !c.skills.length ? 'No skill' : `${c.skills.map(skillName).join(', ')} · ${c.skillMode === 'discover' ? 'install only' : 'preloaded'}`;
const slotOf = (i: number, n: number) => (i === 0 ? 'A' : n > 2 ? `B${i}` : 'B');

const setups = computed(() => {
  const x = res.value;
  if (!x) return [];
  const ordered = x.experiment.variantIds
    .map((id) => x.variants.find((c) => c.id === id))
    .filter((c): c is AgentVariant => !!c);
  const extra = x.variants.filter((c) => !x.experiment.variantIds.includes(c.id));
  const all = [...ordered, ...extra];
  return all.map((variant, i) => ({
    variant, slot: slotOf(i, all.length), color: VARIANT_COLORS[i % VARIANT_COLORS.length],
    pc: x.perVariant.find((p) => p.variant.id === variant.id) ?? null,
  }));
});
const variantName = (id: string) => res.value?.variants.find((c) => c.id === id)?.name ?? id;

// Test cases are the ones that actually have runs, in dataset order.
const testCaseIds = computed(() => {
  const x = res.value;
  if (!x) return [];
  const used = new Set(x.runs.map((r) => r.testCaseId));
  const ordered = x.testCases.map((l) => l.id).filter((id) => used.has(id));
  return [...ordered, ...[...used].filter((id) => !ordered.includes(id))];
});
const testCaseRows = computed(() => {
  const x = res.value;
  if (!x) return [];
  return testCaseIds.value.map((id) => {
    const testCase = x.testCases.find((l) => l.id === id);
    return {
      id, title: testCase?.title ?? id, difficulty: testCase?.difficulty ?? '',
      rows: setups.value.map((s) => {
        const runs = x.runs.filter((r) => r.testCaseId === id && r.variantId === s.variant.id).sort((a, b) => a.repeat - b.repeat);
        const fin = runs.filter((r) => r.status === 'done');
        return { variant: s.variant, slot: s.slot, color: s.color, runs, finished: fin.length, passed: fin.filter((r) => r.passed === true).length };
      }),
    };
  });
});

type TileState = 'pass' | 'fail' | 'error' | 'running' | 'queued' | 'ungraded';
const TILE_GLYPH: Record<TileState, string> = { pass: '✓', fail: '✗', error: '!', running: '…', queued: '·', ungraded: '–' };
const TILE_LABEL: Record<TileState, string> = { pass: 'passed', fail: 'failed', error: 'error', running: 'running', queued: 'queued', ungraded: 'not graded' };
function tileState(r: RunSummary): TileState {
  if (r.status === 'error') return 'error';
  if (r.status === 'running') return 'running';
  if (r.status === 'queued') return 'queued';
  if (r.passed === true) return 'pass';
  if (r.passed === false) return 'fail';
  return 'ungraded';
}

const costKnown = computed(() => !!res.value?.runs.some((r) => r.costUsd != null));
const partialCost = computed(() => costKnown.value && !!res.value?.runs.some((r) => r.costUsd == null));
const totalCost = computed(() => (res.value?.runs ?? []).reduce((s, r) => s + (r.costUsd ?? 0), 0));
const maxPairs = computed(() => Math.max(0, ...(res.value?.comparisons ?? []).map((c) => c.pass.n)));
const sampleRun = computed(() => {
  const runs = (res.value?.runs ?? []).filter((r) => r.status === 'done');
  return runs.find((r) => r.passed === false) ?? runs[0] ?? null;
});

// ---- Interval plots. Scale is -100 to +100 pass-rate points. ----
const TICKS = [-100, -50, 0, 50, 100];
const fmtTick = (t: number) => (t > 0 ? `+${t}` : t < 0 ? `−${Math.abs(t)}` : '0');
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const pos = (v: number) => `${((clamp(v) + 1) / 2) * 100}%`;
const barStyle = (lo: number, hi: number, v: Verdict) => ({
  left: pos(lo),
  width: `${Math.max(0.6, ((clamp(hi) - clamp(lo)) / 2) * 100)}%`,
  background: `color-mix(in srgb, ${VERDICT_META[v].color} 45%, transparent)`,
});
const RULES: { v: Verdict; text: string }[] = [
  { v: 'better', text: 'Whole range above zero.' },
  { v: 'worse', text: 'Whole range below zero.' },
  { v: 'cant-tell', text: 'Range crosses zero.' },
  { v: 'no-difference', text: 'Every pair tied.' },
];
const ILLUS: { v: Verdict; label: string; d: number; lo: number; hi: number }[] = [
  { v: 'better', label: 'Range above 0', d: 0.3, lo: 0.1, hi: 0.5 },
  { v: 'cant-tell', label: 'Range crosses 0', d: 0.1, lo: -0.25, hi: 0.45 },
  { v: 'worse', label: 'Range below 0', d: -0.3, lo: -0.55, hi: -0.08 },
];
</script>

<style scoped>
.hw { display: grid; gap: 22px; min-width: 0; }
.hw > * { min-width: 0; }
p { margin: 0; }
.hw :is(a, button, select):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.hero { display: grid; gap: 10px; }
.hero h1 { font-size: clamp(24px, 3.2vw, 32px); }
.lede { font-size: 15.5px; color: var(--muted); max-width: 64ch; }
.toc { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.toc a { font-size: 13px; font-weight: 500; color: var(--muted); padding: 5px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); }
.toc a:hover { color: var(--accent); border-color: var(--accent); }

.board {
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow);
  padding: 22px; display: grid; gap: 16px; scroll-margin-top: 72px; min-width: 0;
}
.board-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 12px; }
.bh { display: grid; gap: 4px; min-width: 0; }
.sub { color: var(--muted); max-width: 70ch; }
.stepper { display: flex; gap: 6px; align-items: center; }
.btn.sm { padding: 5px 11px; font-size: 12.5px; }
.count { font-size: 12px; color: var(--muted); min-width: 40px; text-align: center; }
.see { color: var(--accent); font-size: 13px; font-weight: 600; }
.see:hover { text-decoration: underline; }
.linkbtn { background: none; border: 0; padding: 0; color: var(--accent); font-weight: 600; }

/* Pipeline stages */
.stages { --cols: 8; --gap: 18px; list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: var(--gap); }
.stages li { position: relative; min-width: 0; display: grid; }
.stages li:not(:last-child)::after {
  content: ''; position: absolute; top: 50%; right: calc(var(--gap) * -1 + 3px); width: calc(var(--gap) - 6px); height: 2px;
  background: var(--faint); transform: translateY(-50%);
}
.stages li:not(:last-child)::before {
  content: ''; position: absolute; top: 50%; right: calc(var(--gap) * -1 + 1px); transform: translateY(-50%);
  border-top: 4px solid transparent; border-bottom: 4px solid transparent; border-left: 6px solid var(--faint); z-index: 1;
}
.stage {
  width: 100%; min-width: 0; display: grid; gap: 6px; align-content: start; text-align: left; padding: 12px;
  color: var(--text); background: var(--surface); border: 1.5px solid var(--border); border-radius: 12px;
  transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
}
.stage:hover { border-color: var(--accent); }
.opt .stage { border-style: dashed; }
.on .stage { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent); }
.st-n {
  width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700;
  background: var(--surface-2); color: var(--muted);
}
.past .st-n { background: var(--accent-soft); color: var(--accent); }
.on .st-n { background: var(--accent); color: white; }
.opt .st-n { box-shadow: inset 0 0 0 1.5px var(--warn); }
.st-txt { display: grid; gap: 2px; min-width: 0; }
.st-t { font-weight: 600; font-size: 13.5px; line-height: 1.25; overflow-wrap: anywhere; }
.st-s { font-size: 11.5px; color: var(--muted); line-height: 1.35; overflow-wrap: anywhere; }

/* Shared detail panel */
.detail { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 20px; padding: 18px; border-radius: 12px; background: var(--surface-2); min-width: 0; }
.d-main { display: grid; gap: 8px; align-content: start; min-width: 0; }
.d-main h3 { font-size: 17px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.d-n { font: 600 12px var(--mono); color: var(--accent); }
.d-main p { font-size: 14px; max-width: 62ch; overflow-wrap: anywhere; }
.d-io { display: grid; grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr); gap: 8px; align-items: stretch; min-width: 0; }
.io-box { display: grid; gap: 6px; align-content: start; padding: 10px 12px; border-radius: 10px; background: var(--surface); border: 1px solid var(--border); min-width: 0; }
.io-box ul { margin: 0; padding-left: 16px; display: grid; gap: 3px; font-size: 13px; }
.io-box p { font-size: 13px; overflow-wrap: anywhere; }
.io-box li { overflow-wrap: anywhere; }
.io-arrow { display: grid; place-items: center; color: var(--faint); }
.io-arrow svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

/* Architecture */
.arch { --gap: 34px; --arrow-y: 76px; display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.2fr) minmax(0, 1.1fr) minmax(0, 0.9fr); gap: var(--gap); align-items: start; }
.lane { position: relative; display: grid; gap: 14px; align-content: start; padding: 12px; border-radius: 14px; background: var(--surface-2); border: 1px solid var(--border); min-width: 0; }
.lane-h { height: 18px; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lane:not(:last-child)::after {
  content: ''; position: absolute; top: var(--arrow-y); right: calc(var(--gap) * -1 + 4px); width: calc(var(--gap) - 12px); height: 2px; background: var(--accent);
}
.lane:not(:last-child)::before {
  content: ''; position: absolute; top: calc(var(--arrow-y) - 4px); right: calc(var(--gap) * -1 + 2px);
  border-top: 5px solid transparent; border-bottom: 5px solid transparent; border-left: 7px solid var(--accent);
}
.an {
  position: relative; width: 100%; min-width: 0; display: grid; gap: 2px; text-align: left; padding: 10px 12px;
  color: var(--text); background: var(--surface); border: 1.5px solid var(--border); border-radius: 10px;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.an.main { min-height: 72px; align-content: center; }
.an.sub:not(.detached)::before {
  content: ''; position: absolute; left: 50%; top: -15px; width: 2px; height: 14px; background: var(--faint); transform: translateX(-50%);
}
.an.core { border-color: color-mix(in srgb, var(--accent) 55%, var(--border)); }
.an.core.main { background: var(--accent-soft); }
.an.file { border-style: dashed; border-color: var(--faint); }
.an.judge { border-style: dashed; border-color: var(--warn); background: var(--warn-soft); }
.an.judge:not(.detached)::before { background: var(--warn); }
.an.ext { background: var(--surface); border-color: var(--faint); }
.an:hover { border-color: var(--accent); }
.an.sel { box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 22%, transparent); border-color: var(--accent); }
.an.detached { margin-top: 10px; }
.an-t { font-weight: 600; font-size: 13.5px; overflow-wrap: anywhere; }
.an-s { font-size: 11.5px; color: var(--muted); overflow-wrap: anywhere; }
.legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 12.5px; color: var(--muted); }
.legend li { display: inline-flex; align-items: center; gap: 6px; }
.sw { width: 14px; height: 10px; border-radius: 3px; display: inline-block; border: 1.5px solid var(--faint); }
.sw.core { background: var(--accent-soft); border-color: var(--accent); }
.sw.file { border-style: dashed; }
.sw.judge { background: var(--warn-soft); border-color: var(--warn); border-style: dashed; }
.sw.ext { background: var(--surface); }

/* Levers */
.levers { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 12px; }
.lever { display: grid; gap: 10px; align-content: start; padding: 14px; border: 1px solid var(--border); border-radius: 12px; min-width: 0; }
.lever p { font-size: 13px; overflow-wrap: anywhere; }
.lv-trace { color: var(--muted); }
.lv-trace b { color: var(--text); font-weight: 600; }
.mini { display: grid; grid-template-columns: minmax(0, 1fr) minmax(56px, 0.8fr) minmax(0, 0.7fr); align-items: center; gap: 4px; }
.mbox { padding: 6px 8px; border-radius: 8px; font-size: 11.5px; font-weight: 600; text-align: center; border: 1.5px solid var(--border); background: var(--surface-2); overflow-wrap: anywhere; }
.mbox.file { border-style: dashed; border-color: var(--faint); }
.mbox.core { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.mbox.off { color: var(--faint); border-style: dotted; }
.mbox.agent { border-color: var(--text); }
.mlink { position: relative; height: 30px; display: grid; place-items: center; }
.mlink::before { content: ''; position: absolute; left: 0; right: 6px; top: 50%; height: 0; border-top: 2px solid var(--accent); }
.mlink::after { content: ''; position: absolute; right: 0; top: 50%; transform: translateY(-50%); border-top: 4px solid transparent; border-bottom: 4px solid transparent; border-left: 6px solid var(--accent); }
.mlink.dashed::before { border-top-style: dashed; border-color: var(--faint); }
.mlink.dashed::after { border-left-color: var(--faint); }
.mlink.none::before { border-top: 2px dotted var(--border); }
.mlink.none::after { display: none; }
.mlink span { position: relative; z-index: 1; padding: 0 4px; font-size: 10.5px; color: var(--muted); background: var(--surface); line-height: 1.2; text-align: center; }

/* Walkthrough */
.picker { display: grid; gap: 4px; min-width: 0; max-width: 100%; }
.select { width: 100%; max-width: 420px; height: 36px; padding: 0 10px; color: var(--text); background: var(--surface); border: 1px solid var(--border); border-radius: 8px; font: inherit; font-size: 13px; }
.state { display: grid; gap: 10px; justify-items: start; padding: 16px; border-radius: 12px; background: var(--surface-2); }
.state p { overflow-wrap: anywhere; }
.state .dot { background: var(--accent); margin-right: 6px; }
.err-state { background: var(--fail-soft); color: var(--fail); }
.facts { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 120px), 1fr)); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
.facts div { padding: 10px 14px; border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); margin: 0 -1px -1px 0; min-width: 0; }
.facts dt { font-size: 11px; color: var(--muted); }
.facts dd { margin: 0; font-weight: 600; font-size: 15px; overflow-wrap: anywhere; }
.formula { font-size: 13.5px; color: var(--muted); }
.formula b { color: var(--text); }
.wt { font-size: 14.5px; margin-top: 4px; }
.wt .muted { font-weight: 400; font-size: 13px; }

.slot {
  flex: none; display: inline-grid; place-items: center; min-width: 24px; height: 22px; padding: 0 6px; border-radius: 999px;
  font-size: 11px; font-weight: 700; color: white; background: var(--c, var(--accent));
}
.slot.sm { min-width: 20px; height: 18px; font-size: 10px; padding: 0 5px; margin-right: 6px; }
.setups { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 12px; }
.setup { display: grid; gap: 8px; padding: 12px 14px; border: 1px solid var(--border); border-top: 3px solid var(--c); border-radius: 12px; min-width: 0; }
.setup-h { display: flex; align-items: center; gap: 8px; min-width: 0; }
.setup-name { overflow-wrap: anywhere; }
.setup-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12.5px; color: var(--muted); }
.setup-meta span { overflow-wrap: anywhere; }
.setup-score { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 12.5px; }
.setup-score b { font-size: 18px; }

.tasks { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 12px; }
.task { display: grid; gap: 8px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; min-width: 0; }
.task-h { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; justify-content: space-between; }
.task-h b { overflow-wrap: anywhere; min-width: 0; }
.trow { display: grid; grid-template-columns: minmax(0, 1fr) auto 40px; gap: 10px; align-items: center; font-size: 12.5px; }
.tname { display: flex; align-items: center; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.tiles { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; }
.tile {
  width: 26px; height: 26px; display: grid; place-items: center; border-radius: 7px; font-size: 13px; font-weight: 700;
  background: var(--surface-2); color: var(--muted); border: 1px solid var(--border);
}
.tile:hover { border-color: var(--accent); }
.t-pass { background: var(--pass-soft); color: var(--pass); border-color: transparent; }
.t-fail { background: var(--fail-soft); color: var(--fail); border-color: transparent; }
.t-error { background: var(--warn-soft); color: var(--warn); border-color: transparent; }
.t-running { color: var(--accent); }
.tcount { text-align: right; font-weight: 600; }

/* Interval plots */
.forest { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; min-width: 0; position: relative; }
.axis-head, .frow { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.4fr) 104px; gap: 14px; align-items: center; }
.axis-head .track { grid-column: 2; }
.fl { min-width: 0; font-size: 13px; overflow-wrap: anywhere; }
.fsub { font-size: 11.5px; color: var(--muted); margin-top: 2px; }
.track { position: relative; height: 22px; min-width: 0; }
.frow .track { background: linear-gradient(var(--border), var(--border)) center / 100% 1px no-repeat; }
.ticks { height: 16px; }
.ticks span { position: absolute; transform: translateX(-50%); font-size: 10.5px; color: var(--faint); white-space: nowrap; }
.ticks span:first-child { transform: none; }
.ticks span:last-child { transform: translateX(-100%); }
.zero { position: absolute; left: 50%; top: -4px; bottom: -4px; border-left: 1.5px dashed var(--text); opacity: 0.55; }
.bar { position: absolute; top: 7px; height: 8px; border-radius: 4px; }
.pt { position: absolute; top: 4px; width: 14px; height: 14px; border-radius: 50%; transform: translateX(-50%); border: 2px solid var(--surface); }
.vtag { justify-self: start; padding: 2px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.illus { border-style: dashed; padding-top: 30px; }
.illus-tag { position: absolute; top: 8px; left: 14px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--warn); }

.caveat { display: grid; gap: 4px; padding: 12px 14px; border-radius: 10px; background: var(--warn-soft); color: var(--text); font-size: 13px; border-left: 3px solid var(--warn); }
.caveat b { color: var(--warn); }
.links { display: flex; flex-wrap: wrap; gap: 10px; }

.rules { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 10px; }
.rule { display: grid; gap: 2px; padding: 10px 12px; border: 1px solid var(--border); border-left: 3px solid var(--c); border-radius: 10px; font-size: 13px; color: var(--muted); }
.rule b { color: var(--c); font-size: 14px; }
.note { font-size: 13px; color: var(--muted); max-width: 80ch; }

@media (max-width: 1080px) {
  .stages { --cols: 4; }
  .stages li:nth-child(4n)::after, .stages li:nth-child(4n)::before { display: none; }
  .arch { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lane:nth-child(2n)::after, .lane:nth-child(2n)::before { display: none; }
}
@media (max-width: 760px) {
  .board { padding: 16px; }
  .detail { grid-template-columns: 1fr; padding: 14px; }
  .axis-head, .frow { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; }
  .frow .fl { grid-column: 1 / -1; }
  .axis-head .fl { display: none; }
  .axis-head .track { grid-column: 1; }
}
@media (max-width: 640px) {
  .stages { --cols: 1; --gap: 14px; }
  .stages li:nth-child(n)::after, .stages li:nth-child(n)::before { display: block; }
  .stages li:not(:last-child)::after {
    top: auto; bottom: calc(var(--gap) * -1 + 2px); right: auto; left: 23px; width: 2px; height: calc(var(--gap) - 6px); transform: none;
  }
  .stages li:not(:last-child)::before {
    top: auto; bottom: calc(var(--gap) * -1 + 1px); right: auto; left: 20px; transform: none;
    border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 6px solid var(--faint); border-bottom: 0;
  }
  .stages li:last-child::after, .stages li:last-child::before { display: none; }
  .stage { grid-template-columns: 24px minmax(0, 1fr); align-items: center; gap: 10px; padding: 10px 12px; }
  .arch { grid-template-columns: 1fr; --gap: 26px; }
  .lane:nth-child(n)::after, .lane:nth-child(n)::before { display: block; }
  .lane:not(:last-child)::after { top: auto; right: auto; bottom: calc(var(--gap) * -1 + 4px); left: 50%; width: 2px; height: calc(var(--gap) - 12px); transform: translateX(-50%); }
  .lane:not(:last-child)::before {
    top: auto; right: auto; bottom: calc(var(--gap) * -1 + 2px); left: 50%; transform: translateX(-50%);
    border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 7px solid var(--accent); border-bottom: 0;
  }
  .lane:last-child::after, .lane:last-child::before { display: none; }
  .d-io { grid-template-columns: 1fr; }
  .io-arrow { transform: rotate(90deg); height: 20px; }
  .trow { grid-template-columns: minmax(0, 1fr) 40px; }
  .tiles { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; }
  .select { max-width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .stage, .an { transition: none; }
}
</style>
