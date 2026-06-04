-- ════════════════════════════════════════════════════════════
-- FinanzApp — Schema SQL para Supabase
-- Ejecuta este script en: Supabase Dashboard > SQL Editor
-- ════════════════════════════════════════════════════════════

-- Perfil de usuario (extiende auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  name TEXT,
  currency TEXT DEFAULT 'EUR',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cuentas y métodos de pago
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('bank','card','cash','investment')),
  balance NUMERIC(12,2) DEFAULT 0,
  color TEXT DEFAULT '#3B82F6',
  currency TEXT DEFAULT 'EUR',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Categorías (personalizables por usuario)
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  icon TEXT,
  color TEXT DEFAULT '#9CA3AF',
  type TEXT NOT NULL CHECK (type IN ('expense','income','both')),
  parent_id UUID REFERENCES categories(id) ON DELETE SET NULL
);

-- Transacciones recurrentes
CREATE TABLE IF NOT EXISTS recurring_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  description TEXT,
  notes TEXT,
  recurrence_rule TEXT NOT NULL CHECK (recurrence_rule IN ('weekly', 'monthly', 'yearly')),
  next_run_date DATE NOT NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
  notify_days_before INT DEFAULT NULL,
  notification_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE recurring_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_select_own_recurring" ON recurring_transactions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "users_insert_own_recurring" ON recurring_transactions
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_update_own_recurring" ON recurring_transactions
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "users_delete_own_recurring" ON recurring_transactions
  FOR DELETE USING (auth.uid() = user_id);

-- Transacciones
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('expense','income','transfer')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  description TEXT,
  notes TEXT,
  date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  receipt_url TEXT,
  is_recurring BOOLEAN DEFAULT FALSE,
  recurrence_rule TEXT,
  recurring_transaction_id UUID REFERENCES recurring_transactions(id) ON DELETE SET NULL,
  tags TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Suscripciones
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('weekly','monthly','yearly')),
  next_renewal_date DATE NOT NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active','paused','cancelled')),
  notify_days_before INT DEFAULT NULL,
  notification_id TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Presupuesto mensual
CREATE TABLE IF NOT EXISTS budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, category_id, month, year)
);

-- Preferencias de notificaciones por usuario
CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE PRIMARY KEY,
  weekly_summary BOOLEAN DEFAULT TRUE,
  budget_80_alert BOOLEAN DEFAULT TRUE,
  budget_100_alert BOOLEAN DEFAULT TRUE,
  monthly_summary BOOLEAN DEFAULT TRUE,
  subscription_days_before INT DEFAULT 3 CHECK (subscription_days_before BETWEEN 0 AND 30),
  recurring_transaction_days_before INT DEFAULT 3 CHECK (recurring_transaction_days_before BETWEEN 0 AND 30),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Eventos de notificación ya enviados para evitar duplicados
CREATE TABLE IF NOT EXISTS notification_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  month INT CHECK (month BETWEEN 1 AND 12),
  year INT,
  threshold INT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, type, category_id, month, year, threshold)
);

-- Tokens Expo Push por dispositivo
CREATE TABLE IF NOT EXISTS push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  token TEXT NOT NULL,
  platform TEXT,
  device_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, token)
);

-- Objetivos de ahorro
CREATE TABLE IF NOT EXISTS saving_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  target_amount NUMERIC(12,2) NOT NULL CHECK (target_amount > 0),
  current_amount NUMERIC(12,2) DEFAULT 0,
  deadline DATE,
  icon TEXT DEFAULT '🎯',
  color TEXT DEFAULT '#3B82F6',
  status TEXT DEFAULT 'active' CHECK (status IN ('active','completed','cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Deudas y préstamos
CREATE TABLE IF NOT EXISTS debts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  contact_name TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('i_owe','they_owe')),
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount > 0),
  pending_amount NUMERIC(12,2) NOT NULL,
  description TEXT,
  due_date DATE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','partial','settled')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Inversiones
