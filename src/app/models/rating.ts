import {latestPull} from './pulls';

/**
 * Kriterien nach dem SCA-Cupping (Coffee Value Assessment), ergänzt um die Balance aus dem klassischen Bogen.
 * Bewertet wird die Qualität, nicht die Stärke: Eine feine, angenehme Säure bekommt eine 5.
 */
export const RATING_CRITERIA = [
  {key: 'aroma', label: 'Aroma', hint: 'Duft aus der Tasse'},
  {key: 'flavor', label: 'Geschmack', hint: 'Der erste Eindruck im Mund'},
  {key: 'aftertaste', label: 'Nachgeschmack', hint: 'Bleibt angenehm, nicht bitter oder trocken'},
  {key: 'acidity', label: 'Säure', hint: 'Lebendig und fruchtig, nicht sauer'},
  {key: 'sweetness', label: 'Süße', hint: 'Natürlich süß, rundet ab'},
  {key: 'body', label: 'Körper', hint: 'Mundgefühl, nicht wässrig oder rau'},
  {key: 'balance', label: 'Balance', hint: 'Alles passt zusammen, nichts sticht heraus'},
] as const;

export type Scores = Record<(typeof RATING_CRITERIA)[number]['key'], number>;

/** Noten einer Person zu einem Bezug. */
export interface PullRating extends Scores {
  user: string;
  own: boolean;
}

/** Ein Bezug oder Aufguss, den mehrere Personen bewerten können. */
export interface Rated {
  ratings?: PullRating[];
}

/** Gesamtnote einer Person: Durchschnitt aller Kriterien (0–5). */
export function personScore(scores: Scores): number {
  return mean(RATING_CRITERIA.map(({key}) => scores[key]));
}

/** Gesamtnote eines Bezugs: Durchschnitt aller Personen, `null` ohne Bewertung. */
export function pullScore(pull: Rated): number | null {
  return pull.ratings?.length ? mean(pull.ratings.map(personScore)) : null;
}

export function ownRating(pull: Rated): PullRating | undefined {
  return pull.ratings?.find((rating) => rating.own);
}

/** Einzelnoten wie „Du 4,1, Anna 3,6“; `null`, wenn nur man selbst bewertet hat. */
export function scoreBreakdown(pull: Rated): string | null {
  const ratings = pull.ratings ?? [];
  if (ratings.every((rating) => rating.own)) return null;
  const format = new Intl.NumberFormat('de', {minimumFractionDigits: 1, maximumFractionDigits: 1});
  return ratings
    .map((rating) => `${rating.own ? 'Du' : rating.user} ${format.format(personScore(rating))}`)
    .join(', ');
}

/** Der jüngste Bezug, den mindestens eine Person bewertet hat. */
export function latestRatedPull<T extends Rated & {created_at: string}>(
  pulls: T[] | undefined,
): T | null {
  return latestPull(pulls?.filter((pull) => pull.ratings?.length));
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
