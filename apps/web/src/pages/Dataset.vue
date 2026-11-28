<template>
  <main class="page" v-if="s">
    <header class="head">
      <div class="eyebrow">Evaluation dataset</div>
      <h1>Datasets</h1>
      <p class="subtitle">{{ s.name }}</p>
      <p class="muted lede" v-if="s.description">{{ s.description }}</p>
      <div class="dataset-overview"><span class="chip">{{ s.testCases.length }} test cases</span><span class="chip">Expected outputs included</span><a class="dataset-jump" href="#src-h">Edit prompt &amp; context ↓</a></div>
    </header>

    <!-- Test cases -->
    <section class="section" aria-labelledby="tasks-h">
      <div class="section-head">
        <div class="head-text">
          <h2 id="tasks-h">Test cases</h2>
          <span class="muted">{{ s.testCases.length }} test cases. Each pairs an input with its expected output.</span>
        </div>
        <button
          ref="addBtn"
          class="btn"
          :class="{ 'btn-primary': !adding }"
          type="button"
          :aria-expanded="adding"
          aria-controls="add-entry"
          :disabled="entryBusy"
          @click="toggleAdd"
        >{{ adding ? 'Close new test case' : '+ Add test case' }}</button>
      </div>

      <div id="add-entry">
        <TestCaseForm
          v-if="adding"
          ref="entryForm"
          :key="s.id"
          :dataset-id="s.id"
          @saved="onEntrySaved"
          @close="closeAdd"
          @dirty="(d) => setDirty('entry', d)"
          @busy="(b) => (entryBusy = b)"
        />
      </div>
      <p class="ok" :class="{ shown: added }" role="status">{{ added ? `Added test case “${added.title}”. It is now in the dataset.` : '' }}</p>

      <div class="filters card" role="search">
        <div class="field grow">
          <label for="task-q">Search test cases</label>
          <input id="task-q" v-model="q" type="search" placeholder="Title, input text, name, company…" />
        </div>
        <div class="field">
          <label for="task-d">Difficulty</label>
          <select id="task-d" v-model="diff">
            <option value="">All ({{ s.testCases.length }})</option>
            <option v-for="d in DIFFS" :key="d" :value="d">{{ cap(d) }} ({{ s.testCases.filter((l) => l.difficulty === d).length }})</option>
          </select>
        </div>
        <div class="field">
          <label for="task-s">Expected score</label>
          <select id="task-s" v-model="score">
            <option value="">All</option>
            <option v-for="sc in scores" :key="sc" :value="sc">{{ cap(sc) }}</option>
          </select>
        </div>
        <button class="btn" type="button" :disabled="!filtering" @click="reset">Reset</button>
      </div>
      <p class="muted count" aria-live="polite">Showing {{ shown.length }} of {{ s.testCases.length }} test cases</p>

      <div v-if="!shown.length" class="card empty">
        <p>No test cases match these filters.</p>
        <button class="btn" type="button" @click="reset">Clear filters</button>
      </div>

      <div v-else class="grid testCases">
        <article v-for="l in shown" :id="`case-${l.id}`" :key="l.id" class="card testCase" :class="{ fresh: added?.id === l.id }" tabindex="-1">
          <div class="testCase-top">
            <h3>{{ l.title }} <span v-if="added?.id === l.id" class="chip on">New</span></h3>
            <span class="chip" :class="DIFF_CLASS[l.difficulty]">{{ l.difficulty }}</span>
          </div>
          <div class="faint mono small-mono">{{ l.id }}</div>

          <div class="io in">
            <div class="io-h">Input</div>
            <pre :id="`testCase-${l.id}-text`" class="text" :class="{ clamp: !open[l.id] }">{{ l.input }}</pre>
            <button
              class="link"
              type="button"
              :aria-expanded="!!open[l.id]"
              :aria-controls="`testCase-${l.id}-text`"
              @click="open[l.id] = !open[l.id]"
            >{{ open[l.id] ? 'Show less' : 'Show full submission' }}</button>
          </div>

          <div class="io out">
            <div class="io-h">Expected output</div>
            <dl class="exp">
              <div><dt>{{ l.expected.name.length > 1 ? 'First name (any of)' : 'First name' }}</dt><dd>{{ l.expected.name.join(' or ') }}</dd></div>
              <div><dt>Company</dt><dd>{{ l.expected.company }}</dd></div>
              <div><dt>Lead score</dt><dd><span class="chip" :class="SCORE_CLASS[l.expected.score]">{{ l.expected.score }}</span></dd></div>
              <div><dt>Contact channel</dt><dd>{{ l.expected.channel }}</dd></div>
              <div><dt>Reply</dt><dd>{{ l.expected.reply.send ? 'Send a reply' : 'No reply' }}</dd></div>
              <div v-if="l.expected.reply.mustMention?.length">
                <dt>Must mention</dt>
                <dd class="row mentions"><span v-for="m in l.expected.reply.mustMention" :key="m" class="chip">{{ m }}</span></dd>
              </div>
            </dl>
          </div>
        </article>
      </div>
    </section>

    <!-- Scoring -->
    <section class="section" aria-labelledby="score-h">
      <div class="section-head"><h2 id="score-h">Evaluators</h2></div>
      <div class="card scoring">
        <div class="score-code">
          <div class="score-h"><span class="chip pass">Deterministic assertions</span><span class="muted">4 assertions · determine pass/fail</span></div>
          <ul class="checks">
            <li v-for="c in codeChecks" :key="c.name"><strong>{{ c.name }}</strong><span class="muted">{{ c.desc }}</span></li>
          </ul>
        </div>
        <div class="score-judge">
          <div class="score-h"><span class="chip">LLM judge</span><span class="muted">Optional</span></div>
          <p class="muted">An LLM rates reply quality from 1 to 5: relevance, professionalism and factual accuracy.</p>
          <p class="muted">This rating is reported separately. Deterministic assertions determine pass/fail.</p>
        </div>
      </div>
    </section>

    <!-- Source files -->
    <section class="section" aria-labelledby="src-h">
      <div class="section-head">
        <h2 id="src-h">Prompt, skills &amp; memory</h2>
        <span class="muted">Edit the instructions and context for future experiments. Test case expectations stay unchanged.</span>
      </div>
      <div :key="s.id" class="grid sources">
        <DatasetContentEditor
          :dataset-id="s.id"
          kind="prompt"
          title="Test case prompt"
          noun="prompt"
          :content="s.prompt"
          @updated="applyDataset"
          @dirty="(d) => setDirty('prompt', d)"
        >Shared instructions for every test case.</DatasetContentEditor>
        <DatasetContentEditor
          v-for="(body, name) in s.skillFiles"
          :key="`skill:${name}`"
          :dataset-id="s.id"
          kind="skill"
          :skill="String(name)"
          :title="`Skill · ${name}`"
          noun="skill"
          markdown
          :content="body"
          @updated="applyDataset"
          @dirty="(d) => setDirty(`skill:${name}`, d)"
        >
          Available when the experiment includes this skill.
          Install only puts it in the run's Hermes home, and the agent may skip it.
          Preload injects the rules into context up front.
        </DatasetContentEditor>
        <DatasetContentEditor
          :dataset-id="s.id"
          kind="memory"
          title="Memory seed"
          noun="memory seed"
          markdown
          :content="s.memorySeed"
          @updated="applyDataset"
          @dirty="(d) => setDirty('memory', d)"
        >
          Written to MEMORY.md in the run's Hermes home when memory is on. It gives the agent customer context.
        </DatasetContentEditor>
      </div>
    </section>
  </main>

  <main v-else-if="error" class="page">
    <div class="card state" role="alert">
      <h2>Could not load dataset</h2>
      <p class="muted">{{ error }}</p>
      <button class="btn btn-primary" type="button" @click="load">Try again</button>
    </div>
  </main>
  <main v-else-if="loading" class="page">
    <p class="muted" role="status"><span class="dot pulse" style="background: var(--accent)" /> Loading dataset…</p>
  </main>
  <main v-else class="page">
    <div class="card state"><p class="muted">No dataset found.</p></div>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { api, TestCase, Dataset } from '../api';
