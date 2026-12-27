-- Ein Kaffee (Name, Rösterei) wird über Espresso, Handbrew und AeroPress geteilt. Je Zubereitung gibt es höchstens einen
-- Eintrag pro Kaffee; Rezept, Archiv, Bezüge und Noten hängen am Eintrag.
CREATE TABLE coffees (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  vendor     TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Gleicher Name und gleiche Rösterei = ein Kaffee. Steht eine Bohne in derselben Liste mehrfach, bleiben das getrennte
-- Kaffees (n); verbunden wird dann zuerst der nicht archivierte Eintrag.
CREATE TABLE coffee_links AS
SELECT *, dense_rank() OVER (ORDER BY lower(name), lower(vendor), n) AS coffee_id
FROM (
  SELECT 'espresso' AS method, id, trim(name) AS name, trim(coalesce(vendor, '')) AS vendor, created_at,
         row_number() OVER (
           PARTITION BY lower(trim(name)), lower(trim(coalesce(vendor, ''))) ORDER BY archived, id
         ) AS n
  FROM espressos
  UNION ALL
  SELECT 'handbrew', id, trim(name), trim(vendor), created_at,
         row_number() OVER (PARTITION BY lower(trim(name)), lower(trim(vendor)) ORDER BY archived, id)
  FROM handbrews
);

-- Schreibweise und Datum stammen vom ältesten Eintrag (SQLite nimmt bei min() die übrigen Spalten aus dessen Zeile).
INSERT INTO coffees (id, name, vendor, created_at)
SELECT coffee_id, name, vendor, min(created_at) FROM coffee_links GROUP BY coffee_id;

-- Spalten einzeln ändern statt Tabellen neu anlegen: DROP TABLE würde Bezüge und Noten per CASCADE löschen.
ALTER TABLE espressos ADD COLUMN coffee_id INTEGER REFERENCES coffees(id) ON DELETE CASCADE;
UPDATE espressos SET coffee_id =
  (SELECT coffee_id FROM coffee_links l WHERE l.method = 'espresso' AND l.id = espressos.id);
CREATE UNIQUE INDEX idx_espressos_coffee ON espressos(coffee_id);
ALTER TABLE espressos DROP COLUMN name;
ALTER TABLE espressos DROP COLUMN vendor;

ALTER TABLE handbrews ADD COLUMN coffee_id INTEGER REFERENCES coffees(id) ON DELETE CASCADE;
UPDATE handbrews SET coffee_id =
  (SELECT coffee_id FROM coffee_links l WHERE l.method = 'handbrew' AND l.id = handbrews.id);
CREATE UNIQUE INDEX idx_handbrews_coffee ON handbrews(coffee_id);
ALTER TABLE handbrews DROP COLUMN name;
ALTER TABLE handbrews DROP COLUMN vendor;

DROP TABLE coffee_links;

-- Bohnen- und Wassermenge sind jetzt pro Aufguss frei (`beans_g`, `output_ml`), feste Rezepte gibt es nicht mehr.
ALTER TABLE handbrew_pulls DROP COLUMN recipe_key;

CREATE TABLE aeropresses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  coffee_id  INTEGER NOT NULL UNIQUE REFERENCES coffees(id) ON DELETE CASCADE,
  archived   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Die Wassermenge ist immer 200 ml und wird nicht gespeichert.
CREATE TABLE aeropress_pulls (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  aeropress_id    INTEGER NOT NULL REFERENCES aeropresses(id) ON DELETE CASCADE,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  beans_g         REAL    NOT NULL,
  grinder_setting REAL    NOT NULL,
  bloom_min       REAL    NOT NULL
);
CREATE INDEX idx_aeropress_pulls_aeropress ON aeropress_pulls(aeropress_id, created_at);

CREATE TABLE aeropress_pull_ratings (
  pull_id    INTEGER NOT NULL REFERENCES aeropress_pulls(id) ON DELETE CASCADE,
  user_email TEXT    NOT NULL REFERENCES users(email) ON UPDATE CASCADE ON DELETE CASCADE,
  aroma      INTEGER NOT NULL CHECK (aroma IN (0, 1, 2, 3, 4, 5)),
  flavor     INTEGER NOT NULL CHECK (flavor IN (0, 1, 2, 3, 4, 5)),
  aftertaste INTEGER NOT NULL CHECK (aftertaste IN (0, 1, 2, 3, 4, 5)),
  acidity    INTEGER NOT NULL CHECK (acidity IN (0, 1, 2, 3, 4, 5)),
  sweetness  INTEGER NOT NULL CHECK (sweetness IN (0, 1, 2, 3, 4, 5)),
  body       INTEGER NOT NULL CHECK (body IN (0, 1, 2, 3, 4, 5)),
  balance    INTEGER NOT NULL CHECK (balance IN (0, 1, 2, 3, 4, 5)),
  updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (pull_id, user_email)
);
