# Agent Evals

Tells you, with evidence, whether a change to an AI agent made it **better, worse, or no different**.
Built on [Hermes Agent](https://github.com/NousResearch/hermes-agent). NestJS + Vue 3 + TypeScript.

![Results page](docs/img/results.jpg)

## Run it

```bash
cp .env.example .env        # add OPENAI_API_KEY (ANTHROPIC_API_KEY optional, for the judge)
npm install
npm run dev                 # http://127.0.0.1:5173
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
    T[Test cases + expected answers<br/>datasets/*/test-cases] --- C[Variants<br/>model · skill · memory · tools]
  end
  Define --> Q[Job queue<br/>NestJS]
  Q -->|one process per run| H[Hermes Agent<br/>fresh HERMES_HOME + workspace]
  H --> R[(SQLite<br/>trace · tokens · cost · result.json)]
  R --> S[Code checks<br/>pass / fail]
  R --> J[LLM judge<br/>1–5, separate]
  S --> V[Verdict<br/>paired diff + 95% range]
  J --> V
  V --> UI[Vue app<br/>verdict → test case → single run]
```

| You want to | Go to |
|---|---|
| Know if B beats A | Experiment page: verdict card |
| See which check moved | "Where the difference comes from" |
| Know why one run failed | Click any tile: checks, expected vs got, every tool call |
| See inputs, expected outputs and context | Datasets |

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
apps/web        Vue 3: experiments, results, run detail, test cases & variants
runner/         run_one.py: drives Hermes' AIAgent for one test case
datasets/       lead-assistant: 8 test cases, skill, memory seed, 6 preset variants
scripts/        setup.mjs: pinned Hermes clone + uv environment
docs/           design, results, limits, costs
```

## Names in the UI and code

- **Dataset** (`Dataset`, `DatasetsService`, `/api/datasets`): a collection of test cases, plus shared prompt and context files.
- **Test case** (`TestCase`): one `input` and its `expected` output. In the sales example, each lead is one test case.
- **Variant** (`AgentVariant`): model, skill loading, memory and tool choices.
- **Experiment**: selected test cases × selected variants × repeats.
- **Run**: one variant on one test case at one repeat index.

Source files live in `datasets/<id>/dataset.json`, `test-cases/` and `variants/`.
New runs write `input.md` in their isolated workspace.

On startup, a transactional SQLite migration renames the former suite/config/lead columns and snapshot tables.
Run IDs, outputs, traces, scores and old run URLs are preserved. Historical artifact files are left as recorded.
The old `/suite` UI route redirects to `/datasets`. API clients should use `datasetId`, `variantIds`,
`testCaseIds`, and `/api/datasets/:id/test-cases` for new cases. Old on-disk folders are migrated with conflict checks.
