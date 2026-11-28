<template>
  <form class="card entry" :aria-busy="busy" :aria-labelledby="ids.h" novalidate @submit.prevent="save">
    <div class="entry-head">
      <h3 :id="ids.h">New test case</h3>
      <p class="muted small">
        Fields with <span class="req" aria-hidden="true">*</span><span class="sr">an asterisk</span> are required.
        Nothing is saved until you select Save test case.
      </p>
    </div>

    <div v-if="showSummary" ref="summaryEl" class="alert fail" tabindex="-1" :aria-labelledby="ids.sum">
      <p :id="ids.sum"><strong>Fix {{ errorList.length }} {{ errorList.length === 1 ? 'problem' : 'problems' }} to save this test case.</strong></p>
      <ul>
        <li v-for="e in errorList" :key="e.key">
          <a :href="`#${fid(e.key)}`" @click.prevent="focusField(e.key)">{{ e.msg }}</a>
        </li>
      </ul>
    </div>

    <div v-if="serverError" ref="serverEl" class="alert fail" role="alert" tabindex="-1">
      <p><strong>Not saved.</strong> {{ serverError }}</p>
      <p class="muted">Your entries are kept. Fix the problem, then select Save test case again.</p>
    </div>

    <fieldset class="wrap" :disabled="busy">
      <!-- Scenario -->
      <fieldset class="group">
        <legend>Scenario</legend>
        <div class="cols scenario">
          <div class="field">
            <div class="label-row">
              <label :for="fid('title')">Title <span class="req" aria-hidden="true">*</span></label>
              <span class="counter num" :class="{ over: f.title.trim().length > MAX.title }">{{ f.title.trim().length }} / {{ MAX.title }}</span>
            </div>
            <input
              :id="fid('title')"
              ref="titleEl"
              v-model="f.title"
              type="text"
              required
              autocomplete="off"
              placeholder="Example: Asks for a call, no budget given"
              v-bind="aria('title')"
            />
            <p v-if="err('title')" :id="eid('title')" class="invalid">{{ err('title') }}</p>
          </div>
          <div class="field">
            <label :for="fid('difficulty')">Difficulty <span class="req" aria-hidden="true">*</span></label>
            <select :id="fid('difficulty')" v-model="f.difficulty" required>
              <option v-for="d in DIFFS" :key="d" :value="d">{{ cap(d) }}</option>
            </select>
          </div>
        </div>
      </fieldset>

      <!-- Input -->
      <fieldset class="group in">
        <legend>Input</legend>
        <div class="field">
          <div class="label-row">
            <label :for="fid('input')">Original submission <span class="req" aria-hidden="true">*</span></label>
            <span class="counter num" :class="{ over: f.input.length > MAX.input }">{{ f.input.length.toLocaleString() }} / {{ MAX.input.toLocaleString() }}</span>
          </div>
          <textarea :id="fid('input')" v-model="f.input" rows="8" required v-bind="aria('input', 'hint')" />
          <p :id="hid('input')" class="muted hint">Paste the customer's message as received. The text is saved exactly, including spaces and line breaks.</p>
          <p v-if="err('input')" :id="eid('input')" class="invalid">{{ err('input') }}</p>
        </div>
      </fieldset>

      <!-- Expected output -->
      <fieldset class="group out">
        <legend>Expected output</legend>
        <div class="cols">
          <div class="field">
            <label :for="fid('names')">Accepted first names <span class="req" aria-hidden="true">*</span></label>
            <textarea :id="fid('names')" v-model="f.names" rows="2" class="short" required placeholder="Jim, James" v-bind="aria('names', 'hint')" />
            <p :id="hid('names')" class="muted hint">Separate names with commas or new lines. The agent passes if it extracts any one of them. Up to {{ MAX.names }}.</p>
            <p v-if="names.length" class="preview">
              <span class="muted">Saved as:</span>
              <span v-for="n in names" :key="n" class="chip">{{ n }}</span>
            </p>
            <p v-if="err('names')" :id="eid('names')" class="invalid">{{ err('names') }}</p>
          </div>
          <div class="field">
            <div class="label-row">
              <label :for="fid('company')">Company <span class="req" aria-hidden="true">*</span></label>
              <span class="counter num" :class="{ over: f.company.trim().length > MAX.company }">{{ f.company.trim().length }} / {{ MAX.company }}</span>
            </div>
            <input :id="fid('company')" v-model="f.company" type="text" required autocomplete="off" v-bind="aria('company')" />
            <p v-if="err('company')" :id="eid('company')" class="invalid">{{ err('company') }}</p>
          </div>
          <div class="field">
            <label :for="fid('score')">Lead score <span class="req" aria-hidden="true">*</span></label>
            <select :id="fid('score')" v-model="f.score" required v-bind="aria('score')">
              <option value="" disabled>Select a score</option>
              <option v-for="sc in SCORES" :key="sc" :value="sc">{{ cap(sc) }}</option>
            </select>
            <p v-if="err('score')" :id="eid('score')" class="invalid">{{ err('score') }}</p>
          </div>
          <div class="field">
            <label :for="fid('channel')">Contact channel <span class="req" aria-hidden="true">*</span></label>
            <select :id="fid('channel')" v-model="f.channel" required v-bind="aria('channel')">
              <option value="" disabled>Select a channel</option>
              <option v-for="c in CHANNELS" :key="c.v" :value="c.v">{{ c.label }}</option>
            </select>
            <p v-if="err('channel')" :id="eid('channel')" class="invalid">{{ err('channel') }}</p>
          </div>
        </div>

        <fieldset class="field reply" :aria-describedby="`${hid('reply')}${err('reply') ? ` ${eid('reply')}` : ''}`">
          <legend class="sub">Reply <span class="req" aria-hidden="true">*</span></legend>
          <div class="radios">
            <label class="radio" :class="{ off: f.channel === 'none' }">
              <input :id="fid('reply')" v-model="f.reply" type="radio" :name="ids.reply" value="send" :disabled="f.channel === 'none'" />
              Send a reply
            </label>
            <label class="radio">
              <input v-model="f.reply" type="radio" :name="ids.reply" value="none" />
              No reply
            </label>
          </div>
          <p :id="hid('reply')" class="muted hint">
            <template v-if="f.channel === 'none'">Channel none means the agent must not reply.</template>
            <template v-else>There is no field for exact reply text. The shared reply rules check it: greets by first name, under 80 words, booking link, no pricing, and any required mentions.</template>
          </p>
          <p v-if="err('reply')" :id="eid('reply')" class="invalid">{{ err('reply') }}</p>
        </fieldset>

        <div v-if="f.reply === 'send'" class="field">
          <label :for="fid('mentions')">Required mentions <span class="faint">(optional)</span></label>
          <textarea :id="fid('mentions')" v-model="f.mentions" rows="2" class="short" placeholder="Saturday, roof inspection" v-bind="aria('mentions', 'hint')" />
          <p :id="hid('mentions')" class="muted hint">Words or phrases the reply must contain. Separate with commas or new lines. Up to {{ MAX.mentions }}.</p>
          <p v-if="mentions.length" class="preview">
            <span class="muted">Saved as:</span>
            <span v-for="m in mentions" :key="m" class="chip">{{ m }}</span>
          </p>
          <p v-if="err('mentions')" :id="eid('mentions')" class="invalid">{{ err('mentions') }}</p>
        </div>

        <p class="muted hint">The agent's reason is free text. No check uses it.</p>
      </fieldset>
    </fieldset>

    <div class="actions">
      <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Save test case' }}</button>
      <button class="btn" type="button" :disabled="busy" @click="cancel">Cancel</button>
    </div>
  </form>
