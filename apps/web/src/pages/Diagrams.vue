<template>
  <main class="page dg">
    <!-- shared arrowheads -->
    <svg width="0" height="0" class="defs" aria-hidden="true">
      <defs>
        <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="mk" d="M0,0 L10,5 L0,10 z" /></marker>
        <marker id="ahs" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="mk" d="M10,0 L0,5 L10,10 z" /></marker>
        <marker id="ahc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="mk core" d="M0,0 L10,5 L0,10 z" /></marker>
        <marker id="ahj" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="mk judge" d="M0,0 L10,5 L0,10 z" /></marker>
      </defs>
    </svg>

    <header class="hero">
      <div class="eyebrow">How it works</div>
      <h1>How Agent Evals works</h1>
      <p class="lede">Change one thing about a Hermes agent. Run the same 8 lead emails through both setups. Get a verdict with a 95% range: better, worse, or can't tell yet.</p>
      <div class="stats">
        <div class="stat"><b>48</b><span>runs per A/B test (8 × 2 × 3)</span></div>
        <div class="stat"><b>+33 pts</b><span>skill on vs off, range +13 to +54</span></div>
        <div class="stat"><b>0 of 24</b><span>runs opened a skill that was only installed</span></div>
        <div class="stat"><b>$0.91</b><span>total spend, 144 runs + judge</span></div>
      </div>
    </header>

    <nav class="toc" aria-label="Diagrams">
      <a v-for="s in SECTIONS" :key="s.id" :href="'#' + s.id" :class="{ on: activeSec === s.id }" @click.prevent="jump(s.id)">{{ s.label }}</a>
    </nav>

    <!-- 1. FLOW -->
    <section class="board" id="flow">
      <div class="board-head">
        <div class="bh-text">
          <div class="eyebrow">High level</div>
          <h2>From a question to a verdict</h2>
          <p>Each dot is one run. Grey runs use config A (baseline), coloured runs use config B (+ skill). Click a stage or press <kbd>←</kbd> <kbd>→</kbd>.</p>
        </div>
        <div class="controls">
          <button type="button" aria-label="Previous stage" @click="flowStep(-1)">←</button>
          <button type="button" @click="toggleFlow">{{ flowTimer ? 'Pause' : 'Play' }}</button>
          <button type="button" aria-label="Next stage" @click="flowStep(1)">→</button>
          <span class="count">{{ fi + 1 }} / {{ STAGES.length }}</span>
        </div>
      </div>
      <div class="scroll">
        <svg viewBox="0 0 1120 230" role="img" aria-label="Seven stages: define, prepare, run, record, score, compare, inspect">
          <path class="track" d="M40,200 H1080" />
          <line v-for="(s, i) in STAGES" :key="'t' + i" class="tick" :x1="cx(i)" :y1="BY + BH" :x2="cx(i)" y2="196" />
          <template v-for="(s, i) in STAGES" :key="s.t">
            <path v-if="i < STAGES.length - 1" class="ar" :d="`M${sx(i) + W + 3},${BY + BH / 2} H${sx(i + 1) - 3}`" />
            <g class="stage" :class="{ on: fi === i }" tabindex="0" role="button" :aria-label="`Stage ${i + 1}: ${s.t}`"
               @click="flowGo(i)" @keydown.enter.prevent="flowGo(i)" @keydown.space.prevent="flowGo(i)">
              <rect class="box" :x="sx(i)" :y="BY" :width="W" :height="BH" rx="12" />
              <text class="num" :x="sx(i) + 14" :y="BY + 24">{{ String(i + 1).padStart(2, '0') }}</text>
              <text class="t big" :x="sx(i) + 14" :y="BY + 50">{{ s.t }}</text>
              <text class="s" :x="sx(i) + 14" :y="BY + 72">{{ s.a }}</text>
              <text class="s" :x="sx(i) + 14" :y="BY + 89">{{ s.b }}</text>
            </g>
          </template>
          <g v-if="!reduce" class="runner">
            <circle v-for="k in 8" :key="k" r="7" cx="-50" :class="k % 2 ? 'dot-a' : 'dot-b'">
              <animateMotion dur="8s" repeatCount="indefinite" :begin="`${k - 1}s`" path="M90,0 H1130" />
            </circle>
          </g>
        </svg>
      </div>
      <div class="detail" aria-live="polite">
        <div>
          <h3><small>{{ String(fi + 1).padStart(2, '0') }}</small>{{ STAGES[fi].t }}</h3>
          <p>{{ STAGES[fi].body }}</p>
        </div>
        <ul class="facts"><li v-for="f in STAGES[fi].facts" :key="f">{{ f }}</li></ul>
      </div>
      <div class="legend">
        <span><i class="sw dot-a" />Config A · baseline</span>
        <span><i class="sw dot-b" />Config B · + skill</span>
        <span><i class="sw core" />Current stage</span>
      </div>
    </section>

    <!-- 2. REPLAY -->
    <section class="board" id="replay">
      <div class="board-head">
        <div class="bh-text">
          <div class="eyebrow">Real stored runs · same lead, two setups</div>
          <h2>Watch the agent work</h2>
          <p>Both setups get the same email. Step through what each one was given, what it did, what it wrote and how the checks scored it. Coloured rows are where the answers differ.</p>
        </div>
        <div class="controls">
          <button type="button" aria-label="Previous step" @click="replay?.next(-1)">←</button>
          <button type="button" @click="replay?.play()">Replay</button>
          <button type="button" aria-label="Next step" @click="replay?.next(1)">→</button>
        </div>
      </div>
      <AgentReplay ref="replay" />
    </section>

    <!-- 2. ARCHITECTURE -->
    <section class="board" id="architecture">
      <div class="board-head">
        <div class="bh-text">
          <div class="eyebrow">Components</div>
          <h2>Architecture</h2>
          <p>Vue for the UI, NestJS for the queue, scoring and stats, one Python process per run to drive Hermes. Pass/fail comes only from code checks. The judge sits beside them. Click any box to see what it talks to and what it sends.</p>
        </div>
      </div>
      <div class="scroll">
        <svg viewBox="0 0 1120 570" role="img" aria-label="Architecture: Vue app, NestJS services, Python Hermes runner, run folder, OpenAI and Anthropic">
          <rect class="cont" x="20" y="40" width="200" height="320" rx="14" />
          <text class="t big" x="38" y="68">Browser · Vue 3</text>
          <text class="sm" x="38" y="86">localhost:5173</text>
          <rect class="box" x="36" y="104" width="168" height="48" rx="8" /><text class="t" x="50" y="124">Experiments</text><text class="s" x="50" y="141">pick configs, start a run</text>
          <rect class="box" x="36" y="164" width="168" height="48" rx="8" /><text class="t" x="50" y="184">Results</text><text class="s" x="50" y="201">verdict, per task, run grid</text>
          <rect class="box" x="36" y="224" width="168" height="48" rx="8" /><text class="t" x="50" y="244">Run detail</text><text class="s" x="50" y="261">checks, judge, every tool call</text>
          <rect class="box" x="36" y="284" width="168" height="48" rx="8" /><text class="t" x="50" y="304">Tasks &amp; configs</text><text class="s" x="50" y="321">leads, levers, skill, memory</text>

          <rect class="box file" x="20" y="400" width="200" height="100" rx="10" />
          <text class="tm" x="36" y="426">suites/lead-assistant</text>
          <text class="s" x="36" y="448">8 leads + expected answers</text>
          <text class="s" x="36" y="466">skill · memory seed</text>
          <text class="s" x="36" y="484">5 configs (JSON)</text>

          <rect class="cont" x="250" y="20" width="420" height="470" rx="14" />
          <text class="t big" x="270" y="48">NestJS API</text>
          <text class="sm" x="270" y="66">Node 22 · :3000</text>
          <rect class="box" x="270" y="84" width="380" height="52" rx="8" /><text class="t" x="286" y="106">Controller</text><text class="sm" x="286" y="124">REST + SSE /api/experiments/:id/events</text>
          <rect class="box core" x="270" y="160" width="380" height="56" rx="8" /><text class="t" x="286" y="182">ExperimentsService</text><text class="s" x="286" y="200">tasks × configs × repeats → queue, 4 runs at a time</text>
          <rect class="box" x="270" y="240" width="180" height="56" rx="8" /><text class="tm" x="286" y="262">checks.ts</text><text class="s" x="286" y="280">4 code checks → pass/fail</text>
          <rect class="box core" x="470" y="240" width="180" height="56" rx="8" /><text class="t" x="486" y="262">HermesRunnerService</text><text class="s" x="486" y="280">1 process per run · 180 s cap</text>
          <rect class="box" x="270" y="320" width="180" height="56" rx="8" /><text class="tm" x="286" y="342">stats.ts</text><text class="s" x="286" y="360">Wilson · paired t-interval</text>
          <rect class="box judge" x="470" y="320" width="180" height="56" rx="8" /><text class="t" x="486" y="342">JudgeService</text><text class="s" x="486" y="360">reply quality 1 to 5, separate</text>
          <rect class="box" x="270" y="400" width="380" height="56" rx="8" /><text class="t" x="286" y="422">DbService · node:sqlite</text><text class="sm" x="286" y="440">data/evals.sqlite · experiments, runs, traces</text>

          <rect class="cont" x="700" y="20" width="240" height="330" rx="14" />
          <text class="t big" x="720" y="48">Python 3.14 · per run</text>
          <text class="sm" x="720" y="66">vendor/hermes-agent/.venv</text>
          <rect class="box" x="720" y="84" width="200" height="52" rx="8" /><text class="tm" x="736" y="106">run_one.py</text><text class="s" x="736" y="124">JSON in, __RESULT__ out</text>
          <rect class="box core" x="720" y="164" width="200" height="56" rx="8" /><text class="t" x="736" y="186">Hermes AIAgent</text><text class="sm" x="736" y="204">run_conversation()</text>
          <rect class="box" x="720" y="248" width="200" height="56" rx="8" /><text class="t" x="736" y="270">Toolsets</text><text class="s" x="736" y="288">file · skills · memory, no terminal</text>

          <rect class="box file" x="700" y="380" width="240" height="120" rx="10" />
          <text class="tm" x="716" y="404">data/runs/&lt;id&gt;/</text>
          <text class="sm" x="716" y="426">home/skills/…/SKILL.md</text>
          <text class="sm" x="716" y="446">home/memories/MEMORY.md</text>
          <text class="sm" x="716" y="466">workspace/lead.md → result.json</text>
          <text class="s" x="716" y="488">fresh for every run</text>

          <rect class="box ext" x="965" y="164" width="140" height="70" rx="10" /><text class="t" x="981" y="186">OpenAI</text><text class="sm" x="981" y="204">gpt-4.1-mini</text><text class="sm" x="981" y="221">gpt-4.1</text>
          <rect class="box ext" x="965" y="310" width="140" height="70" rx="10" /><text class="t" x="981" y="332">Anthropic</text><text class="sm" x="981" y="350">claude-haiku-4-5</text><text class="s" x="981" y="367">judge only</text>

          <path class="ar two live" d="M220,110 H268" /><text class="lbl" x="244" y="100" text-anchor="middle">REST · SSE</text>
          <path class="ar live" d="M220,450 H238 V198 H268" />
          <path class="ar core" d="M460,136 V158" />
          <path class="ar core" d="M360,216 V238" />
          <path class="ar core" d="M560,216 V238" />
          <path class="ar" d="M360,296 V318" />
          <path class="ar judge" d="M560,296 V318" />
          <path class="ar two" d="M360,376 V398" />
          <path class="ar" d="M560,376 V398" />
          <path class="ar two core live" d="M650,268 H680 V110 H718" />
          <text class="lbl" x="690" y="190" text-anchor="middle" transform="rotate(-90 690 190)">spawn · result</text>
          <path class="ar core" d="M820,136 V162" />
          <path class="ar core" d="M820,220 V246" />
          <path class="ar two" d="M820,304 V378" /><text class="lbl" x="828" y="342">read / write</text>
          <path class="ar core live" d="M920,192 H963" /><text class="lbl" x="942" y="184" text-anchor="middle">HTTPS</text>
          <path class="ar judge live" d="M650,356 H688 V365 H950 V345 H963" />

          <g class="hits">
            <rect v-for="n in NODES" :key="n.k" class="hit" :class="{ sel: sel === n.k, dim: !!sel && !related.has(n.k) }"
                  :x="n.r[0]" :y="n.r[1]" :width="n.r[2]" :height="n.r[3]" rx="10" tabindex="0" role="button" :aria-label="n.title"
                  @click="sel = n.k" @keydown.enter.prevent="sel = n.k" @keydown.space.prevent="sel = n.k" />
          </g>
          <g transform="translate(20,535)">
            <rect class="box core" x="0" y="0" width="14" height="14" rx="3" /><text class="s" x="22" y="11">agent path</text>
            <rect class="box judge" x="110" y="0" width="14" height="14" rx="3" /><text class="s" x="132" y="11">judge, never decides pass/fail</text>
            <rect class="box file" x="320" y="0" width="14" height="14" rx="3" /><text class="s" x="342" y="11">files on disk</text>
            <rect class="box ext" x="440" y="0" width="14" height="14" rx="3" /><text class="s" x="462" y="11">outside service</text>
          </g>
        </svg>
      </div>
      <div class="comp" aria-live="polite">
        <div class="comp-main">
          <div class="eyebrow">Selected component</div>
          <h3>{{ node.title }}</h3>
          <p>{{ node.does }}</p>
          <div class="io">
            <div><span class="bl">Called by</span><span v-for="x in node.from" :key="x" class="chip link" @click="sel = x">{{ title(x) }}</span><span v-if="!node.from.length" class="muted">nobody, it starts things</span></div>
            <div><span class="bl">Calls</span><span v-for="x in node.to" :key="x" class="chip link" @click="sel = x">{{ title(x) }}</span><span v-if="!node.to.length" class="muted">nothing</span></div>
          </div>
          <RouterLink v-if="node.see" :to="node.see.to" class="see">{{ node.see.label }} →</RouterLink>
        </div>
        <div class="comp-shape">
          <span class="bl">{{ node.shapeLabel }}</span>
          <pre>{{ node.shape }}</pre>
        </div>
      </div>
    </section>

    <!-- 3. TOPOLOGY -->
    <section class="board" id="topology">
      <div class="board-head">
        <div class="bh-text">
          <div class="eyebrow">Where it runs</div>
          <h2>Topology</h2>
          <p>Everything runs on one laptop from <span class="mono">npm run dev</span>. The only traffic that leaves is HTTPS to the two model providers.</p>
        </div>
      </div>
      <div class="scroll">
        <svg viewBox="0 0 1120 520" role="img" aria-label="Topology: browser, Vite, NestJS and Python processes on one laptop with local disk; HTTPS to OpenAI and Anthropic">
          <rect class="cont" x="20" y="20" width="800" height="480" rx="18" />
          <text class="t big" x="44" y="50">Your laptop</text>
          <text class="sm" x="44" y="68">npm run dev · setup.mjs, then api + web together</text>

          <rect class="box" x="50" y="96" width="170" height="64" rx="10" /><text class="t" x="66" y="122">Browser</text><text class="sm" x="66" y="142">localhost:5173</text>
          <rect class="box" x="270" y="96" width="200" height="64" rx="10" /><text class="t" x="286" y="122">Vite dev server</text><text class="sm" x="286" y="142">:5173 · proxies /api</text>
          <rect class="box core" x="520" y="96" width="270" height="64" rx="10" /><text class="t" x="536" y="122">NestJS API</text><text class="sm" x="536" y="142">:3000 · queue · SSE · SQLite</text>

          <rect class="box core" x="564" y="196" width="200" height="64" rx="10" opacity=".45" />
          <rect class="box core" x="558" y="202" width="200" height="64" rx="10" opacity=".65" />
          <rect class="box core" x="552" y="208" width="200" height="64" rx="10" opacity=".85" />
          <rect class="box core" x="546" y="214" width="200" height="64" rx="10" />
          <text class="tm" x="562" y="240">python run_one.py</text><text class="s" x="562" y="260">Hermes AIAgent · up to 4 at once</text>

          <rect class="cont dash" x="44" y="320" width="752" height="160" rx="12" />
          <text class="t" x="64" y="346">Disk · project folder</text>
          <rect class="box file" x="64" y="364" width="170" height="92" rx="8" /><text class="tm" x="78" y="390">data/evals.sqlite</text><text class="s" x="78" y="412">experiments, runs,</text><text class="s" x="78" y="430">scores, traces</text>
          <rect class="box file" x="244" y="364" width="170" height="92" rx="8" /><text class="tm" x="258" y="390">data/runs/&lt;id&gt;/</text><text class="s" x="258" y="412">Hermes home and</text><text class="s" x="258" y="430">workspace, per run</text>
          <rect class="box file" x="424" y="364" width="170" height="92" rx="8" /><text class="tm" x="438" y="390">vendor/hermes-agent</text><text class="s" x="438" y="412">pinned da8e7d71</text><text class="s" x="438" y="430">uv venv, Python 3.14</text>
          <rect class="box file" x="604" y="364" width="170" height="92" rx="8" /><text class="tm" x="618" y="390">suites/</text><text class="s" x="618" y="412">8 leads, skill,</text><text class="s" x="618" y="430">memory, 5 configs</text>

          <rect class="cont dash" x="850" y="20" width="250" height="480" rx="18" />
          <text class="t big" x="870" y="50">Internet</text>
          <text class="sm" x="870" y="68">HTTPS out only</text>
          <rect class="box judge" x="870" y="96" width="210" height="72" rx="10" /><text class="tm" x="886" y="120">api.anthropic.com</text><text class="s" x="886" y="140">judge calls</text><text class="sm" x="886" y="157">claude-haiku-4-5</text>
          <rect class="box ext" x="870" y="200" width="210" height="72" rx="10" /><text class="tm" x="886" y="224">api.openai.com</text><text class="s" x="886" y="244">agent model calls</text><text class="sm" x="886" y="261">gpt-4.1-mini, gpt-4.1</text>
          <text class="s" x="870" y="330">Keys come from .env,</text>
          <text class="s" x="870" y="348">which git ignores.</text>
          <text class="s" x="870" y="378">No hosted database.</text>
          <text class="s" x="870" y="396">No other hosts.</text>

          <path class="ar live" d="M220,128 H268" />
          <path class="ar live" d="M470,128 H518" /><text class="lbl" x="494" y="120" text-anchor="middle">/api</text>
          <path class="ar core live" d="M646,160 V212" /><text class="lbl" x="654" y="190">spawn</text>
          <path class="ar" d="M530,160 V290 H149 V362" />
          <path class="ar two" d="M646,278 V300 H329 V362" />
          <path class="ar" d="M570,278 V310 H509 V362" stroke-dasharray="3 4" />
          <path class="ar" d="M785,160 V330 H700 V362" />
          <path class="ar judge live" d="M790,132 H868" />
          <path class="ar core live" d="M766,240 H868" />
        </svg>
      </div>
      <p class="note">Production mode: <span class="mono">npm run build &amp;&amp; npm start -w apps/api</span> serves this web app from NestJS on :3000, so Vite drops out.</p>
    </section>

    <!-- 4. SEQUENCE -->
    <section class="board" id="sequence">
      <div class="board-head">
        <div class="bh-text">
          <div class="eyebrow">Inside one experiment</div>
          <h2>One run, step by step</h2>
          <p>Steps 3 to 7 repeat for each of the 48 runs, four at a time. The grid fills in live as each run finishes.</p>
        </div>
        <div class="controls">
          <button type="button" aria-label="Previous step" @click="seqStep(-1)">←</button>
          <button type="button" @click="toggleSeq">{{ seqTimer ? 'Pause' : 'Play' }}</button>
          <button type="button" aria-label="Next step" @click="seqStep(1)">→</button>
          <span class="count">{{ si < 0 ? 'all' : `${si + 1} / ${MSGS.length}` }}</span>
        </div>
      </div>
      <div class="scroll">
        <svg viewBox="0 0 1120 500" role="img" aria-label="Sequence of one run across web UI, NestJS, Hermes, OpenAI and Anthropic" :class="{ stepping: si >= 0 }">
          <g v-for="l in LANES" :key="l.n">
            <line class="lifeline" :x1="l.x" y1="64" :x2="l.x" y2="488" />
            <rect class="lane-head" :x="l.x - 75" y="14" width="150" height="50" rx="10" />
            <text class="t" :x="l.x" y="36" text-anchor="middle">{{ l.n }}</text>
            <text class="s" :x="l.x" y="54" text-anchor="middle">{{ l.s }}</text>
          </g>
          <g v-for="(m, i) in MSGS" :key="i" class="msg" :class="{ on: si === i, j: m.judge }">
            <circle class="badge" cx="18" :cy="my(i)" r="11" />
            <text class="bn" x="18" :y="my(i) + 4" text-anchor="middle">{{ i + 1 }}</text>
            <template v-if="m.a === m.b">
              <path class="ln" :d="`M${LANES[m.a].x},${my(i) - 9} h44 v18 h-40`" />
              <text class="mt" :x="LANES[m.a].x + 54" :y="my(i) + 4">{{ m.label }}</text>
            </template>
            <template v-else>
              <path class="ln" :d="arrowD(m, i)" />
              <text class="mt" :x="(LANES[m.a].x + LANES[m.b].x) / 2" :y="my(i) - 8" text-anchor="middle">{{ m.label }}</text>
            </template>
          </g>
        </svg>
      </div>
    </section>

    <!-- 5. VERDICT -->
    <section class="board" id="verdict">
      <div class="board-head">
        <div class="bh-text">
          <div class="eyebrow">Real results · 2026-11-22</div>
          <h2>How a verdict is called</h2>
          <p>Runs are paired by lead and repeat. Each bar is the 95% range of B minus A in pass-rate points. Where the bar sits against zero decides the word.</p>
        </div>
      </div>
      <div class="rules">
        <div class="rule good"><b>Better</b>whole range above 0</div>
        <div class="rule bad"><b>Worse</b>whole range below 0</div>
        <div class="rule"><b>Can't tell yet</b>range crosses 0, shows runs needed</div>
        <div class="rule"><b>No difference</b>every pair tied</div>
      </div>
      <div class="scroll">
        <svg viewBox="0 0 1120 290" role="img" aria-label="Forest plot of four comparisons against baseline">
          <rect class="zone-good" x="510" y="30" width="490" height="208" />
          <text class="s" x="990" y="48" text-anchor="end">better zone</text>
          <line class="axis" x1="300" y1="238" x2="1000" y2="238" />
          <g v-for="v in [-20, 0, 20, 40, 60]" :key="v">
            <line class="axis" :x1="X(v)" y1="238" :x2="X(v)" y2="244" />
            <text class="s" :x="X(v)" y="260" text-anchor="middle">{{ (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) }}</text>
          </g>
          <line class="zero" x1="510" y1="30" x2="510" y2="238" />
          <text class="s" x="650" y="282" text-anchor="middle">B − A, pass-rate points (95% range)</text>
          <g v-for="(r, i) in ROWS" :key="r.n">
            <text class="t" x="20" :y="ry(i) - 2">{{ r.n }}</text>
            <text class="s" x="20" :y="ry(i) + 15">{{ r.sub }}</text>
            <line class="ci" :class="kind(r)" :x1="X(r.lo)" :y1="ry(i)" :x2="X(r.hi)" :y2="ry(i)" />
            <circle class="pt" :class="kind(r)" :cx="X(r.d)" :cy="ry(i)" r="7" />
            <text class="s" :x="X(r.hi) + 12" :y="ry(i) + 4">{{ fmt(r.d) }} ({{ fmt(r.lo) }} to {{ fmt(r.hi) }})</text>
            <text class="vtag" :class="kind(r)" x="1110" :y="ry(i) + 4" text-anchor="end">{{ r.v }}</text>
          </g>
        </svg>
      </div>
      <p class="note">Same rule, different signal: the judge scored skill + memory lower (3.19 → 2.76) while checks went 14/24 → 23/24. That is why the judge never decides pass/fail.</p>
    </section>

    <p class="foot muted">Built from real runs: Hermes <span class="mono">da8e7d71</span>, 144 agent runs, judge <span class="mono">claude-haiku-4-5</span>. Keys: <kbd>←</kbd> <kbd>→</kbd> step the board on screen.</p>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import AgentReplay from '../components/AgentReplay.vue';

