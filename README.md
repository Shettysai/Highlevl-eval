# Agent Evals

Tells you, with evidence, whether a change to an AI agent made it **better, worse, or no different**.
Built on [Hermes Agent](https://github.com/NousResearch/hermes-agent). NestJS + Vue 3 + TypeScript.

![Results page](docs/img/results.jpg)

## Run it

```bash
cp .env.example .env        # add OPENAI_API_KEY (ANTHROPIC_API_KEY optional, for the judge)
npm install
npm run dev                 # http://localhost:5173
```

First start clones Hermes at a pinned commit and builds its Python 3.14 environment (about 1 minute).
Needs Node 22.13+, Python 3.14 and git.

| Command | What it does |
|---|---|
| `npm run dev` | Setup if needed, then API on :3000 and web on :5173 |
| `npm test` | Unit tests for scoring and statistics |
| `npm run build && npm start -w apps/api` | Production build, API serves the web app on :3000 |

## How it works

```mermaid
flowchart LR
  subgraph Define
    T[Tasks + expected answers<br/>suites/*/leads] --- C[Configurations<br/>model · skill · memory · tools]
  end
  Define --> Q[Job queue<br/>NestJS]
  Q -->|one process per run| H[Hermes Agent<br/>fresh HERMES_HOME + workspace]
  H --> R[(SQLite<br/>trace · tokens · cost · result.json)]
  R --> S[Code checks<br/>pass / fail]
  R --> J[LLM judge<br/>1–5, separate]
  S --> V[Verdict<br/>paired diff + 95% range]
  J --> V
  V --> UI[Vue app<br/>verdict → task → single run]
```

| You want to | Go to |
|---|---|
| Know if B beats A | Experiment page: verdict card |
| See which check moved | "Where the difference comes from" |
| Know why one run failed | Click any tile: checks, expected vs got, every tool call |
| See the tasks and levers | Tasks & configs |

## Docs

| Doc | Contents |
|---|---|
| How it works (in the app, `/how-it-works`) | Animated flow, architecture, topology, run sequence, verdict rule |
| [Design](docs/DESIGN.md) | Architecture, key decisions, assumptions |
| [Results](docs/RESULTS.md) | The real experiment: skill off vs on |
| [Limits](docs/LIMITS.md) | What the system does not do |
| [Costs](docs/COSTS.md) | Measured cost per run and per experiment |

## Repo layout

```
apps/api        NestJS: queue, Hermes runner, checks, judge, stats, SQLite
apps/web        Vue 3: experiments, results, run detail, tasks & configs
runner/         run_one.py: drives Hermes' AIAgent for one task
suites/         lead-assistant: 8 leads, skill, memory seed, 5 configs
scripts/        setup.mjs: pinned Hermes clone + uv environment
docs/           design, results, limits, costs
```