import TestCaseForm from '../components/TestCaseForm.vue';
import DatasetContentEditor from '../components/DatasetContentEditor.vue';

const props = defineProps<{ id?: string }>();
const s = ref<Dataset | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const id = props.id || (await api.datasets())[0]?.id;
    const next = id ? await api.dataset(id) : null;
    if (next?.id !== s.value?.id) {
      dirty.value = {};
      adding.value = false;
      added.value = null;
    }
    s.value = next;
  } catch (e) {
    s.value = null;
    dirty.value = {};
    adding.value = false;
    added.value = null;
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(() => props.id, load);

// Source editing. Each editor keeps its own draft; replacing the dataset only updates props.
function applyDataset(next: Dataset) {
  if (s.value && next.id !== s.value.id) return;
  s.value = next;
}
const dirty = ref<Record<string, boolean>>({});
function setDirty(key: string, d: boolean) {
  if (d) dirty.value[key] = true;
  else delete dirty.value[key];
}
const hasUnsaved = computed(() => Object.keys(dirty.value).length > 0);
const confirmLeave = () => !hasUnsaved.value || window.confirm('You have unsaved edits. Leave and discard them?');
onBeforeRouteLeave(() => confirmLeave());
onBeforeRouteUpdate((to, from) => (to.path === from.path ? true : confirmLeave()));
function onBeforeUnload(e: BeforeUnloadEvent) {
  if (!hasUnsaved.value) return;
  e.preventDefault();
  e.returnValue = '';
}
onMounted(() => window.addEventListener('beforeunload', onBeforeUnload));
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload));