const replay = ref<InstanceType<typeof AgentReplay> | null>(null);
// clickable architecture
type Node = { k: string; title: string; r: number[]; does: string; from: string[]; to: string[]; shapeLabel: string; shape: string; see?: { to: string; label: string } };
const NODES: Node[] = [
  { k: 'browser', title: 'Browser · Vue 3', r: [20, 40, 200, 320], does: 'Where you pick configs, start an experiment, watch the grid fill in and open any run.',
    from: [], to: ['controller'], shapeLabel: 'Starts an experiment', shape: 'POST /api/experiments\n{ suiteId, configIds: ["baseline","with-skill"],\n  repeats: 3, judge: true }\n→ { id }\n\nGET /api/experiments/:id/events  (SSE)\n← run-finished, done', see: { to: '/', label: 'Experiments page' } },
  { k: 'suites', title: 'Suite files', r: [20, 400, 200, 100], does: 'Tasks and levers live as plain files. Read fresh on every request, so edits show up on reload.',
    from: ['experiments'], to: [], shapeLabel: 'One lead', shape: 'leads/01-clear-hot/lead.md      (the email)\nleads/01-clear-hot/expected.json\n{ name, company, score: "hot",\n  channel: "email", reply: { send, mustMention } }', see: { to: '/suite', label: 'Tasks & configs' } },
  { k: 'controller', title: 'Controller', r: [270, 84, 380, 52], does: 'The HTTP edge. REST for create and read, server-sent events for live progress.',
    from: ['browser'], to: ['experiments'], shapeLabel: 'Routes', shape: 'GET  /api/suites\nPOST /api/experiments\nGET  /api/experiments/:id\nGET  /api/experiments/:id/events\nGET  /api/runs/:id' },
  { k: 'experiments', title: 'ExperimentsService', r: [270, 160, 380, 56], does: 'Expands tasks × configs × repeats into runs, queues them 4 at a time, scores each one and builds the results.',
    from: ['controller'], to: ['suites', 'runner', 'checks', 'judge', 'stats', 'db'], shapeLabel: 'One queued run', shape: '{ runId, configId: "with-skill",\n  leadId: "01-clear-hot", repeat: 1,\n  status: queued → running → done }' },
  { k: 'runner', title: 'HermesRunnerService', r: [470, 240, 180, 56], does: 'Builds a fresh Hermes home and workspace, copies in skill and memory only if the config asks, spawns Python, waits up to 180 s.',
    from: ['experiments'], to: ['runone', 'runfolder'], shapeLabel: 'Sent to the Python process', shape: '{ hermesHome, workspace,\n  model: "gpt-4.1-mini",\n  prompt, toolsets: ["file","skills","memory"],\n  memory: false,\n  preloadSkills: ["lead-qualification"] }' },
  { k: 'checks', title: 'checks.ts', r: [270, 240, 180, 56], does: 'Four code checks on result.json. All four must pass for the run to pass.',
    from: ['experiments'], to: [], shapeLabel: 'Check result', shape: '[ { id: "extraction", pass: true },\n  { id: "label", pass: false,\n    reason: "expected hot, got warm" },\n  { id: "channel", pass: true },\n  { id: "reply", pass: true } ]  → fail', see: { to: '/runs/4b1ffcf5-1', label: 'A failed run' } },
  { k: 'judge', title: 'JudgeService', r: [470, 320, 180, 56], does: 'Asks Claude to rate the reply 1 to 5. Shown beside the checks, never part of pass/fail.',
    from: ['experiments'], to: ['anthropic'], shapeLabel: 'Judge call', shape: 'in:  lead email + reply + rubric\nout: { score: 4,\n       reasoning: "answers the need,\n       has the link, no pricing" }' },
  { k: 'stats', title: 'stats.ts', r: [270, 320, 180, 56], does: 'Wilson range per config. Pairs runs by lead and repeat, then a t-interval on the differences gives the verdict.',
    from: ['experiments'], to: [], shapeLabel: 'Comparison', shape: 'in:  24 pairs of pass/fail (A, B)\nout: { diff: +0.33,\n       ci: [+0.13, +0.54],\n       wins: 8, ties: 16, losses: 0,\n       verdict: "better" }', see: { to: '/experiments/4b1ffcf5', label: 'Skill off vs on results' } },
  { k: 'db', title: 'DbService · SQLite', r: [270, 400, 380, 56], does: 'One local file. Stores experiments and every run with its trace, output, checks, judge note, tokens and cost.',
    from: ['experiments'], to: [], shapeLabel: 'Tables', shape: 'experiments (id, name, configIds, repeats, status)\nruns (id, experimentId, configId, leadId, repeat,\n      output, checks, judge, trace,\n      tokens, costUsd, durationS)' },
  { k: 'runone', title: 'run_one.py', r: [720, 84, 200, 52], does: 'A thin Python wrapper. Sets HERMES_HOME, loads the skill text if asked, runs the agent once, prints the result.',
    from: ['runner'], to: ['agent'], shapeLabel: 'Printed back to NestJS', shape: '__RESULT__ { messages: [...],\n  prompt_tokens: 9100, completion_tokens: 400,\n  api_calls: 3, estimated_cost_usd: 0.0019 }' },
  { k: 'agent', title: 'Hermes AIAgent', r: [720, 164, 200, 56], does: 'The agent under test, unchanged. Loops: ask the model, run the tool it picks, repeat until done.',
    from: ['runone'], to: ['tools', 'openai'], shapeLabel: 'A typical run', shape: '1. model → read_file("lead.md")\n2. model → write_file("result.json", {...})\n3. model → "done"\n   about 3 calls, about 8 s', see: { to: '/runs/4b1ffcf5-2', label: 'A passing run' } },
  { k: 'tools', title: 'Toolsets', r: [720, 248, 200, 56], does: 'What the agent may use: files, skills and memory. Terminal is off, so a run cannot touch anything outside its folder.',
    from: ['agent'], to: ['runfolder'], shapeLabel: 'Tools exposed', shape: 'file:   read_file, write_file, ...\nskills: skills_list, skill_view\nmemory: memory (read/add)' },
  { k: 'runfolder', title: 'Run folder', r: [700, 380, 240, 120], does: 'Fresh for every run, so nothing leaks between runs. This is where the lever actually lives.',
    from: ['runner', 'tools'], to: [], shapeLabel: 'The agent’s answer', shape: 'workspace/result.json\n{ name: "Priya", company: "BrightSmile Dental",\n  score: "hot", channel: "email",\n  reply: "Hi Priya, ... /intro" }' },
  { k: 'openai', title: 'OpenAI', r: [965, 164, 140, 70], does: 'The agent’s model. gpt-4.1-mini for most configs, gpt-4.1 for the strong-model config.',
    from: ['agent'], to: [], shapeLabel: 'Each call', shape: 'chat completion with tool schemas\n~3.3k input tokens of system prompt\nand tools per call' },
  { k: 'anthropic', title: 'Anthropic', r: [965, 310, 140, 70], does: 'The judge model only, claude-haiku-4-5 at temperature 0. Never the agent.',
    from: ['judge'], to: [], shapeLabel: 'Cost', shape: '~0.6k tokens per judged reply\n≈ $0.0008 each' },
];
const sel = ref('experiments');
const node = computed(() => NODES.find((n) => n.k === sel.value)!);
const related = computed(() => new Set([sel.value, ...node.value.from, ...node.value.to]));
const title = (k: string) => NODES.find((n) => n.k === k)?.title ?? k;