CREATE TABLE IF NOT EXISTS investments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  asset_name TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('stock','etf','crypto','other')),
  ticker TEXT,
  quantity NUMERIC(18,8) NOT NULL CHECK (quantity > 0),
  purchase_price NUMERIC(12,2) NOT NULL CHECK (purchase_price > 0),
  current_price NUMERIC(12,2),
  purchase_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Reportes mensuales generados (CSV automático)
CREATE TABLE IF NOT EXISTS monthly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INT NOT NULL,
  file_url TEXT NOT NULL,
  generated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, month, year)
);

-- Snapshots quincenales del balance para histórico anual
CREATE TABLE IF NOT EXISTS balance_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
  balance NUMERIC(12,2) NOT NULL,
  captured_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  period_key TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS balance_snapshots_period_unique
  ON balance_snapshots (user_id, COALESCE(account_id, '00000000-0000-0000-0000-000000000000'::UUID), period_key);

-- ════════════════════════════════════════════════════════════
-- Row Level Security (RLS) — cada usuario solo ve sus datos
-- ════════════════════════════════════════════════════════════

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE saving_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE investments ENABLE ROW LEVEL SECURITY;
ALTER TABLE monthly_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE balance_snapshots ENABLE ROW LEVEL SECURITY;

-- Políticas: el usuario solo accede a sus propias filas
DO $$ DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounts','categories','transactions','subscriptions','budgets','saving_goals','debts','investments','monthly_reports','balance_snapshots']
  LOOP
    EXECUTE format('CREATE POLICY "%s_owner" ON %s FOR ALL USING (user_id = auth.uid())', t, t);
  END LOOP;
END $$;

CREATE POLICY "notification_preferences_owner_select" ON notification_preferences
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "notification_preferences_owner_insert" ON notification_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "notification_preferences_owner_update" ON notification_preferences
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE ON notification_preferences TO authenticated;

CREATE POLICY "notification_events_owner_select" ON notification_events
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "notification_events_owner_insert" ON notification_events
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT ON notification_events TO authenticated;

CREATE POLICY "push_tokens_owner_select" ON push_tokens
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "push_tokens_owner_insert" ON push_tokens
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "push_tokens_owner_update" ON push_tokens
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "push_tokens_owner_delete" ON push_tokens
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON push_tokens TO authenticated;

INSERT INTO storage.buckets (id, name, public)
VALUES ('reports', 'reports', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "reports_storage_owner_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'reports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "receipts_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

CREATE POLICY "receipts_select_own" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

CREATE POLICY "receipts_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT)
  WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

CREATE POLICY "receipts_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

CREATE POLICY "profiles_owner" ON profiles FOR ALL USING (id = auth.uid());

GRANT SELECT, INSERT ON balance_snapshots TO authenticated;

CREATE OR REPLACE FUNCTION public.capture_balance_snapshots()
RETURNS VOID AS $$
DECLARE
  snapshot_period_key TEXT := TO_CHAR(NOW(), 'IYYY-"W"IW');
BEGIN
  INSERT INTO public.balance_snapshots (user_id, account_id, balance, captured_at, period_key)
  SELECT a.user_id, a.id, a.balance, NOW(), snapshot_period_key
  FROM public.accounts a
  WHERE a.is_active = TRUE
    AND NOT EXISTS (
      SELECT 1 FROM public.balance_snapshots s
      WHERE s.user_id = a.user_id
        AND s.account_id = a.id
        AND s.period_key = snapshot_period_key
    );

  INSERT INTO public.balance_snapshots (user_id, account_id, balance, captured_at, period_key)
  SELECT a.user_id, NULL, SUM(a.balance), NOW(), snapshot_period_key
  FROM public.accounts a
  WHERE a.is_active = TRUE
  GROUP BY a.user_id
  HAVING NOT EXISTS (
    SELECT 1 FROM public.balance_snapshots s
    WHERE s.user_id = a.user_id
      AND s.account_id IS NULL
      AND s.period_key = snapshot_period_key
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.capture_balance_snapshots() FROM PUBLIC, anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'capture-balance-snapshots') THEN
    PERFORM cron.schedule(
      'capture-balance-snapshots',
      '0 3 * * *',
      'SELECT public.capture_balance_snapshots();'
    );
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════
-- Trigger: crear perfil automáticamente al registrarse
-- ════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'name')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