const codeChecks = [
  { name: 'Extraction', desc: 'First name and company match the expected values.' },
  { name: 'Lead label', desc: "Matches the test case’s expected hot, warm or cold score." },
  { name: 'Channel', desc: "Matches the expected channel, including none for an unsubscribe." },
  { name: 'Reply rules', desc: 'Greets by first name, under 80 words, booking link, no pricing, required mentions.' },
];

// Test cases filtering
const DIFFS: TestCase['difficulty'][] = ['easy', 'medium', 'hard'];
const DIFF_CLASS: Record<TestCase['difficulty'], string> = { easy: 'pass', medium: 'warn', hard: 'fail' };
const SCORE_CLASS: Record<string, string> = { hot: 'fail', warm: 'warn', cold: 'on' };
const q = ref('');
const diff = ref('');
const score = ref('');
const open = ref<Record<string, boolean>>({});
const scores = computed(() => [...new Set((s.value?.testCases ?? []).map((l) => l.expected.score))]);
const filtering = computed(() => !!(q.value.trim() || diff.value || score.value));
const haystack = (l: TestCase) =>
  [l.id, l.title, l.input, l.difficulty, l.expected.company, l.expected.score, l.expected.channel, ...l.expected.name, ...(l.expected.reply.mustMention ?? [])]
    .join(' ')
    .toLowerCase();
const shown = computed(() => {
  const term = q.value.trim().toLowerCase();
  return (s.value?.testCases ?? []).filter(
    (l) => (!diff.value || l.difficulty === diff.value) && (!score.value || l.expected.score === score.value) && (!term || haystack(l).includes(term)),
  );
});
function reset() {
  q.value = '';
  diff.value = '';
  score.value = '';
}