const SECTIONS = [
  { id: 'flow', label: '1 · The flow' },
  { id: 'replay', label: '2 · Watch the agent' },
  { id: 'architecture', label: '3 · Architecture' },
  { id: 'topology', label: '4 · Topology' },
  { id: 'sequence', label: '5 · One run, step by step' },
  { id: 'verdict', label: '6 · How a verdict is called' },
];

const STAGES = [
  { t: 'Define', a: '8 leads × configs', b: '× 3 repeats',
    body: 'A suite is a folder of 8 lead emails, each with its expected answer. A config sets the levers: model, skill, memory, tools. Pick two configs and a repeat count.',
    facts: ['8 leads × 2 configs × 3 = 48 runs', '5 configs ship in the suite', 'estimate shown before you start'] },
  { t: 'Prepare', a: 'fresh Hermes home', b: '+ workspace per run',
    body: 'Each run gets its own Hermes home and workspace. Skill and memory files are copied in only when the config asks for them, so exactly one lever changes.',
    facts: ['data/runs/<id>/home', 'workspace/lead.md', 'no state shared between runs'] },
  { t: 'Run', a: 'Hermes AIAgent', b: 'file tools, no terminal',
    body: 'A Python process drives Hermes. The agent reads lead.md and writes result.json with its file tools. Four runs go at once.',
    facts: ['~3 model calls per run', '~8 s per run', '4 in parallel, 180 s cap'] },
  { t: 'Record', a: 'trace · tokens', b: 'cost · result',
    body: 'Every message, tool call, token count and cost estimate is saved with the run in SQLite. The UI gets a live event as each run ends.',
    facts: ['12k to 23k tokens per run', '$0.0019 per baseline run', '~60 KB on disk per run'] },
  { t: 'Score', a: '4 code checks', b: '+ judge, kept apart',
    body: 'Four code checks decide pass/fail: extraction, lead label, channel, reply rules. A Claude judge rates the reply 1 to 5 and is shown beside them, never mixed in.',
    facts: ['pass = all 4 checks pass', 'judge: claude-haiku-4-5', '$0.0008 per judged reply'] },
  { t: 'Compare', a: 'paired diff', b: '95% range → verdict',
    body: 'Runs are paired by lead and repeat. The 95% range of B minus A decides the verdict. If it cannot decide, it says how many more pairs it needs.',
    facts: ['baseline 13/24 → skill 21/24', '+33 pts, range +13 to +54', 'verdict: better'] },
  { t: 'Inspect', a: 'open any run', b: 'see why it failed',
    body: 'Any tile opens the run: each check with its reason, expected vs got, the judge note, and every tool call in order. This is how we found the unused skill.',
    facts: ['installed skill opened 0 of 24', 'existing customer needs memory', 'memory took it 0/3 → 3/3'] },
];
const W = 130, GAP = 26, X0 = 27, BY = 50, BH = 104;
const sx = (i: number) => X0 + i * (W + GAP);
const cx = (i: number) => sx(i) + W / 2;

