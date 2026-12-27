import {latestPull} from './pulls';

/**
 * Kriterien nach dem SCA-Cupping (Coffee Value Assessment), ergänzt um die Balance aus dem klassischen Bogen.
 * Bewertet wird die Qualität, nicht die Stärke: Eine feine, angenehme Säure bekommt eine 5.
 */
export const RATING_CRITERIA = [
  {key: 'rating_aroma', label: 'Aroma', hint: 'Duft aus der Tasse'},
  {key: 'rating_flavor', label: 'Geschmack', hint: 'Der erste Eindruck im Mund'},
  {key: 'rating_aftertaste', label: 'Nachgeschmack', hint: 'Bleibt angenehm, nicht bitter oder trocken'},
  {key: 'rating_acidity', label: 'Säure', hint: 'Lebendig und fruchtig, nicht sauer'},
  {key: 'rating_sweetness', label: 'Süße', hint: 'Natürlich süß, rundet ab'},
  {key: 'rating_body', label: 'Körper', hint: 'Mundgefühl, nicht wässrig oder rau'},
  {key: 'rating_balance', label: 'Balance', hint: 'Alles passt zusammen, nichts sticht heraus'},
] as const;

export type RatingKey = (typeof RATING_CRITERIA)[number]['key'];
export type Rating = Record<RatingKey, number>;
/** Noten, wie sie am Bezug hängen: fehlend oder `null`, solange nicht bewertet wurde. */
export type MaybeRating = Partial<Record<RatingKey, number | null>>;

/** Durchschnitt aller Kriterien (0–5), `null` solange eines fehlt. */
export function totalRating(rating: MaybeRating): number | null {
  const values = RATING_CRITERIA.map(({key}) => rating[key] ?? null);
  if (values.includes(null)) return null;
  return values.reduce<number>((sum, value) => sum + value!, 0) / values.length;
}

/** Der jüngste Bezug, der bewertet wurde. */
export function latestRatedPull<T extends MaybeRating & {created_at: string}>(
  pulls: T[] | undefined,
): T | null {
  return latestPull(pulls?.filter((pull) => totalRating(pull) !== null));
}
