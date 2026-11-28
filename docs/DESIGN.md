# Design

## The question

When we change the model, add a skill or turn on memory: did the agent get better, worse, or stay the same, and how sure are we?

## Architecture

For a visual walkthrough, open **How it works** in the app (`/how-it-works`): animated flow, a replay of real runs, and a clickable architecture.

```mermaid
flowchart TB
  subgraph Web["Vue 3 app"]
    E[Experiments<br/>pick variants · repeats · judge]
    RS[Results<br/>verdict · per-check · per-task · matrix]
    RD[Run detail<br/>checks · expected vs got · trace]
  end
  subgraph API["NestJS API"]
    EC[ExperimentsController<br/>REST + SSE]
    ES[ExperimentsService<br/>queue · concurrency 4]
    HR[HermesRunnerService<br/>prepare · spawn · collect]
    CK[checks.ts<br/>pure]
    JG[JudgeService<br/>Claude, temp 0]
    ST[stats.ts<br/>Wilson · paired t]
    DB[(SQLite<br/>node:sqlite)]
  end
  subgraph Run["One run = one process"]
    PY[run_one.py] --> AG[Hermes AIAgent]
    AG --> WS[(workspace/<br/>input.md → result.json)]
    AG --> HH[(HERMES_HOME/<br/>skills · memories)]
  end
  E -->|POST /experiments| EC --> ES --> HR --> PY
  HR --> CK --> DB
  HR --> JG --> DB
  DB --> ST --> RS
  ES -. SSE run updates .-> RS
  RS --> RD
```

## A run, step by step

```mermaid
sequenceDiagram
  participant Q as Queue
  participant R as HermesRunner
  participant P as run_one.py
  participant H as Hermes AIAgent
  participant S as Scoring
  Q->>R: run (variant, testCase, repeat)
  R->>R: new data/runs/<id>/{home,workspace}<br/>copy skill / memory only if variant says so
  R->>P: spawn with JSON spec
  P->>H: AIAgent(model, toolsets, skip_memory, preload skill)
  H->>H: read input.md → write result.json
  H-->>P: messages, tokens, estimated cost
  P-->>R: one JSON line
  R->>S: 4 code checks → pass + score
  R->>S: judge (optional) → 1–5 + reasoning
  S-->>Q: store, emit SSE
```

## Key decisions

| Decision | Why | Trade-off |
|---|---|---|
| **One use case, done properly**: inbound lead qualification | Every step has a checkable answer. Anyone who has used a CRM gets it. | Results do not generalise to other agent test cases. |
| **Code checks decide pass/fail** | Exact, free, repeatable. A run passes only if all 4 pass; its score is the fraction passed. | Cannot judge whether the reply is *good*. |
| **Judge is a separate signal** | Covers reply quality, which code cannot. Different model family (Claude grades GPT), temperature 0, reasoning stored. Never mixed into pass/fail. | Not ground truth; can be switched off. |
| **Paired comparison** | B and A run the same test case at the same repeat index. Test case difficulty cancels out, so fewer runs detect the same effect. | Needs both runs of a pair to finish. |
| **Three verdicts, not two** | Better / worse only when the whole 95% range sits on one side of zero. Otherwise "can't tell yet" with an estimate of how many more runs would settle it. | Small datasets report "can't tell" often. That is the honest answer. |
| **Per-check breakdown** | A real effect moves some checks and leaves others flat. A change that "improves everything" is usually noise. | More charts to read. |
| **Fresh Hermes home per run** | Memory and files from one run cannot leak into the next. Skills and memory exist only if the variant adds them. | ~60 KB disk per run. |
| **Process per run** | Hermes reads `HERMES_HOME` at import time; a process boundary is the clean way to isolate it. | ~1 s Python start-up per run. |
| **Skill mode: preload vs discover** | Preload mirrors `hermes -s <skill>`. Discover leaves it installed for the agent to find. The first test showed gpt-4.1-mini **never opened** an installed skill, so this is a lever worth measuring. | Two variants instead of one. |
| **Datasets are files** | Reviewable in git and editable through the UI. | Each case contains input and expected output. |
| **SQLite via `node:sqlite`** | No native module to compile; one file; zero setup. | Single machine. |
| **SSE for live progress** | One-way updates are all the UI needs. | No resume after disconnect (page reloads instead). |

## Statistics

| Number | Method |
|---|---|
| Pass rate range per variant | Wilson score interval, 95%. Behaves at small n and at 0% / 100%. |
| Difference B − A | Mean of per-pair differences (pairs = same test case, same repeat). |
| Range of the difference | Student-t interval on the pair differences, 95%. |
| Verdict | Better if low > 0. Worse if high < 0. No difference if every pair ties. Otherwise can't tell. |
| "N more runs" | Smallest N where t·sd/√N < \|diff\|, assuming the observed effect and spread hold. A guide, not a promise. |

## Scoring

| Check | Rule | Type |
|---|---|---|
| Extraction | First name (any accepted alias) and company match, ignoring case, punctuation and "&" vs "and" | code |
| Lead label | hot / warm / cold equals the expected label | code |
| Channel | email / phone / sms / none equals what the lead asked for | code |
| Reply rules | Greets by first name · under 80 words · booking link · no pricing · names anyone the test case requires · empty when the lead must not be contacted | code |
| Reply quality | 1–5: answers the lead's need, professional, nothing invented | judge |

## Assumptions

| Assumption | Effect |
|---|---|
| Agency rules (labels, reply rules) live in the skill, not the prompt | Baseline is a generic agent. The prompt gives the booking link and output format to both. |
| The memory fact names a different company (Northwind) from the hot-lead example (BrightSmile) | The proposal used BrightSmile for both; separated so the memory lever affects one test case only. |
| `gpt-4.1-mini` for the agent, `claude-haiku-4-5` for the judge | Cheap, fast, and different families. |
| Hermes' own cost estimate is used for agent cost | `estimated_cost_usd` from its pricing snapshot. Judge cost uses list price. |
| Tools: file (+ skills / memory when the variant uses them). Terminal off | Keeps runs safe and comparable. |
| An infrastructure error (timeout, crash) is excluded from stats and shown separately | The agent failing to write `result.json` is a normal fail, not an error. |