const LANES = [
  { n: 'Web UI', s: 'Vue', x: 90 },
  { n: 'NestJS API', s: 'queue · checks · stats', x: 340 },
  { n: 'Hermes', s: 'python run_one.py', x: 600 },
  { n: 'OpenAI', s: 'agent model', x: 840 },
  { n: 'Anthropic', s: 'judge model', x: 1030 },
];
type Msg = { a: number; b: number; label: string; judge?: boolean };
const MSGS: Msg[] = [
  { a: 0, b: 1, label: 'POST /api/experiments · configs, repeats' },
  { a: 1, b: 1, label: 'expand to 48 runs, queue 4 at a time' },
  { a: 1, b: 2, label: 'spawn with fresh HERMES_HOME + workspace' },
  { a: 2, b: 3, label: '~3 model calls: read lead.md, write result.json' },
  { a: 2, b: 1, label: '__RESULT__ · messages, tokens, cost' },
  { a: 1, b: 1, label: '4 code checks → pass or fail' },
  { a: 1, b: 4, label: 'judge the reply, score 1 to 5', judge: true },
  { a: 1, b: 0, label: 'SSE event: run finished, tile fills in' },
  { a: 1, b: 1, label: 'all runs done: Wilson + paired diff → verdict' },
];
const my = (i: number) => 100 + i * 45;
const arrowD = (m: Msg, i: number) => {
  const xa = LANES[m.a].x, xb = LANES[m.b].x, dir = xb > xa ? 1 : -1;
  return `M${xa + dir * 4},${my(i)} H${xb - dir * 4}`;
};

