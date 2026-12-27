-- Verkostungsnoten: jede Person bewertet einen Bezug/Aufguss höchstens einmal, 0–5 pro Kriterium.
-- Gesamtnoten sind Durchschnitte und werden nicht gespeichert.
--
-- SQLite kennt keine Row Level Security. Jede Zeile gehört deshalb über `user_email` einer Person, und
-- worker/ratings.ts ist der einzige Zugriffsweg: lesen dürfen alle freigeschalteten Nutzer, schreiben jeder nur
-- die eigene Zeile. Als Postgres-Policy wäre das: USING (true) WITH CHECK (user_email = <angemeldete Person>).

CREATE TABLE espresso_pull_ratings (
  pull_id    INTEGER NOT NULL REFERENCES espresso_pulls(id) ON DELETE CASCADE,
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

CREATE TABLE handbrew_pull_ratings (
  pull_id    INTEGER NOT NULL REFERENCES handbrew_pulls(id) ON DELETE CASCADE,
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
