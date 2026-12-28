-- Einladungen zum Verkosten eines Bezugs. Genau eine der Bezugsspalten ist gesetzt; je Zubereitung eine eigene Spalte,
-- damit die Einladung mit dem Bezug gelöscht wird. Wie lange ein Link neue Leute freischaltet, steht in
-- worker/invitations.ts.
CREATE TABLE invitations (
  token             TEXT PRIMARY KEY,
  created_by        TEXT NOT NULL REFERENCES users(email) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  espresso_pull_id  INTEGER REFERENCES espresso_pulls(id) ON DELETE CASCADE,
  handbrew_pull_id  INTEGER REFERENCES handbrew_pulls(id) ON DELETE CASCADE,
  aeropress_pull_id INTEGER REFERENCES aeropress_pulls(id) ON DELETE CASCADE,
  CHECK ((espresso_pull_id IS NOT NULL) + (handbrew_pull_id IS NOT NULL) + (aeropress_pull_id IS NOT NULL) = 1)
);
CREATE INDEX idx_invitations_espresso_pull ON invitations(espresso_pull_id);
CREATE INDEX idx_invitations_handbrew_pull ON invitations(handbrew_pull_id);
CREATE INDEX idx_invitations_aeropress_pull ON invitations(aeropress_pull_id);

-- Geräte, auf denen eine Person Push-Nachrichten eingeschaltet hat.
CREATE TABLE push_subscriptions (
  endpoint   TEXT PRIMARY KEY,
  user_email TEXT NOT NULL REFERENCES users(email) ON UPDATE CASCADE ON DELETE CASCADE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_email);