type Row = { n: string; sub: string; d: number; lo: number; hi: number; v: string };
const ROWS: Row[] = [
  { n: 'Skill on vs off', sub: 'exp 1 · 13/24 → 21/24', d: 33, lo: 13, hi: 54, v: 'better' },
  { n: 'Skill + memory', sub: 'exp 2 · 14/24 → 23/24', d: 38, lo: 17, hi: 58, v: 'better' },
  { n: 'gpt-4.1 + skill', sub: 'exp 2 · 14/24 → 21/24, 8× cost', d: 29, lo: 10, hi: 49, v: 'better' },
  { n: 'Skill installed only', sub: 'exp 2 · 14/24 → 14/24', d: 0, lo: -18, hi: 18, v: "can't tell" },
];
const X = (v: number) => 300 + (v + 30) * 7;
const ry = (i: number) => 66 + i * 48;
const kind = (r: Row) => (r.v === 'better' ? 'good' : 'unk');
const fmt = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);

const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// flow stepper
const fi = ref(0);
const flowTimer = ref<number | null>(null);
const stopFlow = () => { if (flowTimer.value) clearInterval(flowTimer.value); flowTimer.value = null; };
const startFlow = () => { stopFlow(); flowTimer.value = window.setInterval(() => (fi.value = (fi.value + 1) % STAGES.length), 3600); };
const toggleFlow = () => (flowTimer.value ? stopFlow() : startFlow());
const flowStep = (d: number) => { stopFlow(); fi.value = Math.min(STAGES.length - 1, Math.max(0, fi.value + d)); };
const flowGo = (i: number) => { stopFlow(); fi.value = i; };

