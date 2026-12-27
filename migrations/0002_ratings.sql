-- Verkostungsnoten je Bezug/Aufguss, 0–5 pro Kriterium. NULL = noch nicht bewertet.
-- Die Gesamtnote ist der Durchschnitt und wird nicht gespeichert.

ALTER TABLE espresso_pulls ADD COLUMN rating_aroma INTEGER CHECK (rating_aroma IN (0, 1, 2, 3, 4, 5));
ALTER TABLE espresso_pulls ADD COLUMN rating_flavor INTEGER CHECK (rating_flavor IN (0, 1, 2, 3, 4, 5));
ALTER TABLE espresso_pulls ADD COLUMN rating_aftertaste INTEGER CHECK (rating_aftertaste IN (0, 1, 2, 3, 4, 5));
ALTER TABLE espresso_pulls ADD COLUMN rating_acidity INTEGER CHECK (rating_acidity IN (0, 1, 2, 3, 4, 5));
ALTER TABLE espresso_pulls ADD COLUMN rating_sweetness INTEGER CHECK (rating_sweetness IN (0, 1, 2, 3, 4, 5));
ALTER TABLE espresso_pulls ADD COLUMN rating_body INTEGER CHECK (rating_body IN (0, 1, 2, 3, 4, 5));
ALTER TABLE espresso_pulls ADD COLUMN rating_balance INTEGER CHECK (rating_balance IN (0, 1, 2, 3, 4, 5));

ALTER TABLE handbrew_pulls ADD COLUMN rating_aroma INTEGER CHECK (rating_aroma IN (0, 1, 2, 3, 4, 5));
ALTER TABLE handbrew_pulls ADD COLUMN rating_flavor INTEGER CHECK (rating_flavor IN (0, 1, 2, 3, 4, 5));
ALTER TABLE handbrew_pulls ADD COLUMN rating_aftertaste INTEGER CHECK (rating_aftertaste IN (0, 1, 2, 3, 4, 5));
ALTER TABLE handbrew_pulls ADD COLUMN rating_acidity INTEGER CHECK (rating_acidity IN (0, 1, 2, 3, 4, 5));
ALTER TABLE handbrew_pulls ADD COLUMN rating_sweetness INTEGER CHECK (rating_sweetness IN (0, 1, 2, 3, 4, 5));
ALTER TABLE handbrew_pulls ADD COLUMN rating_body INTEGER CHECK (rating_body IN (0, 1, 2, 3, 4, 5));
ALTER TABLE handbrew_pulls ADD COLUMN rating_balance INTEGER CHECK (rating_balance IN (0, 1, 2, 3, 4, 5));
