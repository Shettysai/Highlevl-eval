<template>
  <details class="card disclosure" :open="open" @toggle="onToggle">
    <summary>
      {{ title }}
      <span class="faint">· {{ meta }}</span>
      <span v-if="dirty" class="chip warn state-chip">Unsaved changes</span>
      <span v-else-if="editing" class="chip state-chip">Editing</span>
    </summary>

    <div class="body">
      <p v-if="$slots.default" class="muted when"><slot /></p>

      <template v-if="!editing">
        <pre v-if="content !== null && content !== ''" class="code">{{ content }}</pre>
        <p v-else-if="content === ''" class="muted empty">The {{ noun }} is empty.</p>
        <p v-else class="muted empty">No {{ noun }} yet.</p>
        <p v-if="success" class="ok" role="status">Saved. Future experiments use this version.</p>
        <div class="actions">
          <button ref="editBtn" class="btn" type="button" @click="startEdit">
            {{ content === null ? `Add ${noun}` : `Edit ${noun}` }}
          </button>
        </div>
      </template>

      <form v-else class="editor" :aria-busy="busy" novalidate @submit.prevent="save">
        <div v-if="stale" class="alert warn" role="alert">
          <p><strong>The saved {{ noun }} changed after you started editing.</strong> Your draft is kept.</p>
          <details class="latest">
            <summary>Show latest saved version</summary>
            <pre v-if="content" class="code">{{ content }}</pre>
            <p v-else class="muted">{{ content === null ? `No ${noun} on the server.` : `The saved ${noun} is empty.` }}</p>
          </details>
          <div class="actions">
            <button class="btn" type="button" @click="keepDraft">Keep my draft</button>
            <button class="btn" type="button" @click="useLatest">Discard draft, use latest</button>
          </div>
        </div>

        <div class="label-row">
          <label :for="ids.ta">{{ fieldLabel }}</label>
          <span v-if="markdown" class="chip md">Markdown</span>
          <span :id="ids.count" class="counter num" :class="{ over: tooLong }">
            {{ draft.length.toLocaleString() }} / {{ MAX.toLocaleString() }}
          </span>
        </div>
        <textarea
          :id="ids.ta"
          ref="ta"
          v-model="draft"
          :rows="rows"
          spellcheck="false"
          :readonly="busy"
          :aria-invalid="invalid ? 'true' : 'false'"
          :aria-describedby="`${ids.hint} ${ids.count} ${ids.msg}`"
        />
        <p :id="ids.hint" class="muted hint">
          Future experiments use the saved text. Running and completed experiments keep the inputs they started with.
        </p>
        <p :id="ids.msg" class="invalid" aria-live="polite">{{ invalid }}</p>

        <div v-if="error" class="alert fail" role="alert">
          <p><strong>Not saved.</strong> {{ error }}</p>
          <p class="muted">Your draft is kept. If someone else changed this file, reload the latest version to compare.</p>
          <div class="actions">
            <button class="btn" type="button" :disabled="reloading" @click="reloadLatest">
              {{ reloading ? 'Loading…' : 'Reload latest' }}
            </button>
          </div>
        </div>
        <p v-if="notice" class="muted" role="status">{{ notice }}</p>

        <div class="actions">
          <button class="btn btn-primary" type="submit" :disabled="!canSave">{{ busy ? 'Saving…' : 'Save' }}</button>
          <button class="btn" type="button" :disabled="busy" @click="cancel">Cancel</button>
          <span v-if="!changed && !busy" class="muted small">No changes yet.</span>
          <span v-else-if="stale" class="muted small">Choose an option above to continue.</span>
        </div>
      </form>
    </div>
  </details>
</template>

<script lang="ts">
let seq = 0;
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { api, Dataset, DatasetContentUpdate } from '../api';

const MAX = 50000;

const props = defineProps<{
  datasetId: string;
  kind: DatasetContentUpdate['kind'];
  skill?: string;
  title: string;
  noun: string;
  content: string | null;
  markdown?: boolean;
}>();
const emit = defineEmits<{ updated: [dataset: Dataset]; dirty: [dirty: boolean] }>();

const uid = `sce-${++seq}`;
const ids = { ta: `${uid}-ta`, count: `${uid}-count`, hint: `${uid}-hint`, msg: `${uid}-msg` };

const open = ref(false);
const editing = ref(false);
const draft = ref('');
const original = ref<string | null>(null); // server value when the edit began
const busy = ref(false);
const reloading = ref(false);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);
const success = ref(false);
const ta = ref<HTMLTextAreaElement | null>(null);
const editBtn = ref<HTMLButtonElement | null>(null);

const fieldLabel = computed(() => `${props.noun.charAt(0).toUpperCase()}${props.noun.slice(1)} text`);
const meta = computed(() => (props.content === null ? 'Not set' : `${props.content.split('\n').length} lines`));
const rows = computed(() => Math.min(32, Math.max(10, draft.value.split('\n').length + 1)));

