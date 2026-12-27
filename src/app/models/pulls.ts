interface Dated {
  created_at: string;
}

/** Der jüngste Bezug/Aufguss, `null` wenn es noch keinen gibt. */
export function latestPull<T extends Dated>(pulls: T[] | undefined): T | null {
  return (pulls ?? []).reduce<T | null>(
    (latest, pull) => (latest && latest.created_at > pull.created_at ? latest : pull),
    null,
  );
}

/** Zuletzt benutzte Bohne zuerst; ohne Bezug zählt das Anlegedatum. */
export function byLastUse<T extends {id: number; created_at?: string}>(
  pullsOf: (item: T) => Dated[] | undefined,
): (a: T, b: T) => number {
  const lastUse = (item: T) => latestPull(pullsOf(item))?.created_at ?? item.created_at ?? '';
  return (a, b) => lastUse(b).localeCompare(lastUse(a)) || b.id - a.id;
}