// sequence stepper (-1 = show all)
const si = ref(-1);
const seqTimer = ref<number | null>(null);
const stopSeq = () => { if (seqTimer.value) clearInterval(seqTimer.value); seqTimer.value = null; };
const startSeq = () => { stopSeq(); if (si.value < 0) si.value = 0; seqTimer.value = window.setInterval(() => (si.value = (si.value + 1) % MSGS.length), 2400); };
const toggleSeq = () => (seqTimer.value ? stopSeq() : startSeq());
const seqStep = (d: number) => { stopSeq(); si.value = Math.min(MSGS.length - 1, Math.max(0, si.value < 0 ? 0 : si.value + d)); };

// nav + keys
const activeSec = ref('flow');
const currentSection = () => {
  let best = SECTIONS[0].id;
  for (const s of SECTIONS) {
    const n = document.getElementById(s.id);
    if (n && n.getBoundingClientRect().top < innerHeight * 0.4) best = s.id;
  }
  return best;
};
const onScroll = () => (activeSec.value = currentSection());
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
const onKey = (e: KeyboardEvent) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  if ((e.target as HTMLElement).closest('input, textarea, select')) return;
  const d = e.key === 'ArrowRight' ? 1 : -1, c = currentSection();
  if (c === 'flow') { flowStep(d); e.preventDefault(); }
  else if (c === 'sequence') { seqStep(d); e.preventDefault(); }
  else if (c === 'replay') { replay.value?.next(d); e.preventDefault(); }
};

