/** Statistics for comparing agent variants. Pure functions, no I/O. */

export interface Interval {
  low: number;
  high: number;
}

/** Wilson score interval for k successes in n trials (95% by default). Good at small n and at 0% / 100%. */
export function wilson(k: number, n: number, z = 1.96): Interval {
  if (n === 0) return { low: 0, high: 1 };
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

/** Two-sided 95% Student-t critical value for df degrees of freedom. */
export function tCritical95(df: number): number {
  const table = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
  if (df < 1) return Infinity;
  if (df <= 30) return table[df - 1];
  if (df <= 60) return 2.0;
  if (df <= 120) return 1.98;
  return 1.96;
}

export type Verdict = 'better' | 'worse' | 'no-difference' | 'cant-tell';

export interface PairedComparison {
  /** Number of matched pairs (same test case, same repeat index, both runs finished). */
  n: number;
  /** Mean of B - A. */
  diff: number;
  ci: Interval;
  verdict: Verdict;
  /** Pairs where B won, A won, or they tied. */
  wins: number;
  losses: number;
  ties: number;
  /** Extra pairs needed for the interval to exclude zero at the observed effect, when the verdict is cant-tell. */
  extraPairsNeeded: number | null;
}

/**
 * Paired comparison of B against A. Each pair is the same test case at the same repeat index, so task difficulty
 * cancels out. The interval is a t-interval on the per-pair differences.
 *
 * Verdict: better/worse when the whole interval is on one side of zero. When every pair ties we call it
 * no-difference (the interval has zero width at 0). Anything else is cant-tell.
 */
export function pairedCompare(pairs: Array<[number, number]>): PairedComparison {
  const n = pairs.length;
  const d = pairs.map(([a, b]) => b - a);
  const wins = d.filter((x) => x > 0).length;
  const losses = d.filter((x) => x < 0).length;
  const ties = n - wins - losses;
  if (n === 0) return { n, diff: 0, ci: { low: -1, high: 1 }, verdict: 'cant-tell', wins, losses, ties, extraPairsNeeded: null };

  const mean = d.reduce((s, x) => s + x, 0) / n;
  const sd = n > 1 ? Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : NaN;
  const t = tCritical95(n - 1);
  const half = n > 1 ? (t * sd) / Math.sqrt(n) : Infinity;
  const ci = { low: Math.max(-1, mean - half), high: Math.min(1, mean + half) };

  let verdict: Verdict;
  if (n > 1 && sd === 0 && mean === 0) verdict = 'no-difference';
  else if (ci.low > 0) verdict = 'better';
  else if (ci.high < 0) verdict = 'worse';
  else verdict = 'cant-tell';

  let extraPairsNeeded: number | null = null;
  if (verdict === 'cant-tell' && mean !== 0 && Number.isFinite(sd) && sd > 0) {
    // Smallest N with t(N-1) * sd / sqrt(N) < |mean|, same rule as the interval. Assumes the effect and spread hold.
    let needed = n + 1;
    while (needed < 10_000 && (tCritical95(needed - 1) * sd) / Math.sqrt(needed) >= Math.abs(mean)) needed++;
    extraPairsNeeded = needed - n;
  }
  return { n, diff: mean, ci, verdict, wins, losses, ties, extraPairsNeeded };
}
