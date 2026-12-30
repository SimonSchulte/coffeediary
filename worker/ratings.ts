import {SessionUser} from './auth';
import {Env} from './env';
import {HttpError} from './http';

/**
 * Einziger Zugriffsweg auf die Noten-Tabellen und Ersatz für Row Level Security, die D1 nicht kennt.
 * Lesen: alle freigeschalteten Nutzer. Schreiben: nur die eigene Zeile. Die Person kommt immer aus der geprüften
 * Session, nie aus der Anfrage – deshalb verlangen alle Funktionen hier einen `SessionUser`.
 */

export interface RatingTables {
  /** Tabelle mit den Noten, z. B. `espresso_pull_ratings`. */
  ratings: string;
  /** Tabelle der bewerteten Bezüge, z. B. `espresso_pulls`. */
  pulls: string;
  /** Fremdschlüssel des Bezugs auf seine Bohne, z. B. `espresso_id`. */
  parentKey: string;
}

const CRITERIA = [
  'aroma',
  'flavor',
  'aftertaste',
  'acidity',
  'sweetness',
  'body',
  'balance',
] as const;

type Scores = Record<(typeof CRITERIA)[number], number>;
type RatingRow = Scores & {pull_id: number; user_email: string; user_name: string | null};

/** Noten einer Person, wie der Client sie sieht: mit Anzeigename, ohne E-Mail-Adresse. */
export type PullRating = Scores & {user: string; own: boolean};

/** Noten aller Bezüge der angegebenen Bohnen, gruppiert nach Bezug; die eigene steht jeweils vorn. */
export async function listRatings(
  env: Env,
  tables: RatingTables,
  user: SessionUser,
  filter: {parentId: number} | {parentTable: string; archived: boolean},
): Promise<Map<unknown, PullRating[]>> {
  const base = `SELECT r.*, u.name AS user_name FROM ${tables.ratings} r
    JOIN users u ON u.email = r.user_email
    JOIN ${tables.pulls} p ON p.id = r.pull_id`;
  const statement =
    'parentId' in filter
      ? env.DB.prepare(`${base} WHERE p.${tables.parentKey} = ?`).bind(filter.parentId)
      : env.DB.prepare(
          `${base} JOIN ${filter.parentTable} t ON t.id = p.${tables.parentKey} WHERE t.archived = ?`,
        ).bind(filter.archived ? 1 : 0);
  return groupByPull((await statement.all<RatingRow>()).results, user);
}

/** Legt die Noten der angemeldeten Person an oder ersetzt sie; liefert alle Noten dieses Bezugs und ob es ihre erste Bewertung ist. */
export async function saveOwnRating(
  env: Env,
  tables: RatingTables,
  user: SessionUser,
  parentId: number,
  pullId: number,
  body: Record<string, unknown>,
): Promise<{ratings: PullRating[]; first: boolean}> {
  const values = CRITERIA.map((criterion) => {
    const value = body[criterion];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 5) {
      throw new HttpError(400, `${criterion} muss eine ganze Zahl von 0 bis 5 sein`);
    }
    return value;
  });

  // Das SELECT stellt sicher, dass der Bezug existiert und zur Bohne in der URL gehört.
  const [before, saved, all] = await env.DB.batch<RatingRow>([
    env.DB.prepare(
      `SELECT pull_id FROM ${tables.ratings} WHERE pull_id = ? AND user_email = ?`,
    ).bind(pullId, user.email),
    env.DB.prepare(
      `INSERT INTO ${tables.ratings} (pull_id, user_email, ${CRITERIA.join(', ')})
       SELECT id, ?, ${CRITERIA.map(() => '?').join(', ')} FROM ${tables.pulls}
       WHERE id = ? AND ${tables.parentKey} = ?
       ON CONFLICT (pull_id, user_email) DO UPDATE SET
         ${CRITERIA.map((c) => `${c} = excluded.${c}`).join(', ')},
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       RETURNING pull_id`,
    ).bind(user.email, ...values, pullId, parentId),
    env.DB.prepare(
      `SELECT r.*, u.name AS user_name FROM ${tables.ratings} r
       JOIN users u ON u.email = r.user_email WHERE r.pull_id = ?`,
    ).bind(pullId),
  ]);
  if (saved.results.length === 0) throw new HttpError(404, 'Nicht gefunden');
  return {
    ratings: groupByPull(all.results, user).get(pullId) ?? [],
    first: before.results.length === 0,
  };
}

function groupByPull(rows: RatingRow[], user: SessionUser): Map<unknown, PullRating[]> {
  const byPull = new Map<unknown, PullRating[]>();
  for (const {pull_id, user_email, user_name, ...row} of rows) {
    const scores = Object.fromEntries(CRITERIA.map((c) => [c, row[c]])) as Scores;
    const list = byPull.get(pull_id) ?? [];
    list.push({
      user: user_name ?? user_email.split('@')[0],
      own: user_email === user.email,
      ...scores,
    });
    byPull.set(pull_id, list);
  }
  for (const list of byPull.values()) {
    list.sort((a, b) => Number(b.own) - Number(a.own) || a.user.localeCompare(b.user, 'de'));
  }
  return byPull;
}