onMounted(() => {
  if (!reduce) startFlow();
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('keydown', onKey);
  onScroll();
});
onBeforeUnmount(() => {
  stopFlow(); stopSeq();
  removeEventListener('scroll', onScroll);
  removeEventListener('keydown', onKey);
});
</script>

<style scoped>
.dg { display: grid; gap: 24px; }
.defs { position: absolute; }
h1 { margin: 0; font-size: clamp(26px, 3.4vw, 34px); letter-spacing: -0.02em; }
h2 { margin: 0; font-size: 20px; letter-spacing: -0.01em; }
p { margin: 0; }
.mono { font-family: var(--mono); }
.hero { display: grid; gap: 12px; }
.lede { font-size: 16px; color: var(--muted); max-width: 62ch; }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 4px; }
.stat { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; display: grid; gap: 2px; box-shadow: var(--shadow); }
.stat b { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
.stat span { font-size: 13px; color: var(--muted); }

.toc { position: sticky; top: 53px; z-index: 5; background: var(--bg); padding-block: 10px; border-bottom: 1px solid var(--border); display: flex; flex-wrap: wrap; gap: 6px; }
.toc a { font-size: 13px; font-weight: 500; color: var(--muted); padding: 6px 12px; border-radius: 999px; border: 1px solid transparent; }
.toc a:hover, .toc a:focus-visible { color: var(--text); border-color: var(--border); outline: none; }
.toc a.on { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }

.board { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); padding: 22px; display: grid; gap: 16px; scroll-margin-top: 110px; }
.board-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 12px; }
.bh-text { display: grid; gap: 4px; }
.bh-text p { color: var(--muted); max-width: 70ch; }
.controls { display: flex; gap: 6px; align-items: center; }
.controls button { font: inherit; font-size: 13px; font-weight: 500; color: var(--text); background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 6px 12px; cursor: pointer; }
.controls button:hover { border-color: var(--faint); }
.controls button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.count { font: 500 12px var(--mono); color: var(--muted); min-width: 48px; text-align: center; font-variant-numeric: tabular-nums; }
.scroll { overflow-x: auto; }
.scroll svg { display: block; width: 100%; min-width: 900px; height: auto; }
.note { font-size: 13.5px; color: var(--muted); }
.foot { font-size: 13px; }
kbd { font: 500 11.5px var(--mono); border: 1px solid var(--border); border-bottom-width: 2px; border-radius: 5px; padding: 1px 6px; background: var(--surface); }

