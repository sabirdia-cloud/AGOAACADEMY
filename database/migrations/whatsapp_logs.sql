-- ==============================================================================
-- AGOA Academy - WhatsApp Message Logs Table (Optional / Safe Addition)
-- Does not alter any existing tables in Supabase.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_message_logs (
  id BIGSERIAL PRIMARY KEY,
  batch_id TEXT NOT NULL,
  dedup_key TEXT NOT NULL,
  parent_id BIGINT NULL,
  player_id BIGINT NULL,
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NULL,
  team_name TEXT NULL,
  message_type TEXT NOT NULL DEFAULT 'general',
  message_body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed')),
  kapso_message_id TEXT NULL,
  error_message TEXT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  sent_at TIMESTAMPTZ NULL,
  delivered_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_status ON whatsapp_message_logs (status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_phone ON whatsapp_message_logs (phone);
CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_dedup_key ON whatsapp_message_logs (dedup_key);
CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_created_at ON whatsapp_message_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_kapso_id ON whatsapp_message_logs (kapso_message_id);

-- Enable Row Level Security (optional, service role in Edge Function bypasses RLS,
-- and authenticated/anon policies below allow the admin dashboard to read logs)
ALTER TABLE whatsapp_message_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'whatsapp_message_logs' AND policyname = 'Allow read whatsapp logs'
  ) THEN
    CREATE POLICY "Allow read whatsapp logs"
      ON whatsapp_message_logs
      FOR SELECT
      USING (true);
  END IF;
END $$;
