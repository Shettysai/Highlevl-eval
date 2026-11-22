<template>
  <main class="page" v-if="s">
    <div class="eyebrow">Task suite · read-only, defined in suites/{{ s.id }}/</div>
    <h1>{{ s.name }}</h1>
    <p class="muted lede">{{ s.description }}</p>

    <!-- Levers matrix -->
    <section class="section">
      <div class="section-head"><h2>Configurations</h2><span class="muted">Each column is one Hermes setup. Change one lever at a time to see its effect.</span></div>
      <div class="card table-wrap">
        <table class="levers">
          <thead>
            <tr>
              <th>Lever</th>
              <th v-for="(c, i) in s.configs" :key="c.id"><span class="sw" :style="{ background: CONFIG_COLORS[i % 5] }" />{{ c.name }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Model</td>
              <td v-for="c in s.configs" :key="c.id"><span class="chip on mono">{{ c.model }}</span></td>
            </tr>
            <tr>
              <td>Skill</td>
              <td v-for="c in s.configs" :key="c.id">
                <span v-if="c.skills.length" class="chip on">{{ c.skills.map((x) => x.split('/').pop()).join(', ') }} · {{ c.skillMode === 'discover' ? 'installed' : 'preloaded' }}</span>
                <span v-else class="faint">—</span>
              </td>
            </tr>
            <tr>
              <td>Memory</td>
              <td v-for="c in s.configs" :key="c.id"><span v-if="c.memory" class="chip on">seeded</span><span v-else class="faint">—</span></td>
            </tr>
            <tr>
              <td>Tools</td>
              <td v-for="c in s.configs" :key="c.id" class="mono muted">{{ c.toolsets.join(', ') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Scoring -->
    <section class="section">
      <div class="section-head"><h2>How each run is scored</h2><span class="muted">Code checks decide pass/fail. The judge is shown beside them, never mixed in.</span></div>
      <div class="grid scoring">
        <div v-for="c in scoring" :key="c.name" class="card card-pad sc" :class="c.kind">
          <span class="chip" :class="c.kind === 'code' ? 'pass' : 'on'">{{ c.kind }}</span>
          <h3>{{ c.name }}</h3>
          <p class="muted">{{ c.desc }}</p>
        </div>
      </div>
    </section>

    <!-- Tasks -->
    <section class="section">
      <div class="section-head"><h2>Tasks</h2><span class="muted">{{ s.leads.length }} leads with expected answers</span></div>
      <div class="grid leads">
        <div v-for="l in s.leads" :key="l.id" class="card card-pad lead">
          <div class="row" style="justify-content: space-between">
            <h3>{{ l.title }}</h3>
            <span class="chip" :class="{ easy: 'pass', medium: 'warn', hard: 'fail' }[l.difficulty]">{{ l.difficulty }}</span>
          </div>
          <pre class="text">{{ l.lead }}</pre>
          <div class="row exp">
            <span class="chip">{{ l.expected.name.join(' / ') }}</span>
            <span class="chip">{{ l.expected.company }}</span>
            <span class="chip" :class="{ hot: 'fail', warm: 'warn', cold: 'on' }[l.expected.score]">{{ l.expected.score }}</span>
            <span class="chip">{{ l.expected.channel }}</span>
            <span class="chip" v-if="!l.expected.reply.send">no reply</span>
            <span class="chip" v-for="m in l.expected.reply.mustMention ?? []" :key="m">mentions {{ m }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Prompt, skill, memory -->
    <section class="section grid files">
      <div class="card card-pad">
        <h2>Task prompt</h2>
        <p class="muted small">Same for every configuration.</p>
        <pre class="code">{{ s.prompt }}</pre>
      </div>
      <div class="card card-pad" v-for="(body, name) in s.skillFiles" :key="name">
        <h2>Skill · {{ name }}</h2>
        <p class="muted small">Copied into the run's Hermes home only when the configuration uses it.</p>
        <pre class="code">{{ body }}</pre>
      </div>
      <div class="card card-pad" v-if="s.memorySeed">
        <h2>Memory seed</h2>
        <p class="muted small">Written to MEMORY.md in the run's Hermes home when memory is on.</p>
        <pre class="code">{{ s.memorySeed }}</pre>
      </div>
    </section>
  </main>
  <main v-else class="page muted">Loading…</main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api, CONFIG_COLORS, Suite } from '../api';

const props = defineProps<{ id?: string }>();
const s = ref<Suite | null>(null);
onMounted(async () => {
  const id = props.id || (await api.suites())[0]?.id;
  if (id) s.value = await api.suite(id);
});

const scoring = [
  { kind: 'code', name: 'Extraction', desc: 'First name and company match the expected values.' },
  { kind: 'code', name: 'Lead label', desc: 'hot / warm / cold matches the label the agency rules give.' },
  { kind: 'code', name: 'Channel', desc: 'Respects how the lead asked to be contacted, or none for an unsubscribe.' },
  { kind: 'code', name: 'Reply rules', desc: 'Greets by first name, under 80 words, booking link, no pricing, required names.' },
  { kind: 'judge', name: 'Reply quality', desc: 'Claude rates 1–5: answers the lead’s need, professional, nothing invented.' },
];
</script>

<style scoped>
h1 { margin: 6px 0; }
.lede { font-size: 15px; margin: 0; max-width: 680px; }
.levers td:first-child { font-weight: 600; color: var(--muted); width: 110px; }
.levers th, .levers td { padding: 12px 16px; }
.sw { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 6px; }
.scoring { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.sc { display: grid; gap: 6px; align-content: start; }
.sc.judge { border-style: dashed; }
.sc p { margin: 0; font-size: 13px; }
.sc .chip { justify-self: start; text-transform: uppercase; font-size: 10.5px; letter-spacing: 0.06em; }
.leads { grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); }
.lead { display: grid; gap: 10px; align-content: start; }
.text { white-space: pre-wrap; font-family: inherit; font-size: 13px; margin: 0; padding: 10px 12px; background: var(--surface-2); border-radius: 8px; color: var(--muted); }
.exp { gap: 6px; }
.files { grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); align-items: start; }
.small { font-size: 12.5px; margin: 4px 0 10px; }
.code { white-space: pre-wrap; word-break: break-word; margin: 0; padding: 12px; background: var(--surface-2); border-radius: 10px; max-height: 420px; overflow: auto; }
@media (max-width: 720px) { .leads, .files { grid-template-columns: 1fr; } }
</style>
