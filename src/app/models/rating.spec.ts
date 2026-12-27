import {
  latestRatedPull,
  ownRating,
  personScore,
  PullRating,
  pullScore,
  RATING_CRITERIA,
  scoreBreakdown,
  Scores,
} from './rating';

const all = (value: number) =>
  Object.fromEntries(RATING_CRITERIA.map(({key}) => [key, value])) as Scores;
const by = (user: string, own: boolean, value: number): PullRating => ({user, own, ...all(value)});

describe('rating', () => {
  it('mittelt die Kriterien einer Person und zählt die 0 als Note', () => {
    expect(personScore({...all(4), balance: 0})).toBeCloseTo(24 / 7);
  });

  it('mittelt die Personen eines Bezugs', () => {
    expect(pullScore({ratings: [by('Simon', true, 5), by('Anna', false, 2)]})).toBe(3.5);
    expect(pullScore({ratings: [by('Simon', true, 0)]})).toBe(0);
    expect(pullScore({ratings: []})).toBeNull();
    expect(pullScore({})).toBeNull();
  });

  it('zeigt Einzelnoten nur, wenn jemand anderes bewertet hat', () => {
    expect(scoreBreakdown({ratings: [by('Simon', true, 5)]})).toBeNull();
    expect(scoreBreakdown({ratings: [by('Simon', true, 5), by('Anna', false, 2)]})).toBe(
      'Du 5,0, Anna 2,0',
    );
    expect(scoreBreakdown({ratings: [by('Anna', false, 2)]})).toBe('Anna 2,0');
  });

  it('findet die eigene Bewertung', () => {
    expect(ownRating({ratings: [by('Anna', false, 2)]})).toBeUndefined();
    expect(ownRating({ratings: [by('Anna', false, 2), by('Simon', true, 5)]})?.user).toBe('Simon');
  });

  it('nimmt den jüngsten bewerteten Bezug', () => {
    const pulls = [
      {id: 1, created_at: '2026-01-01', ratings: [by('Simon', true, 2)]},
      {id: 2, created_at: '2026-02-01', ratings: [by('Anna', false, 4)]},
      {id: 3, created_at: '2026-03-01', ratings: []},
    ];
    expect(latestRatedPull(pulls)?.id).toBe(2);
    expect(latestRatedPull(undefined)).toBeNull();
  });
});
