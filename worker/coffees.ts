import {Env} from './env';
import {HttpError, json, readJson} from './http';
import {ENTRY_COLUMNS, METHODS_COLUMN, RESOURCES, toJson} from './resources';

/** Spalten des Espresso-Rezepts; die anderen Zubereitungen haben ihre Werte nur am Bezug. */
const RECIPE = ['gramms', 'ratio', 'grinder_setting', 'runtime'] as const;

type Row = Record<string, unknown>;

/**
 * `GET /api/coffees`: alle Kaffees, die bei mindestens einer Zubereitung nicht archiviert sind.
 * `POST /api/coffees` und `PATCH /api/coffees/<id>`: ein Kaffee mit seinen Zubereitungen.
 * Body: `{name, vendor, methods: ['espresso', …], espresso?: Rezept}`. `methods` ergänzt nur, entfernt wird über das
 * Archiv der Zubereitung. Antwort: der Eintrag je Zubereitung oder `null`.
 */
export async function handleCoffees(
  request: Request,
  env: Env,
  id: number | null,
): Promise<Response> {
  if (id === null && request.method === 'GET') return json(await listCoffees(env));
  if (request.method !== (id === null ? 'POST' : 'PATCH')) {
    throw new HttpError(405, 'Methode nicht erlaubt');
  }
  const body = await readJson(request);
  const name = text(body, 'name');
  const vendor = text(body, 'vendor');
  const methods = parseMethods(body['methods']);
  const recipe = body['espresso'] == null ? null : parseRecipe(body['espresso']);

  if (id === null) {
    if (methods.length === 0) throw new HttpError(400, 'Mindestens eine Zubereitung wählen');
    if (methods.includes('espresso') && !recipe) throw new HttpError(400, 'Espresso braucht ein Rezept');
    id = await findUnused(env, name, vendor, methods);
  } else {
    const existing = await env.DB.prepare(
      `SELECT c.id, e.id AS espresso FROM coffees c LEFT JOIN espressos e ON e.coffee_id = c.id WHERE c.id = ?`,
    )
      .bind(id)
      .first<{id: number; espresso: number | null}>();
    if (!existing) throw new HttpError(404, 'Nicht gefunden');
    if (methods.includes('espresso') && !existing.espresso && !recipe) {
      throw new HttpError(400, 'Espresso braucht ein Rezept');
    }
  }

  // Beim Verbinden mit einem vorhandenen Kaffee bleibt dessen Schreibweise, nur Bearbeiten ändert sie.
  const rename = request.method === 'PATCH';

  // Alles in einer Transaktion. Bei einem neuen Kaffee ist die höchste ID die gerade vergebene (AUTOINCREMENT).
  const coffeeId = id === null ? '(SELECT max(id) FROM coffees)' : String(id);
  const [coffee] = await env.DB.batch<{id: number}>([
    id === null
      ? env.DB.prepare('INSERT INTO coffees (name, vendor) VALUES (?, ?) RETURNING id').bind(name, vendor)
      : rename
        ? env.DB.prepare('UPDATE coffees SET name = ?, vendor = ? WHERE id = ? RETURNING id').bind(
            name,
            vendor,
            id,
          )
        : env.DB.prepare('SELECT id FROM coffees WHERE id = ?').bind(id),
    ...methods.map((method) => {
      if (method === 'espresso' && recipe) {
        return env.DB.prepare(
          `INSERT INTO espressos (coffee_id, ${RECIPE.join(', ')}) VALUES (${coffeeId}, ?, ?, ?, ?)
           ON CONFLICT (coffee_id) DO UPDATE SET ${RECIPE.map((c) => `${c} = excluded.${c}`).join(', ')}`,
        ).bind(...recipe);
      }
      return env.DB.prepare(
        `INSERT INTO ${tableOf(method)} (coffee_id) SELECT ${coffeeId}
         WHERE NOT EXISTS (SELECT 1 FROM ${tableOf(method)} WHERE coffee_id = ${coffeeId})`,
      );
    }),
  ]);
  return json(await entriesOf(env, coffee.results[0].id), {status: rename ? 200 : 201});
}

async function listCoffees(env: Env): Promise<Row[]> {
  const active = Object.values(RESOURCES).map(
    ({table}) => `EXISTS (SELECT 1 FROM ${table} t WHERE t.coffee_id = c.id AND t.archived = 0)`,
  );
  const {results} = await env.DB.prepare(
    `SELECT c.id AS coffee_id, c.name, c.vendor, ${METHODS_COLUMN} FROM coffees c
     WHERE ${active.join(' OR ')}
     ORDER BY c.name COLLATE NOCASE, c.id`,
  ).all<Row>();
  return results.map((row) => ({
    ...row,
    methods: String(row['methods']).split(','),
  }));
}

/**
 * Dieselbe Bohne ist in einer anderen Liste oft schon da. Dann kommt die Zubereitung dort dazu, statt eine Dublette
 * anzulegen. Hat sie eine der gewünschten Zubereitungen bereits, bleibt es bei einem eigenen Kaffee.
 */
async function findUnused(
  env: Env,
  name: string,
  vendor: string,
  methods: string[],
): Promise<number | null> {
  const unused = methods.map(
    (m) => `AND NOT EXISTS (SELECT 1 FROM ${tableOf(m)} t WHERE t.coffee_id = c.id)`,
  );
  const row = await env.DB.prepare(
    `SELECT c.id FROM coffees c WHERE lower(c.name) = lower(?) AND lower(c.vendor) = lower(?)
     ${unused.join(' ')} ORDER BY c.id DESC LIMIT 1`,
  )
    .bind(name, vendor)
    .first<{id: number}>();
  return row?.id ?? null;
}

async function entriesOf(env: Env, coffeeId: number): Promise<Row> {
  const configs = Object.values(RESOURCES);
  const results = await env.DB.batch<Row>(
    configs.map(({table}) =>
      env.DB.prepare(
        `SELECT ${ENTRY_COLUMNS} FROM ${table} t JOIN coffees c ON c.id = t.coffee_id WHERE c.id = ?`,
      ).bind(coffeeId),
    ),
  );
  return Object.fromEntries(
    configs.map((config, i) => {
      const row = results[i].results[0];
      return [config.method, row ? toJson(config, row) : null];
    }),
  );
}

function tableOf(method: string): string {
  return Object.values(RESOURCES).find((config) => config.method === method)!.table;
}

function text(body: Row, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${field} fehlt`);
  return value.trim();
}

function parseMethods(value: unknown): string[] {
  const known = Object.values(RESOURCES).map((config) => config.method);
  if (!Array.isArray(value) || !value.every((m) => known.includes(m))) {
    throw new HttpError(400, 'Ungültige Zubereitung');
  }
  return [...new Set<string>(value)];
}

function parseRecipe(value: unknown): number[] {
  return RECIPE.map((field) => {
    const number = (value as Row)[field];
    if (typeof number !== 'number' || !Number.isFinite(number)) {
      throw new HttpError(400, `Ungültiger Wert für ${field}`);
    }
    return number;
  });
}