</template>

<script lang="ts">
let seq = 0;
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { api, CreateTestCaseInput, TestCase, Dataset } from '../api';

type Key = 'title' | 'input' | 'names' | 'company' | 'score' | 'channel' | 'reply' | 'mentions';
const ORDER: Key[] = ['title', 'input', 'names', 'company', 'score', 'channel', 'reply', 'mentions'];
const MAX = { title: 160, input: 20000, names: 10, name: 100, company: 200, mentions: 20, mention: 160 };
const DIFFS: TestCase['difficulty'][] = ['easy', 'medium', 'hard'];
const SCORES = ['hot', 'warm', 'cold'] as const;
const CHANNELS = [
  { v: 'email', label: 'Email' },
  { v: 'phone', label: 'Phone' },
  { v: 'sms', label: 'SMS' },
  { v: 'none', label: 'None (do not contact)' },
] as const;

const props = defineProps<{ datasetId: string }>();
const emit = defineEmits<{ saved: [dataset: Dataset, entry: TestCase]; close: []; dirty: [dirty: boolean]; busy: [busy: boolean] }>();

const uid = `def-${++seq}`;
const ids = { h: `${uid}-h`, sum: `${uid}-sum`, reply: `${uid}-reply` };
const fid = (k: Key | 'difficulty') => `${uid}-${k}`;
const hid = (k: Key) => `${uid}-${k}-hint`;
const eid = (k: Key) => `${uid}-${k}-err`;

