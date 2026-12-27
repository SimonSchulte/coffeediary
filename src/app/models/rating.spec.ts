import {latestRatedPull, MaybeRating, RATING_CRITERIA, totalRating} from './rating';

const all = (value: number) =>
  Object.fromEntries(RATING_CRITERIA.map(({key}) => [key, value])) as MaybeRating;

describe('rating', () => {
  it('mittelt alle Kriterien und zählt die 0 als Note', () => {
    expect(totalRating({...all(4), rating_balance: 0})).toBeCloseTo(24 / 7);
    expect(totalRating(all(0))).toBe(0);
  });

  it('gibt ohne vollständige Noten keine Gesamtnote', () => {
    expect(totalRating({})).toBeNull();
    expect(totalRating({...all(4), rating_body: null})).toBeNull();
  });

  it('nimmt den jüngsten bewerteten Bezug', () => {
    const pulls = [
      {id: 1, created_at: '2026-01-01', ...all(2)},
      {id: 2, created_at: '2026-02-01', ...all(4)},
      {id: 3, created_at: '2026-03-01'},
    ];
    expect(latestRatedPull(pulls)?.id).toBe(2);
    expect(latestRatedPull(undefined)).toBeNull();
  });
});
