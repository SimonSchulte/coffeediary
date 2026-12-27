-- Admins verwalten, wer Zugang hat. Den ersten Admin legt man einmalig von Hand fest:
--   UPDATE users SET role = 'admin' WHERE email = '…';
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member'));

-- Zugang entziehen statt löschen: So bleiben die Noten der Person erhalten.
ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1));
