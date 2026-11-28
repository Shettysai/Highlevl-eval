<template>
  <div ref="root" class="mp" :class="{ open, invalid }">
    <input
      :id="id"
      ref="input"
      class="mp-input mono"
      type="text"
      role="combobox"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      :value="modelValue"
      :disabled="disabled"
      :placeholder="placeholder"
      aria-autocomplete="list"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="open && active >= 0 ? optId(active) : undefined"
      :aria-invalid="invalid || undefined"
      :aria-describedby="describedby"
      @input="onInput"
      @keydown="onKey"
      @click="openList(false)"
    />
    <button
      type="button"
      class="mp-toggle"
      tabindex="-1"
      :disabled="disabled"
      :aria-label="open ? 'Hide models' : 'Show models'"
      @mousedown.prevent
      @click="open ? close() : (openList(false), input?.focus())"
    >
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    <ul v-show="open" :id="listId" ref="list" class="mp-list" role="listbox" :aria-label="`${label} options`">
      <li
        v-for="(item, i) in items"
        :id="optId(i)"
        :key="(item.custom ? 'custom:' : '') + item.value"
        role="option"
        class="mp-opt"
        :class="{ active: i === active, custom: item.custom }"
        :aria-selected="item.value === modelValue.trim()"
        @mousedown.prevent
        @mousemove="active = i"
        @click="select(item.value)"
      >
        <template v-if="item.custom">
          <span>Use custom ID <span class="mono">{{ item.value }}</span></span>
        </template>
        <template v-else>
          <span class="mono mp-val">{{ item.value }}</span>
          <span v-if="badges[item.value]" class="mp-badge">{{ badges[item.value] }}</span>
        </template>
      </li>
      <li v-if="!items.length" class="mp-empty" role="presentation">No matching models. Type a full model ID.</li>
      <li v-if="hidden > 0" class="mp-empty" role="presentation">{{ hidden }} more. Keep typing to narrow the list.</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = withDefaults(defineProps<{
  id: string;
  modelValue: string;
  options: string[];
  label?: string;
  badges?: Record<string, string>;
  invalid?: boolean;
  disabled?: boolean;
  describedby?: string;
  placeholder?: string;
}>(), { label: 'Model', badges: () => ({}), invalid: false, disabled: false, describedby: undefined, placeholder: 'Search or type a model ID' });

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();

const MAX_SHOWN = 100;
const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);
const open = ref(false);
const filtering = ref(false);
const active = ref(-1);
const listId = computed(() => `${props.id}-list`);
const optId = (i: number) => `${props.id}-opt-${i}`;

const matches = computed(() => {
  const q = filtering.value ? props.modelValue.trim().toLowerCase() : '';
  return q ? props.options.filter((o) => o.toLowerCase().includes(q)) : props.options;
});
const hidden = computed(() => Math.max(0, matches.value.length - MAX_SHOWN));
const items = computed(() => {
  const shown = matches.value.slice(0, MAX_SHOWN).map((value) => ({ value, custom: false }));
  const typed = props.modelValue.trim();
  if (filtering.value && typed && !props.options.includes(typed)) shown.push({ value: typed, custom: true });
  return shown;
});

function openList(filter: boolean) {
  if (props.disabled) return;
  filtering.value = filter;
  if (!open.value) {
    open.value = true;
    active.value = filter ? -1 : items.value.findIndex((it) => it.value === props.modelValue.trim());
  }
}
function close() {
  open.value = false;
  filtering.value = false;
  active.value = -1;
}
function select(value: string) {
  emit('update:modelValue', value);
  close();
  input.value?.focus();
}
function onInput(e: Event) {
  emit('update:modelValue', (e.target as HTMLInputElement).value);
  openList(true);
  filtering.value = true;
  active.value = -1;
}
function move(to: number) {
  const n = items.value.length;
  if (!n) return;
  active.value = (to + n) % n;
}
function onKey(e: KeyboardEvent) {
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault();
      if (!open.value) openList(false);
      else move(active.value + 1);
      break;
    case 'ArrowUp':
      e.preventDefault();
      if (!open.value) openList(false);
      else move(active.value <= 0 ? items.value.length - 1 : active.value - 1);
      break;
    case 'Home':
    case 'End':
      if (open.value && items.value.length) {
        e.preventDefault();
        active.value = e.key === 'Home' ? 0 : items.value.length - 1;
      }
      break;
    case 'Enter':
      if (open.value) {
        e.preventDefault();
        if (active.value >= 0 && items.value[active.value]) select(items.value[active.value].value);
        else close();
      }
      break;
    case 'Escape':
      if (open.value) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
      break;
    case 'Tab':
      close();
      break;
  }
}

watch(active, async (i) => {
  if (i < 0) return;
  await nextTick();
  list.value?.querySelector<HTMLElement>(`#${CSS.escape(optId(i))}`)?.scrollIntoView({ block: 'nearest' });
});

function onOutside(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) close();
}
onMounted(() => document.addEventListener('pointerdown', onOutside, true));
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true));
</script>

<style scoped>
.mp { position: relative; min-width: 0; }
.mp-input {
  width: 100%; height: 36px; padding: 0 34px 0 10px; color: var(--text); background: var(--surface);
  border: 1px solid var(--border); border-radius: 8px; font-size: 13px; transition: border-color 0.15s, box-shadow 0.15s;
}
.mp-input::placeholder { color: var(--faint); font-family: inherit; }
.mp-input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent); }
.mp.invalid .mp-input { border-color: var(--fail); }
.mp.invalid .mp-input:focus { box-shadow: 0 0 0 3px color-mix(in srgb, var(--fail) 18%, transparent); }
.mp-input:disabled { opacity: 0.6; cursor: not-allowed; }
.mp-toggle {
  position: absolute; top: 4px; right: 4px; width: 28px; height: 28px; display: grid; place-items: center;
  border: 0; border-radius: 6px; background: transparent; color: var(--muted);
}
.mp-toggle:hover:not(:disabled) { background: var(--surface-2); color: var(--text); }
.mp.open .mp-toggle svg { transform: rotate(180deg); }
.mp-list {
  position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; right: 0; max-height: 260px; overflow-y: auto;
  margin: 0; padding: 4px; list-style: none; background: var(--surface); border: 1px solid var(--border); border-radius: 10px;
  box-shadow: 0 8px 28px rgba(20, 24, 36, 0.16);
}
.mp-opt {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 9px; border-radius: 6px;
  cursor: pointer; font-size: 13px; min-width: 0;
}
.mp-opt.active { background: var(--accent-soft); }
.mp-opt[aria-selected='true'] .mp-val { color: var(--accent); font-weight: 600; }
.mp-opt.custom { color: var(--accent); border-top: 1px solid var(--border); border-radius: 0 0 6px 6px; }
.mp-val { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-badge { flex: none; font-size: 10.5px; font-weight: 600; color: var(--pass); background: var(--pass-soft); padding: 1px 7px; border-radius: 999px; }
.mp-empty { padding: 8px 9px; font-size: 12.5px; color: var(--muted); }
</style>
