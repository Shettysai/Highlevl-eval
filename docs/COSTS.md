# Costs

Measured from the runs on 2026-11-22. Agent cost is Hermes' own estimate (`estimated_cost_usd`). Judge cost uses list price for `claude-haiku-4-5` ($1 / $5 per million tokens in / out).

## Per run

| Variant | Model | Tokens / run | Cost / run | Time / run |
|---|---|---|---|---|
| Baseline | gpt-4.1-mini | 11.6k | $0.0019 | 7.8 s |
| + Skill (preloaded) | gpt-4.1-mini | 15.8k | $0.0027 | 7.9 s |
| + Skill + Memory | gpt-4.1-mini | 22.9k | $0.0037 | 9.2 s |
| gpt-4.1 + Skill | gpt-4.1 | 16.2k | $0.0208 | 7.9 s |
| Judge (per graded reply) | claude-haiku-4-5 | ~0.6k | $0.0008 | ~1 s |

Almost all tokens are input: Hermes' system prompt and tool schemas (~3.3k per call), sent on each of ~3 model calls per run.

```mermaid
pie title Where the money went (both experiments, $0.91)
  "gpt-4.1 runs (24)" : 0.50
  "gpt-4.1-mini runs (120)" : 0.31
  "Judge (126 replies)" : 0.10
```

## Per experiment

| Experiment | Runs | Agent | Judge | Total | Wall time |
|---|---|---|---|---|---|
| Skill off vs on (2 variants × 8 × 3) | 48 | $0.112 | $0.034 | **$0.15** | 2 min |
| Every lever (4 variants × 8 × 3) | 96 | $0.695 | $0.068 | **$0.76** | 4 min |

The proposal estimated "under $1 for 48 runs". The measured figure was $0.15.

## Scaling

Cost grows as test cases × variants × repeats × cost per run.

| Scenario | Runs | ~Cost (mini) | ~Cost (gpt-4.1) |
|---|---|---|---|
| This dataset, 3 repeats, 2 variants | 48 | $0.15 | $1.0 |
| 50 test cases, 5 repeats, 2 variants | 500 | $1.7 | $10.8 |
| 200 test cases, 5 repeats, 4 variants | 4,000 | $12 | $87 |

Fixed costs: none. Runs locally; SQLite; no hosted services. Disk is ~60 KB per run.