const changed = computed(() => (original.value === null ? draft.value.length > 0 : draft.value !== original.value));
const dirty = computed(() => editing.value && changed.value);
const stale = computed(() => editing.value && !busy.value && props.content !== original.value);
const tooLong = computed(() => draft.value.length > MAX);
const invalid = computed(() => {
  if (!editing.value) return '';
  if (tooLong.value) return `Too long. Remove ${(draft.value.length - MAX).toLocaleString()} characters.`;
  if (props.kind !== 'memory' && !draft.value.trim()) return `The ${props.noun} cannot be empty.`;
  return '';
});
const canSave = computed(() => editing.value && changed.value && !invalid.value && !stale.value && !busy.value && !reloading.value);

watch(dirty, (d) => emit('dirty', d));
onBeforeUnmount(() => {
  if (dirty.value) emit('dirty', false);
});

function onToggle(e: Event) {
  open.value = (e.target as HTMLDetailsElement).open;
}

async function startEdit() {
  original.value = props.content;
  draft.value = props.content ?? '';
  error.value = null;
  notice.value = null;
  success.value = false;
  editing.value = true;
  open.value = true;
  await nextTick();
  ta.value?.focus();
}

async function closeEditor() {
  editing.value = false;
  draft.value = '';
  error.value = null;
  notice.value = null;
  await nextTick();
  editBtn.value?.focus();
}

function cancel() {
  if (busy.value) return;
  if (dirty.value && !window.confirm(`Discard your unsaved changes to the ${props.noun}?`)) return;
  success.value = false;
  void closeEditor();
}

async function save() {
  if (!canSave.value) return;
  busy.value = true;
  error.value = null;
  notice.value = null;
  try {
    const body: DatasetContentUpdate = { kind: props.kind, content: draft.value, originalContent: original.value };
    if (props.kind === 'skill') body.skill = props.skill;
    const next = await api.updateDatasetContent(props.datasetId, body);
    emit('updated', next);
    success.value = true;
    await closeEditor();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function reloadLatest() {
  if (reloading.value) return;
  reloading.value = true;
  notice.value = null;
  try {
    const next = await api.dataset(props.datasetId);
    emit('updated', next);
    await nextTick();
    error.value = null;
    if (props.content === original.value) notice.value = `No newer ${props.noun} found. Your draft is unchanged. You can try Save again.`;
  } catch (e) {
    notice.value = `Could not reload: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    reloading.value = false;
  }
}

// Stale edit: rebase the draft on the latest server value. The next Save overwrites it.
function keepDraft() {
  original.value = props.content;
  notice.value = `Your draft now replaces the latest saved ${props.noun} when you save.`;
}

function useLatest() {
  if (changed.value && !window.confirm(`Discard your draft and load the latest saved ${props.noun}?`)) return;
  original.value = props.content;
  draft.value = props.content ?? '';
  notice.value = null;
  void nextTick(() => ta.value?.focus());
}
</script>

<style scoped>
.disclosure { box-shadow: none; min-width: 0; }
.disclosure > summary { cursor: pointer; padding: 12px 16px; font-weight: 600; border-radius: var(--radius); }
.disclosure[open] > summary { border-bottom: 1px solid var(--border); border-radius: var(--radius) var(--radius) 0 0; }
.state-chip { margin-left: 6px; font-weight: 500; }
.body { padding: 12px 16px 16px; display: grid; gap: 10px; min-width: 0; }
.when { font-size: 13px; margin: 0; }
.code { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; padding: 12px; background: var(--surface-2); border-radius: 10px; max-height: 460px; overflow: auto; }
.empty { margin: 0; font-size: 13px; }
.ok { margin: 0; font-size: 13px; color: var(--pass); font-weight: 500; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.small { font-size: 12.5px; }

.editor { display: grid; gap: 8px; min-width: 0; }
.label-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.label-row label { font-size: 12.5px; font-weight: 600; color: var(--muted); }
.md { font-size: 11px; padding: 1px 7px; }
.counter { margin-left: auto; font-size: 12px; color: var(--muted); }
.counter.over { color: var(--fail); font-weight: 600; }
textarea {
  font-family: var(--mono); font-size: 12.5px; line-height: 1.55; color: var(--text); background: var(--surface);
  border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; width: 100%; min-height: 220px; resize: vertical;
}
textarea[aria-invalid='true'] { border-color: var(--fail); }
textarea[readonly] { opacity: 0.7; }
.hint { font-size: 12.5px; margin: 0; }
.invalid { font-size: 12.5px; margin: 0; color: var(--fail); }

.alert { border-radius: 10px; padding: 10px 12px; display: grid; gap: 8px; font-size: 13px; }
.alert p { margin: 0; }
.alert.warn { background: var(--warn-soft); border: 1px solid var(--warn); }
.alert.fail { background: var(--fail-soft); border: 1px solid var(--fail); }
.latest > summary { cursor: pointer; font-weight: 500; color: var(--accent); }
.latest .code { margin-top: 8px; max-height: 300px; }

.btn:focus-visible, .disclosure > summary:focus-visible, .latest > summary:focus-visible, textarea:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
</style>