const f = reactive({
  title: '',
  difficulty: 'medium' as TestCase['difficulty'],
  input: '',
  names: '',
  company: '',
  score: '',
  channel: '',
  reply: '' as '' | 'send' | 'none',
  mentions: '',
});

const busy = ref(false);
const attempted = ref(false);
const serverError = ref<string | null>(null);
const titleEl = ref<HTMLInputElement | null>(null);
const summaryEl = ref<HTMLElement | null>(null);
const serverEl = ref<HTMLElement | null>(null);

// Split on commas or new lines, trim, drop empties, dedupe case-insensitively.
function parseList(raw: string) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\n,]/)) {
    const v = part.trim();
    const k = v.toLowerCase();
    if (v && !seen.has(k)) {
      seen.add(k);
      out.push(v);
    }
  }
  return out;
}
const names = computed(() => parseList(f.names));
const mentions = computed(() => parseList(f.mentions));

watch(
  () => f.channel,
  (c) => {
    if (c === 'none') f.reply = 'none';
  },
);

const errors = computed(() => {
  const e: Partial<Record<Key, string>> = {};
  const title = f.title.trim();
  if (!title) e.title = 'Enter a title.';
  else if (title.length > MAX.title) e.title = `Shorten the title to ${MAX.title} characters or fewer.`;

  if (!f.input.trim()) e.input = 'Enter the original submission.';
  else if (f.input.length > MAX.input) e.input = `Shorten the submission by ${(f.input.length - MAX.input).toLocaleString()} characters.`;

  if (!names.value.length) e.names = 'Enter at least one accepted first name.';
  else if (names.value.length > MAX.names) e.names = `Use ${MAX.names} first names or fewer.`;
  else if (names.value.some((n) => n.length > MAX.name)) e.names = `Keep each first name to ${MAX.name} characters or fewer.`;

  const company = f.company.trim();
  if (!company) e.company = 'Enter the company.';
  else if (company.length > MAX.company) e.company = `Shorten the company to ${MAX.company} characters or fewer.`;

  if (!f.score) e.score = 'Select a lead score.';
  if (!f.channel) e.channel = 'Select a contact channel.';

  if (!f.reply) e.reply = 'Select Send a reply or No reply.';
  else if (f.reply === 'send' && f.channel === 'none') e.reply = 'Select No reply. Channel none cannot send a reply.';

  if (f.reply === 'send') {
    if (mentions.value.length > MAX.mentions) e.mentions = `Use ${MAX.mentions} required mentions or fewer.`;
    else if (mentions.value.some((m) => m.length > MAX.mention)) e.mentions = `Keep each mention to ${MAX.mention} characters or fewer.`;
  }
  return e;
});
const errorList = computed(() => ORDER.filter((k) => errors.value[k]).map((k) => ({ key: k, msg: errors.value[k] as string })));
const showSummary = computed(() => attempted.value && errorList.value.length > 0);
const err = (k: Key) => (attempted.value ? errors.value[k] ?? '' : '');
function aria(k: Key, hint?: 'hint') {
  const by = [hint ? hid(k) : '', err(k) ? eid(k) : ''].filter(Boolean).join(' ');
  return { 'aria-invalid': !!err(k), 'aria-describedby': by || undefined };
}

const dirty = computed(
  () => !!(f.title || f.input || f.names || f.company || f.score || f.channel || f.reply || f.mentions) || f.difficulty !== 'medium',
);
watch(dirty, (d) => emit('dirty', d), { immediate: true });
watch(busy, (b) => emit('busy', b));
onMounted(() => titleEl.value?.focus());
onBeforeUnmount(() => {
  if (dirty.value) emit('dirty', false);
  if (busy.value) emit('busy', false);
});

function focusField(k: Key) {
  document.getElementById(fid(k))?.focus();
}