/* SVG vocabulary */
svg text { font-family: inherit; }
.box { fill: var(--surface); stroke: var(--faint); stroke-width: 1.2; }
.box.core { fill: var(--accent-soft); stroke: var(--accent); }
.box.judge { fill: var(--warn-soft); stroke: var(--warn); stroke-dasharray: 5 4; }
.box.ext { fill: var(--surface-2); stroke: var(--faint); }
.box.file { fill: var(--surface); stroke: var(--faint); stroke-dasharray: 4 4; }
.cont { fill: var(--surface-2); stroke: var(--border); stroke-width: 1.2; }
.cont.dash { fill: none; stroke-dasharray: 6 6; stroke: var(--faint); }
.t { fill: var(--text); font-size: 13.5px; font-weight: 600; }
.t.big { font-size: 15px; }
.tm { fill: var(--text); font: 500 12.5px var(--mono); }
.s { fill: var(--muted); font-size: 11.5px; }
.sm { fill: var(--muted); font: 11px var(--mono); }
.lbl { fill: var(--muted); font-size: 11px; font-weight: 500; paint-order: stroke; stroke: var(--surface); stroke-width: 5px; stroke-linejoin: round; }
.ar { fill: none; stroke: var(--faint); stroke-width: 1.5; marker-end: url(#ah); }
.ar.two { marker-start: url(#ahs); }
.ar.core { stroke: var(--accent); marker-end: url(#ahc); }
.ar.judge { stroke: var(--warn); marker-end: url(#ahj); }
.live { stroke-dasharray: 6 5; animation: dash 1.1s linear infinite; }
@keyframes dash { to { stroke-dashoffset: -22; } }
.mk { fill: var(--faint); }
.mk.core { fill: var(--accent); }
.mk.judge { fill: var(--warn); }

/* Flow */
.stage { cursor: pointer; }
.stage .box { transition: fill .25s, stroke .25s; }
.stage .num { fill: var(--muted); font: 500 11px var(--mono); }
.stage.on .box { fill: var(--accent-soft); stroke: var(--accent); stroke-width: 2; }
.stage.on .num { fill: var(--accent); }
.stage:focus-visible { outline: none; }
.stage:focus-visible .box { stroke: var(--accent); stroke-width: 2.5; }
.track { stroke: var(--border); stroke-width: 6; stroke-linecap: round; fill: none; }
.tick { stroke: var(--border); stroke-width: 2; }
.runner { transform: translateY(200px); }
.dot-a { fill: var(--cfg-a); }
.dot-b { fill: var(--cfg-b); }
.detail { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 18px; background: var(--surface-2); border-radius: 12px; padding: 18px; min-height: 150px; }
.detail h3 { margin: 0; font-size: 18px; display: flex; gap: 10px; align-items: baseline; }
.detail h3 small { font: 500 12px var(--mono); color: var(--accent); }
.detail p { margin-top: 8px; max-width: 62ch; font-size: 14.5px; }
.facts { display: grid; gap: 8px; align-content: start; margin: 0; padding: 0; list-style: none; }
.facts li { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; font: 500 13px var(--mono); }
.legend { display: flex; flex-wrap: wrap; gap: 16px; font-size: 13px; color: var(--muted); }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.sw { width: 12px; height: 12px; border-radius: 3px; display: inline-block; border: 1.5px solid var(--faint); background: var(--surface); }
.sw.core { background: var(--accent-soft); border-color: var(--accent); }
.sw.dot-a { border-radius: 50%; background: var(--cfg-a); border-color: var(--cfg-a); }
.sw.dot-b { border-radius: 50%; background: var(--cfg-b); border-color: var(--cfg-b); }

/* Sequence */
.lane-head { fill: var(--surface-2); stroke: var(--faint); }
.lifeline { stroke: var(--faint); stroke-dasharray: 3 5; }
.msg { transition: opacity .3s; }
.msg .ln { fill: none; stroke: var(--faint); stroke-width: 1.6; marker-end: url(#ah); }
.msg .badge { fill: var(--surface-2); stroke: var(--faint); }
.msg .bn { fill: var(--muted); font: 600 11px var(--mono); }
.msg .mt { fill: var(--text); font-size: 12px; font-weight: 500; paint-order: stroke; stroke: var(--surface); stroke-width: 6px; stroke-linejoin: round; }
.stepping .msg { opacity: .32; }
.stepping .msg.on { opacity: 1; }
.msg.on .ln { stroke: var(--accent); stroke-width: 2.2; marker-end: url(#ahc); }
.msg.on .badge { fill: var(--accent); stroke: var(--accent); }
.msg.on .bn { fill: var(--surface); }
.msg.on .mt { font-weight: 600; }
.msg.j.on .ln { stroke: var(--warn); marker-end: url(#ahj); }
.msg.j.on .badge { fill: var(--warn); stroke: var(--warn); }

/* Verdict */
.zone-good { fill: var(--pass-soft); }
.axis { stroke: var(--faint); stroke-width: 1; }
.zero { stroke: var(--text); stroke-width: 1.4; stroke-dasharray: 4 4; }
.ci { stroke-width: 6; stroke-linecap: round; }
.ci.good { stroke: var(--pass); }
.ci.unk { stroke: var(--faint); }
.pt { stroke: var(--surface); stroke-width: 2.5; }
.pt.good { fill: var(--pass); }
.pt.unk { fill: var(--muted); }
.vtag { font-size: 12.5px; font-weight: 700; }
.vtag.good { fill: var(--pass); }
.vtag.unk { fill: var(--muted); }
.rules { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.rule { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; display: grid; gap: 4px; font-size: 13px; color: var(--muted); }
.rule b { font-size: 14px; color: var(--text); }
.rule.good b { color: var(--pass); }
.rule.bad b { color: var(--fail); }


/* clickable architecture */
.hit { fill: transparent; stroke: transparent; stroke-width: 2.5; cursor: pointer; transition: fill .2s, stroke .2s; }
.hit:hover { stroke: var(--faint); }
.hit:focus-visible { outline: none; stroke: var(--accent); }
.hit.sel { stroke: var(--accent); }
.hit.dim { fill: var(--surface); fill-opacity: .62; }
.comp { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 18px; background: var(--surface-2); border-radius: 12px; padding: 18px; }
.comp-main { display: grid; gap: 8px; align-content: start; }
.comp h3 { margin: 0; font-size: 18px; }
.io { display: grid; gap: 6px; }
.io > div { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.io .bl { min-width: 70px; }
.bl { font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.chip.link { cursor: pointer; }
.chip.link:hover { border-color: var(--accent); color: var(--accent); }
.see { color: var(--accent); font-size: 13px; font-weight: 500; }
.comp-shape { display: grid; gap: 6px; align-content: start; }
.comp-shape pre { margin: 0; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 12px; font: 12.5px/1.55 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 760px) { .comp { grid-template-columns: 1fr; } }
@media (max-width: 760px) {
  .stats, .rules { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .detail { grid-template-columns: 1fr; }
  .board { padding: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .live { animation: none; }
  .stage .box, .msg { transition: none; }
}
</style>