// New dataset entry. The form owns its draft; nothing is written until Save.
const adding = ref(false);
const entryBusy = ref(false);
const added = ref<{ id: string; title: string } | null>(null);
const addBtn = ref<HTMLButtonElement | null>(null);
const entryForm = ref<InstanceType<typeof TestCaseForm> | null>(null);
function toggleAdd() {
  if (entryBusy.value) return;
  if (adding.value) return entryForm.value?.cancel(); // confirms when dirty, then emits close
  added.value = null;
  adding.value = true;
}
async function closeAdd() {
  entryBusy.value = false;
  adding.value = false;
  await nextTick();
  addBtn.value?.focus();
}
async function onEntrySaved(next: Dataset, entry: TestCase) {
  entryBusy.value = false;
  applyDataset(next);
  adding.value = false;
  reset();
  added.value = { id: entry.id, title: entry.title };
  await nextTick();
  const card = document.getElementById(`case-${entry.id}`);
  if (card) {
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    card.focus({ preventScroll: true });
  } else addBtn.value?.focus();
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
</script>

<style scoped>
.head h1 { margin: 6px 0 2px; }
.dataset-overview { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 14px; }
.dataset-jump { color: var(--accent); font-size: 13px; font-weight: 600; margin-left: auto; }
#src-h { scroll-margin-top: 130px; }
.sources { grid-template-columns: 1fr; gap: 10px; }
.subtitle { margin: 0; font-size: 16px; font-weight: 600; color: var(--muted); }
.lede { font-size: 14.5px; margin: 8px 0 0; max-width: 680px; }
.note { font-size: 12.5px; margin: 10px 0 12px; }
.small-mono { font-size: 11.5px; overflow-wrap: anywhere; }

/* Scoring */
.scoring { display: grid; grid-template-columns: 2fr 1fr; box-shadow: none; }
.score-code, .score-judge { padding: 16px 18px; min-width: 0; }
.score-judge { border-left: 1px dashed var(--border); }
.score-judge p { margin: 8px 0 0; font-size: 13px; }
.score-h { display: flex; gap: 8px; align-items: center; font-size: 12.5px; }
.checks { list-style: none; margin: 10px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 8px 20px; }
.checks li { display: grid; gap: 1px; font-size: 13px; }

/* Filters */
.filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; padding: 12px 16px; box-shadow: none; }
.field { display: grid; gap: 4px; min-width: 0; }
.field.grow { flex: 1 1 240px; }
.field label { font-size: 12px; font-weight: 600; color: var(--muted); }
.field input, .field select {
  font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--border);
  border-radius: 10px; padding: 7px 10px; min-width: 0; width: 100%;
}
.count { font-size: 12.5px; margin: 8px 0 12px; }
.head-text { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; min-width: 0; }
.ok { margin: 0; font-size: 13px; color: var(--pass); font-weight: 500; }
.ok.shown { margin-bottom: 10px; }
.testCase.fresh { border-color: var(--accent); }
.testCase:focus-visible, .testCase.fresh:focus { outline: 2px solid var(--accent); outline-offset: 2px; }
.empty, .state { padding: 28px 22px; display: grid; gap: 10px; justify-items: start; }
.empty p, .state p { margin: 0; }

/* TestCase cards */
.testCases { grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); }
.testCase { padding: 16px 18px; display: grid; gap: 10px; align-content: start; min-width: 0; }
.testCase-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.testCase-top h3 { min-width: 0; }
.io { border-radius: 10px; padding: 10px 12px; min-width: 0; }
.io.in { background: var(--surface-2); }
.io.out { border: 1px solid var(--pass); background: var(--pass-soft); }
.io-h { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
.io.out .io-h { color: var(--pass); }
.text { white-space: pre-wrap; overflow-wrap: anywhere; font-family: inherit; font-size: 13px; margin: 0; color: var(--text); }
.text.clamp { display: -webkit-box; -webkit-line-clamp: 4; line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.link { background: none; border: 0; padding: 4px 0 0; color: var(--accent); font-weight: 500; font-size: 12.5px; }
.link:hover { text-decoration: underline; }
.exp { margin: 0; display: grid; gap: 6px; }
.exp > div { display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: baseline; font-size: 13px; }
.exp dt { color: var(--muted); }
.exp dd { margin: 0; min-width: 0; overflow-wrap: anywhere; font-weight: 500; }
.mentions { gap: 4px; }
.mentions .chip { white-space: normal; }

/* Focus */
.link:focus-visible, .btn:focus-visible, .disclosure summary:focus-visible, .field input:focus-visible, .field select:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 2px;
}

@media (max-width: 720px) {
  .scoring { grid-template-columns: 1fr; }
  .score-judge { border-left: 0; border-top: 1px dashed var(--border); }
  .filters .field:not(.grow) { flex: 1 1 130px; }
  .filters .btn { flex: 1 1 100%; }
  .section-head > .btn { flex: 1 1 100%; }
  .exp > div { grid-template-columns: 1fr; gap: 0; }
}
</style>