async function save() {
  if (busy.value) return;
  attempted.value = true;
  serverError.value = null;
  if (errorList.value.length) {
    await nextTick();
    summaryEl.value?.focus();
    return;
  }
  const send = f.reply === 'send';
  const must = send ? mentions.value : [];
  const body: CreateTestCaseInput = {
    title: f.title.trim(),
    difficulty: f.difficulty,
    input: f.input,
    expected: {
      name: names.value,
      company: f.company.trim(),
      score: f.score,
      channel: f.channel,
      reply: must.length ? { send, mustMention: must } : { send },
    },
  };
  busy.value = true;
  try {
    const res = await api.addTestCase(props.datasetId, body);
    emit('saved', res.dataset, res.entry);
  } catch (e) {
    serverError.value = e instanceof Error ? e.message : String(e);
    busy.value = false;
    await nextTick();
    serverEl.value?.focus();
    return;
  }
  busy.value = false;
}

function cancel() {
  if (busy.value) return;
  if (dirty.value && !window.confirm('Discard this new test case? Your entries will be lost.')) return;
  emit('close');
}

defineExpose({ cancel });

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
</script>

<style scoped>
.entry { box-shadow: none; padding: 16px 18px; display: grid; gap: 14px; min-width: 0; margin-bottom: 12px; border-color: var(--accent); }
.entry-head { display: grid; gap: 2px; }
.entry-head p { margin: 0; }
.small { font-size: 12.5px; }
.req { color: var(--fail); font-weight: 600; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.wrap { border: 0; margin: 0; padding: 0; display: grid; gap: 12px; min-width: 0; }
.group { border: 1px solid var(--border); border-radius: 10px; margin: 0; padding: 10px 12px 12px; display: grid; gap: 12px; min-width: 0; }
.group.in { background: var(--surface-2); border-color: transparent; }
.group.out { border-color: var(--pass); background: var(--pass-soft); }
.group > legend { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); padding: 0 4px; }
.group.in > legend { background: var(--surface-2); border-radius: 6px; }
.group.out > legend { color: var(--pass); }
.cols { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.cols.scenario { grid-template-columns: minmax(0, 1fr) minmax(0, 180px); }

.field { display: grid; gap: 4px; min-width: 0; align-content: start; }
.field label, .sub { font-size: 12px; font-weight: 600; color: var(--muted); }
.label-row { display: flex; align-items: baseline; gap: 8px; }
.counter { margin-left: auto; font-size: 11.5px; color: var(--faint); }
.counter.over { color: var(--fail); font-weight: 600; }
.field input[type='text'], .field select, .field textarea {
  font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--border);
  border-radius: 10px; padding: 7px 10px; min-width: 0; width: 100%;
}
.field textarea { resize: vertical; line-height: 1.5; font-size: 13px; }
.field textarea.short { min-height: 0; }
[aria-invalid='true'] { border-color: var(--fail) !important; }
.wrap:disabled input, .wrap:disabled select, .wrap:disabled textarea { opacity: 0.7; }
.hint { font-size: 12px; margin: 0; }
.invalid { font-size: 12.5px; margin: 0; color: var(--fail); font-weight: 500; }
.preview { margin: 2px 0 0; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; font-size: 12px; }
.preview .chip { white-space: normal; overflow-wrap: anywhere; }

.reply { border: 0; margin: 0; padding: 0; }
.reply > legend { padding: 0; margin-bottom: 4px; }
.radios { display: flex; flex-wrap: wrap; gap: 8px; }
.field .radio {
  display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border: 1px solid var(--border);
  border-radius: 10px; background: var(--surface); color: var(--text); font-weight: 500; font-size: 13px; cursor: pointer;
}
.radio:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
.radio.off { opacity: 0.5; cursor: not-allowed; }
.radio input { margin: 0; accent-color: var(--accent); }

.alert { border-radius: 10px; padding: 10px 12px; display: grid; gap: 6px; font-size: 13px; background: var(--fail-soft); border: 1px solid var(--fail); }
.alert p, .alert ul { margin: 0; }
.alert ul { padding-left: 18px; display: grid; gap: 2px; }
.alert a { color: var(--fail); text-decoration: underline; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

.btn:focus-visible, .alert:focus, .alert a:focus-visible, .field input:focus-visible, .field select:focus-visible, .field textarea:focus-visible, .radio:has(input:focus-visible) {
  outline: 2px solid var(--accent); outline-offset: 2px;
}

@media (max-width: 720px) {
  .entry { padding: 14px; }
  .cols.scenario { grid-template-columns: 1fr; }
  .actions .btn { flex: 1 1 140px; }
}
</style>
