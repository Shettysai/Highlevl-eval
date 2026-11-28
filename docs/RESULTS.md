# Results

All numbers below come from real runs on 2026-11-22: Hermes Agent `da8e7d71`, OpenAI `gpt-4.1-mini` / `gpt-4.1`, judge `claude-haiku-4-5`.

## Experiment 1: skill off vs on

**Question:** does the `lead-qualification` skill make the agent better?
**Setup:** `gpt-4.1-mini`, 8 test cases × 3 repeats × 2 variants = **48 runs**, judge on.

![Verdict](img/results.jpg)

### Verdict: better, +33 points

| | Baseline | + Skill |
|---|---|---|
| Runs passed | 13 / 24 | **21 / 24** |
| Pass rate (95% range) | 54% (35–72%) | **88% (69–96%)** |
| Difference (95% range) | | **+33 pts (+13 to +54)** |
| Pairs | | 8 won · 16 tied · **0 lost** |

The whole range of the difference is above zero, so the platform calls it **better**.

```mermaid
xychart-beta
  title "Pass rate by check (%)"
  x-axis ["Extraction", "Lead label", "Channel", "Reply rules", "All 4 (pass)"]
  y-axis "%" 0 --> 100
  bar [100, 71, 88, 83, 54]
  bar [100, 88, 100, 88, 88]
```
<sub>First bar: Baseline. Second bar: + Skill.</sub>

### Did the prediction hold?

| Check | Predicted | Measured (B − A) | Verdict |
|---|---|---|---|
| Extraction | flat | ±0 pts | no difference ✅ |
| Lead label | up | +17 pts (−4 to +37) | up, can't tell alone |
| Channel | (not predicted) | +13 pts (−2 to +27) | up, can't tell alone |
| Reply rules | up | +4 pts (−4 to +13) | can't tell |
| Judge, reply quality | (not predicted) | 2.67 → 2.81 of 5 | can't tell |

Extraction stayed flat, which is what a real effect looks like. Each check alone is too small to call at 24 pairs. Together they move the pass rate by a third.

### Where the gain came from

![Full results page](img/results-full.jpg)

| Test case | Baseline | + Skill | Why |
|---|---|---|---|
| Clear hot lead | 0/3 | 3/3 | Baseline labels it "warm". The skill defines hot as budget ≥ $300 and start within 3 months. |
| Unsubscribe request | 0/3 | 3/3 | Baseline picks channel "email". The skill says channel `none`. |
| Prefers a phone call | 1/3 | 3/3 | Baseline labels it "hot". It has a deadline but no budget, so the rule says "warm". |
| Existing customer | 0/3 | 0/3 | Needs memory, as designed. The skill alone cannot know Northwind is a customer. |
| Other 4 test cases | 3/3 | 3/3 | Already solved. |

## Experiment 2: every lever vs baseline

8 test cases × 3 repeats × 4 variants = **96 runs**, judge on.

![Every lever vs baseline](img/levers.jpg)

```mermaid
xychart-beta
  title "Pass rate (%) vs baseline 58%"
  x-axis ["Baseline", "Skill installed only", "Skill + Memory", "gpt-4.1 + Skill"]
  y-axis "%" 0 --> 100
  bar [58, 58, 96, 88]
```

| Variant | Pass rate (95% range) | B − A (95% range) | Verdict | Cost / run |
|---|---|---|---|---|
| Baseline (`gpt-4.1-mini`) | 58% (39–76%) | | | $0.0019 |
| + Skill, **installed only** | 58% (39–76%) | ±0 (−18 to +18) | can't tell | $0.0025 |
| + Skill + Memory | **96% (80–99%)** | **+38 (+17 to +58)** | **better** | $0.0037 |
| `gpt-4.1` + Skill | 88% (69–96%) | +29 (+10 to +49) | better | $0.0208 |

### Findings

1. **An installed skill is not a used skill.** In "installed only" mode the agent opened the skill in **0 of 24 runs**. Hermes lists it, but `gpt-4.1-mini` never calls `skill_view` for this task. The gain appears only when the skill is preloaded (`hermes -s`). Without the per-run trace this would read as "skills don't help".
2. **Memory fixes exactly one test case.** The existing-customer task goes from 0/3 to 3/3. Every other task stays flat. That is the expected isolated effect.
3. **The bigger model buys nothing here.** `gpt-4.1` + skill passes 21/24, the same as `gpt-4.1-mini` + skill in experiment 1, at **~8× the cost per run**. (The two come from different experiments, so this is not a paired comparison.)
4. **The judge disagrees with the checks.** Judge scores went *down* with skill + memory (3.19 → 2.76, "worse"). The judge also gave 5/5 to replies that broke the reply rules. Its reasoning is stored with every run, so each case can be read. This is why the judge never decides pass/fail, and why it needs checking against hand grades (see [Limits](LIMITS.md)).

## Run it yourself

```bash
npm run dev   # then: New experiment → Baseline + "+ Skill" → 3 repeats → Run
```
