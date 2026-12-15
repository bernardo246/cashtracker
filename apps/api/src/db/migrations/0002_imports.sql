-- Importação de extrato bancário (spec 2026-12-08 §7) e categoria "Outros" protegida (§7.1).

CREATE TABLE app.imports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES app.users (id) ON DELETE CASCADE,
  file_name   text NOT NULL,
  format      text NOT NULL CHECK (format IN ('ofx', 'csv', 'pdf')),
  type_filter text NOT NULL CHECK (type_filter IN ('all', 'expense', 'income')),
  period_from date,
  period_to   date,
  row_count   integer NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX imports_user_created_idx ON app.imports (user_id, created_at DESC);

ALTER TABLE app.transactions
  ADD COLUMN import_id          uuid REFERENCES app.imports (id) ON DELETE CASCADE,
  ADD COLUMN source_description text,
  ADD COLUMN source_key         text,
  ADD COLUMN external_id        text;

CREATE INDEX transactions_user_source_key_idx ON app.transactions (user_id, type, source_key)
  WHERE source_key IS NOT NULL;
CREATE INDEX transactions_user_external_idx ON app.transactions (user_id, external_id)
  WHERE external_id IS NOT NULL;
CREATE INDEX transactions_import_idx ON app.transactions (import_id) WHERE import_id IS NOT NULL;

-- "Outros" de cada tipo: destino garantido da categorização; não pode ser apagada nem arquivada.
ALTER TABLE app.categories ADD COLUMN is_fallback boolean NOT NULL DEFAULT false;

UPDATE app.categories SET is_fallback = true, archived_at = NULL WHERE lower(name) = 'outros';

INSERT INTO app.categories (user_id, name, type, icon, color, is_fallback)
SELECT u.id, 'Outros', t.type, 'Ellipsis', '#94A69C', true
FROM app.users u CROSS JOIN (VALUES ('income'), ('expense')) AS t(type)
WHERE NOT EXISTS (
  SELECT 1 FROM app.categories c WHERE c.user_id = u.id AND c.type = t.type AND c.is_fallback
);

CREATE UNIQUE INDEX categories_user_type_fallback_uq ON app.categories (user_id, type) WHERE is_fallback;
