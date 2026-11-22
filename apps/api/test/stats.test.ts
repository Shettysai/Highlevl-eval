import { describe, expect, it } from 'vitest';
import { pairedCompare, wilson } from '../src/stats/stats';

describe('wilson', () => {
  it('matches the known interval for 14/24', () => {
    const { low, high } = wilson(14, 24);
    expect(low).toBeCloseTo(0.388, 2);
    expect(high).toBeCloseTo(0.755, 2);
  });
  it('stays inside [0,1] at the edges', () => {
    expect(wilson(0, 10).low).toBe(0);
    expect(wilson(10, 10).high).toBe(1);
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
  });
});

describe('pairedCompare', () => {
  it('says better when B wins clearly', () => {
    const pairs = Array.from({ length: 24 }, (_, i) => [0, i < 20 ? 1 : 0] as [number, number]);
    const r = pairedCompare(pairs);
    expect(r.verdict).toBe('better');
    expect(r.ci.low).toBeGreaterThan(0);
    expect(r).toMatchObject({ wins: 20, losses: 0, ties: 4 });
  });
  it('says worse when B loses clearly', () => {
    expect(pairedCompare(Array.from({ length: 24 }, () => [1, 0] as [number, number])).verdict).toBe('worse');
  });
  it("says can't tell for a small mixed difference, and estimates extra pairs", () => {
    const pairs: Array<[number, number]> = [[0, 1], [1, 0], [0, 1], [0, 0], [1, 1], [0, 1], [1, 0], [0, 0]];
    const r = pairedCompare(pairs);
    expect(r.verdict).toBe('cant-tell');
    expect(r.extraPairsNeeded).toBeGreaterThan(0);
  });
  it('estimates extra pairs even when n is large enough under a normal approximation', () => {
    // 3 wins, 5 ties out of 8: diff 0.375; t(7) keeps the range across zero.
    const pairs: Array<[number, number]> = [[0, 1], [0, 1], [0, 1], [1, 1], [1, 1], [0, 0], [1, 1], [1, 1]];
    const r = pairedCompare(pairs);
    expect(r.verdict).toBe('cant-tell');
    expect(r.extraPairsNeeded).toBeGreaterThan(0);
  });
  it('says no-difference when every pair ties', () => {
    expect(pairedCompare([[1, 1], [0, 0], [1, 1]]).verdict).toBe('no-difference');
  });
  it("is can't tell with no pairs", () => {
    expect(pairedCompare([]).verdict).toBe('cant-tell');
  });
});
